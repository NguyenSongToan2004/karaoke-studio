import json
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Body, File, Form, HTTPException, UploadFile

from app.schemas import AlignRequest, JobInfo, ProjectData, RenderRequest
from app.services.aligner import align_lyrics_async
from app.services.ass_builder import build_ass_content
from app.services.job_manager import ProgressCallback, job_manager
from app.services.renderer import render_karaoke_video
from app.services.separator import separate_vocals

router = APIRouter()

BACKEND_DIR = Path(__file__).resolve().parents[2]
WORKSPACE_DIR = Path(__file__).resolve().parents[3] / "workspace"
FONTS_DIR = BACKEND_DIR / "fonts"
ASSETS_DIR = BACKEND_DIR / "assets"
DEFAULT_LOGO_PATH = ASSETS_DIR / "default-logo.webp"

_ALLOWED_AUDIO_EXTS = {".mp3", ".wav", ".flac", ".m4a", ".ogg", ".aac"}
_ALLOWED_BG_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".mp4", ".mov", ".webm", ".mkv"}
_ALLOWED_LOGO_EXTS = {".png", ".webp", ".jpg", ".jpeg", ".bmp"}


def _project_dir(project_id: str) -> Path:
    return WORKSPACE_DIR / project_id


def _load_project(project_id: str) -> ProjectData:
    meta = _project_dir(project_id) / "project.json"
    if not meta.exists():
        raise HTTPException(status_code=404, detail="Project not found")
    return ProjectData.model_validate_json(meta.read_text(encoding="utf-8"))


def _save_project(project: ProjectData) -> None:
    pdir = _project_dir(project.id)
    pdir.mkdir(parents=True, exist_ok=True)
    (pdir / "project.json").write_text(
        project.model_dump_json(indent=2), encoding="utf-8"
    )


@router.get("", response_model=List[ProjectData])
def list_projects():
    items: List[ProjectData] = []
    if not WORKSPACE_DIR.exists():
        return items
    for p in sorted(WORKSPACE_DIR.iterdir(), key=lambda x: x.stat().st_mtime, reverse=True):
        meta = p / "project.json"
        if p.is_dir() and meta.exists():
            items.append(ProjectData.model_validate_json(meta.read_text(encoding="utf-8")))
    return items


@router.post("", response_model=ProjectData)
async def create_project(
    title: str = Form(...),
    audio: UploadFile = File(...),
    lyrics_text: str = Form(""),
    lyrics_file: Optional[UploadFile] = File(None),
    background: Optional[UploadFile] = File(None),
):
    audio_ext = Path(audio.filename or "original.mp3").suffix.lower() or ".mp3"
    if audio_ext not in _ALLOWED_AUDIO_EXTS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported audio format '{audio_ext}'. Allowed: {sorted(_ALLOWED_AUDIO_EXTS)}",
        )

    bg_ext: Optional[str] = None
    if background is not None and background.filename:
        bg_ext = Path(background.filename).suffix.lower()
        if bg_ext not in _ALLOWED_BG_EXTS:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported background format '{bg_ext}'. Allowed: {sorted(_ALLOWED_BG_EXTS)}",
            )

    project_id = f"proj_{uuid.uuid4().hex[:8]}"
    pdir = _project_dir(project_id)
    pdir.mkdir(parents=True, exist_ok=True)

    # Save original audio
    audio_name = f"original{audio_ext}"
    (pdir / audio_name).write_bytes(await audio.read())

    # Save lyrics (prefer uploaded .txt file if provided, otherwise form text)
    final_lyrics = lyrics_text.strip()
    if lyrics_file is not None and lyrics_file.filename:
        raw_bytes = await lyrics_file.read()
        uploaded_text = raw_bytes.decode("utf-8-sig", errors="replace").strip()
        if uploaded_text:
            final_lyrics = uploaded_text

    if final_lyrics:
        (pdir / "lyrics.txt").write_text(final_lyrics, encoding="utf-8")

    # Save optional background image or video
    bg_name: Optional[str] = None
    if background is not None and background.filename and bg_ext:
        bg_name = f"background{bg_ext}"
        (pdir / bg_name).write_bytes(await background.read())

    project = ProjectData(
        id=project_id,
        title=title.strip() or project_id,
        audioOriginal=audio_name,
        backgroundMedia=bg_name,
    )
    _save_project(project)
    return project


