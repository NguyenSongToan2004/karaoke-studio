from app.schemas import ProjectData


def hex_to_ass_color(hex_color: str) -> str:
    """Convert #RRGGBB to ASS &H00BBGGRR format."""
    h = hex_color.lstrip("#")
    if len(h) != 6:
        return "&H00FFFFFF"
    r, g, b = h[0:2], h[2:4], h[4:6]
    return f"&H00{b}{g}{r}".upper()


def format_ass_time(seconds: float) -> str:
    """Format seconds to H:MM:SS.cs"""
    seconds = max(0.0, seconds)
    hrs = int(seconds // 3600)
    mins = int((seconds % 3600) // 60)
    secs = seconds % 60
    return f"{hrs}:{mins:02d}:{secs:05.2f}"


def build_ass_content(project: ProjectData, lead_in: float = 1.2) -> str:
    s = project.style
    primary = hex_to_ass_color(s.primaryColor)
    secondary = hex_to_ass_color(s.secondaryColor)
    outline = hex_to_ass_color(s.outlineColor)

    header = f"""[Script Info]
Title: {project.title}
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: TopLine,{s.fontFamily},{s.fontSize},{primary},{secondary},{outline},&H80000000,-1,0,0,0,100,100,0,0,1,{s.outlineWidth},2,2,80,80,180,1
Style: BottomLine,{s.fontFamily},{s.fontSize},{primary},{secondary},{outline},&H80000000,-1,0,0,0,100,100,0,0,1,{s.outlineWidth},2,2,80,80,90,1
Style: Countdown,{s.fontFamily},{int(s.fontSize * 0.85)},&H0000D7FF,&H00FFFFFF,{outline},&H80000000,-1,0,0,0,100,100,0,0,1,3,2,2,80,80,260,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""

    events = []
    prev_end = 0.0

    for idx, line in enumerate(project.lines):
        if not line.words:
            continue

        line_start_word = line.words[0].start
        line_end_word = line.words[-1].end

        # Insert 3-2-1 countdown if first line or instrumental gap > 5s
        if (idx == 0 and line_start_word >= 3.5) or (idx > 0 and line_start_word - prev_end > 5.0):
            for n, offset in [(3, 3.0), (2, 2.0), (1, 1.0)]:
                c_start = format_ass_time(line_start_word - offset)
                c_end = format_ass_time(line_start_word - offset + 0.95)
                events.append(f"Dialogue: 1,{c_start},{c_end},Countdown,,0,0,0,,● {n} ●")

        display_start = max(0.0, line_start_word - lead_in)
        display_end = line_end_word + 0.4
        style_name = "TopLine" if idx % 2 == 0 else "BottomLine"

        parts = []
        lead_cs = round((line_start_word - display_start) * 100)
        if lead_cs > 0:
            parts.append(f"{{\k{lead_cs}}}")

        cursor = line_start_word
        for w in line.words:
            gap_cs = round((w.start - cursor) * 100)
            if gap_cs > 0:
                parts.append(f"{{\k{gap_cs}}}")
            dur_cs = max(1, round((w.end - w.start) * 100))
            parts.append(f"{{\kf{dur_cs}}}{w.text} ")
            cursor = max(cursor, w.end)

        text_payload = "".join(parts).rstrip()
        events.append(
            f"Dialogue: 0,{format_ass_time(display_start)},{format_ass_time(display_end)},{style_name},,0,0,0,,{text_payload}"
        )
        prev_end = line_end_word

    return header + "\n".join(events) + "\n"
