import React, { useEffect, useMemo, useRef, useState } from "react";
import WaveSurfer from "wavesurfer.js";
import RegionsPlugin, { Region } from "wavesurfer.js/dist/plugins/regions.esm.js";
import { AudioWaveform, Trash2, X, ZoomIn, ZoomOut } from "lucide-react";
import { useProjectStore } from "../store/useProjectStore";
import { getMediaUrl, SingerRole } from "../types/project";

const SINGER_CYCLE: SingerRole[] = ["male", "female", "duet"];
const SINGER_META: Record<SingerRole, { label: string; badgeClass: string }> = {
  male: {
    label: "Nam",
    badgeClass: "bg-cyan-500/20 text-cyan-300 border-cyan-500/40",
  },
  female: {
    label: "Nữ",
    badgeClass: "bg-pink-500/20 text-pink-300 border-pink-500/40",
  },
  duet: {
    label: "Song ca",
    badgeClass: "bg-amber-500/20 text-amber-300 border-amber-500/40",
  },
};

interface WaveformEditorProps {
  getCurrentTime: () => number;
  onSeek: (seconds: number) => void;
}

const REGION_PALETTE = [
  "rgba(6, 182, 212, 0.28)",
  "rgba(99, 102, 241, 0.28)",
];
const ACTIVE_REGION_COLOR = "rgba(34, 211, 238, 0.55)";

