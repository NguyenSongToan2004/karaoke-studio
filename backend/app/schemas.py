from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class WordTiming(BaseModel):
    text: str
    start: float = Field(ge=0.0)
    end: float = Field(ge=0.0)


class LyricLine(BaseModel):
    id: str
    singer: Literal["male", "female", "duet"] = "male"
    words: List[WordTiming] = Field(default_factory=list)


LogoPosition = Literal["top-right", "top-left", "bottom-right", "bottom-left"]


class KaraokeStyle(BaseModel):
    fontFamily: str = "Montserrat"
    fontSize: int = Field(default=56, ge=20, le=120)
    primaryColor: str = "#00E5FF"
    secondaryColor: str = "#FFFFFF"
    outlineColor: str = "#000000"
    outlineWidth: int = Field(default=3, ge=0, le=12)
    marginV: int = Field(default=90, ge=20, le=400)
    malePrimaryColor: str = "#00E5FF"
    femalePrimaryColor: str = "#FF4FD8"
    duetPrimaryColor: str = "#FFD700"
    enableVisualizer: bool = False
    visualizerColor: str = "#00E5FF"
    logoEnabled: bool = True
    logoPosition: LogoPosition = "top-right"
    logoWidth: int = Field(default=180, ge=40, le=500)
    logoMargin: int = Field(default=32, ge=0, le=200)
    logoOpacity: float = Field(default=0.95, ge=0.1, le=1.0)


class ProjectData(BaseModel):
    id: str
    title: str
    audioOriginal: Optional[str] = None
    audioVocals: Optional[str] = None
    audioInstrumental: Optional[str] = None
    backgroundMedia: Optional[str] = None
    logoMedia: Optional[str] = None
    style: KaraokeStyle = Field(default_factory=KaraokeStyle)
    lines: List[LyricLine] = Field(default_factory=list)


JobStatus = Literal["queued", "running", "completed", "failed"]
JobType = Literal["separate", "align", "render"]


class JobInfo(BaseModel):
    id: str
    projectId: str
    type: JobType
    status: JobStatus = "queued"
    progress: float = Field(default=0.0, ge=0.0, le=100.0)
    message: str = ""
    result: Optional[Dict[str, Any]] = None
    error: Optional[str] = None
    createdAt: str
    updatedAt: str


class AlignRequest(BaseModel):
    language: str = "vi"
    model_size: str = "base"
    lyrics_text: Optional[str] = None


class RenderRequest(BaseModel):
    use_instrumental: bool = True
    lead_in: float = Field(default=1.2, ge=0.0, le=5.0)
    enable_visualizer: Optional[bool] = None
