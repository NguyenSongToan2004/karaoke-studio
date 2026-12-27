---
name: ass-karaoke-generator
description: Rules for generating Advanced SubStation Alpha (.ass) karaoke subtitle files with smooth color sweep tags and Vietnamese support.
---

# ASS Karaoke Generator Skill

## Color Format Warning
- ASS uses `&HAABBGGRR` (Alpha-Blue-Green-Red in hex), NOT standard `#RRGGBB`!
- Always convert `#RRGGBB` -> `&H00BBGGRR`.

## Karaoke Sweep Tag (`\kf`)
- Duration unit in ASS karaoke tags is **centiseconds** (1/100 second).
- Formula: `cs = max(1, round((word.end - word.start) * 100))`.
- Add lead-in silence tag `{\k<lead_in_cs>}` before the first word if the line appears on screen earlier than `first_word.start` (recommended 1.0s–1.5s lead-in so singers can read ahead).

## 2-Line Layout & Countdown
- Alternate odd lines on the upper slot (`MarginV` higher) and even lines on the lower slot (`MarginV` lower) so lines never overlap.
- Insert a `3 - 2 - 1` countdown event before the first line or after any instrumental gap longer than 5.0 seconds.
