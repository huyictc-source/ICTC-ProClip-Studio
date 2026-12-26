import React from "react";
import { Palette, Sliders, Sparkles, Volume2 } from "lucide-react";
import { COLOR_PRESETS } from "../data/introTemplates";

export default function InspectorPanel({ clip, onUpdate }) {
  if (!clip) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center p-5 text-slate-500 text-xs space-y-2">
        <Sliders className="w-7 h-7 text-slate-600" />
        <p className="font-semibold text-slate-300">Chưa chọn đối tượng</p>
        <p>Bấm vào bất kỳ clip Intro, Video, MC, Chữ hoặc Âm thanh trên Timeline để chỉnh màu, chuyển cảnh, tách phông xanh và vị trí.</p>
      </div>
    );
  }

  const color = clip.color || { brightness: 100, contrast: 100, saturate: 100, hue: 0, sepia: 0 };
  const updateColor = (patch) => onUpdate(clip.id, { color: { ...color, ...patch } });

  return (
    <div className="h-full overflow-y-auto p-3.5 space-y-3.5 text-[11px]">
      <div className="border-b border-slate-800 pb-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400">
          Thuộc tính • {clip.track.toUpperCase()}
        </span>
        <h3 className="text-xs font-bold text-white truncate mt-0.5">{clip.name || clip.text || clip.kind}</h3>
      </div>

      {/* Timing & Transition */}
      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1 text-slate-400">
            <span>Bắt đầu (s)</span>
            <input
              type="number"
              step="0.1"
              min="0"
              value={Number(clip.start).toFixed(1)}
              onChange={(e) => onUpdate(clip.id, { start: Math.max(0, parseFloat(e.target.value || "0")) })}
              className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-white tabular-nums"
            />
          </label>
          <label className="space-y-1 text-slate-400">
            <span>Thời lượng (s)</span>
            <input
              type="number"
              step="0.1"
              min="0.5"
              value={Number(clip.duration).toFixed(1)}
              onChange={(e) => onUpdate(clip.id, { duration: Math.max(0.5, parseFloat(e.target.value || "1")) })}
              className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-white tabular-nums"
            />
          </label>
        </div>

        {clip.track !== "audio" && (
          <label className="block space-y-1 text-slate-400">
            <span>Hiệu ứng Chuyển cảnh (Transition)</span>
            <select
              value={clip.transition || "fade"}
              onChange={(e) => onUpdate(clip.id, { transition: e.target.value })}
              className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1.5 text-white"
            >
              <option value="fade">Mờ dần (Cross Fade)</option>
              <option value="zoom">Thu phóng mượt (Zoom In)</option>
              <option value="slide">Trượt ngang (Slide)</option>
              <option value="none">Không chuyển cảnh (Cut)</option>
            </select>
          </label>
        )}
      </div>

      {/* Intro / Text specific fields */}
      {(clip.kind === "intro" || clip.track === "text") && (
        <div className="space-y-2 pt-2 border-t border-slate-800">
          <label className="block space-y-1 text-slate-400">
            <span>Nội dung chính</span>
            <input
              type="text"
              value={clip.kind === "intro" ? clip.title || "" : clip.text || ""}
              onChange={(e) =>
                onUpdate(clip.id, clip.kind === "intro" ? { title: e.target.value } : { text: e.target.value })
              }
              className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1.5 text-white"
            />
          </label>
          <label className="block space-y-1 text-slate-400">
            <span>Dòng phụ / Slogan</span>
            <input
              type="text"
              value={clip.kind === "intro" ? clip.subtitle || "" : clip.subtext || ""}
              onChange={(e) =>
                onUpdate(clip.id, clip.kind === "intro" ? { subtitle: e.target.value } : { subtext: e.target.value })
              }
              className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1.5 text-white"
            />
          </label>
        </div>
      )}

      {/* Transform (Scale, Rotation, Flip, Radius, Opacity, Motion Preset) */}
      {clip.track !== "audio" && (
        <div className="space-y-2 pt-2 border-t border-slate-800 text-slate-400">
          <span className="text-[10px] font-bold uppercase text-cyan-300">Biến đổi &amp; Chuyển động (Filmora FX)</span>
          <label className="block space-y-1">
            <span>Chuyển động Keyframe (Motion)</span>
            <select
              value={clip.motion || "none"}
              onChange={(e) => onUpdate(clip.id, { motion: e.target.value })}
              className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-white"
            >
              <option value="none">Đứng yên (Tĩnh)</option>
              <option value="ken-burns-in">Ken Burns • Phóng to chậm</option>
              <option value="ken-burns-out">Ken Burns • Thu nhỏ chậm</option>
              <option value="pan-left">Lia máy sang trái (Pan Left)</option>
              <option value="pan-right">Lia máy sang phải (Pan Right)</option>
              <option value="float">Lơ lửng mềm (Float)</option>
              <option value="pulse">Nhịp thở (Pulse)</option>
            </select>
          </label>
          <label className="block space-y-1">
            <div className="flex justify-between">
              <span>Tỷ lệ (Scale)</span>
              <span className="text-cyan-300 font-semibold">{Math.round((clip.scale ?? 1) * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.25"
              max="1.8"
              step="0.05"
              value={clip.scale ?? 1}
              onChange={(e) => onUpdate(clip.id, { scale: parseFloat(e.target.value) })}
              className="w-full accent-cyan-400 h-1"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <div className="flex justify-between">
                <span>Xoay</span>
                <span className="text-cyan-300 tabular-nums">{clip.rotation || 0}°</span>
              </div>
              <input
                type="range"
                min="-180"
                max="180"
                step="1"
                value={clip.rotation || 0}
                onChange={(e) => onUpdate(clip.id, { rotation: parseInt(e.target.value, 10) })}
                className="w-full accent-cyan-400 h-1"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between">
                <span>Bo góc</span>
                <span className="text-cyan-300 tabular-nums">{clip.borderRadius || 0}px</span>
              </div>
              <input
                type="range"
                min="0"
                max="48"
                step="2"
                value={clip.borderRadius || 0}
                onChange={(e) => onUpdate(clip.id, { borderRadius: parseInt(e.target.value, 10) })}
                className="w-full accent-cyan-400 h-1"
              />
            </label>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => onUpdate(clip.id, { flipH: !clip.flipH })}
              className={`flex-1 py-1 rounded border text-[10px] font-semibold ${
                clip.flipH ? "bg-cyan-500/20 border-cyan-400 text-cyan-200" : "bg-slate-950 border-slate-700 text-slate-300"
              }`}
            >
              ↔ Lật ngang
            </button>
            <button
              type="button"
              onClick={() => onUpdate(clip.id, { flipV: !clip.flipV })}
              className={`flex-1 py-1 rounded border text-[10px] font-semibold ${
                clip.flipV ? "bg-cyan-500/20 border-cyan-400 text-cyan-200" : "bg-slate-950 border-slate-700 text-slate-300"
              }`}
            >
              ↕ Lật dọc
            </button>
          </div>
          <label className="block space-y-1">
            <div className="flex justify-between">
              <span>Độ mờ (Opacity)</span>
              <span className="text-cyan-300 font-semibold">{Math.round((clip.opacity ?? 1) * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.1"
              max="1"
              step="0.05"
              value={clip.opacity ?? 1}
              onChange={(e) => onUpdate(clip.id, { opacity: parseFloat(e.target.value) })}
              className="w-full accent-cyan-400 h-1"
            />
          </label>
          {clip.track === "video" && clip.kind !== "intro" && (
            <label className="block space-y-1">
              <span>Tỷ lệ khung</span>
              <select
                value={clip.fit || "contain"}
                onChange={(e) => onUpdate(clip.id, { fit: e.target.value })}
                className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-white"
              >
                <option value="contain">Giữ nguyên toàn bộ (Contain)</option>
                <option value="cover">Phủ kín khung (Cover)</option>
                <option value="blur-fill">Nền mờ dọc CapCut (Blur Fill 9:16)</option>
              </select>
            </label>
          )}
        </div>
      )}

      {/* Speed & Volume (Video / Overlay / Audio) */}
      {(clip.track === "video" || clip.track === "audio" || clip.track === "overlay") && clip.kind !== "intro" && (
        <div className="space-y-2 pt-2 border-t border-slate-800 text-slate-400">
          <label className="block space-y-1">
            <div className="flex justify-between">
              <span className="text-cyan-300 font-semibold">⚡ Tốc độ phát (Speed)</span>
              <span className="text-cyan-300 font-bold tabular-nums">{(clip.speed ?? 1).toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min="0.25"
              max="4"
              step="0.25"
              value={clip.speed ?? 1}
              onChange={(e) => onUpdate(clip.id, { speed: parseFloat(e.target.value) })}
              className="w-full accent-cyan-400 h-1"
            />
          </label>
          <div className="flex justify-between items-center">
            <span className="flex items-center gap-1 text-amber-300 font-semibold">
              <Volume2 className="w-3.5 h-3.5" /> Âm lượng clip
            </span>
            <span className="text-amber-300 font-bold">{Math.round((clip.volume ?? 1) * 100)}%</span>
          </div>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={clip.volume ?? 1}
            onChange={(e) => onUpdate(clip.id, { volume: parseFloat(e.target.value) })}
            className="w-full accent-amber-400 h-1"
          />
          <label className="block space-y-1">
            <div className="flex justify-between">
              <span>Fade-In / Fade-Out âm thanh</span>
              <span className="text-amber-200 tabular-nums">{(clip.audioFade ?? 0).toFixed(1)}s</span>
            </div>
            <input
              type="range"
              min="0"
              max="3"
              step="0.2"
              value={clip.audioFade ?? 0}
              onChange={(e) => onUpdate(clip.id, { audioFade: parseFloat(e.target.value) })}
              className="w-full accent-amber-400 h-1"
            />
          </label>
        </div>
      )}

      {/* Chroma-Key for Overlay / MC */}
      {clip.track === "overlay" && (
        <div className="space-y-2 pt-2 border-t border-slate-800 text-slate-300">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-emerald-300">
              <input
                type="checkbox"
                checked={Boolean(clip.chromaKey?.enabled)}
                onChange={(e) =>
                  onUpdate(clip.id, {
                    chromaKey: { ...(clip.chromaKey || { keyColor: "#00b140", similarity: 0.36, smoothness: 0.14 }), enabled: e.target.checked },
                  })
                }
                className="accent-emerald-400"
              />
              <Sparkles className="w-3 h-3" /> Tách phông xanh (Chroma-Key)
            </label>
            <input
              type="color"
              value={clip.chromaKey?.keyColor || "#00b140"}
              onChange={(e) =>
                onUpdate(clip.id, { chromaKey: { ...(clip.chromaKey || {}), enabled: true, keyColor: e.target.value } })
              }
              className="w-6 h-5 bg-transparent cursor-pointer"
            />
          </div>
          {clip.chromaKey?.enabled && (
            <label className="block space-y-1 text-slate-400">
              <span>Độ nhạy tách: {(clip.chromaKey.similarity ?? 0.36).toFixed(2)}</span>
              <input
                type="range"
                min="0.1"
                max="0.65"
                step="0.02"
                value={clip.chromaKey.similarity ?? 0.36}
                onChange={(e) =>
                  onUpdate(clip.id, { chromaKey: { ...clip.chromaKey, similarity: parseFloat(e.target.value) } })
                }
                className="w-full accent-emerald-400 h-1"
              />
            </label>
          )}
        </div>
      )}

      {/* Color Grading (Video / Overlay) */}
      {(clip.track === "video" || clip.track === "overlay") && (
        <div className="space-y-2 pt-2 border-t border-slate-800 text-slate-400">
          <span className="text-[10px] font-bold uppercase text-amber-300 flex items-center gap-1">
            <Palette className="w-3.5 h-3.5" /> Chỉnh màu (Color Grading)
          </span>
          <div className="grid grid-cols-2 gap-1">
            {COLOR_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => updateColor(p)}
                className="px-2 py-1 rounded bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[10px] text-slate-200 truncate text-left"
              >
                {p.name}
              </button>
            ))}
          </div>
          {[
            { k: "brightness", label: "Độ sáng", min: 50, max: 160 },
            { k: "contrast", label: "Tương phản", min: 50, max: 180 },
            { k: "saturate", label: "Bão hòa màu", min: 0, max: 200 },
          ].map((s) => (
            <label key={s.k} className="block space-y-0.5">
              <div className="flex justify-between">
                <span>{s.label}</span>
                <span className="text-cyan-300 tabular-nums">{color[s.k]}%</span>
              </div>
              <input
                type="range"
                min={s.min}
                max={s.max}
                value={color[s.k]}
                onChange={(e) => updateColor({ [s.k]: parseInt(e.target.value, 10) })}
                className="w-full accent-cyan-400 h-1"
              />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
