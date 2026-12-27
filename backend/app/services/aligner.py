import asyncio
import re
from pathlib import Path
from typing import Any, Callable, List, Optional, Tuple

from app.schemas import LyricLine, WordTiming

ProgressCallback = Callable[[float, str], None]

_MIN_WORD_DURATION = 0.05


def _normalize_token(token: str) -> str:
    return re.sub(r"[^\w\u00C0-\u1EF9]+", "", token.lower(), flags=re.UNICODE)


def _extract_aligned_words(result: Any) -> List[Tuple[str, float, float]]:
    """Flatten word-level timestamps from a stable-ts WhisperResult."""
    words: List[Tuple[str, float, float]] = []
    segments = getattr(result, "segments", None) or []
    for seg in segments:
        seg_words = getattr(seg, "words", None) or []
        for w in seg_words:
            text = str(getattr(w, "word", "")).strip()
            if not text:
                continue
            start = max(0.0, float(getattr(w, "start", 0.0)))
            end = float(getattr(w, "end", start + _MIN_WORD_DURATION))
            if end <= start:
                end = start + _MIN_WORD_DURATION
            words.append((text, round(start, 3), round(end, 3)))
    return words


def _map_words_to_original_lines(
    lyrics_text: str,
    aligned_words: List[Tuple[str, float, float]],
) -> List[LyricLine]:
    """
    Map aligned word timestamps back to the user's original lyric lines,
    preserving exact line breaks and Vietnamese text.
    """
    raw_lines = [line.strip() for line in lyrics_text.splitlines() if line.strip()]
    if not raw_lines:
        return []

    lyric_lines: List[LyricLine] = []
    cursor = 0
    total_aligned = len(aligned_words)
    last_end = 0.0

    for line_idx, raw_line in enumerate(raw_lines, start=1):
        tokens = raw_line.split()
        if not tokens:
            continue

        line_words: List[WordTiming] = []
        for token in tokens:
            norm_tok = _normalize_token(token)
            matched: Optional[Tuple[str, float, float]] = None

            # Look ahead within a small window to stay resilient to minor tokenization differences
            if cursor < total_aligned:
                window_end = min(total_aligned, cursor + 4)
                for probe in range(cursor, window_end):
                    if _normalize_token(aligned_words[probe][0]) == norm_tok and norm_tok:
                        matched = aligned_words[probe]
                        cursor = probe + 1
                        break

                if matched is None:
                    matched = aligned_words[cursor]
                    cursor += 1

            if matched is not None:
                start = max(0.0, matched[1])
                end = matched[2]
                if end <= start:
                    end = round(start + _MIN_WORD_DURATION, 3)
            else:
                # Fallback if aligned word stream ended early
                start = round(last_end + 0.05, 3)
                end = round(start + 0.3, 3)

            last_end = max(last_end, end)
            line_words.append(WordTiming(text=token, start=start, end=end))

        lyric_lines.append(
            LyricLine(
                id=f"line_{line_idx:03d}",
                singer="male",
                words=line_words,
            )
        )

    return lyric_lines


def align_lyrics_with_vocals(
    vocals_path: Path,
    lyrics_text: str,
    language: str = "vi",
    model_size: str = "base",
    progress_cb: Optional[ProgressCallback] = None,
) -> List[LyricLine]:
    """
    Run stable-ts forced alignment on vocals.wav against user-provided lyrics.
    Preserves original line breaks and enforces minimum word duration >= 0.05s.
    """
    if not vocals_path.exists():
        raise FileNotFoundError(f"Vocals audio not found: {vocals_path}")
    if not lyrics_text.strip():
        raise ValueError("Lyrics text is empty; cannot perform forced alignment.")

    try:
        import stable_whisper  # type: ignore[import-not-found]
    except ImportError as exc:
        raise RuntimeError(
            "stable-ts is not installed. Please install PyTorch and `stable-ts` first."
        ) from exc

    if progress_cb:
        progress_cb(15.0, f"Loading Whisper model ({model_size})...")

    model = stable_whisper.load_model(model_size)

    if progress_cb:
        progress_cb(40.0, "Running forced alignment on vocals.wav...")

    result = model.align(str(vocals_path), lyrics_text.strip(), language=language)

    if progress_cb:
        progress_cb(85.0, "Mapping aligned word timestamps to lyric lines...")

    aligned_words = _extract_aligned_words(result)
    lines = _map_words_to_original_lines(lyrics_text, aligned_words)

    if progress_cb:
        progress_cb(95.0, f"Aligned {len(lines)} lyric lines.")

    return lines


async def align_lyrics_async(
    vocals_path: Path,
    lyrics_text: str,
    language: str = "vi",
    model_size: str = "base",
    progress_cb: Optional[ProgressCallback] = None,
) -> List[LyricLine]:
    """Run blocking stable-ts forced alignment in a worker thread."""
    return await asyncio.to_thread(
        align_lyrics_with_vocals,
        vocals_path,
        lyrics_text,
        language,
        model_size,
        progress_cb,
    )
