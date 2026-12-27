import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  FileText,
  FolderOpen,
  Image,
  Loader2,
  Music,
  Plus,
  RefreshCw,
  Upload,
} from "lucide-react";
import { createProject, listProjects } from "../services/api";
import { DEMO_PROJECT, useProjectStore } from "../store/useProjectStore";
import { ProjectData } from "../types/project";

interface ProjectManagerProps {
  onOpenEditor: () => void;
}

export const ProjectManager: React.FC<ProjectManagerProps> = ({
  onOpenEditor,
}) => {
  const { projects, project: activeProject, setProjects, setProject } =
    useProjectStore();

  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  // Upload form state
  const [title, setTitle] = useState("");
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [lyricsText, setLyricsText] = useState("");
  const [lyricsFile, setLyricsFile] = useState<File | null>(null);
  const [backgroundFile, setBackgroundFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fetchAll = async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const items = await listProjects();
      setProjects(items);
    } catch (err) {
      setListError(
        err instanceof Error
          ? err.message
          : "Không thể kết nối Backend API (http://127.0.0.1:8000)."
      );
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    void fetchAll();
  }, []);

  const handleLyricsFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0] ?? null;
    setLyricsFile(file);
    if (file) {
      try {
        const text = await file.text();
        setLyricsText(text);
      } catch {
        // ignore read error; file will still be uploaded
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!title.trim()) {
      setFormError("Vui lòng nhập tên bài hát.");
      return;
    }
    if (!audioFile) {
      setFormError("Vui lòng chọn file nhạc gốc (.mp3, .wav, .flac, .m4a).");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createProject({
        title: title.trim(),
        audio: audioFile,
        lyricsText,
        lyricsFile,
        background: backgroundFile,
      });
      setProjects([created, ...projects.filter((p) => p.id !== created.id)]);
      setProject(created, false);
      setTitle("");
      setAudioFile(null);
      setLyricsText("");
      setLyricsFile(null);
      setBackgroundFile(null);
      onOpenEditor();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Lỗi không xác định khi tạo dự án."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelectProject = (item: ProjectData) => {
    setProject(item, false);
    onOpenEditor();
  };

  const handleOpenDemo = () => {
    setProject(DEMO_PROJECT, true);
    onOpenEditor();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Create / Upload New Project Form */}
      <section className="lg:col-span-5 bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
          <Plus size={18} className="text-cyan-400" />
          <h2 className="text-base font-semibold text-slate-100">
            Tạo Project Karaoke mới
          </h2>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Tên bài hát *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Nơi Này Có Anh"
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300 mb-1.5">
              <Music size={14} className="text-cyan-400" />
              File nhạc gốc * (.mp3, .wav, .flac, .m4a)
            </label>
            <input
              type="file"
              accept=".mp3,.wav,.flac,.m4a,.ogg,.aac,audio/*"
              onChange={(e) => setAudioFile(e.target.files?.[0] ?? null)}
              className="block w-full text-xs text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-cyan-500/20 file:text-cyan-300 hover:file:bg-cyan-500/30 cursor-pointer"
            />
            {audioFile && (
              <p className="mt-1 text-xs text-slate-400 truncate">
                Đã chọn: {audioFile.name}
              </p>
            )}
          </div>

          <div>
            <label className="flex items-center justify-between text-xs font-medium text-slate-300 mb-1.5">
              <span className="flex items-center gap-1.5">
                <FileText size={14} className="text-cyan-400" />
                Lời bài hát (nhập trực tiếp hoặc chọn file .txt)
              </span>
              <label className="text-cyan-400 hover:text-cyan-300 cursor-pointer underline">
                Tải .txt
                <input
                  type="file"
                  accept=".txt,text/plain"
                  onChange={handleLyricsFileChange}
                  className="hidden"
                />
              </label>
            </label>
            <textarea
              rows={5}
              value={lyricsText}
              onChange={(e) => setLyricsText(e.target.value)}
              placeholder={"Mỗi dòng một câu hát...\nVí dụ:\nEm là ai từ đâu bước đến nơi đây"}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 font-mono"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300 mb-1.5">
              <Image size={14} className="text-cyan-400" />
              Ảnh / Video nền (tùy chọn: .jpg, .png, .mp4, .webm)
            </label>
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp,.mp4,.mov,.webm,image/*,video/*"
              onChange={(e) => setBackgroundFile(e.target.files?.[0] ?? null)}
              className="block w-full text-xs text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-slate-800 file:text-slate-200 hover:file:bg-slate-700 cursor-pointer"
            />
            {backgroundFile && (
              <p className="mt-1 text-xs text-slate-400 truncate">
                Đã chọn: {backgroundFile.name}
              </p>
            )}
          </div>

          {formError && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition"
          >
            {submitting ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Upload size={16} />
            )}
            {submitting ? "Đang tải lên..." : "Tạo Project & Mở Editor"}
          </button>
        </form>
      </section>

      {/* Existing Projects Library */}
      <section className="lg:col-span-7 bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <FolderOpen size={18} className="text-cyan-400" />
            <h2 className="text-base font-semibold text-slate-100">
              Danh sách Project ({projects.length})
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleOpenDemo}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 font-medium"
            >
              Mở Demo mẫu
            </button>
            <button
              type="button"
              onClick={fetchAll}
              disabled={loadingList}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-50"
              title="Làm mới danh sách"
            >
              <RefreshCw
                size={15}
                className={loadingList ? "animate-spin" : ""}
              />
            </button>
          </div>
        </div>

        {listError && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
            <AlertCircle size={15} className="shrink-0 mt-0.5" />
            <div>
              <p className="font-medium">Chưa kết nối được Backend API</p>
              <p className="text-amber-300/80 mt-0.5">
                {listError}. Bạn vẫn có thể bấm <strong>Mở Demo mẫu</strong> để
                dùng thử Editor &amp; Tap-to-Sync.
              </p>
            </div>
          </div>
        )}

        {!loadingList && projects.length === 0 && !listError && (
          <div className="py-12 text-center text-sm text-slate-400 border border-dashed border-slate-800 rounded-xl">
            Chưa có project nào trong <code>workspace/</code>. Hãy tạo bài hát
            đầu tiên ở form bên trái.
          </div>
        )}

        <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
          {projects.map((item) => {
            const isCurrent = item.id === activeProject.id;
            const totalWords = item.lines.reduce(
              (acc, l) => acc + l.words.length,
              0
            );
            return (
              <div
                key={item.id}
                className={`p-4 rounded-xl border transition flex items-center justify-between gap-4 ${
                  isCurrent
                    ? "bg-cyan-500/10 border-cyan-500/50"
                    : "bg-slate-950/70 border-slate-800 hover:border-slate-700"
                }`}
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-slate-100 truncate">
                      {item.title}
                    </h3>
                    <span className="text-[11px] font-mono text-slate-500">
                      {item.id}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    {item.audioOriginal && (
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                        Nhạc gốc
                      </span>
                    )}
                    {item.audioVocals && (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                        Vocals
                      </span>
                    )}
                    {item.audioInstrumental && (
                      <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300">
                        Beat Karaoke
                      </span>
                    )}
                    {item.backgroundMedia && (
                      <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">
                        Nền: {item.backgroundMedia}
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded bg-slate-800/80 text-slate-400">
                      {item.lines.length} dòng · {totalWords} từ
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleSelectProject(item)}
                  className="shrink-0 px-3.5 py-2 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 text-xs font-semibold transition"
                >
                  {isCurrent ? "Đang mở" : "Mở Studio"}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
