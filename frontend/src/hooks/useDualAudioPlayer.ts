import { useCallback, useEffect, useRef } from "react";
import { useProjectStore } from "../store/useProjectStore";
import { getMediaUrl } from "../types/project";

export interface DualAudioController {
  getCurrentTime: () => number;
  seekTo: (seconds: number) => void;
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  setPlaybackRate: (rate: number) => void;
  hasRealAudio: boolean;
  hasInstrumental: boolean;
}

/**
 * Manages synchronized playback of Original + Instrumental audio tracks
 * (or a fallback performance.now() demo timer when no audio file exists).
 * Reads currentTime directly from audio element / ref to avoid 60fps React re-renders.
 */
export function useDualAudioPlayer(): DualAudioController {
  const project = useProjectStore((s) => s.project);
  const isPlaying = useProjectStore((s) => s.isPlaying);
  const mixRatio = useProjectStore((s) => s.mixRatio);
  const masterVolume = useProjectStore((s) => s.masterVolume);
  const isMuted = useProjectStore((s) => s.isMuted);
  const setIsPlaying = useProjectStore((s) => s.setIsPlaying);
  const setDuration = useProjectStore((s) => s.setDuration);

  const originalUrl = getMediaUrl(project.id, project.audioOriginal);
  const instrumentalUrl = getMediaUrl(project.id, project.audioInstrumental);
  const hasRealAudio = Boolean(originalUrl);
  const hasInstrumental = Boolean(instrumentalUrl);

  const origAudioRef = useRef<HTMLAudioElement | null>(null);
  const instAudioRef = useRef<HTMLAudioElement | null>(null);

  // Fallback demo clock refs when there is no real audio file
  const demoElapsedRef = useRef<number>(0);
  const demoStartTsRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);
  const playbackRateRef = useRef<number>(1);

  isPlayingRef.current = isPlaying;

  // Initialize / reload HTMLAudioElements when project audio URLs change
  useEffect(() => {
    const cleanupAudio = (el: HTMLAudioElement | null) => {
      if (!el) return;
      el.pause();
      el.src = "";
    };

    cleanupAudio(origAudioRef.current);
    cleanupAudio(instAudioRef.current);
    origAudioRef.current = null;
    instAudioRef.current = null;
    demoElapsedRef.current = 0;
    demoStartTsRef.current = performance.now();
    setIsPlaying(false);

    if (!originalUrl) {
      // Demo mode: compute duration from last word end + 2s
      const lastWordEnd = project.lines.reduce((maxT, line) => {
        const lineEnd = line.words.length
          ? line.words[line.words.length - 1].end
          : 0;
        return Math.max(maxT, lineEnd);
      }, 8);
      setDuration(Math.max(8, lastWordEnd + 2));
      return;
    }

    const orig = new Audio(originalUrl);
    orig.preload = "auto";
    orig.playbackRate = playbackRateRef.current;

    const handleLoaded = () => {
      if (Number.isFinite(orig.duration) && orig.duration > 0) {
        setDuration(orig.duration);
      }
    };
    const handleEnded = () => {
      instAudioRef.current?.pause();
      setIsPlaying(false);
    };

    orig.addEventListener("loadedmetadata", handleLoaded);
    orig.addEventListener("ended", handleEnded);
    origAudioRef.current = orig;

    let inst: HTMLAudioElement | null = null;
    if (instrumentalUrl) {
      inst = new Audio(instrumentalUrl);
      inst.preload = "auto";
      inst.playbackRate = playbackRateRef.current;
      instAudioRef.current = inst;
    }

    return () => {
      orig.removeEventListener("loadedmetadata", handleLoaded);
      orig.removeEventListener("ended", handleEnded);
      cleanupAudio(orig);
      cleanupAudio(inst);
    };
  }, [originalUrl, instrumentalUrl, project.id, setDuration, setIsPlaying]);

  // Apply Original vs Instrumental volume mix & master volume
  useEffect(() => {
    const orig = origAudioRef.current;
    const inst = instAudioRef.current;
    const effectiveMaster = isMuted ? 0 : masterVolume;

    if (orig) {
      orig.volume = hasInstrumental
        ? effectiveMaster * (1 - mixRatio)
        : effectiveMaster;
    }
    if (inst) {
      inst.volume = effectiveMaster * mixRatio;
    }
  }, [mixRatio, masterVolume, isMuted, hasInstrumental, originalUrl, instrumentalUrl]);

  // Keep instrumental track drift-synced with original track while playing
  useEffect(() => {
    if (!isPlaying || !hasRealAudio || !hasInstrumental) return;
    const timer = window.setInterval(() => {
      const orig = origAudioRef.current;
      const inst = instAudioRef.current;
      if (orig && inst && !orig.paused) {
        if (Math.abs(orig.currentTime - inst.currentTime) > 0.06) {
          inst.currentTime = orig.currentTime;
        }
      }
    }, 400);
    return () => window.clearInterval(timer);
  }, [isPlaying, hasRealAudio, hasInstrumental]);

  const getCurrentTime = useCallback((): number => {
    const orig = origAudioRef.current;
    if (orig) {
      return orig.currentTime || 0;
    }
    if (!isPlayingRef.current) {
      return demoElapsedRef.current;
    }
    const elapsed =
      demoElapsedRef.current +
      ((performance.now() - demoStartTsRef.current) / 1000) *
        playbackRateRef.current;
    const maxDur = useProjectStore.getState().duration;
    if (elapsed >= maxDur) {
      demoElapsedRef.current = maxDur;
      isPlayingRef.current = false;
      setIsPlaying(false);
      return maxDur;
    }
    return elapsed;
  }, [setIsPlaying]);

  const seekTo = useCallback((seconds: number) => {
    const maxDur = useProjectStore.getState().duration;
    const clamped = Math.max(0, Math.min(maxDur, seconds));
    const orig = origAudioRef.current;
    const inst = instAudioRef.current;
    if (orig) {
      orig.currentTime = clamped;
      if (inst) inst.currentTime = clamped;
    } else {
      demoElapsedRef.current = clamped;
      demoStartTsRef.current = performance.now();
    }
  }, []);

  const play = useCallback(() => {
    const orig = origAudioRef.current;
    const inst = instAudioRef.current;
    if (orig) {
      if (inst) {
        inst.currentTime = orig.currentTime;
        void inst.play().catch(() => {});
      }
      void orig.play().catch(() => {});
    } else {
      const maxDur = useProjectStore.getState().duration;
      if (demoElapsedRef.current >= maxDur) {
        demoElapsedRef.current = 0;
      }
      demoStartTsRef.current = performance.now();
    }
    setIsPlaying(true);
  }, [setIsPlaying]);

  const pause = useCallback(() => {
    const orig = origAudioRef.current;
    const inst = instAudioRef.current;
    if (orig) {
      orig.pause();
      inst?.pause();
    } else if (isPlayingRef.current) {
      demoElapsedRef.current = getCurrentTime();
    }
    setIsPlaying(false);
  }, [getCurrentTime, setIsPlaying]);

  const togglePlay = useCallback(() => {
    if (isPlayingRef.current) {
      pause();
    } else {
      play();
    }
  }, [pause, play]);

  const setPlaybackRate = useCallback((rate: number) => {
    if (!origAudioRef.current && isPlayingRef.current) {
      demoElapsedRef.current = getCurrentTime();
      demoStartTsRef.current = performance.now();
    }
    playbackRateRef.current = rate;
    if (origAudioRef.current) origAudioRef.current.playbackRate = rate;
    if (instAudioRef.current) instAudioRef.current.playbackRate = rate;
  }, [getCurrentTime]);

  return {
    getCurrentTime,
    seekTo,
    play,
    pause,
    togglePlay,
    setPlaybackRate,
    hasRealAudio,
    hasInstrumental,
  };
}