@router.get("/{project_id}", response_model=ProjectData)
def get_project(project_id: str):
    return _load_project(project_id)


@router.put("/{project_id}", response_model=ProjectData)
def update_project(project_id: str, data: ProjectData):
    pdir = _project_dir(project_id)
    if not pdir.exists():
        raise HTTPException(status_code=404, detail="Project not found")
    data.id = project_id
    _save_project(data)
    return data


@router.post("/{project_id}/background", response_model=ProjectData)
async def upload_background(
    project_id: str,
    background: UploadFile = File(...),
):
    project = _load_project(project_id)
    pdir = _project_dir(project_id)

    bg_ext = Path(background.filename or "").suffix.lower()
    if bg_ext not in _ALLOWED_BG_EXTS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported background format '{bg_ext}'. Allowed: {sorted(_ALLOWED_BG_EXTS)}",
        )

    # Remove old background file if extension differs
    if project.backgroundMedia:
        old_path = pdir / project.backgroundMedia
        if old_path.exists() and old_path.name != f"background{bg_ext}":
            old_path.unlink(missing_ok=True)

    bg_name = f"background{bg_ext}"
    (pdir / bg_name).write_bytes(await background.read())
    project.backgroundMedia = bg_name
    _save_project(project)
    return project


@router.post("/{project_id}/logo", response_model=ProjectData)
async def upload_logo(
    project_id: str,
    logo: UploadFile = File(...),
):
    project = _load_project(project_id)
    pdir = _project_dir(project_id)

    logo_ext = Path(logo.filename or "").suffix.lower()
    if logo_ext not in _ALLOWED_LOGO_EXTS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported logo format '{logo_ext}'. Allowed: {sorted(_ALLOWED_LOGO_EXTS)}",
        )

    if project.logoMedia:
        old_path = pdir / project.logoMedia
        if old_path.exists() and old_path.name != f"logo{logo_ext}":
            old_path.unlink(missing_ok=True)

    logo_name = f"logo{logo_ext}"
    (pdir / logo_name).write_bytes(await logo.read())
    project.logoMedia = logo_name
    project.style.logoEnabled = True
    _save_project(project)
    return project


@router.post("/{project_id}/separate", response_model=JobInfo, status_code=202)
async def trigger_separate(project_id: str):
    project = _load_project(project_id)
    pdir = _project_dir(project_id)

    if not project.audioOriginal:
        raise HTTPException(status_code=400, detail="Project has no original audio file")

    audio_path = pdir / project.audioOriginal
    if not audio_path.exists():
        raise HTTPException(status_code=404, detail="Original audio file missing on disk")

    async def _run_separate(progress_cb: ProgressCallback) -> Dict[str, Any]:
        result = await separate_vocals(audio_path, pdir, progress_cb=progress_cb)
        latest = _load_project(project_id)
        latest.audioVocals = result["vocals"]
        latest.audioInstrumental = result["instrumental"]
        _save_project(latest)
        return {
            "vocals": result["vocals"],
            "instrumental": result["instrumental"],
            "vocalsUrl": f"/media/{project_id}/{result['vocals']}",
            "instrumentalUrl": f"/media/{project_id}/{result['instrumental']}",
        }

    return job_manager.start_job(
        project_id=project_id,
        job_type="separate",
        coro_factory=_run_separate,
        initial_message="Queued Demucs vocal separation",
    )


