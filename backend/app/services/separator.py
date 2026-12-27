import asyncio
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Callable, Dict, Optional

ProgressCallback = Callable[[float, str], None]

_PERCENT_RE = re.compile(r"(\d{1,3})%")


def _resolve_demucs_command() -> list[str]:
    """Always invoke Demucs via the active Python interpreter (with PyTorch/CUDA)."""
    return [sys.executable, "-m", "demucs"]


def _run_demucs_sync(
    cmd: list[str],
    progress_cb: Optional[ProgressCallback],
    loop: asyncio.AbstractEventLoop,
) -> tuple[int, str]:
    """Run Demucs subprocess synchronously in a worker thread (Windows SelectorEventLoop safe)."""
    proc = subprocess.Popen(
        cmd,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
    )
    stderr_chunks: list[str] = []
    last_pct = 5.0
    buf = ""

    assert proc.stderr is not None
    while True:
        chunk = proc.stderr.read(256)
        if not chunk:
            break
        text = chunk.decode(errors="ignore")
        stderr_chunks.append(text)
        buf += text
        parts = re.split(r"[\r\n]+", buf)
        buf = parts[-1]
        for segment in parts[:-1]:
            if "Downloading:" in segment and progress_cb:
                loop.call_soon_threadsafe(
                    progress_cb, last_pct, "Đang tải model AI Demucs (lần đầu)..."
                )
            match = _PERCENT_RE.search(segment)
            if match and progress_cb:
                raw_pct = int(match.group(1))
                mapped = min(92.0, 5.0 + raw_pct * 0.87)
                if mapped > last_pct:
                    last_pct = mapped
                    loop.call_soon_threadsafe(
                        progress_cb, mapped, f"Đang tách giọng hát... {raw_pct}%"
                    )

    returncode = proc.wait()
    return returncode, "".join(stderr_chunks)


async def separate_vocals(
    audio_path: Path,
    project_dir: Path,
    progress_cb: Optional[ProgressCallback] = None,
) -> Dict[str, str]:
    """Run Demucs (htdemucs, 2-stems) to extract vocals.wav and instrumental.wav."""
    if not audio_path.exists():
        raise FileNotFoundError(f"Input audio not found: {audio_path}")

    tmp_out = project_dir / "_demucs_tmp"
    if tmp_out.exists():
        shutil.rmtree(tmp_out, ignore_errors=True)

    cmd = [
        *_resolve_demucs_command(),
        "--two-stems=vocals",
        "-n",
        "htdemucs",
        "-o",
        str(tmp_out),
        str(audio_path),
    ]

    if progress_cb:
        progress_cb(5.0, "Đang khởi chạy Demucs tách giọng (htdemucs)...")

    loop = asyncio.get_running_loop()

    # On Windows, uvicorn --reload uses SelectorEventLoop where asyncio.create_subprocess_exec
    # raises NotImplementedError. Use a thread-backed subprocess on Windows for reliability.
    if sys.platform == "win32":
        returncode, err_text = await asyncio.to_thread(
            _run_demucs_sync, cmd, progress_cb, loop
        )
    else:
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stderr_chunks: list[str] = []
        last_pct = 5.0

        async def _read_stderr() -> None:
            nonlocal last_pct
            assert proc.stderr is not None
            buf = ""
            while True:
                chunk = await proc.stderr.read(256)
                if not chunk:
                    break
                text = chunk.decode(errors="ignore")
                stderr_chunks.append(text)
                buf += text
                parts = re.split(r"[\r\n]+", buf)
                buf = parts[-1]
                for segment in parts[:-1]:
                    match = _PERCENT_RE.search(segment)
                    if match and progress_cb:
                        raw_pct = int(match.group(1))
                        mapped = min(92.0, 5.0 + raw_pct * 0.87)
                        if mapped > last_pct:
                            last_pct = mapped
                            progress_cb(mapped, f"Đang tách giọng hát... {raw_pct}%")

        await asyncio.gather(
            _read_stderr(),
            proc.stdout.read() if proc.stdout else asyncio.sleep(0),
        )
        returncode = await proc.wait()
        err_text = "".join(stderr_chunks)

    if returncode != 0:
        shutil.rmtree(tmp_out, ignore_errors=True)
        err_msg = err_text.strip()[-1000:]
        raise RuntimeError(f"Demucs failed (exit {returncode}): {err_msg}")

    stem_dir = tmp_out / "htdemucs" / audio_path.stem
    vocals_src = stem_dir / "vocals.wav"
    no_vocals_src = stem_dir / "no_vocals.wav"

    if not vocals_src.exists() or not no_vocals_src.exists():
        shutil.rmtree(tmp_out, ignore_errors=True)
        raise RuntimeError(
            f"Demucs completed but expected stem files were not found in {stem_dir}"
        )

    if progress_cb:
        progress_cb(95.0, "Đang hoàn tất vocals.wav và instrumental.wav...")

    vocals_dst = project_dir / "vocals.wav"
    inst_dst = project_dir / "instrumental.wav"

    shutil.move(str(vocals_src), str(vocals_dst))
    shutil.move(str(no_vocals_src), str(inst_dst))
    shutil.rmtree(tmp_out, ignore_errors=True)

    return {"vocals": vocals_dst.name, "instrumental": inst_dst.name}
