import { create } from "zustand";
import {
  JobInfo,
  KaraokeStyle,
  LyricLine,
  ProjectData,
  SingerRole,
} from "../types/project";

export const DEFAULT_STYLE: KaraokeStyle = {
  fontFamily: "Montserrat",
  fontSize: 54,
  primaryColor: "#00E5FF",
  secondaryColor: "#FFFFFF",
  outlineColor: "#000000",
  outlineWidth: 4,
  marginV: 90,
  malePrimaryColor: "#00E5FF",
  femalePrimaryColor: "#FF4FD8",
  duetPrimaryColor: "#FFD700",
  enableVisualizer: true,
  visualizerColor: "#00E5FF",
  logoEnabled: true,
  logoPosition: "top-right",
  logoWidth: 180,
  logoMargin: 32,
  logoOpacity: 0.95,
};

function normalizeProject(project: ProjectData): ProjectData {
  return {
    ...project,
    style: {
      ...DEFAULT_STYLE,
      ...project.style,
      malePrimaryColor:
        project.style?.malePrimaryColor ||
        project.style?.primaryColor ||
        DEFAULT_STYLE.malePrimaryColor,
    },
  };
}

export const DEMO_PROJECT: ProjectData = {
  id: "demo_01",
  title: "Demo Karaoke Studio (Song Ca)",
  style: {
    ...DEFAULT_STYLE,
    fontFamily: "sans-serif",
    fontSize: 52,
  },
  lines: [
    {
      id: "line_001",
      singer: "male",
      words: [
        { text: "Chào", start: 0.5, end: 1.0 },
        { text: "mừng", start: 1.0, end: 1.5 },
        { text: "đến", start: 1.5, end: 2.0 },
        { text: "với", start: 2.0, end: 2.4 },
        { text: "Karaoke", start: 2.4, end: 3.2 },
        { text: "Studio", start: 3.2, end: 4.0 },
      ],
    },
    {
      id: "line_002",
      singer: "female",
      words: [
        { text: "Tùy", start: 4.4, end: 4.8 },
        { text: "chỉnh", start: 4.8, end: 5.3 },
        { text: "màu", start: 5.3, end: 5.8 },
        { text: "sắc", start: 5.8, end: 6.2 },
        { text: "giọng", start: 6.2, end: 6.7 },
        { text: "Nữ", start: 6.7, end: 7.4 },
      ],
    },
    {
      id: "line_003",
      singer: "duet",
      words: [
        { text: "Cùng", start: 7.8, end: 8.3 },
        { text: "hát", start: 8.3, end: 8.8 },
        { text: "Song", start: 8.8, end: 9.4 },
        { text: "Ca", start: 9.4, end: 10.0 },
        { text: "thật", start: 10.0, end: 10.5 },
        { text: "mượt!", start: 10.5, end: 11.4 },
      ],
    },
  ],
};

interface ProjectState {
  projects: ProjectData[];
  project: ProjectData;
  isDemo: boolean;
  isPlaying: boolean;
  duration: number;
  /** 0 = 100% Original, 1 = 100% Instrumental */
  mixRatio: number;
  masterVolume: number;
  isMuted: boolean;
  selectedLineIndex: number;
  selectedWordIndex: number;
  isDirty: boolean;
  mediaVersion: number;
  activeJob: JobInfo | null;

  setProjects: (projects: ProjectData[]) => void;
  setProject: (project: ProjectData, isDemo?: boolean) => void;
  bumpMediaVersion: () => void;
  setIsPlaying: (playing: boolean) => void;
  setDuration: (duration: number) => void;
  setMixRatio: (ratio: number) => void;
  setMasterVolume: (vol: number) => void;
  setIsMuted: (muted: boolean) => void;
  selectWord: (lineIndex: number, wordIndex: number) => void;
  updateWordTiming: (
    lineIndex: number,
    wordIndex: number,
    start: number,
    end: number
  ) => void;
  updateWordText: (lineIndex: number, wordIndex: number, text: string) => void;
  deleteWord: (lineIndex: number, wordIndex: number) => void;
  deleteLine: (lineIndex: number) => void;
  setLineSinger: (lineIndex: number, singer: SingerRole) => void;
  updateStyle: (patch: Partial<KaraokeStyle>) => void;
  setLines: (lines: LyricLine[]) => void;
  importLyricsText: (rawText: string) => void;
  markSaved: () => void;
  setActiveJob: (job: JobInfo | null) => void;
}

const MIN_WORD_DURATION = 0.05;