@router.post("/{project_id}/align", response_model=JobInfo, status_code=202)
async def trigger_align(
    project_id: str,
    payload: Optional[AlignRequest] = Body(default=None),
):
    project = _load_project(project_id)
    pdir = _project_dir(project_id)
    req = payload or AlignRequest()

    vocals_name = project.audioVocals or "vocals.wav"
    vocals_path = pdir / vocals_name
    if not vocals_path.exists():
        raise HTTPException(
            status_code=400,
            detail="vocals.wav not found. Please run /separate before /align.",
        )

    lyrics_text = (req.lyrics_text or "").strip()
    if lyrics_text:
        (pdir / "lyrics.txt").write_text(lyrics_text, encoding="utf-8")
    else:
        lyrics_file = pdir / "lyrics.txt"
        if lyrics_file.exists():
            lyrics_text = lyrics_file.read_text(encoding="utf-8").strip()

    if not lyrics_text:
        raise HTTPException(
            status_code=400,
            detail="No lyrics available. Provide lyrics_text or upload lyrics.txt.",
        )

    async def _run_align(progress_cb: ProgressCallback) -> Dict[str, Any]:
        lines = await align_lyrics_async(
            vocals_path=vocals_path,
            lyrics_text=lyrics_text,
            language=req.language,
            model_size=req.model_size,
            progress_cb=progress_cb,
        )
        latest = _load_project(project_id)
        latest.lines = lines
        _save_project(latest)
        return {
            "lineCount": len(lines),
            "wordCount": sum(len(line.words) for line in lines),
        }

    return job_manager.start_job(
        project_id=project_id,
        job_type="align",
        coro_factory=_run_align,
        initial_message="Queued stable-ts forced alignment",
    )


@router.post("/{project_id}/export-ass")
def export_ass(project_id: str, lead_in: float = 1.2):
    project = _load_project(project_id)
    ass_content = build_ass_content(project, lead_in=lead_in)
    out_path = _project_dir(project_id) / "subtitles.ass"
    out_path.write_text(ass_content, encoding="utf-8")
    return {"status": "ok", "file": out_path.name, "url": f"/media/{project_id}/{out_path.name}"}


@router.post("/{project_id}/render", response_model=JobInfo, status_code=202)
async def trigger_render(
    project_id: str,
    payload: Optional[RenderRequest] = Body(default=None),
):
    project = _load_project(project_id)
    pdir = _project_dir(project_id)
    req = payload or RenderRequest()

    if not project.backgroundMedia:
        raise HTTPException(
            status_code=400,
            detail="Project has no background image/video. Upload background media first.",
        )
    bg_path = pdir / project.backgroundMedia
    if not bg_path.exists():
        raise HTTPException(status_code=404, detail="Background media file missing on disk")

    if not project.lines:
        raise HTTPException(
            status_code=400,
            detail="Project has no synced lyric lines. Run /align or edit lyrics first.",
        )

    audio_name = (
        project.audioInstrumental
        if req.use_instrumental and project.audioInstrumental
        else project.audioOriginal
    )
    if not audio_name:
        raise HTTPException(status_code=400, detail="Project has no audio file to render")

    audio_path = pdir / audio_name
    if not audio_path.exists():
        raise HTTPException(status_code=404, detail=f"Audio file missing on disk: {audio_name}")

    # Generate fresh subtitles.ass before rendering
    ass_path = pdir / "subtitles.ass"
    ass_path.write_text(build_ass_content(project, lead_in=req.lead_in), encoding="utf-8")
    output_path = pdir / "output.mp4"

    use_visualizer = (
        req.enable_visualizer
        if req.enable_visualizer is not None
        else project.style.enableVisualizer
    )

    resolved_logo_path: Optional[Path] = None
    if project.style.logoEnabled:
        if project.logoMedia and (pdir / project.logoMedia).exists():
            resolved_logo_path = pdir / project.logoMedia
        elif DEFAULT_LOGO_PATH.exists():
            resolved_logo_path = DEFAULT_LOGO_PATH

    async def _run_render(progress_cb: ProgressCallback) -> Dict[str, Any]:
        await render_karaoke_video(
            background_path=bg_path,
            audio_path=audio_path,
            ass_path=ass_path,
            fonts_dir=FONTS_DIR,
            output_path=output_path,
            progress_cb=progress_cb,
            enable_visualizer=use_visualizer,
            visualizer_color=project.style.visualizerColor,
            logo_path=resolved_logo_path,
            logo_position=project.style.logoPosition,
            logo_width=project.style.logoWidth,
            logo_margin=project.style.logoMargin,
            logo_opacity=project.style.logoOpacity,
        )
        return {
            "output": output_path.name,
            "url": f"/media/{project_id}/{output_path.name}",
            "audioUsed": audio_name,
            "visualizerEnabled": use_visualizer,
            "logoUsed": resolved_logo_path.name if resolved_logo_path else None,
        }

    return job_manager.start_job(
        project_id=project_id,
        job_type="render",
        coro_factory=_run_render,
        initial_message="Queued FFmpeg karaoke video render",
    )
