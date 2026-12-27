export interface WordTiming {
  text: string;
  start: number;
  end: number;
}

export type SingerRole = "male" | "female" | "duet";

export interface LyricLine {
  id: string;
  singer: SingerRole;
  words: WordTiming[];
}

export type LogoPosition =
  | "top-right"
  | "top-left"
  | "bottom-right"
  | "bottom-left";

export interface KaraokeStyle {
  fontFamily: string;
  fontSize: number;
  primaryColor: string;
  secondaryColor: string;
  outlineColor: string;
  outlineWidth: number;
  marginV: number;
  malePrimaryColor: string;
  femalePrimaryColor: string;
  duetPrimaryColor: string;
  enableVisualizer: boolean;
  visualizerColor: string;
  logoEnabled: boolean;
  logoPosition: LogoPosition;
  logoWidth: number;
  logoMargin: number;
  logoOpacity: number;
}

export interface ProjectData {
  id: string;
  title: string;
  audioOriginal?: string | null;
  audioVocals?: string | null;
  audioInstrumental?: string | null;
  backgroundMedia?: string | null;
  logoMedia?: string | null;
  style: KaraokeStyle;
  lines: LyricLine[];
}

export type JobStatus = "queued" | "running" | "completed" | "failed";
export type JobType = "separate" | "align" | "render";

export interface JobInfo {
  id: string;
  projectId: string;
  type: JobType;
  status: JobStatus;
  progress: number;
  message: string;
  result?: Record<string, unknown> | null;
  error?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SystemCapabilities {
  ffmpegInstalled: boolean;
  ffprobeInstalled: boolean;
  libassSupported: boolean;
  demucsInstalled: boolean;
  stableTsInstalled: boolean;
  gpu: {
    hasNvidiaGpu: boolean;
    gpuName: string | null;
    torchCudaAvailable: boolean;
  };
  fontsCount: number;
  fonts: string[];
  warnings: string[];
}

export interface HealthResponse {
  status: string;
  service: string;
  capabilities?: SystemCapabilities;
}

export interface CreateProjectPayload {
  title: string;
  audio: File;
  lyricsText?: string;
  lyricsFile?: File | null;
  background?: File | null;
}

export function getMediaUrl(
  projectId: string,
  filename?: string | null
): string | null {
  if (!filename) return null;
  return `/media/${encodeURIComponent(projectId)}/${encodeURIComponent(filename)}`;
}
