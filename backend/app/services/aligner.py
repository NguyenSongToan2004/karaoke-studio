from pathlib import Path
from typing import List
from app.schemas import LyricLine, WordTiming


def align_lyrics_with_vocals(vocals_path: Path, lyrics_text: str, language: str = "vi") -> List[LyricLine]:
    """
    Placeholder for stable-ts forced alignment.
    Install `stable-ts` and uncomment the implementation below.
    """
    # import stable_whisper
    # model = stable_whisper.load_model("base")
    # result = model.align(str(vocals_path), lyrics_text, language=language)
    raise NotImplementedError("Install stable-ts and implement forced alignment mapping in Phase 1.")
