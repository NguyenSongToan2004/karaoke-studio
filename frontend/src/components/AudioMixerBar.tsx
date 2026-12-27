import React, { useEffect, useRef, useState } from "react";
import {
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sliders,
  Volume2,
  VolumeX,
} from "lucide-react";
import { DualAudioController } from "../hooks/useDualAudioPlayer";
import { useProjectStore } from "../store/useProjectStore";

interface AudioMixerBarProps {
  player: DualAudioController;
}

function formatTime(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, "0")}:${rem.toFixed(1).padStart(4, "0")}`;
}

export const AudioMixerBar: React.FC<AudioMixerBarProps> = ({ player }) => {
  const isPlaying = useProjectStore((s) => s.isPlaying);
  const duration = useProjectStore((s) => s.duration);
  const mixRatio = useProjectStore((s) => s.mixRatio);
  const masterVolume = useProjectStore((s) => s.masterVolume);
  const isMuted = useProjectStore((s) => s.isMuted);
  const setMixRatio = useProjectStore((s) => s.setMixRatio);
  const setMasterVolume = useProjectStore((s) => s.setMasterVolume);
  const setIsMuted = useProjectStore((s) => s.setIsMuted);

  const [speed, setSpeed] = useState(1);

  // Update scrub bar & time text via direct DOM refs in RAF (zero 60fps React re-renders)
  const rangeRef = useRef<HTMLInputElement | null>(null);
  const timeTextRef = useRef<HTMLSpanElement | null>(null);
  const isDraggingRef = useRef(false);

  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      if (!isDraggingRef.current) {
        const t = player.getCurrentTime();
        if (rangeRef.current) {
          rangeRef.current.value = String(t);
        }
        if (timeTextRef.current) {
          timeTextRef.current.textContent = formatTime(t);
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [player]);

  const handleSpeedChange = (nextSpeed: number) => {
    setSpeed(nextSpeed);
    player.setPlaybackRate(nextSpeed);
  };

  const origPct = Math.round((1 - mixRatio) * 100);
  const instPct = Math.round(mixRatio * 100);

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-4">
      {/* Row 1: Scrub bar */}
      <div className="flex items-center gap-3">
        <span
          ref={timeTextRef}
          className="text-xs font-mono text-cyan-300 w-14 text-right shrink-0"
        >
          00:00.0
        </span>
        <input
          ref={rangeRef}
          type="range"
          min={0}
          max={duration}
          step={0.05}
          defaultValue={0}
          onMouseDown={() => {
            isDraggingRef.current = true;
          }}
          onMouseUp={(e) => {
            isDraggingRef.current = false;
            player.seekTo(Number((e.target as HTMLInputElement).value));
          }}
          onChange={(e) => {
            const val = Number(e.target.value);
            if (timeTextRef.current) {
              timeTextRef.current.textContent = formatTime(val);
            }
            player.seekTo(val);
          }}
          className="w-full accent-cyan-400 cursor-pointer"
        />
        <span className="text-xs font-mono text-slate-400 w-14 shrink-0">
          {formatTime(duration)}
        </span>
      </div>

      {/* Row 2: Transport + Speed + Original/Instrumental Mixer + Master Volume */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        {/* Transport */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => player.seekTo(Math.max(0, player.getCurrentTime() - 5))}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
            title="Lùi 5 giây"
          >
            <SkipBack size={16} />
          </button>
          <button
            type="button"
            onClick={player.togglePlay}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm transition"
          >
            {isPlaying ? <Pause size={17} /> : <Play size={17} />}
            {isPlaying ? "Tạm dừng" : "Phát"}
          </button>
          <button
            type="button"
            onClick={() =>
              player.seekTo(Math.min(duration, player.getCurrentTime() + 5))
            }
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
            title="Tua tới 5 giây"
          >
            <SkipForward size={16} />
          </button>
          <button
            type="button"
            onClick={() => {
              player.pause();
              player.seekTo(0);
            }}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
            title="Về đầu bài"
          >
            <RotateCcw size={16} />
          </button>

          {/* Playback Speed */}
          <div className="flex items-center gap-1 ml-2 bg-slate-950 border border-slate-800 rounded-lg p-1">
            {[0.75, 1, 1.25].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => handleSpeedChange(r)}
                className={`px-2 py-0.5 rounded text-[11px] font-mono transition ${
                  speed === r
                    ? "bg-cyan-500/25 text-cyan-300 font-semibold"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {r}x
              </button>
            ))}
          </div>
        </div>

        {/* Original vs Instrumental Mixer */}
        <div className="flex flex-wrap items-center gap-3 bg-slate-950/80 border border-slate-800 rounded-lg px-3 py-2">
          <div className="flex items-center gap-1.5 text-xs text-slate-300">
            <Sliders size={14} className="text-cyan-400" />
            <span className="font-medium">Trộn âm:</span>
          </div>

          <button
            type="button"
            onClick={() => setMixRatio(0)}
            className={`text-[11px] px-2 py-0.5 rounded transition ${
              mixRatio <= 0.1
                ? "bg-cyan-500/20 text-cyan-300 font-semibold"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Gốc ({origPct}%)
          </button>

          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={mixRatio}
            disabled={!player.hasInstrumental}
            onChange={(e) => setMixRatio(Number(e.target.value))}
            className="w-28 accent-cyan-400 disabled:opacity-40 cursor-pointer"
            title={
              player.hasInstrumental
                ? "Kéo để trộn giữa Nhạc gốc và Beat Karaoke"
                : "Chạy Tách giọng (Separate) để có track Beat Karaoke"
            }
          />

          <button
            type="button"
            disabled={!player.hasInstrumental}
            onClick={() => setMixRatio(1)}
            className={`text-[11px] px-2 py-0.5 rounded transition disabled:opacity-40 ${
              mixRatio >= 0.9 && player.hasInstrumental
                ? "bg-indigo-500/25 text-indigo-300 font-semibold"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Beat ({instPct}%)
          </button>

          {!player.hasInstrumental && (
            <span className="text-[10px] text-amber-400/90">
              (Chưa tách beat)
            </span>
          )}
        </div>

        {/* Master Volume */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsMuted(!isMuted)}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
            title={isMuted ? "Bật âm thanh" : "Tắt tiếng"}
          >
            {isMuted || masterVolume === 0 ? (
              <VolumeX size={16} className="text-rose-400" />
            ) : (
              <Volume2 size={16} className="text-cyan-400" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={isMuted ? 0 : masterVolume}
            onChange={(e) => {
              const v = Number(e.target.value);
              setMasterVolume(v);
              if (v > 0 && isMuted) setIsMuted(false);
            }}
            className="w-20 accent-cyan-400"
          />
        </div>
      </div>
    </div>
  );
};
