import React, { useState } from "react";
import { Activity, Image, Loader2, Palette, Upload, Users } from "lucide-react";
import { uploadBackground, uploadLogo } from "../services/api";
import { useProjectStore } from "../store/useProjectStore";
import { KaraokeStyle, LogoPosition } from "../types/project";

const FONT_OPTIONS = [
  "Montserrat",
  "Be Vietnam Pro",
  "Roboto",
  "Noto Sans",
  "Arial",
  "sans-serif",
];

const LOGO_POSITIONS: Array<{ value: LogoPosition; label: string }> = [
  { value: "top-left", label: "Trên - Trái" },
  { value: "top-right", label: "Trên - Phải" },
  { value: "bottom-left", label: "Dưới - Trái" },
  { value: "bottom-right", label: "Dưới - Phải" },
];

const STYLE_PRESETS: Array<{ name: string; patch: Partial<KaraokeStyle> }> = [
  {
    name: "Neon Studio",
    patch: {
      malePrimaryColor: "#00E5FF",
      primaryColor: "#00E5FF",
      femalePrimaryColor: "#FF4FD8",
      duetPrimaryColor: "#FFD700",
      secondaryColor: "#FFFFFF",
      outlineColor: "#000000",
      visualizerColor: "#00E5FF",
    },
  },
  {
    name: "Karaoke Cổ điển",
    patch: {
      malePrimaryColor: "#38BDF8",
      primaryColor: "#38BDF8",
      femalePrimaryColor: "#FB7185",
      duetPrimaryColor: "#FACC15",
      secondaryColor: "#F8FAFC",
      outlineColor: "#0F172A",
      visualizerColor: "#FACC15",
    },
  },
  {
    name: "Hoàng hôn",
    patch: {
      malePrimaryColor: "#F97316",
      primaryColor: "#F97316",
      femalePrimaryColor: "#EC4899",
      duetPrimaryColor: "#FDE047",
      secondaryColor: "#FFFBEB",
      outlineColor: "#1C1917",
      visualizerColor: "#F97316",
    },
  },
];

