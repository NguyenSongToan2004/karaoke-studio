---
name: audio-pipeline
description: Guidelines for vocal separation with Demucs and word-level forced alignment with stable-ts in Python.
---

# Audio Pipeline Skill

## Vocal Separation (Demucs)
- Always run Demucs via `asyncio.create_subprocess_exec` so FastAPI event loop is not blocked.
- Default command:
  `demucs --two-stems=vocals -n htdemucs -o <output_dir> <input_audio>`
- Move/copy resulting `vocals.wav` and `no_vocals.wav` (rename to `instrumental.wav`) directly into `workspace/<project_id>/`.

## Word-Level Forced Alignment (stable-ts)
- Prefer `stable_whisper` (`stable-ts`) `.align()` method over raw transcription when user provides lyrics text.
- Always run alignment on `vocals.wav` (not the original mixed track) to minimize drum/instrument interference.
- Preserve line breaks from the user's original lyrics file when mapping aligned word timestamps back into `project.json`.
- Handle edge cases where a word has `end <= start` by enforcing a minimum duration of `0.05` seconds.
