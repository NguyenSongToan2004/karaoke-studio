import { create } from "zustand";
import { ProjectData } from "../types/project";

interface ProjectState {
  project: ProjectData;
  isPlaying: boolean;
  setProject: (project: ProjectData) => void;
  setIsPlaying: (playing: boolean) => void;
}

const DEMO_PROJECT: ProjectData = {
  id: "demo_01",
  title: "Demo Karaoke Studio",
  style: {
    fontFamily: "sans-serif",
    fontSize: 52,
    primaryColor: "#00E5FF",
    secondaryColor: "#FFFFFF",
    outlineColor: "#000000",
    outlineWidth: 4,
  },
  lines: [
    {
      id: "line_1",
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
  ],
};

export const useProjectStore = create<ProjectState>((set) => ({
  project: DEMO_PROJECT,
  isPlaying: false,
  setProject: (project) => set({ project }),
  setIsPlaying: (isPlaying) => set({ isPlaying }),
}));