export const StyleSidebar: React.FC = () => {
  const project = useProjectStore((s) => s.project);
  const isDemo = useProjectStore((s) => s.isDemo);
  const setProject = useProjectStore((s) => s.setProject);
  const updateStyle = useProjectStore((s) => s.updateStyle);
  const bumpMediaVersion = useProjectStore((s) => s.bumpMediaVersion);

  const style = project.style;
  const [uploadingBg, setUploadingBg] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);

  const handleChangeBackground = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (isDemo) {
      setMediaNotice("Hãy mở Project thật ở tab Dự án để đổi nền.");
      return;
    }
    setUploadingBg(true);
    setMediaNotice(null);
    try {
      const updated = await uploadBackground(project.id, file);
      setProject(updated, false);
      bumpMediaVersion();
      setMediaNotice(`Đã đổi nền: ${updated.backgroundMedia}`);
    } catch (err) {
      setMediaNotice(
        err instanceof Error ? err.message : "Đổi hình nền thất bại"
      );
    } finally {
      setUploadingBg(false);
    }
  };

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (isDemo) {
      setMediaNotice("Hãy mở Project thật ở tab Dự án để tải logo riêng.");
      return;
    }
    setUploadingLogo(true);
    setMediaNotice(null);
    try {
      const updated = await uploadLogo(project.id, file);
      setProject(updated, false);
      bumpMediaVersion();
      setMediaNotice(`Đã cập nhật logo: ${updated.logoMedia}`);
    } catch (err) {
      setMediaNotice(
        err instanceof Error ? err.message : "Tải logo thất bại"
      );
    } finally {
      setUploadingLogo(false);
    }
  };

  return (
    <aside className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-5">
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <Palette size={16} className="text-cyan-400" />
          <h2 className="text-sm font-semibold text-slate-100">
            Style &amp; Hiệu ứng
          </h2>
        </div>
      </div>

      {/* Change Background Image / Video */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300">
          <span className="flex items-center gap-1.5">
            <Image size={13} className="text-cyan-400" />
            Nền ảnh / Video
          </span>
          <span className="text-[10px] font-mono text-slate-500 truncate max-w-[115px]">
            {project.backgroundMedia || "Mặc định"}
          </span>
        </div>
        <label className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-xs text-cyan-300 font-medium cursor-pointer transition">
          {uploadingBg ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <Upload size={14} />
          )}
          {uploadingBg ? "Đang tải nền mới..." : "Đổi hình nền / video nền"}
          <input
            type="file"
            accept=".jpg,.jpeg,.png,.webp,.mp4,.mov,.webm,image/*,video/*"
            disabled={uploadingBg}
            onChange={handleChangeBackground}
            className="hidden"
          />
        </label>
        {mediaNotice && (
          <p className="text-[11px] text-amber-300/90 leading-snug">
            {mediaNotice}
          </p>
        )}
      </div>

      {/* Logo Watermark Settings */}
      <div className="space-y-3 border-t border-slate-800 pt-3">
        <label className="flex items-center justify-between cursor-pointer select-none">
          <span className="text-xs font-semibold text-slate-200">
            Logo thương hiệu
          </span>
          <input
            type="checkbox"
            checked={style.logoEnabled}
            onChange={(e) => updateStyle({ logoEnabled: e.target.checked })}
            className="accent-cyan-400 w-4 h-4"
          />
        </label>

        {style.logoEnabled && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-1.5">
              {LOGO_POSITIONS.map((pos) => (
                <button
                  key={pos.value}
                  type="button"
                  onClick={() => updateStyle({ logoPosition: pos.value })}
                  className={`px-2 py-1.5 rounded-lg text-[11px] border transition ${
                    style.logoPosition === pos.value
                      ? "bg-cyan-500/20 border-cyan-400 text-cyan-200 font-semibold"
                      : "bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {pos.label}
                </button>
              ))}
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <span>Kích thước Logo</span>
                <span className="font-mono text-cyan-300">
                  {style.logoWidth}px
                </span>
              </div>
              <input
                type="range"
                min={80}
                max={360}
                step={10}
                value={style.logoWidth}
                onChange={(e) =>
                  updateStyle({ logoWidth: Number(e.target.value) })
                }
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <span>Khoảng cách lề góc</span>
                <span className="font-mono text-cyan-300">
                  {style.logoMargin}px
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={120}
                step={4}
                value={style.logoMargin}
                onChange={(e) =>
                  updateStyle({ logoMargin: Number(e.target.value) })
                }
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <span>Độ rõ (Opacity)</span>
                <span className="font-mono text-cyan-300">
                  {Math.round(style.logoOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={style.logoOpacity}
                onChange={(e) =>
                  updateStyle({ logoOpacity: Number(e.target.value) })
                }
                className="w-full accent-cyan-400"
              />
            </div>

            <label className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[11px] text-slate-300 cursor-pointer transition">
              {uploadingLogo ? (
                <Loader2 size={12} className="animate-spin" />
              ) : (
                <Upload size={12} />
              )}
              {uploadingLogo
                ? "Đang tải logo..."
                : project.logoMedia
                ? `Đổi logo (${project.logoMedia})`
                : "Đổi logo khác (đang dùng BLACKPRO)"}
              <input
                type="file"
                accept=".png,.webp,.jpg,.jpeg,image/*"
                disabled={uploadingLogo}
                onChange={handleUploadLogo}
                className="hidden"
              />
            </label>
          </div>
        )}
      </div>

      {/* Quick Presets */}
      <div className="space-y-1.5 border-t border-slate-800 pt-3">
        <div className="text-[11px] font-medium text-slate-400">
          Bộ màu gợi ý
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {STYLE_PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              onClick={() => updateStyle(preset.patch)}
              className="px-2 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[11px] text-slate-200 transition truncate"
            >
              {preset.name}
            </button>
          ))}
        </div>
      </div>

      {/* Font & Typography */}
      <div className="space-y-3 border-t border-slate-800 pt-3">
        <div>
          <label className="block text-[11px] font-medium text-slate-400 mb-1">
            Font chữ tiếng Việt
          </label>
          <select
            value={
              FONT_OPTIONS.includes(style.fontFamily)
                ? style.fontFamily
                : "Montserrat"
            }
            onChange={(e) => updateStyle({ fontFamily: e.target.value })}
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
          >
            {FONT_OPTIONS.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="flex justify-between text-[11px] text-slate-400 mb-1">
            <span>Cỡ chữ</span>
            <span className="font-mono text-cyan-300">{style.fontSize}px</span>
          </div>
          <input
            type="range"
            min={32}
            max={84}
            step={2}
            value={style.fontSize}
            onChange={(e) => updateStyle({ fontSize: Number(e.target.value) })}
            className="w-full accent-cyan-400"
          />
        </div>

        <div>
          <div className="flex justify-between text-[11px] text-slate-400 mb-1">
            <span>Độ dày viền chữ</span>
            <span className="font-mono text-cyan-300">
              {style.outlineWidth}px
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={8}
            step={1}
            value={style.outlineWidth}
            onChange={(e) =>
              updateStyle({ outlineWidth: Number(e.target.value) })
            }
            className="w-full accent-cyan-400"
          />
        </div>

        <div>
          <div className="flex justify-between text-[11px] text-slate-400 mb-1">
            <span>Vị trí lề dưới (MarginV)</span>
            <span className="font-mono text-cyan-300">{style.marginV}px</span>
          </div>
          <input
            type="range"
            min={40}
            max={260}
            step={10}
            value={style.marginV}
            onChange={(e) => updateStyle({ marginV: Number(e.target.value) })}
            className="w-full accent-cyan-400"
          />
        </div>
      </div>

      {/* Duet Mode Colors (Nam / Nữ / Song ca) */}
      <div className="space-y-2.5 border-t border-slate-800 pt-3">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
          <Users size={13} className="text-cyan-400" />
          <span>Màu quét chế độ Song ca</span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <label className="flex flex-col items-center gap-1 p-2 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer">
            <span className="text-[10px] text-slate-400">Nam</span>
            <input
              type="color"
              value={style.malePrimaryColor}
              onChange={(e) =>
                updateStyle({
                  malePrimaryColor: e.target.value,
                  primaryColor: e.target.value,
                })
              }
              className="w-8 h-6 rounded bg-transparent border-0 cursor-pointer"
            />
          </label>
          <label className="flex flex-col items-center gap-1 p-2 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer">
            <span className="text-[10px] text-slate-400">Nữ</span>
            <input
              type="color"
              value={style.femalePrimaryColor}
              onChange={(e) =>
                updateStyle({ femalePrimaryColor: e.target.value })
              }
              className="w-8 h-6 rounded bg-transparent border-0 cursor-pointer"
            />
          </label>
          <label className="flex flex-col items-center gap-1 p-2 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer">
            <span className="text-[10px] text-slate-400">Song ca</span>
            <input
              type="color"
              value={style.duetPrimaryColor}
              onChange={(e) =>
                updateStyle({ duetPrimaryColor: e.target.value })
              }
              className="w-8 h-6 rounded bg-transparent border-0 cursor-pointer"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-300 cursor-pointer">
            <span>Chữ nền</span>
            <input
              type="color"
              value={style.secondaryColor}
              onChange={(e) => updateStyle({ secondaryColor: e.target.value })}
              className="w-6 h-5 bg-transparent border-0 cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-300 cursor-pointer">
            <span>Viền chữ</span>
            <input
              type="color"
              value={style.outlineColor}
              onChange={(e) => updateStyle({ outlineColor: e.target.value })}
              className="w-6 h-5 bg-transparent border-0 cursor-pointer"
            />
          </label>
        </div>
      </div>

      {/* Audio Visualizer Option */}
      <div className="space-y-2.5 border-t border-slate-800 pt-3">
        <label className="flex items-center justify-between cursor-pointer select-none">
          <span className="flex items-center gap-1.5 text-xs font-medium text-slate-200">
            <Activity size={14} className="text-cyan-400" />
            Sóng nhạc (Visualizer)
          </span>
          <input
            type="checkbox"
            checked={style.enableVisualizer}
            onChange={(e) =>
              updateStyle({ enableVisualizer: e.target.checked })
            }
            className="accent-cyan-400 w-4 h-4"
          />
        </label>
        {style.enableVisualizer && (
          <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-300 cursor-pointer">
            <span>Màu sóng nhạc FFmpeg</span>
            <input
              type="color"
              value={style.visualizerColor}
              onChange={(e) =>
                updateStyle({ visualizerColor: e.target.value })
              }
              className="w-6 h-5 bg-transparent border-0 cursor-pointer"
            />
          </label>
        )}
      </div>
    </aside>
  );
};
