import json
import uuid
from pathlib import Path
from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from app.schemas import ProjectData
from app.services.ass_builder import build_ass_content

router = APIRouter()

WORKSPACE_DIR = Path(__file__).resolve().parents[3] / "workspace"


def _project_dir(project_id: str) -> Path:
    return WORKSPACE_DIR / project_id


@router.get("")
def list_projects():
    items = []
    if not WORKSPACE_DIR.exists():
        return items
    for p in WORKSPACE_DIR.iterdir():
        meta = p / "project.json"
        if p.is_dir() and meta.exists():
            items.append(json.loads(meta.read_text(encoding="utf-8")))
    return items


@router.post("", response_model=ProjectData)
async def create_project(
    title: str = Form(...),
    audio: UploadFile = File(...),
    lyrics_text: str = Form(""),
):
    project_id = f"proj_{uuid.uuid4().hex[:8]}"
    pdir = _project_dir(project_id)
    pdir.mkdir(parents=True, exist_ok=True)

    ext = Path(audio.filename or "original.mp3").suffix or ".mp3"
    audio_name = f"original{ext}"
    (pdir / audio_name).write_bytes(await audio.read())

    if lyrics_text.strip():
        (pdir / "lyrics.txt").write_text(lyrics_text.strip(), encoding="utf-8")

    project = ProjectData(id=project_id, title=title, audioOriginal=audio_name)
    (pdir / "project.json").write_text(
        project.model_dump_json(indent=2), encoding="utf-8"
    )
    return project


@router.get("/{project_id}", response_model=ProjectData)
def get_project(project_id: str):
    meta = _project_dir(project_id) / "project.json"
    if not meta.exists():
        raise HTTPException(status_code=404, detail="Project not found")
    return ProjectData.model_validate_json(meta.read_text(encoding="utf-8"))


@router.put("/{project_id}", response_model=ProjectData)
def update_project(project_id: str, data: ProjectData):
    pdir = _project_dir(project_id)
    if not pdir.exists():
        raise HTTPException(status_code=404, detail="Project not found")
    (pdir / "project.json").write_text(
        data.model_dump_json(indent=2), encoding="utf-8"
    )
    return data


@router.post("/{project_id}/export-ass")
def export_ass(project_id: str):
    project = get_project(project_id)
    ass_content = build_ass_content(project)
    out_path = _project_dir(project_id) / "subtitles.ass"
    out_path.write_text(ass_content, encoding="utf-8")
    return {"status": "ok", "file": str(out_path)}