export const WaveformEditor: React.FC<WaveformEditorProps> = ({
  getCurrentTime,
  onSeek,
}) => {
  const project = useProjectStore((s) => s.project);
  const selectedLineIndex = useProjectStore((s) => s.selectedLineIndex);
  const selectedWordIndex = useProjectStore((s) => s.selectedWordIndex);
  const selectWord = useProjectStore((s) => s.selectWord);
  const updateWordTiming = useProjectStore((s) => s.updateWordTiming);
  const updateWordText = useProjectStore((s) => s.updateWordText);
  const deleteWord = useProjectStore((s) => s.deleteWord);
  const deleteLine = useProjectStore((s) => s.deleteLine);
  const setLineSinger = useProjectStore((s) => s.setLineSinger);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const regionsRef = useRef<RegionsPlugin | null>(null);
  const isInternalSyncRef = useRef(false);
  const isReadyRef = useRef(false);

  const [zoom, setZoom] = useState(60);
  const [wsReady, setWsReady] = useState(false);

  // Prefer vocals.wav (per audio-pipeline & canvas-waveform-ui skills), fallback to original
  const waveformAudioUrl = useMemo(() => {
    return (
      getMediaUrl(project.id, project.audioVocals) ??
      getMediaUrl(project.id, project.audioOriginal)
    );
  }, [project.id, project.audioVocals, project.audioOriginal]);

  // Initialize WaveSurfer instance when audio source changes
  useEffect(() => {
    setWsReady(false);
    isReadyRef.current = false;

    if (!containerRef.current || !waveformAudioUrl) {
      return;
    }

    const regions = RegionsPlugin.create();
    const ws = WaveSurfer.create({
      container: containerRef.current,
      url: waveformAudioUrl,
      height: 112,
      waveColor: "#475569",
      progressColor: "#22d3ee",
      cursorColor: "#f43f5e",
      cursorWidth: 2,
      barWidth: 2,
      barGap: 1,
      minPxPerSec: zoom,
      autoScroll: true,
      interact: true,
      plugins: [regions],
    });

    // Mute WaveSurfer because useDualAudioPlayer handles dual-track audio mixing
    ws.setMuted(true);

    ws.on("ready", () => {
      isReadyRef.current = true;
      setWsReady(true);
    });

    ws.on("interaction", (newTime: number) => {
      if (!isInternalSyncRef.current) {
        onSeek(newTime);
      }
    });

    regions.on("region-clicked", (region: Region, e: MouseEvent) => {
      e.stopPropagation();
      const [lStr, wStr] = region.id.split(":");
      const lIdx = Number(lStr);
      const wIdx = Number(wStr);
      if (Number.isInteger(lIdx) && Number.isInteger(wIdx)) {
        selectWord(lIdx, wIdx);
        onSeek(region.start);
      }
    });

    regions.on("region-updated", (region: Region) => {
      const [lStr, wStr] = region.id.split(":");
      const lIdx = Number(lStr);
      const wIdx = Number(wStr);
      if (Number.isInteger(lIdx) && Number.isInteger(wIdx)) {
        updateWordTiming(lIdx, wIdx, region.start, region.end);
      }
    });

    wsRef.current = ws;
    regionsRef.current = regions;

    return () => {
      ws.destroy();
      wsRef.current = null;
      regionsRef.current = null;
      isReadyRef.current = false;
    };
  }, [waveformAudioUrl]);

  // Apply zoom dynamically
  useEffect(() => {
    if (wsRef.current && isReadyRef.current) {
      wsRef.current.zoom(zoom);
    }
  }, [zoom]);

  // Sync word regions whenever project.lines or active selection changes
  useEffect(() => {
    const regions = regionsRef.current;
    if (!regions || !wsReady) return;

    regions.clearRegions();
    project.lines.forEach((line, lIdx) => {
      line.words.forEach((word, wIdx) => {
        if (word.end <= word.start) return;
        const isSelected =
          lIdx === selectedLineIndex && wIdx === selectedWordIndex;
        regions.addRegion({
          id: `${lIdx}:${wIdx}`,
          start: word.start,
          end: word.end,
          content: word.text,
          color: isSelected
            ? ACTIVE_REGION_COLOR
            : REGION_PALETTE[lIdx % REGION_PALETTE.length],
          drag: true,
          resize: true,
        });
      });
    });
  }, [project.lines, selectedLineIndex, selectedWordIndex, wsReady]);

  // 2-way sync: follow Audio Player playhead on WaveSurfer via RAF
  useEffect(() => {
    if (!wsReady) return;
    let rafId = 0;

    const syncPlayhead = () => {
      const ws = wsRef.current;
      if (ws && isReadyRef.current) {
        const playerTime = getCurrentTime();
        const wsTime = ws.getCurrentTime();
        if (Math.abs(playerTime - wsTime) > 0.04) {
          isInternalSyncRef.current = true;
          ws.setTime(playerTime);
          isInternalSyncRef.current = false;
        }
      }
      rafId = requestAnimationFrame(syncPlayhead);
    };

    rafId = requestAnimationFrame(syncPlayhead);
    return () => cancelAnimationFrame(rafId);
  }, [wsReady, getCurrentTime]);

  const selectedLine = project.lines[selectedLineIndex];
  const selectedWord = selectedLine?.words[selectedWordIndex];

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <AudioWaveform size={16} className="text-cyan-400" />
          <span>
            Nguồn sóng âm:{" "}
            <strong className="text-slate-100">
              {project.audioVocals
                ? "vocals.wav (Giọng hát đã tách)"
                : project.audioOriginal
                ? `${project.audioOriginal} (Nhạc gốc)`
                : "Chế độ Demo (không có file âm thanh)"}
            </strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(20, z - 20))}
            className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
            title="Thu nhỏ sóng âm"
          >
            <ZoomOut size={14} />
          </button>
          <input
            type="range"
            min={20}
            max={200}
            step={10}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="w-24 accent-cyan-400"
          />
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(200, z + 20))}
            className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
            title="Phóng to sóng âm"
          >
            <ZoomIn size={14} />
          </button>
          <span className="text-[11px] text-slate-400 font-mono w-14 text-right">
            {zoom}px/s
          </span>
        </div>
      </div>

      {/* WaveSurfer Canvas */}
      {waveformAudioUrl ? (
        <div className="rounded-xl bg-slate-950 border border-slate-800 p-3">
          <div ref={containerRef} className="w-full" />
          <p className="mt-2 text-[11px] text-slate-500">
            Mẹo: Click lên sóng âm để tua đồng bộ với PreviewCanvas · Kéo hoặc
            co giãn các vùng màu để tinh chỉnh <code>start</code>/<code>end</code>{" "}
            từng từ.
          </p>
        </div>
      ) : (
        <div className="rounded-xl bg-slate-950/70 border border-dashed border-slate-800 p-4 text-xs text-slate-400">
          Chưa có file âm thanh (đang ở chế độ Demo). Khi bạn upload bài hát ở
          tab <strong>Dự án</strong>, sóng âm <code>wavesurfer.js</code> + vùng
          kéo thả từng từ sẽ hiển thị tại đây. Bạn vẫn có thể click chỉnh mốc
          thời gian từng từ bên dưới để xem đồng bộ ngay trên PreviewCanvas.
        </div>
      )}

      {/* Selected Word Fine-Tuning Inspector + Interactive Word Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 space-y-3">
          <div className="text-xs font-semibold text-slate-300">
            Tinh chỉnh từ đang chọn
          </div>
          {selectedWord ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={selectedWord.text}
                  onChange={(e) =>
                    updateWordText(
                      selectedLineIndex,
                      selectedWordIndex,
                      e.target.value
                    )
                  }
                  className="w-full px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-base font-bold text-cyan-300 focus:outline-none focus:border-cyan-400"
                  title="Sửa nội dung từ này"
                />
                <span className="text-[11px] font-normal text-slate-500 whitespace-nowrap">
                  Dòng {selectedLineIndex + 1} · Từ {selectedWordIndex + 1}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[11px] text-slate-400">
                  Start (giây)
                  <input
                    type="number"
                    step={0.05}
                    min={0}
                    value={selectedWord.start}
                    onChange={(e) =>
                      updateWordTiming(
                        selectedLineIndex,
                        selectedWordIndex,
                        Number(e.target.value),
                        selectedWord.end
                      )
                    }
                    className="mt-1 w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs font-mono text-slate-100"
                  />
                </label>
                <label className="text-[11px] text-slate-400">
                  End (giây)
                  <input
                    type="number"
                    step={0.05}
                    min={0.05}
                    value={selectedWord.end}
                    onChange={(e) =>
                      updateWordTiming(
                        selectedLineIndex,
                        selectedWordIndex,
                        selectedWord.start,
                        Number(e.target.value)
                      )
                    }
                    className="mt-1 w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs font-mono text-slate-100"
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={() => onSeek(Math.max(0, selectedWord.start - 0.5))}
                className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-cyan-300 font-medium"
              >
                Tua tới trước từ này (-0.5s)
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => deleteWord(selectedLineIndex, selectedWordIndex)}
                  className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs text-rose-300 font-medium"
                >
                  <Trash2 size={13} /> Xóa từ này
                </button>
                <button
                  type="button"
                  onClick={() => deleteLine(selectedLineIndex)}
                  className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs text-rose-300 font-medium"
                >
                  <Trash2 size={13} /> Xóa dòng #{selectedLineIndex + 1}
                </button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              Chưa có từ nào được chọn.
            </p>
          )}
        </div>

        <div className="lg:col-span-8 bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 max-h-52 overflow-y-auto space-y-2.5">
          <div className="text-xs font-semibold text-slate-300">
            Danh sách câu &amp; từ ({project.lines.length} dòng)
          </div>
          {project.lines.length === 0 ? (
            <p className="text-xs text-slate-500">
              Chưa có lời bài hát. Hãy chạy Auto-Sync AI hoặc chuyển sang tab{" "}
              <strong>Tap-to-Sync</strong> để nhập lời và gõ nhịp.
            </p>
          ) : (
            project.lines.map((line, lIdx) => {
              const meta = SINGER_META[line.singer] ?? SINGER_META.male;
              const nextSinger =
                SINGER_CYCLE[
                  (SINGER_CYCLE.indexOf(line.singer) + 1) % SINGER_CYCLE.length
                ];
              return (
              <div key={line.id} className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-mono text-slate-500 w-6">
                  #{lIdx + 1}
                </span>
                <button
                  type="button"
                  onClick={() => setLineSinger(lIdx, nextSinger)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border transition ${meta.badgeClass}`}
                  title="Bấm để chuyển chế độ Nam / Nữ / Song ca"
                >
                  {meta.label}
                </button>
                <button
                  type="button"
                  onClick={() => deleteLine(lIdx)}
                  className="p-0.5 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                  title={`Xóa cả dòng #${lIdx + 1}`}
                >
                  <X size={13} />
                </button>
                {line.words.map((w, wIdx) => {
                  const active =
                    lIdx === selectedLineIndex && wIdx === selectedWordIndex;
                  return (
                    <button
                      key={`${line.id}-${wIdx}`}
                      type="button"
                      onClick={() => {
                        selectWord(lIdx, wIdx);
                        onSeek(w.start);
                      }}
                      className={`px-2 py-1 rounded text-xs transition border ${
                        active
                          ? "bg-cyan-500/25 border-cyan-400 text-cyan-200 font-semibold"
                          : "bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600"
                      }`}
                      title={`${w.start.toFixed(2)}s - ${w.end.toFixed(2)}s`}
                    >
                      {w.text}
                      <span className="ml-1 text-[10px] font-mono text-slate-500">
                        {w.start.toFixed(1)}s
                      </span>
                    </button>
                  );
                })}
              </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
