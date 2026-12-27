export interface WordTiming {
  text: string;
  start: number;
  end: number;
}

export interface LyricLine {
  id: string;
  singer: "male" | "female" | "duet";
  words: WordTiming[];
}

export interface KaraokeStyle {
  fontFamily: string;
  fontSize: number;
  primaryColor: string;
  secondaryColor: string;
  outlineColor: string;
  outlineWidth: number;
}

export interface ProjectData {
  id: string;
  title: string;
  audioOriginal?: string | null;
  audioVocals?: string | null;
  audioInstrumental?: string | null;
  backgroundMedia?: string | null;
  style: KaraokeStyle;
  lines: LyricLine[];
}
