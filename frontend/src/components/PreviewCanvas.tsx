import React, { useEffect, useRef } from "react";
import { useProjectStore } from "../store/useProjectStore";
import { getMediaUrl, ProjectData, SingerRole } from "../types/project";

interface PreviewCanvasProps {
  project: ProjectData;
  getCurrentTime: () => number;
}

const IMAGE_EXT_RE = /\.(jpg|jpeg|png|webp|bmp)$/i;
const DEFAULT_LOGO_URL = "/assets/default-logo.webp";

function getSingerSweepColor(
  project: ProjectData,
  singer: SingerRole
): string {
  if (singer === "female") return project.style.femalePrimaryColor || "#FF4FD8";
  if (singer === "duet") return project.style.duetPrimaryColor || "#FFD700";
  return project.style.malePrimaryColor || project.style.primaryColor || "#00E5FF";
}

export const PreviewCanvas: React.FC<PreviewCanvasProps> = ({
  project,
  getCurrentTime,
}) => {
  const mediaVersion = useProjectStore((s) => s.mediaVersion);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImageRef = useRef<HTMLImageElement | null>(null);
  const logoImageRef = useRef<HTMLImageElement | null>(null);

  // Preload static background image if present
  useEffect(() => {
    bgImageRef.current = null;
    if (!project.backgroundMedia || !IMAGE_EXT_RE.test(project.backgroundMedia)) {
      return;
    }
    const url = getMediaUrl(project.id, project.backgroundMedia);
    if (!url) return;

    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      bgImageRef.current = img;
    };
    img.src = `${url}?v=${mediaVersion}`;
  }, [project.id, project.backgroundMedia, mediaVersion]);

  // Preload project custom logo or default BLACKPRO logo
  useEffect(() => {
    logoImageRef.current = null;
    if (!project.style.logoEnabled) return;

    const customUrl = getMediaUrl(project.id, project.logoMedia);
    const logoUrl = customUrl
      ? `${customUrl}?v=${mediaVersion}`
      : DEFAULT_LOGO_URL;

    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      logoImageRef.current = img;
    };
    img.src = logoUrl;
  }, [project.id, project.logoMedia, project.style.logoEnabled, mediaVersion]);

  useEffect(() => {
    let rafId = 0;

    const render = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const t = getCurrentTime();
          const { width, height } = canvas;
          const { style, lines } = project;

          ctx.clearRect(0, 0, width, height);

          // Draw background image (aspect-fit letterboxed like FFmpeg renderer) or gradient
          const bgImg = bgImageRef.current;
          if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
            ctx.fillStyle = "#020617";
            ctx.fillRect(0, 0, width, height);
            const scale = Math.min(
              width / bgImg.naturalWidth,
              height / bgImg.naturalHeight
            );
            const drawW = bgImg.naturalWidth * scale;
            const drawH = bgImg.naturalHeight * scale;
            ctx.drawImage(
              bgImg,
              (width - drawW) / 2,
              (height - drawH) / 2,
              drawW,
              drawH
            );
            const scrim = ctx.createLinearGradient(0, height * 0.5, 0, height);
            scrim.addColorStop(0, "rgba(2, 6, 23, 0)");
            scrim.addColorStop(1, "rgba(2, 6, 23, 0.78)");
            ctx.fillStyle = scrim;
            ctx.fillRect(0, height * 0.5, width, height * 0.5);
          } else {
            const grad = ctx.createLinearGradient(0, 0, width, height);
            grad.addColorStop(0, "#0f172a");
            grad.addColorStop(1, "#1e1b4b");
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, width, height);
          }

          // Optional Logo overlay (mirrors FFmpeg overlay filter)
          const logoImg = logoImageRef.current;
          if (
            style.logoEnabled &&
            logoImg &&
            logoImg.complete &&
            logoImg.naturalWidth > 0
          ) {
            const scaleRatio = width / 1920;
            const drawW = (style.logoWidth || 180) * scaleRatio;
            const drawH =
              drawW * (logoImg.naturalHeight / logoImg.naturalWidth);
            const margin = (style.logoMargin ?? 32) * scaleRatio;
            const pos = style.logoPosition || "top-right";

            let lx = width - drawW - margin;
            let ly = margin;
            if (pos === "top-left") {
              lx = margin;
              ly = margin;
            } else if (pos === "bottom-right") {
              lx = width - drawW - margin;
              ly = height - drawH - margin;
            } else if (pos === "bottom-left") {
              lx = margin;
              ly = height - drawH - margin;
            }

            ctx.save();
            ctx.globalAlpha = Math.max(0.1, Math.min(1, style.logoOpacity ?? 0.95));
            ctx.drawImage(logoImg, lx, ly, drawW, drawH);
            ctx.restore();
          }

          // Optional Audio Visualizer preview along the bottom edge
          if (style.enableVisualizer) {
            const barCount = 56;
            const barWidth = (width - 120) / barCount;
            const baseY = height - 18;
            ctx.save();
            ctx.fillStyle = style.visualizerColor || style.primaryColor;
            ctx.globalAlpha = 0.45;
            for (let i = 0; i < barCount; i++) {
              const phase = t * 6.5 + i * 0.42;
              const amp =
                (Math.sin(phase) * 0.5 + 0.5) *
                (Math.cos(t * 2.3 + i * 0.17) * 0.4 + 0.6);
              const barH = 6 + amp * 34;
              ctx.fillRect(
                60 + i * barWidth + 2,
                baseY - barH,
                Math.max(3, barWidth - 5),
                barH
              );
            }
            ctx.restore();
          }

          // Map 1080p ASS marginV proportionally to 720p canvas
          const scaleY = height / 1080;
          const bottomY = height - Math.max(40, style.marginV) * scaleY;
          const lineSpacing = Math.max(60, style.fontSize * 1.45);
          const topY = bottomY - lineSpacing;
          const countdownY = topY - Math.max(55, style.fontSize * 1.15);

          ctx.font = `bold ${style.fontSize}px ${style.fontFamily}`;
          ctx.textBaseline = "middle";

          let prevEnd = 0;
          lines.forEach((line, idx) => {
            if (!line.words.length) return;
            const firstStart = line.words[0].start;
            const lastEnd = line.words[line.words.length - 1].end;

            // 3-2-1 countdown indicator (mirrors ass_builder.py)
            const needsCountdown =
              (idx === 0 && firstStart >= 3.5) ||
              (idx > 0 && firstStart - prevEnd > 5.0);
            if (needsCountdown) {
              const remaining = firstStart - t;
              if (remaining > 0 && remaining <= 3.0) {
                const countNum = Math.ceil(remaining);
                ctx.save();
                ctx.font = `bold ${Math.round(style.fontSize * 0.8)}px ${style.fontFamily}`;
                const badge = `● ${countNum} ●`;
                const bw = ctx.measureText(badge).width;
                ctx.lineWidth = 5;
                ctx.strokeStyle = style.outlineColor;
                ctx.strokeText(badge, (width - bw) / 2, countdownY);
                ctx.fillStyle = "#FFD700";
                ctx.fillText(badge, (width - bw) / 2, countdownY);
                ctx.restore();
              }
            }

            const start = firstStart - 1.2;
            const end = lastEnd + 0.5;
            prevEnd = lastEnd;
            if (t < start || t > end) return;

            const y = idx % 2 === 0 ? topY : bottomY;
            const sweepColor = getSingerSweepColor(project, line.singer);
            const fullText = line.words.map((w) => w.text).join(" ");
            const totalW = ctx.measureText(fullText).width;
            let x = (width - totalW) / 2;

            line.words.forEach((w) => {
              const wordText = `${w.text} `;
              const wordW = ctx.measureText(wordText).width;

              // Pass 1: Base (unsung) layer with outline
              if (style.outlineWidth > 0) {
                ctx.lineWidth = style.outlineWidth * 2;
                ctx.strokeStyle = style.outlineColor;
                ctx.strokeText(wordText, x, y);
              }
              ctx.fillStyle = style.secondaryColor;
              ctx.fillText(wordText, x, y);

              // Pass 2: Active color sweep clipped to word progress
              if (t > w.start) {
                const progress = Math.min(
                  1,
                  (t - w.start) / Math.max(0.01, w.end - w.start)
                );
                ctx.save();
                ctx.beginPath();
                ctx.rect(
                  x,
                  y - style.fontSize,
                  wordW * progress,
                  style.fontSize * 2
                );
                ctx.clip();
                ctx.fillStyle = sweepColor;
                ctx.fillText(wordText, x, y);
                ctx.restore();
              }
              x += wordW;
            });
          });
        }
      }
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [project, getCurrentTime]);

  return (
    <canvas
      ref={canvasRef}
      width={1280}
      height={720}
      className="w-full aspect-video rounded-xl border border-slate-800 shadow-2xl bg-slate-900"
    />
  );
};
