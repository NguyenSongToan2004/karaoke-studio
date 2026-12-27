import React, { useEffect, useRef } from "react";
import { ProjectData } from "../types/project";

interface PreviewCanvasProps {
  project: ProjectData;
  getCurrentTime: () => number;
}

export const PreviewCanvas: React.FC<PreviewCanvasProps> = ({
  project,
  getCurrentTime,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    const render = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const t = getCurrentTime();
          const { width, height } = canvas;

          ctx.clearRect(0, 0, width, height);
          const grad = ctx.createLinearGradient(0, 0, width, height);
          grad.addColorStop(0, "#0f172a");
          grad.addColorStop(1, "#1e1b4b");
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, width, height);

          const { style, lines } = project;
          ctx.font = `bold ${style.fontSize}px ${style.fontFamily}`;
          ctx.textBaseline = "middle";

          lines.forEach((line, idx) => {
            if (!line.words.length) return;
            const start = line.words[0].start - 1.2;
            const end = line.words[line.words.length - 1].end + 0.5;
            if (t < start || t > end) return;

            const y = idx % 2 === 0 ? height * 0.72 : height * 0.85;
            const fullText = line.words.map((w) => w.text).join(" ");
            const totalW = ctx.measureText(fullText).width;
            let x = (width - totalW) / 2;

            line.words.forEach((w) => {
              const wordText = `${w.text} `;
              const wordW = ctx.measureText(wordText).width;

              // Base (unsung) layer
              ctx.lineWidth = style.outlineWidth * 2;
              ctx.strokeStyle = style.outlineColor;
              ctx.strokeText(wordText, x, y);
              ctx.fillStyle = style.secondaryColor;
              ctx.fillText(wordText, x, y);

              // Active sweep layer
              if (t > w.start) {
                const progress = Math.min(
                  1,
                  (t - w.start) / Math.max(0.01, w.end - w.start)
                );
                ctx.save();
                ctx.beginPath();
                ctx.rect(x, y - style.fontSize, wordW * progress, style.fontSize * 2);
                ctx.clip();
                ctx.fillStyle = style.primaryColor;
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
