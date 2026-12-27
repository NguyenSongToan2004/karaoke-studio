---
name: canvas-waveform-ui
description: Patterns for building the 60fps HTML5 Canvas karaoke preview, wavesurfer.js region editor, and Tap-to-Sync keyboard controls.
---

# Canvas & Waveform UI Skill

## PreviewCanvas (60fps)
- Drive rendering via `requestAnimationFrame` reading `audioElement.currentTime` directly (avoid storing high-frequency `currentTime` in React state to prevent 60fps re-renders).
- Render each word in 2 passes:
  1. Base text in `secondaryColor` with stroke (`outlineColor`).
  2. Clipped region (`ctx.save(); ctx.beginPath(); ctx.rect(x, y, wordWidth * progress, height); ctx.clip();`) drawing the active `primaryColor` text on top, then `ctx.restore()`.

## WaveformEditor & TapSyncMode
- Use `wavesurfer.js` with `RegionsPlugin` on `vocals.wav`.
- In `TapSyncMode`, listen to `keydown` (`Space`, ignoring `e.repeat`) to mark `word.start` and `keyup` to mark `word.end`, advancing automatically to the next word.
