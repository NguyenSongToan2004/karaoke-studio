import asyncio
from pathlib import Path


def _escape_ffmpeg_path(p: Path) -> str:
    """Escape path for FFmpeg filtergraph (Windows-safe)."""
    s = str(p.resolve()).replace("\\", "/")
    return s.replace(":", "\\:")


async def render_karaoke_video(
    background_path: Path,
    audio_path: Path,
    ass_path: Path,
    fonts_dir: Path,
    output_path: Path,
) -> Path:
    is_image = background_path.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}
    bg_flags = ["-loop", "1"] if is_image else ["-stream_loop", "-1"]

    vf = (
        "scale=1920:1080:force_original_aspect_ratio=decrease,"
        "pad=1920:1080:(ow-iw)/2:(oh-ih)/2,"
        f"ass='{_escape_ffmpeg_path(ass_path)}':fontsdir='{_escape_ffmpeg_path(fonts_dir)}'"
    )

    cmd = [
        "ffmpeg",
        "-y",
        *bg_flags,
        "-i",
        str(background_path),
        "-i",
        str(audio_path),
        "-vf",
        vf,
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
        str(output_path),
    ]

    proc = await asyncio.create_subprocess_exec(
        *cmd,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    _, stderr = await proc.communicate()
    if proc.returncode != 0:
        raise RuntimeError(f"FFmpeg render failed: {stderr.decode(errors='ignore')}")
    return output_path
