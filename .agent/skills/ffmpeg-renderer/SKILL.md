---
name: ffmpeg-renderer
description: Best practices for rendering karaoke MP4 videos with FFmpeg, libass, custom fontsdir, and async progress parsing.
---

# FFmpeg Renderer Skill

## Rendering Command Structure
- If background is a static image (`.jpg`, `.png`): use `-loop 1 -i background.png -shortest`.
- If background is a video (`.mp4`): use `-stream_loop -1 -i background.mp4 -shortest`.
- Always scale and pad background to `1920x1080` (`scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2`).
- Apply ASS filter with explicit fonts directory:
  `ass='<escaped_ass_path>':fontsdir='<escaped_fonts_dir>'`
- Escape colons and backslashes in Windows paths when passing to FFmpeg `-vf` filtergraph.

## Output Encoding
- Video: `-c:v libx264 -preset medium -crf 20 -pix_fmt yuv420p` (ensures compatibility across all players/phones).
- Audio: `-c:a aac -b:a 192k`.
