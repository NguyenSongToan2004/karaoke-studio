from contextlib import asynccontextmanager
import logging
from pathlib import Path
from typing import Any, Dict

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.api import jobs, projects
from app.services.diagnostics import inspect_system_capabilities

logger = logging.getLogger("karaoke_studio")

BACKEND_DIR = Path(__file__).resolve().parents[1]
BASE_DIR = Path(__file__).resolve().parents[2]
WORKSPACE_DIR = BASE_DIR / "workspace"
FONTS_DIR = BACKEND_DIR / "fonts"
ASSETS_DIR = BACKEND_DIR / "assets"
WORKSPACE_DIR.mkdir(parents=True, exist_ok=True)
FONTS_DIR.mkdir(parents=True, exist_ok=True)
ASSETS_DIR.mkdir(parents=True, exist_ok=True)

_system_capabilities: Dict[str, Any] = {}


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global _system_capabilities
    _system_capabilities = inspect_system_capabilities(FONTS_DIR)
    logger.info("Karaoke Studio startup diagnostics: %s", _system_capabilities)
    for w in _system_capabilities.get("warnings", []):
        logger.warning("[Startup Check] %s", w)
    yield


app = FastAPI(title="Karaoke Studio API", version="0.2.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(FileNotFoundError)
async def file_not_found_handler(_request: Request, exc: FileNotFoundError):
    return JSONResponse(status_code=404, content={"detail": str(exc)})


@app.exception_handler(ValueError)
async def value_error_handler(_request: Request, exc: ValueError):
    return JSONResponse(status_code=400, content={"detail": str(exc)})


app.mount("/media", StaticFiles(directory=str(WORKSPACE_DIR)), name="media")
app.mount("/assets", StaticFiles(directory=str(ASSETS_DIR)), name="assets")
app.include_router(projects.router, prefix="/api/projects", tags=["projects"])
app.include_router(jobs.router, prefix="/api/jobs", tags=["jobs"])


@app.get("/api/health")
def health_check():
    caps = _system_capabilities or inspect_system_capabilities(FONTS_DIR)
    return {
        "status": "ok",
        "service": "karaoke-studio",
        "capabilities": caps,
    }
