import asyncio
import shutil
from pathlib import Path


async def separate_vocals(audio_path: Path, project_dir: Path) -> dict:
    """Run Demucs (htdemucs, 2-stems) to extract vocals.wav and instrumental.wav."""
    tmp_out = project_dir / "_demucs_tmp"
    cmd = [
        "demucs",
        "--two-stems=vocals",
        "-n",
        "htdemucs",
        "-o",
        str(tmp_out),
        str(audio_path),
    ]
    proc = await asyncio.create_subprocess_exec(
        *cmd,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    _, stderr = await proc.communicate()
    if proc.returncode != 0:
        raise RuntimeError(f"Demucs failed: {stderr.decode(errors='ignore')}")

    stem_dir = tmp_out / "htdemucs" / audio_path.stem
    vocals_dst = project_dir / "vocals.wav"
    inst_dst = project_dir / "instrumental.wav"

    shutil.move(str(stem_dir / "vocals.wav"), str(vocals_dst))
    shutil.move(str(stem_dir / "no_vocals.wav"), str(inst_dst))
    shutil.rmtree(tmp_out, ignore_errors=True)

    return {"vocals": vocals_dst.name, "instrumental": inst_dst.name}
