import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  AudioWaveform,
  CheckCircle2,
  Cpu,
  Download,
  Film,
  FolderOpen,
  Keyboard,
  Loader2,
  Save,
  Scissors,
  Sparkles,
} from "lucide-react";
import { AudioMixerBar } from "./components/AudioMixerBar";
import { PreviewCanvas } from "./components/PreviewCanvas";
import { ProjectManager } from "./components/ProjectManager";
import { StyleSidebar } from "./components/StyleSidebar";
import { TapSyncMode } from "./components/TapSyncMode";
import { WaveformEditor } from "./components/WaveformEditor";
import { useDualAudioPlayer } from "./hooks/useDualAudioPlayer";
import {
  exportAss,
  fetchHealth,
  getProject,
  saveProject,
  subscribeJobEvents,
  triggerAlign,
  triggerRender,
  triggerSeparate,
} from "./services/api";
import { useProjectStore } from "./store/useProjectStore";
import { JobInfo, SystemCapabilities } from "./types/project";

type MainView = "projects" | "editor";
type SyncTab = "waveform" | "tap";

export default function App() {
  const {
    project,
    isDemo,
    isDirty,
    activeJob,
    setProject,
    markSaved,
    setActiveJob,
  } = useProjectStore();

  const player = useDualAudioPlayer();

  const [view, setView] = useState<MainView>("editor");
  const [syncTab, setSyncTab] = useState<SyncTab>("waveform");
  const [saving, setSaving] = useState(false);
  const [capabilities, setCapabilities] = useState<SystemCapabilities | null>(
    null
  );
  const [toast, setToast] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);

  const unsubscribeJobRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    void fetchHealth()
      .then((res) => {
        if (res.capabilities) setCapabilities(res.capabilities);
      })
      .catch(() => {
        setCapabilities(null);
      });
    return () => {
      unsubscribeJobRef.current?.();
    };
  }, []);

  const showToast = (kind: "ok" | "error", text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  };

  const trackJob = (job: JobInfo, label: string) => {
    unsubscribeJobRef.current?.();
    setActiveJob(job);
    unsubscribeJobRef.current = subscribeJobEvents(
      job.id,
      async (updated) => {
        setActiveJob(updated);
        if (updated.status === "completed") {
          showToast("ok", `${label} hoàn tất!`);
          try {
            const fresh = await getProject(project.id);
            setProject(fresh, false);
          } catch {
            // ignore refresh failure
          }
        } else if (updated.status === "failed") {
          showToast("error", updated.error || `${label} thất bại`);
        }
      },
      () => {
        showToast("error", "Mất kết nối SSE theo dõi tiến độ job.");
      }
    );
  };

  const handleSave = async () => {
    if (isDemo) {
      showToast(
        "error",
        "Đang ở chế độ Demo. Hãy tạo Project thật ở tab Dự án để lưu."
      );
      return;
    }
    setSaving(true);
    try {
      const saved = await saveProject(project);
      setProject(saved, false);
      markSaved();
      showToast("ok", "Đã lưu project.json thành công.");
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Lưu project thất bại"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRunPipeline = async (action: "separate" | "align" | "render") => {
    if (isDemo) {
      showToast(
        "error",
        "Vui lòng tạo Project thật ở tab Dự án trước khi chạy pipeline AI/FFmpeg."
      );
      return;
    }
    try {
      if (isDirty) {
        await saveProject(project);
        markSaved();
      }
      if (action === "separate") {
        const job = await triggerSeparate(project.id);
        trackJob(job, "Tách giọng (Demucs)");
      } else if (action === "align") {
        const job = await triggerAlign(project.id);
        trackJob(job, "Auto-Sync AI (stable-ts)");
      } else {
        const job = await triggerRender(project.id, {
          use_instrumental: true,
          enable_visualizer: project.style.enableVisualizer,
        });
        trackJob(job, "Render MP4 (FFmpeg)");
      }
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Không thể khởi chạy tác vụ"
      );
    }
  };

  const handleExportAss = async () => {
    if (isDemo) {
      showToast("error", "Hãy tạo Project thật ở tab Dự án để xuất file .ass.");
      return;
    }
    try {
      if (isDirty) {
        await saveProject(project);
        markSaved();
      }
      const res = await exportAss(project.id);
      showToast("ok", `Đã xuất ${res.file} (${res.url})`);
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Xuất file .ass thất bại"
      );
    }
  };

  const isJobRunning =
    activeJob?.status === "queued" || activeJob?.status === "running";

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="max-w-7xl mx-auto p-4 md:p-6 space-y-5">
        {/* Top Studio Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-4">
            <div>
              <h1 className="text-xl font-bold text-cyan-400 tracking-tight">
                Karaoke Studio
              </h1>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="font-medium text-slate-200">
                  {project.title}
                </span>
                {isDemo && (
                  <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 text-[10px]">
                    DEMO
                  </span>
                )}
                {isDirty && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px]">
                    Chưa lưu
                  </span>
                )}
              </div>
            </div>

            {/* Navigation Switcher */}
            <nav className="flex items-center bg-slate-900 border border-slate-800 rounded-lg p-1">
              <button
                type="button"
                onClick={() => setView("projects")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition ${
                  view === "projects"
                    ? "bg-cyan-500 text-slate-950 font-semibold"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <FolderOpen size={14} /> Dự án
              </button>
              <button
                type="button"
                onClick={() => setView("editor")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition ${
                  view === "editor"
                    ? "bg-cyan-500 text-slate-950 font-semibold"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <AudioWaveform size={14} /> Studio Editor
              </button>
            </nav>
          </div>

          {/* Pipeline & Save Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isJobRunning}
              onClick={() => handleRunPipeline("separate")}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs font-medium text-slate-200"
              title="Tách vocals.wav & instrumental.wav bằng Demucs"
            >
              <Scissors size={14} className="text-cyan-400" /> Tách giọng
            </button>
            <button
              type="button"
              disabled={isJobRunning}
              onClick={() => handleRunPipeline("align")}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs font-medium text-slate-200"
              title="Căn chỉnh lời tự động bằng stable-ts"
            >
              <Sparkles size={14} className="text-amber-400" /> Auto-Sync AI
            </button>
            <button
              type="button"
              onClick={handleExportAss}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
            >
              <Download size={14} className="text-emerald-400" /> Xuất .ASS
            </button>
            <button
              type="button"
              disabled={isJobRunning}
              onClick={() => handleRunPipeline("render")}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 text-xs font-semibold text-white"
            >
              <Film size={14} /> Render MP4
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-xs font-semibold text-slate-950"
            >
              {saving ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Save size={14} />
              )}
              Lưu
            </button>
          </div>
        </header>

        {/* Live SSE Job Progress Banner */}
        {activeJob && (
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                {activeJob.status === "running" ||
                activeJob.status === "queued" ? (
                  <Loader2 size={15} className="animate-spin text-cyan-400" />
                ) : activeJob.status === "completed" ? (
                  <CheckCircle2 size={15} className="text-emerald-400" />
                ) : (
                  <AlertCircle size={15} className="text-rose-400" />
                )}
                <span className="font-semibold uppercase text-slate-200">
                  {activeJob.type}
                </span>
                <span className="text-slate-400">{activeJob.message}</span>
              </div>
              <span className="font-mono text-cyan-300">
                {Math.round(activeJob.progress)}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  activeJob.status === "failed"
                    ? "bg-rose-500"
                    : activeJob.status === "completed"
                    ? "bg-emerald-400"
                    : "bg-cyan-400"
                }`}
                style={{ width: `${Math.min(100, Math.max(2, activeJob.progress))}%` }}
              />
            </div>
          </div>
        )}

        {/* Toast Notification */}
        {toast && (
          <div
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs ${
              toast.kind === "ok"
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-200"
                : "bg-rose-500/10 border-rose-500/30 text-rose-200"
            }`}
          >
            {toast.kind === "ok" ? (
              <CheckCircle2 size={15} />
            ) : (
              <AlertCircle size={15} />
            )}
            <span>{toast.text}</span>
          </div>
        )}

        {/* System Capabilities Strip (FFmpeg / GPU / Fonts) */}
        {capabilities && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-slate-900/70 border border-slate-800 text-[11px]">
            <div className="flex flex-wrap items-center gap-2">
              <Cpu size={13} className="text-cyan-400" />
              <span
                className={`px-2 py-0.5 rounded ${
                  capabilities.ffmpegInstalled && capabilities.libassSupported
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "bg-amber-500/15 text-amber-300"
                }`}
              >
                FFmpeg/libass:{" "}
                {capabilities.ffmpegInstalled && capabilities.libassSupported
                  ? "Sẵn sàng"
                  : "Thiếu"}
              </span>
              <span
                className={`px-2 py-0.5 rounded ${
                  capabilities.gpu.hasNvidiaGpu
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "bg-slate-800 text-slate-400"
                }`}
              >
                GPU: {capabilities.gpu.gpuName || "CPU mode"}
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                Fonts: {capabilities.fontsCount}
              </span>
            </div>
            {capabilities.warnings.length > 0 && (
              <span className="text-amber-300/90 truncate max-w-md">
                {capabilities.warnings[0]}
              </span>
            )}
          </div>
        )}

        {/* Main View Content */}
        {view === "projects" ? (
          <ProjectManager onOpenEditor={() => setView("editor")} />
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div className="xl:col-span-9 space-y-5">
              {/* Preview Canvas (60fps) */}
              <PreviewCanvas
                project={project}
                getCurrentTime={player.getCurrentTime}
              />

              {/* Transport & Original/Instrumental Audio Mixer */}
              <AudioMixerBar player={player} />

              {/* Sync Tools Panel: WaveformEditor vs TapSyncMode */}
              <section className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSyncTab("waveform")}
                      className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                        syncTab === "waveform"
                          ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                          : "bg-slate-800/70 text-slate-400 hover:text-slate-200 border border-transparent"
                      }`}
                    >
                      <AudioWaveform size={15} /> Waveform Editor (Regions)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSyncTab("tap")}
                      className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                        syncTab === "tap"
                          ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                          : "bg-slate-800/70 text-slate-400 hover:text-slate-200 border border-transparent"
                      }`}
                    >
                      <Keyboard size={15} /> Tap-to-Sync (Phím Space)
                    </button>
                  </div>
                  <span className="text-[11px] text-slate-500 hidden sm:inline">
                    Đồng bộ 2 chiều: Audio Player ⇄ PreviewCanvas ⇄ Waveform
                  </span>
                </div>

                {syncTab === "waveform" ? (
                  <WaveformEditor
                    getCurrentTime={player.getCurrentTime}
                    onSeek={player.seekTo}
                  />
                ) : (
                  <TapSyncMode
                    getCurrentTime={player.getCurrentTime}
                    onSeek={player.seekTo}
                    onPlay={player.play}
                  />
                )}
              </section>
            </div>

            {/* Right Sidebar: Style, Duet Colors & Visualizer */}
            <div className="xl:col-span-3">
              <StyleSidebar />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
