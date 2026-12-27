import asyncio
import re
import shutil
import subprocess
import sys
import threading
from pathlib import Path
from typing import Callable, Optional

ProgressCallback = Callable[[float, str], None]

_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
_TIME_RE = re.compile(r"out_time_us=(\d+)|out_time_ms=(\d+)")
_HEX_COLOR_RE = re.compile(r"^#?[0-9a-fA-F]{6}$")


def _escape_ffmpeg_path(p: Path) -> str:
    """Escape path for FFmpeg filtergraph (Windows-safe)."""
    s = str(p.resolve()).replace("\\", "/")
    s = s.replace(":", "\\:")
    s = s.replace("'", "\\'")
    return s


def _to_ffmpeg_hex_color(color: str, fallback: str = "0x00E5FF") -> str:
    if not _HEX_COLOR_RE.match(color.strip()):
        return fallback
    return f"0x{color.strip().lstrip('#').upper()}"


def _probe_audio_duration_sync(audio_path: Path) -> Optional[float]:
    ffprobe_bin = shutil.which("ffprobe")
    if not ffprobe_bin:
        return None
    try:
        res = subprocess.run(
            [
                ffprobe_bin,
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "default=noprint_wrappers=1:nokey=1",
                str(audio_path),
            ],
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
        )
        if res.returncode != 0:
            return None
        duration = float(res.stdout.strip())
        return duration if duration > 0 else None
    except Exception:
        return None


async def _probe_audio_duration(audio_path: Path) -> Optional[float]:
    """Use ffprobe to retrieve audio duration in seconds for accurate progress reporting."""
    return await asyncio.to_thread(_probe_audio_duration_sync, audio_path)


