import importlib.metadata
import importlib.util
import shutil
import subprocess
from pathlib import Path
from typing import Any, Dict, List, Optional


def _check_ffmpeg_libass(ffmpeg_bin: Optional[str]) -> bool:
    if not ffmpeg_bin:
        return False
    try:
        res = subprocess.run(
            [ffmpeg_bin, "-hide_banner", "-filters"],
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
        return " ass " in res.stdout or "\tass" in res.stdout or "subtitles" in res.stdout
    except Exception:
        return False


def _check_cuda_gpu() -> Dict[str, Any]:
    """Detect NVIDIA GPU via nvidia-smi and PyTorch CUDA build metadata without loading heavy DLLs."""
    gpu_name: Optional[str] = None
    nvidia_smi = shutil.which("nvidia-smi")
    if nvidia_smi:
        try:
            res = subprocess.run(
                [nvidia_smi, "--query-gpu=name,memory.total", "--format=csv,noheader"],
                capture_output=True,
                text=True,
                timeout=5,
                check=False,
            )
            if res.returncode == 0 and res.stdout.strip():
                gpu_name = res.stdout.strip().splitlines()[0]
        except Exception:
            pass

    torch_version: Optional[str] = None
    if importlib.util.find_spec("torch") is not None:
        try:
            torch_version = importlib.metadata.version("torch")
        except Exception:
            torch_version = "installed"

    torch_cuda = bool(gpu_name and torch_version and "+cu" in torch_version.lower())

    return {
        "hasNvidiaGpu": gpu_name is not None,
        "gpuName": gpu_name,
        "torchVersion": torch_version,
        "torchCudaAvailable": torch_cuda,
    }


def inspect_system_capabilities(fonts_dir: Path) -> Dict[str, Any]:
    """Inspect FFmpeg/libass, GPU CUDA, AI dependencies, and Vietnamese fonts on startup."""
    ffmpeg_bin = shutil.which("ffmpeg")
    ffprobe_bin = shutil.which("ffprobe")
    has_libass = _check_ffmpeg_libass(ffmpeg_bin)
    gpu_info = _check_cuda_gpu()

    has_demucs = bool(shutil.which("demucs") or importlib.util.find_spec("demucs"))
    has_stable_ts = importlib.util.find_spec("stable_whisper") is not None

    fonts: List[str] = []
    if fonts_dir.exists():
        fonts = sorted(
            p.name
            for p in fonts_dir.iterdir()
            if p.is_file() and p.suffix.lower() in {".ttf", ".otf"}
        )

    warnings: List[str] = []
    if not ffmpeg_bin:
        warnings.append("FFmpeg chưa được cài đặt trong PATH (cần để render MP4).")
    elif not has_libass:
        warnings.append("FFmpeg hiện tại thiếu filter libass/subtitles.")
    if not has_demucs:
        warnings.append("Chưa cài đặt Demucs (cần để tách giọng hát).")
    if not has_stable_ts:
        warnings.append("Chưa cài đặt stable-ts (cần để Auto-Sync AI).")
    if not fonts:
        warnings.append("Thư mục backend/fonts/ chưa có file font .ttf/.otf tiếng Việt.")

    return {
        "ffmpegInstalled": ffmpeg_bin is not None,
        "ffprobeInstalled": ffprobe_bin is not None,
        "libassSupported": has_libass,
        "demucsInstalled": has_demucs,
        "stableTsInstalled": has_stable_ts,
        "gpu": gpu_info,
        "fontsCount": len(fonts),
        "fonts": fonts,
        "warnings": warnings,
    }
