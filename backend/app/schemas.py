from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class WordTiming(BaseModel):
    text: str
    start: float = Field(ge=0.0)
    end: float = Field(ge=0.0)


class LyricLine(BaseModel):
    id: str
    singer: Literal["male", "female", "duet"] = "male"
    words: List[WordTiming] = Field(default_factory=list)


class KaraokeStyle(BaseModel):
    fontFamily: str = "Montserrat"
    fontSize: int = 56
    primaryColor: str = "#00E5FF"
    secondaryColor: str = "#FFFFFF"
    outlineColor: str = "#000000"
    outlineWidth: int = 3


class ProjectData(BaseModel):
    id: str
    title: str
    audioOriginal: Optional[str] = None
    audioVocals: Optional[str] = None
    audioInstrumental: Optional[str] = None
    backgroundMedia: Optional[str] = None
    style: KaraokeStyle = Field(default_factory=KaraokeStyle)
    lines: List[LyricLine] = Field(default_factory=list)
