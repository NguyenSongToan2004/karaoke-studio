import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Keyboard, Play, RotateCcw, Undo2 } from "lucide-react";
import { useProjectStore } from "../store/useProjectStore";

interface TapSyncModeProps {
  getCurrentTime: () => number;
  onSeek: (seconds: number) => void;
  onPlay: () => void;
}

interface FlatWordPointer {
  lineIndex: number;
  wordIndex: number;
  text: string;
  start: number;
  end: number;
}

export const TapSyncMode: React.FC<TapSyncModeProps> = ({
  getCurrentTime,
  onSeek,
  onPlay,
}) => {
  const project = useProjectStore((s) => s.project);
  const isPlaying = useProjectStore((s) => s.isPlaying);
  const updateWordTiming = useProjectStore((s) => s.updateWordTiming);
  const selectWord = useProjectStore((s) => s.selectWord);
  const importLyricsText = useProjectStore((s) => s.importLyricsText);

  const [armed, setArmed] = useState(true);
  const [isHoldingSpace, setIsHoldingSpace] = useState(false);
  const [cursorIndex, setCursorIndex] = useState(0);
  const [draftLyrics, setDraftLyrics] = useState("");

  const holdStartRef = useRef<number | null>(null);
  const cursorRef = useRef<number>(0);

  const flatWords = useMemo<FlatWordPointer[]>(() => {
    const list: FlatWordPointer[] = [];
    project.lines.forEach((line, lineIndex) => {
      line.words.forEach((w, wordIndex) => {
        list.push({
          lineIndex,
          wordIndex,
          text: w.text,
          start: w.start,
          end: w.end,
        });
      });
    });
    return list;
  }, [project.lines]);

  // Keep cursor clamped when lyrics change
  useEffect(() => {
    setCursorIndex((prev) => {
      const clamped = Math.min(prev, Math.max(0, flatWords.length - 1));
      cursorRef.current = clamped;
      return clamped;
    });
  }, [flatWords.length]);

  cursorRef.current = cursorIndex;

  const currentWord = flatWords[cursorIndex];

  // Keep selected word in Zustand in sync with tap cursor
  useEffect(() => {
    if (currentWord) {
      selectWord(currentWord.lineIndex, currentWord.wordIndex);
    }
  }, [currentWord?.lineIndex, currentWord?.wordIndex, selectWord]);

  const stepBack = useCallback(() => {
    setCursorIndex((prev) => {
      const next = Math.max(0, prev - 1);
      cursorRef.current = next;
      const target = flatWords[next];
      if (target) {
        onSeek(Math.max(0, target.start - 0.8));
      }
      return next;
    });
  }, [flatWords, onSeek]);

  // Listen to Space keydown (mark start, ignore e.repeat) and keyup (mark end, advance)
  useEffect(() => {
    if (!armed || flatWords.length === 0) return;

    const isEditableElement = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target.isContentEditable
      );
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditableElement(e.target)) return;

      if (e.code === "Space") {
        e.preventDefault();
        if (e.repeat) return;
        const idx = cursorRef.current;
        const target = flatWords[idx];
        if (!target) return;

        const now = getCurrentTime();
        holdStartRef.current = now;
        setIsHoldingSpace(true);
        // Immediately mark start so PreviewCanvas responds on press
        updateWordTiming(
          target.lineIndex,
          target.wordIndex,
          now,
          now + 0.25
        );
      } else if (e.code === "Backspace" || e.code === "ArrowLeft") {
        e.preventDefault();
        stepBack();
      } else if (e.code === "ArrowRight") {
        e.preventDefault();
        setCursorIndex((prev) => Math.min(flatWords.length - 1, prev + 1));
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (isEditableElement(e.target)) return;
      if (e.code !== "Space") return;

      e.preventDefault();
      if (holdStartRef.current === null) return;

      const idx = cursorRef.current;
      const target = flatWords[idx];
      const startTime = holdStartRef.current;
      holdStartRef.current = null;
      setIsHoldingSpace(false);

      if (target) {
        const endTime = Math.max(startTime + 0.05, getCurrentTime());
        updateWordTiming(target.lineIndex, target.wordIndex, startTime, endTime);
        if (idx + 1 < flatWords.length) {
          setCursorIndex(idx + 1);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [armed, flatWords, getCurrentTime, updateWordTiming, stepBack]);

  const handleLoadDraftLyrics = () => {
    if (!draftLyrics.trim()) return;
    importLyricsText(draftLyrics);
    setCursorIndex(0);
    setDraftLyrics("");
  };

  const progressPct =
    flatWords.length > 0
      ? Math.round(((cursorIndex + 1) / flatWords.length) * 100)
      : 0;

  return (
    <div className="space-y-4">
      {/* Control Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <Keyboard size={16} className="text-cyan-400" />
          <span>
            Nhấn giữ <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-cyan-300 font-mono">Space</kbd>{" "}
            để đánh dấu <strong>start</strong>, nhả ra để chốt{" "}
            <strong>end</strong> và tự chuyển từ tiếp theo.
          </span>
        </div>

        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={armed}
              onChange={(e) => setArmed(e.target.checked)}
              className="accent-cyan-400"
            />
            Kích hoạt phím Space
          </label>
          <button
            type="button"
            onClick={stepBack}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
            title="Lùi lại 1 từ (Backspace)"
          >
            <Undo2 size={14} /> Lùi 1 từ
          </button>
          <button
            type="button"
            onClick={() => {
              setCursorIndex(0);
              onSeek(0);
            }}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
          >
            <RotateCcw size={14} /> Từ đầu
          </button>
          {!isPlaying && (
            <button
              type="button"
              onClick={onPlay}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-xs font-semibold text-slate-950"
            >
              <Play size={14} /> Phát nhạc để gõ
            </button>
          )}
        </div>
      </div>

      {/* Empty state: quick lyrics importer */}
      {flatWords.length === 0 ? (
        <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-3">
          <p className="text-xs text-slate-300">
            Project chưa có dòng lời nào. Dán lời bài hát vào đây để bắt đầu gõ
            nhịp thủ công:
          </p>
          <textarea
            rows={4}
            value={draftLyrics}
            onChange={(e) => setDraftLyrics(e.target.value)}
            placeholder={"Dán lời bài hát (mỗi dòng một câu)..."}
            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100 font-mono focus:outline-none focus:border-cyan-400"
          />
          <button
            type="button"
            onClick={handleLoadDraftLyrics}
            className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-xs font-semibold text-slate-950"
          >
            Nạp lời vào Editor
          </button>
        </div>
      ) : (
        <>
          {/* Live Tap Spotlight */}
          <div className="rounded-xl bg-slate-950 border border-slate-800 p-5 flex flex-col items-center justify-center gap-3">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">
              Từ hiện tại ({cursorIndex + 1} / {flatWords.length} · {progressPct}%)
            </div>
            <div
              className={`px-6 py-3 rounded-xl text-3xl font-bold transition-transform ${
                isHoldingSpace
                  ? "bg-cyan-400 text-slate-950 scale-105 shadow-lg shadow-cyan-500/30"
                  : "bg-slate-900 text-cyan-300 border border-cyan-500/40"
              }`}
            >
              {currentWord?.text ?? "Hoàn thành!"}
            </div>
            <div className="text-xs font-mono text-slate-400">
              {isHoldingSpace
                ? "Đang giữ Space... nhả ra khi hát xong từ này"
                : currentWord
                ? `Mốc hiện tại: ${currentWord.start.toFixed(2)}s → ${currentWord.end.toFixed(2)}s`
                : ""}
            </div>
          </div>

          {/* Clickable Lines Stream */}
          <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4 max-h-56 overflow-y-auto space-y-2">
            {project.lines.map((line, lIdx) => (
              <div key={line.id} className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-mono text-slate-500 w-7">
                  #{lIdx + 1}
                </span>
                {line.words.map((w, wIdx) => {
                  const flatIdx = flatWords.findIndex(
                    (fw) => fw.lineIndex === lIdx && fw.wordIndex === wIdx
                  );
                  const isCurrent = flatIdx === cursorIndex;
                  const isPast = flatIdx < cursorIndex;
                  return (
                    <button
                      key={`${line.id}-${wIdx}`}
                      type="button"
                      onClick={() => setCursorIndex(flatIdx)}
                      className={`px-2 py-1 rounded text-xs transition border ${
                        isCurrent
                          ? "bg-cyan-500 text-slate-950 border-cyan-300 font-bold"
                          : isPast
                          ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-200"
                          : "bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600"
                      }`}
                    >
                      {w.text}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