export const useProjectStore = create<ProjectState>((set) => ({
  projects: [],
  project: DEMO_PROJECT,
  isDemo: true,
  isPlaying: false,
  duration: 13.5,
  mixRatio: 0,
  masterVolume: 0.9,
  isMuted: false,
  selectedLineIndex: 0,
  selectedWordIndex: 0,
  isDirty: false,
  mediaVersion: 1,
  activeJob: null,

  setProjects: (projects) => set({ projects: projects.map(normalizeProject) }),

  bumpMediaVersion: () =>
    set((state) => ({ mediaVersion: state.mediaVersion + 1 })),

  setProject: (project, isDemo = false) => {
    const normalized = normalizeProject(project);
    set({
      project: normalized,
      isDemo,
      isPlaying: false,
      selectedLineIndex: 0,
      selectedWordIndex: 0,
      isDirty: false,
      mixRatio: normalized.audioInstrumental ? 0.5 : 0,
    });
  },

  setIsPlaying: (isPlaying) => set({ isPlaying }),
  setDuration: (duration) => set({ duration: Math.max(0.1, duration) }),
  setMixRatio: (mixRatio) =>
    set({ mixRatio: Math.max(0, Math.min(1, mixRatio)) }),
  setMasterVolume: (masterVolume) =>
    set({ masterVolume: Math.max(0, Math.min(1, masterVolume)) }),
  setIsMuted: (isMuted) => set({ isMuted }),

  selectWord: (selectedLineIndex, selectedWordIndex) =>
    set({ selectedLineIndex, selectedWordIndex }),

  updateWordTiming: (lineIndex, wordIndex, start, end) =>
    set((state) => {
      const safeStart = Math.max(0, Number(start.toFixed(3)));
      const safeEnd = Math.max(
        safeStart + MIN_WORD_DURATION,
        Number(end.toFixed(3))
      );
      const nextLines = state.project.lines.map((line, lIdx) => {
        if (lIdx !== lineIndex) return line;
        return {
          ...line,
          words: line.words.map((w, wIdx) =>
            wIdx === wordIndex ? { ...w, start: safeStart, end: safeEnd } : w
          ),
        };
      });
      return {
        project: { ...state.project, lines: nextLines },
        isDirty: true,
      };
    }),

  updateWordText: (lineIndex, wordIndex, text) =>
    set((state) => ({
      project: {
        ...state.project,
        lines: state.project.lines.map((line, lIdx) =>
          lIdx !== lineIndex
            ? line
            : {
                ...line,
                words: line.words.map((w, wIdx) =>
                  wIdx === wordIndex ? { ...w, text } : w
                ),
              }
        ),
      },
      isDirty: true,
    })),

  deleteWord: (lineIndex, wordIndex) =>
    set((state) => {
      const nextLines = state.project.lines
        .map((line, lIdx) =>
          lIdx !== lineIndex
            ? line
            : {
                ...line,
                words: line.words.filter((_, wIdx) => wIdx !== wordIndex),
              }
        )
        .filter((line) => line.words.length > 0);

      const nextLineIdx = Math.min(
        state.selectedLineIndex,
        Math.max(0, nextLines.length - 1)
      );
      const nextLineWords = nextLines[nextLineIdx]?.words.length ?? 0;
      const nextWordIdx = Math.min(
        state.selectedWordIndex,
        Math.max(0, nextLineWords - 1)
      );

      return {
        project: { ...state.project, lines: nextLines },
        selectedLineIndex: nextLineIdx,
        selectedWordIndex: nextWordIdx,
        isDirty: true,
      };
    }),

  deleteLine: (lineIndex) =>
    set((state) => {
      const nextLines = state.project.lines.filter(
        (_, lIdx) => lIdx !== lineIndex
      );
      const nextLineIdx = Math.min(
        state.selectedLineIndex,
        Math.max(0, nextLines.length - 1)
      );
      const nextLineWords = nextLines[nextLineIdx]?.words.length ?? 0;
      const nextWordIdx = Math.min(
        state.selectedWordIndex,
        Math.max(0, nextLineWords - 1)
      );
      return {
        project: { ...state.project, lines: nextLines },
        selectedLineIndex: nextLineIdx,
        selectedWordIndex: nextWordIdx,
        isDirty: true,
      };
    }),

  setLineSinger: (lineIndex, singer) =>
    set((state) => ({
      project: {
        ...state.project,
        lines: state.project.lines.map((line, idx) =>
          idx === lineIndex ? { ...line, singer } : line
        ),
      },
      isDirty: true,
    })),

  updateStyle: (patch) =>
    set((state) => {
      const nextStyle: KaraokeStyle = {
        ...state.project.style,
        ...patch,
      };
      // Keep primaryColor synced with malePrimaryColor for backward compatibility
      if (patch.malePrimaryColor && !patch.primaryColor) {
        nextStyle.primaryColor = patch.malePrimaryColor;
      } else if (patch.primaryColor && !patch.malePrimaryColor) {
        nextStyle.malePrimaryColor = patch.primaryColor;
      }
      return {
        project: { ...state.project, style: nextStyle },
        isDirty: true,
      };
    }),

  setLines: (lines) =>
    set((state) => ({
      project: { ...state.project, lines },
      isDirty: true,
    })),

  importLyricsText: (rawText) =>
    set((state) => {
      const rawLines = rawText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const lines: LyricLine[] = rawLines.map((lineStr, idx) => ({
        id: `line_${String(idx + 1).padStart(3, "0")}`,
        singer: "male",
        words: lineStr.split(/\s+/).map((token) => ({
          text: token,
          start: 0,
          end: 0.25,
        })),
      }));
      return {
        project: { ...state.project, lines },
        selectedLineIndex: 0,
        selectedWordIndex: 0,
        isDirty: true,
      };
    }),

  markSaved: () => set({ isDirty: false }),
  setActiveJob: (activeJob) => set({ activeJob }),
}));