def _run_ffmpeg_sync(
    cmd: list[str],
    total_duration: Optional[float],
    progress_cb: Optional[ProgressCallback],
    loop: asyncio.AbstractEventLoop,
) -> tuple[int, str]:
    """Run FFmpeg subprocess in a worker thread (Windows SelectorEventLoop safe)."""
    proc = subprocess.Popen(
        cmd,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    stderr_lines: list[str] = []

    def _drain_stderr() -> None:
        assert proc.stderr is not None
        for raw in proc.stderr:
            stderr_lines.append(raw.decode(errors="ignore"))

    err_thread = threading.Thread(target=_drain_stderr, daemon=True)
    err_thread.start()

    last_pct = 5.0
    assert proc.stdout is not None
    for raw in proc.stdout:
        line = raw.decode(errors="ignore").strip()
        match = _TIME_RE.match(line)
        if match and total_duration and progress_cb:
            micros_str = match.group(1) or match.group(2)
            if micros_str:
                current_sec = int(micros_str) / 1_000_000.0
                pct = min(98.0, max(5.0, (current_sec / total_duration) * 100.0))
                if pct - last_pct >= 1.0:
                    last_pct = pct
                    loop.call_soon_threadsafe(
                        progress_cb,
                        pct,
                        f"Đang render video... {current_sec:.1f}s / {total_duration:.1f}s",
                    )

    returncode = proc.wait()
    err_thread.join(timeout=2.0)
    return returncode, "".join(stderr_lines[-30:]).strip()


def _logo_overlay_expr(position: str, margin: int) -> str:
    m = max(0, min(200, int(margin)))
    if position == "top-left":
        return f"{m}:{m}"
    if position == "bottom-right":
        return f"W-w-{m}:H-h-{m}"
    if position == "bottom-left":
        return f"{m}:H-h-{m}"
    # Default: top-right
    return f"W-w-{m}:{m}"


async def render_karaoke_video(
    background_path: Path,
    audio_path: Path,
    ass_path: Path,
    fonts_dir: Path,
    output_path: Path,
    progress_cb: Optional[ProgressCallback] = None,
    enable_visualizer: bool = False,
    visualizer_color: str = "#00E5FF",
    logo_path: Optional[Path] = None,
    logo_position: str = "top-right",
    logo_width: int = 180,
    logo_margin: int = 32,
    logo_opacity: float = 0.95,
) -> Path:
    """Render 1080p karaoke MP4 video using FFmpeg + libass with optional audio visualizer and logo overlay."""
    ffmpeg_bin = shutil.which("ffmpeg")
    if not ffmpeg_bin:
        raise RuntimeError(
            "FFmpeg is not installed or not found in PATH. Please install FFmpeg with libass support."
        )

    if not background_path.exists():
        raise FileNotFoundError(f"Background media not found: {background_path}")
    if not audio_path.exists():
        raise FileNotFoundError(f"Audio file not found: {audio_path}")
    if not ass_path.exists():
        raise FileNotFoundError(f"ASS subtitle file not found: {ass_path}")

    use_logo = bool(logo_path and logo_path.exists())

    fonts_dir.mkdir(parents=True, exist_ok=True)
    total_duration = await _probe_audio_duration(audio_path)

    is_image = background_path.suffix.lower() in _IMAGE_EXTENSIONS
    bg_flags = ["-loop", "1"] if is_image else ["-stream_loop", "-1"]

    ass_filter = (
        f"ass='{_escape_ffmpeg_path(ass_path)}'"
        f":fontsdir='{_escape_ffmpeg_path(fonts_dir)}'"
    )
    scale_pad = (
        "scale=1920:1080:force_original_aspect_ratio=decrease,"
        "pad=1920:1080:(ow-iw)/2:(oh-ih)/2"
    )

    cmd = [
        ffmpeg_bin,
        "-y",
        *bg_flags,
        "-i",
        str(background_path),
        "-i",
        str(audio_path),
    ]

    if use_logo and logo_path is not None:
        cmd.extend(["-i", str(logo_path)])

    if enable_visualizer or use_logo:
        stages: list[str] = [f"[0:v]{scale_pad}[v0]"]
        current_label = "v0"

        if enable_visualizer:
            wave_color = _to_ffmpeg_hex_color(visualizer_color)
            stages.append(
                f"[1:a]showwaves=s=1920x110:mode=cline:rate=30:colors={wave_color}@0.75[waves]"
            )
            stages.append(
                f"[{current_label}][waves]overlay=0:H-120:format=auto[v_vis]"
            )
            current_label = "v_vis"

        if use_logo:
            safe_w = max(40, min(500, int(logo_width)))
            safe_alpha = max(0.1, min(1.0, float(logo_opacity)))
            pos_expr = _logo_overlay_expr(logo_position, logo_margin)
            stages.append(
                f"[2:v]scale={safe_w}:-1,format=rgba,colorchannelmixer=aa={safe_alpha:.2f}[logo]"
            )
            stages.append(
                f"[{current_label}][logo]overlay={pos_expr}:format=auto[v_logo]"
            )
            current_label = "v_logo"

        stages.append(f"[{current_label}]{ass_filter}[vout]")
        filter_complex = ";".join(stages)
        cmd.extend(["-filter_complex", filter_complex, "-map", "[vout]", "-map", "1:a"])
    else:
        vf = f"{scale_pad},{ass_filter}"
        cmd.extend(["-vf", vf])

    cmd.extend(
        [
            "-c:v",
            "libx264",
            "-preset",
            "medium",
            "-crf",
            "20",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-shortest",
            "-progress",
            "pipe:1",
            "-nostats",
            str(output_path),
        ]
    )

    if progress_cb:
        vis_note = " + Audio Visualizer" if enable_visualizer else ""
        progress_cb(5.0, f"Starting FFmpeg render (1080p H.264 + libass{vis_note})...")

    loop = asyncio.get_running_loop()

    if sys.platform == "win32":
        returncode, err_tail = await asyncio.to_thread(
            _run_ffmpeg_sync, cmd, total_duration, progress_cb, loop
        )
    else:
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )

        stderr_lines: list[str] = []
        last_pct = 5.0

        async def _read_progress() -> None:
            nonlocal last_pct
            assert proc.stdout is not None
            while True:
                raw = await proc.stdout.readline()
                if not raw:
                    break
                line = raw.decode(errors="ignore").strip()
                match = _TIME_RE.match(line)
                if match and total_duration and progress_cb:
                    micros_str = match.group(1) or match.group(2)
                    if micros_str:
                        current_sec = int(micros_str) / 1_000_000.0
                        pct = min(98.0, max(5.0, (current_sec / total_duration) * 100.0))
                        if pct - last_pct >= 1.0:
                            last_pct = pct
                            progress_cb(
                                pct,
                                f"Rendering video... {current_sec:.1f}s / {total_duration:.1f}s",
                            )

        async def _read_stderr() -> None:
            assert proc.stderr is not None
            while True:
                raw = await proc.stderr.readline()
                if not raw:
                    break
                stderr_lines.append(raw.decode(errors="ignore"))

        await asyncio.gather(_read_progress(), _read_stderr())
        returncode = await proc.wait()
        err_tail = "".join(stderr_lines[-30:]).strip()

    if returncode != 0:
        raise RuntimeError(f"FFmpeg render failed (exit {returncode}): {err_tail}")

    return output_path
