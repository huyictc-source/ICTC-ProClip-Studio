import React, { useState } from "react";
import { Gauge, Palette, Sliders, Sparkles, Upload, Video, Volume2 } from "lucide-react";
import { COLOR_PRESETS } from "../data/introTemplates";
import {
  ANIMATIONS_COMBO,
  ANIMATIONS_IN,
  ANIMATIONS_OUT,
  FILMORA_TRANSITIONS,
  KEYFRAME_EASING_CURVES,
  SPEED_RAMP_PRESETS,
} from "../engine/timelineCompositor";
import { parseCubeLut } from "../engine/aiPortraitCutout";
import ColorGradingPanel from "./ColorGradingPanel";
import VideoScopesPanel from "./VideoScopesPanel";

// Authentic Filmora 14 + FilmCraft + CatCut Pro 4-Tab Right Inspector: Video | Âm thanh | Màu sắc | Tốc độ
export default function InspectorPanel({
  clip,
  playheadSec = 0,
  sourceCanvasRef,
  systemFonts = [],
  onUpdate,
  onDenoiseClip,
  onSeparateStem,
  onDetectBeats,
  onReverseClip,
  isDenoising = false,
}) {
  const [tab, setTab] = useState("video"); // "video" | "audio" | "color" | "speed"

  if (!clip) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center p-5 text-slate-500 text-xs space-y-2 bg-[#181b20]">
        <Sliders className="w-7 h-7 text-slate-600" />
        <p className="font-bold text-slate-300">Bảng Thuộc Tính (Filmora Inspector)</p>
        <p className="leading-relaxed">
          Chọn bất kỳ clip Intro, Video, MC, Chữ hoặc Âm thanh trên Timeline để chỉnh <b>Video / Mặt nạ / Hòa trộn</b>,{" "}
          <b>Âm thanh</b>, <b>Màu sắc LUT</b> và <b>Tốc độ Ramp</b>.
        </p>
      </div>
    );
  }

  const color = clip.color || { brightness: 100, contrast: 100, saturate: 100, hue: 0, sepia: 0 };
  const updateColor = (patch) => onUpdate(clip.id, { color: { ...color, ...patch } });

  return (
    <div className="h-full flex flex-col bg-[#181b20] text-[11px]">
      {/* Filmora 14 Inspector 4-Tab Header */}
      <div className="grid grid-cols-4 border-b border-[#272b33] bg-[#14171c] text-[10px] font-bold shrink-0">
        {[
          { id: "video", label: "Video", icon: Video },
          { id: "audio", label: "Âm thanh", icon: Volume2 },
          { id: "color", label: "Màu sắc", icon: Palette },
          { id: "speed", label: "Tốc độ", icon: Gauge },
        ].map((t) => {
          const Icon = t.icon;
          const act = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`py-2 flex flex-col items-center gap-0.5 border-b-2 transition ${
                act ? "border-[#00d2b8] text-[#00d2b8] bg-[#1d232b]" : "border-transparent text-slate-400 hover:text-white"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Selected Clip Title */}
      <div className="px-3 py-2 border-b border-[#272b33] bg-[#1b1f26] shrink-0">
        <p className="text-xs font-bold text-white truncate">{clip.name || clip.text || clip.kind}</p>
        <p className="text-[10px] text-slate-400">
          Track: <span className="text-[#00d2b8] uppercase font-semibold">{clip.track}</span> • {Number(clip.start).toFixed(1)}s →{" "}
          {(clip.start + clip.duration).toFixed(1)}s
        </p>
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {tab === "video" && (
          <>
            {/* Intro / Text content editing */}
            {(clip.kind === "intro" || clip.track === "text") && (
              <div className="space-y-2 pb-2 border-b border-[#272b33]">
                <label className="block space-y-1 text-slate-400">
                  <span>Nội dung chữ chính</span>
                  <input
                    type="text"
                    value={clip.kind === "intro" ? clip.title || "" : clip.text || ""}
                    onChange={(e) =>
                      onUpdate(clip.id, clip.kind === "intro" ? { title: e.target.value } : { text: e.target.value })
                    }
                    className="w-full rounded bg-[#121418] border border-[#2d323c] px-2 py-1.5 text-white focus:border-[#00d2b8] outline-none"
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
                    className="w-full rounded bg-[#121418] border border-[#2d323c] px-2 py-1.5 text-white focus:border-[#00d2b8] outline-none"
                  />
                </label>
                {clip.track === "text" && systemFonts.length > 0 && (
                  <label className="block space-y-1 text-slate-400">
                    <span>Phông chữ Windows ({systemFonts.length} font trên máy)</span>
                    <select
                      value={clip.fontFamily || "Segoe UI"}
                      onChange={(e) => onUpdate(clip.id, { fontFamily: e.target.value })}
                      className="w-full rounded bg-[#121418] border border-[#2d323c] px-2 py-1 text-white"
                      style={{ fontFamily: clip.fontFamily || "Segoe UI" }}
                    >
                      {systemFonts.map((f) => (
                        <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            )}

            {/* Basic Transform */}
            <div className="space-y-2">
              <span className="text-[10px] font-bold uppercase text-[#00d2b8]">Cơ bản (Transform &amp; Blend)</span>
              <label className="block space-y-1 text-slate-400">
                <div className="flex justify-between">
                  <span>Tỷ lệ (Scale)</span>
                  <span className="text-[#00d2b8] font-bold">{Math.round((clip.scale ?? 1) * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.2"
                  max="2"
                  step="0.05"
                  value={clip.scale ?? 1}
                  onChange={(e) => onUpdate(clip.id, { scale: parseFloat(e.target.value) })}
                  className="w-full accent-[#00d2b8] h-1"
                />
              </label>

              <div className="grid grid-cols-2 gap-2 text-slate-400">
                <label className="space-y-1">
                  <div className="flex justify-between">
                    <span>Xoay</span>
                    <span className="text-slate-200 tabular-nums">{clip.rotation || 0}°</span>
                  </div>
                  <input
                    type="range"
                    min="-180"
                    max="180"
                    value={clip.rotation || 0}
                    onChange={(e) => onUpdate(clip.id, { rotation: parseInt(e.target.value, 10) })}
                    className="w-full accent-[#00d2b8] h-1"
                  />
                </label>
                <label className="space-y-1">
                  <div className="flex justify-between">
                    <span>Độ mờ</span>
                    <span className="text-slate-200 tabular-nums">{Math.round((clip.opacity ?? 1) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0.1"
                    max="1"
                    step="0.05"
                    value={clip.opacity ?? 1}
                    onChange={(e) => onUpdate(clip.id, { opacity: parseFloat(e.target.value) })}
                    className="w-full accent-[#00d2b8] h-1"
                  />
                </label>
              </div>

              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => onUpdate(clip.id, { flipH: !clip.flipH })}
                  className={`flex-1 py-1 rounded border text-[10px] font-semibold ${
                    clip.flipH ? "bg-[#00d2b8]/20 border-[#00d2b8] text-[#00d2b8]" : "bg-[#121418] border-[#2d323c] text-slate-300"
                  }`}
                >
                  ↔ Lật ngang
                </button>
                <button
                  type="button"
                  onClick={() => onUpdate(clip.id, { flipV: !clip.flipV })}
                  className={`flex-1 py-1 rounded border text-[10px] font-semibold ${
                    clip.flipV ? "bg-[#00d2b8]/20 border-[#00d2b8] text-[#00d2b8]" : "bg-[#121418] border-[#2d323c] text-slate-300"
                  }`}
                >
                  ↕ Lật dọc
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 text-slate-400">
                <label className="space-y-1">
                  <span>Hòa trộn (Blend)</span>
                  <select
                    value={clip.blendMode || "source-over"}
                    onChange={(e) => onUpdate(clip.id, { blendMode: e.target.value })}
                    className="w-full rounded bg-[#121418] border border-[#2d323c] px-1.5 py-1 text-white"
                  >
                    <option value="source-over">Bình thường</option>
                    <option value="screen">Screen (Sáng)</option>
                    <option value="multiply">Multiply (Tối)</option>
                    <option value="overlay">Overlay (Phủ)</option>
                    <option value="lighten">Lighten</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span>Mặt nạ (Mask)</span>
                  <select
                    value={clip.mask || "none"}
                    onChange={(e) => onUpdate(clip.id, { mask: e.target.value })}
                    className="w-full rounded bg-[#121418] border border-[#2d323c] px-1.5 py-1 text-white"
                  >
                    <option value="none">Không</option>
                    <option value="circle">Hình tròn</option>
                    <option value="rounded">Bo góc mềm</option>
                    <option value="split-left">Chia đôi Trái</option>
                    <option value="split-right">Chia đôi Phải</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2 text-slate-400">
                <label className="space-y-1">
                  <span>Chuyển cảnh</span>
                  <select
                    value={clip.transition || "fade"}
                    onChange={(e) => onUpdate(clip.id, { transition: e.target.value })}
                    className="w-full rounded bg-[#121418] border border-[#2d323c] px-1.5 py-1 text-white"
                  >
                    {FILMORA_TRANSITIONS.map((tr) => (
                      <option key={tr.id} value={tr.id}>{tr.name}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span>Hoạt ảnh (Motion)</span>
                  <select
                    value={clip.motion || "none"}
                    onChange={(e) => onUpdate(clip.id, { motion: e.target.value })}
                    className="w-full rounded bg-[#121418] border border-[#2d323c] px-1.5 py-1 text-white"
                  >
                    <option value="none">Tĩnh</option>
                    <option value="ken-burns-in">Ken Burns In</option>
                    <option value="ken-burns-out">Ken Burns Out</option>
                    <option value="pan-left">Pan Left</option>
                    <option value="pan-right">Pan Right</option>
                    <option value="float">Float</option>
                    <option value="pulse">Pulse</option>
                  </select>
                </label>
              </div>

              {clip.track === "video" && clip.kind !== "intro" && (
                <label className="block space-y-1 text-slate-400">
                  <span>Khung hiển thị (Auto Reframe)</span>
                  <select
                    value={clip.fit || "contain"}
                    onChange={(e) => onUpdate(clip.id, { fit: e.target.value })}
                    className="w-full rounded bg-[#121418] border border-[#2d323c] px-2 py-1 text-white"
                  >
                    <option value="contain">Giữ nguyên toàn bộ (Contain)</option>
                    <option value="cover">Phủ kín khung (Cover)</option>
                    <option value="blur-fill">Nền mờ dọc CapCut / Filmora (Blur Fill)</option>
                  </select>
                </label>
              )}

              {/* Real-Time Skin Smoothing (Retouch) */}
              {(clip.kind === "video" || clip.kind === "image") && (
                <label className="block space-y-1 text-slate-400 pt-1">
                  <div className="flex justify-between">
                    <span>✨ Làm mịn da (Skin Smoothing)</span>
                    <span className="text-[#00d2b8] font-bold tabular-nums">{clip.skinSmooth || 0}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    value={clip.skinSmooth || 0}
                    onChange={(e) => onUpdate(clip.id, { skinSmooth: parseInt(e.target.value, 10) })}
                    className="w-full accent-[#00d2b8] h-1"
                  />
                </label>
              )}

              {/* In / Out / Combo Animations (30+ CatCut/CapCut Pro Animations) */}
              <div className="grid grid-cols-3 gap-1 text-[10px] text-slate-400 pt-1">
                <label className="space-y-0.5">
                  <span>Vào (In)</span>
                  <select
                    value={clip.animIn || "none"}
                    onChange={(e) => onUpdate(clip.id, { animIn: e.target.value })}
                    className="w-full rounded bg-[#121418] border border-[#2d323c] px-1 py-1 text-white text-[10px]"
                  >
                    {ANIMATIONS_IN.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </label>
                <label className="space-y-0.5">
                  <span>Ra (Out)</span>
                  <select
                    value={clip.animOut || "none"}
                    onChange={(e) => onUpdate(clip.id, { animOut: e.target.value })}
                    className="w-full rounded bg-[#121418] border border-[#2d323c] px-1 py-1 text-white text-[10px]"
                  >
                    {ANIMATIONS_OUT.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </label>
                <label className="space-y-0.5">
                  <span>Combo</span>
                  <select
                    value={clip.animCombo || "none"}
                    onChange={(e) => onUpdate(clip.id, { animCombo: e.target.value })}
                    className="w-full rounded bg-[#121418] border border-[#2d323c] px-1 py-1 text-white text-[10px]"
                  >
                    {ANIMATIONS_COMBO.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </label>
              </div>
            </div>

            {/* Privacy Blur / Mosaic Settings */}
            {clip.kind === "blur" && (
              <div className="space-y-2 pb-2 border-b border-[#272b33]">
                <span className="text-[10px] font-bold uppercase text-amber-300">🛡️ Làm mờ / Che thông tin (Motion Track)</span>
                <div className="grid grid-cols-2 gap-1.5 text-slate-400">
                  <select
                    value={clip.blurMode || "gaussian"}
                    onChange={(e) => onUpdate(clip.id, { blurMode: e.target.value })}
                    className="rounded bg-[#121418] border border-[#2d323c] px-1.5 py-1 text-white"
                  >
                    <option value="gaussian">Làm mờ Gaussian</option>
                    <option value="mosaic">Ô vuông Mosaic</option>
                  </select>
                  <select
                    value={clip.blurShape || "rect"}
                    onChange={(e) => onUpdate(clip.id, { blurShape: e.target.value })}
                    className="rounded bg-[#121418] border border-[#2d323c] px-1.5 py-1 text-white"
                  >
                    <option value="rect">Hình chữ nhật</option>
                    <option value="ellipse">Hình tròn / Bầu dục</option>
                  </select>
                </div>
                <label className="block space-y-1 text-slate-400">
                  <div className="flex justify-between">
                    <span>Độ mờ (Strength)</span>
                    <span className="text-amber-300 font-bold">{clip.blurStrength || 18}px</span>
                  </div>
                  <input
                    type="range"
                    min="6"
                    max="34"
                    value={clip.blurStrength || 18}
                    onChange={(e) => onUpdate(clip.id, { blurStrength: parseInt(e.target.value, 10) })}
                    className="w-full accent-amber-400 h-1"
                  />
                </label>
              </div>
            )}

            {/* Filmora Diamond Keyframe Graph Editor + Smart Auto-Zoom */}
            <div className="space-y-2 pt-2 border-t border-[#272b33]">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-bold uppercase text-amber-300">◆ Keyframe &amp; Đồ thị ({(clip.keyframes || []).length})</span>
                <div className="flex items-center gap-1">
                  {clip.kind === "video" && (
                    <button
                      type="button"
                      onClick={() => {
                        const localT = Number(Math.max(0.2, Math.min(clip.duration - 1.2, playheadSec - clip.start)).toFixed(2));
                        const zIn = Number(Math.min(clip.duration, localT + 0.5).toFixed(2));
                        const zHold = Number(Math.min(clip.duration, localT + 2.2).toFixed(2));
                        const zOut = Number(Math.min(clip.duration, localT + 2.8).toFixed(2));
                        const autoKfs = [
                          { t: localT, x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 },
                          { t: zIn, x: clip.x ?? 0.5, y: clip.y ?? 0.5, scale: 1.65, rotation: 0, opacity: 1 },
                          { t: zHold, x: clip.x ?? 0.5, y: clip.y ?? 0.5, scale: 1.65, rotation: 0, opacity: 1 },
                          { t: zOut, x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 },
                        ];
                        onUpdate(clip.id, { keyframes: autoKfs, keyframeEasing: "ease-in-out" });
                      }}
                      title="Tự tạo hiệu ứng phóng to mượt 1.65x rồi thu lại (Screen Studio Auto-Zoom)"
                      className="px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 hover:bg-cyan-500/30 text-[9px] font-bold"
                    >
                      🔍 Auto-Zoom
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const localT = Number(Math.max(0, Math.min(clip.duration, playheadSec - clip.start)).toFixed(2));
                      const kf = {
                        t: localT,
                        x: clip.x ?? 0.5,
                        y: clip.y ?? 0.5,
                        scale: clip.scale ?? 1,
                        rotation: clip.rotation ?? 0,
                        opacity: clip.opacity ?? 1,
                      };
                      const rest = (clip.keyframes || []).filter((k) => Math.abs(k.t - localT) > 0.12);
                      onUpdate(clip.id, { keyframes: [...rest, kf].sort((a, b) => a.t - b.t) });
                    }}
                    className="px-2 py-0.5 rounded bg-amber-400/20 border border-amber-400/50 text-amber-200 hover:bg-amber-400/30 text-[10px] font-bold"
                  >
                    + ◆ Mốc
                  </button>
                </div>
              </div>

              <label className="block space-y-1 text-slate-400">
                <span>Đường cong tốc độ (Graph Easing)</span>
                <select
                  value={clip.keyframeEasing || "ease-in-out"}
                  onChange={(e) => onUpdate(clip.id, { keyframeEasing: e.target.value })}
                  className="w-full rounded bg-[#121418] border border-[#2d323c] px-1.5 py-1 text-white"
                >
                  {KEYFRAME_EASING_CURVES.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>

              {(clip.keyframes || []).length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {clip.keyframes.map((k, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#121418] border border-amber-400/35 text-[10px] text-amber-200 tabular-nums"
                    >
                      ◆ {k.t}s
                      <button
                        type="button"
                        onClick={() =>
                          onUpdate(clip.id, { keyframes: clip.keyframes.filter((_, i) => i !== idx) })
                        }
                        className="text-slate-500 hover:text-rose-400 font-bold"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* AI Portrait Cutout (No Green Screen) & AI Chroma Key */}
            {String(clip.track || "").startsWith("overlay") && (
              <div className="space-y-2.5 pt-2 border-t border-[#272b33]">
                {/* AI Portrait Cutout */}
                <div className="space-y-1.5 rounded-lg bg-[#121418] border border-cyan-500/30 p-2">
                  <label className="flex items-center gap-1.5 cursor-pointer font-bold text-cyan-300">
                    <input
                      type="checkbox"
                      checked={Boolean(clip.aiCutout?.enabled)}
                      onChange={(e) =>
                        onUpdate(clip.id, {
                          aiCutout: { ...(clip.aiCutout || { threshold: 48, feather: 24 }), enabled: e.target.checked },
                        })
                      }
                      className="accent-cyan-400"
                    />
                    <Sparkles className="w-3 h-3" /> AI Tách nền (Không cần phông xanh)
                  </label>
                  {clip.aiCutout?.enabled && (
                    <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400">
                      <label className="space-y-0.5">
                        <span>Ngưỡng: {clip.aiCutout.threshold ?? 48}</span>
                        <input
                          type="range"
                          min="15"
                          max="105"
                          value={clip.aiCutout.threshold ?? 48}
                          onChange={(e) =>
                            onUpdate(clip.id, { aiCutout: { ...clip.aiCutout, threshold: parseInt(e.target.value, 10) } })
                          }
                          className="w-full accent-cyan-400 h-1"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span>Làm mềm viền: {clip.aiCutout.feather ?? 24}</span>
                        <input
                          type="range"
                          min="6"
                          max="55"
                          value={clip.aiCutout.feather ?? 24}
                          onChange={(e) =>
                            onUpdate(clip.id, { aiCutout: { ...clip.aiCutout, feather: parseInt(e.target.value, 10) } })
                          }
                          className="w-full accent-cyan-400 h-1"
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* Chroma Key */}
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-[#00d2b8]">
                    <input
                      type="checkbox"
                      checked={Boolean(clip.chromaKey?.enabled)}
                      onChange={(e) =>
                        onUpdate(clip.id, {
                          chromaKey: { ...(clip.chromaKey || { keyColor: "#00b140", similarity: 0.36, smoothness: 0.14 }), enabled: e.target.checked },
                        })
                      }
                      className="accent-[#00d2b8]"
                    />
                    <Sparkles className="w-3 h-3" /> Tách phông xanh (Chroma Key)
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
                      className="w-full accent-[#00d2b8] h-1"
                    />
                  </label>
                )}
              </div>
            )}
          </>
        )}

        {tab === "audio" && (
          <div className="space-y-3 text-slate-400">
            <span className="text-[10px] font-bold uppercase text-[#00d2b8]">Điều chỉnh Âm thanh (Audio Pro)</span>
            <label className="block space-y-1">
              <div className="flex justify-between">
                <span>Âm lượng clip</span>
                <span className="text-[#00d2b8] font-bold">{Math.round((clip.volume ?? 1) * 100)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={clip.volume ?? 1}
                onChange={(e) => onUpdate(clip.id, { volume: parseFloat(e.target.value) })}
                className="w-full accent-[#00d2b8] h-1"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between">
                <span>Fade-In / Fade-Out</span>
                <span className="text-slate-200 tabular-nums">{(clip.audioFade ?? 0).toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min="0"
                max="3"
                step="0.2"
                value={clip.audioFade ?? 0}
                onChange={(e) => onUpdate(clip.id, { audioFade: parseFloat(e.target.value) })}
                className="w-full accent-[#00d2b8] h-1"
              />
            </label>
            {clip.serverMediaId && (
              <div className="space-y-1.5 pt-1">
                <button
                  type="button"
                  disabled={isDenoising}
                  onClick={() => onDenoiseClip?.(clip)}
                  className="w-full py-1.5 rounded-lg bg-[#00d2b8]/15 border border-[#00d2b8]/50 text-[#00d2b8] hover:bg-[#00d2b8]/25 font-bold text-[11px] transition disabled:opacity-50"
                >
                  {isDenoising ? "Đang xử lý âm thanh FFmpeg..." : "✨ Khử ồn & Chuẩn hóa giọng nói"}
                </button>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={isDenoising}
                    onClick={() => onSeparateStem?.(clip, "vocals")}
                    className="py-1.5 px-2 rounded-lg bg-cyan-500/15 border border-cyan-400/45 text-cyan-200 hover:bg-cyan-500/25 font-bold text-[10px] disabled:opacity-50"
                  >
                    🎤 Tách Giọng nói
                  </button>
                  <button
                    type="button"
                    disabled={isDenoising}
                    onClick={() => onSeparateStem?.(clip, "instrumental")}
                    className="py-1.5 px-2 rounded-lg bg-amber-500/15 border border-amber-400/45 text-amber-200 hover:bg-amber-500/25 font-bold text-[10px] disabled:opacity-50"
                  >
                    🎵 Tách Nhạc nền
                  </button>
                </div>
                <button
                  type="button"
                  disabled={isDenoising}
                  onClick={() => onDetectBeats?.(clip)}
                  className="w-full py-1.5 rounded-lg bg-fuchsia-500/15 border border-fuchsia-400/45 text-fuchsia-200 hover:bg-fuchsia-500/25 font-bold text-[11px] disabled:opacity-50"
                >
                  🥁 Tự bắt nhịp Beat (Auto Beat-Sync)
                </button>
              </div>
            )}
            {/* 3-Band EQ Mixer */}
            <div className="space-y-1.5 pt-2 border-t border-[#272b33]">
              <span className="text-[10px] font-bold uppercase text-amber-300">Equalizer 3-Band (Bass / Mid / Treble)</span>
              {[
                { k: "eqBass", label: "Bass (Âm trầm)" },
                { k: "eqMid", label: "Mid (Giọng nói)" },
                { k: "eqTreble", label: "Treble (Độ sáng)" },
              ].map((b) => (
                <label key={b.k} className="block space-y-0.5 text-[10px]">
                  <div className="flex justify-between">
                    <span>{b.label}</span>
                    <span className="text-[#00d2b8] tabular-nums">{clip[b.k] ?? 0} dB</span>
                  </div>
                  <input
                    type="range"
                    min="-12"
                    max="12"
                    step="1"
                    value={clip[b.k] ?? 0}
                    onChange={(e) => onUpdate(clip.id, { [b.k]: parseInt(e.target.value, 10) })}
                    className="w-full accent-[#00d2b8] h-1"
                  />
                </label>
              ))}
            </div>
            <p className="text-[10px] text-slate-500 leading-relaxed pt-2 border-t border-[#272b33]">
              Mẹo Filmora: Bật <b>Audio Ducking</b> trong tab Hiệu ứng để tự động hạ nhỏ nhạc nền xuống 28% mỗi khi giọng đọc AI hoặc thuyết minh vang lên.
            </p>
          </div>
        )}

        {tab === "color" && (
          <div className="space-y-2.5 text-slate-400">
            <VideoScopesPanel sourceCanvasRef={sourceCanvasRef} />
            <ColorGradingPanel clip={clip} onUpdate={onUpdate} />
            <span className="text-[10px] font-bold uppercase text-[#00d2b8] block pt-1">Bộ lọc LUT (18) &amp; Chỉnh màu</span>
            <div className="grid grid-cols-2 gap-1.5">
              {COLOR_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => updateColor(p)}
                  className="px-2 py-1.5 rounded bg-[#121418] hover:border-[#00d2b8] border border-[#2d323c] text-[10px] text-slate-200 truncate text-left transition"
                >
                  {p.name}
                </button>
              ))}
            </div>
            {/* Custom .CUBE 3D LUT Loader */}
            <div className="rounded-lg bg-[#121418] border border-[#2d323c] p-2 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-amber-300">3D LUT chuẩn (.cube)</span>
                <label className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#00d2b8]/15 border border-[#00d2b8]/45 text-[#00d2b8] text-[10px] font-bold cursor-pointer">
                  <Upload className="w-3 h-3" /> Nạp .cube
                  <input
                    type="file"
                    accept=".cube"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      try {
                        const lut = parseCubeLut(await f.text(), f.name);
                        onUpdate(clip.id, { customLut: lut, customLutIntensity: 0.85 });
                      } catch {}
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
              {clip.customLut && (
                <div className="space-y-1 text-[10px]">
                  <div className="flex items-center justify-between text-emerald-300">
                    <span className="truncate">✓ {clip.customLut.name}</span>
                    <button
                      type="button"
                      onClick={() => onUpdate(clip.id, { customLut: null })}
                      className="text-rose-400 font-bold"
                    >
                      Gỡ
                    </button>
                  </div>
                  <input
                    type="range"
                    min="0.1"
                    max="1"
                    step="0.05"
                    value={clip.customLutIntensity ?? 0.85}
                    onChange={(e) => onUpdate(clip.id, { customLutIntensity: parseFloat(e.target.value) })}
                    className="w-full accent-amber-400 h-1"
                  />
                </div>
              )}
            </div>

            {[
              { k: "brightness", label: "Độ phơi sáng (Brightness)", min: 50, max: 160 },
              { k: "contrast", label: "Độ tương phản (Contrast)", min: 50, max: 180 },
              { k: "saturate", label: "Độ bão hòa (Saturation)", min: 0, max: 200 },
              { k: "vibrance", label: "Độ rực màu (Vibrance)", min: -50, max: 80 },
              { k: "temperature", label: "Nhiệt độ màu (Warm/Cool)", min: -60, max: 60 },
              { k: "tint", label: "Sắc độ (Tint)", min: -40, max: 40 },
              { k: "hue", label: "Tông màu (Hue Shift)", min: -60, max: 60 },
              { k: "sepia", label: "Ấm cổ điển (Sepia)", min: 0, max: 100 },
            ].map((s) => (
              <label key={s.k} className="block space-y-0.5">
                <div className="flex justify-between">
                  <span>{s.label}</span>
                  <span className="text-[#00d2b8] tabular-nums">{color[s.k] ?? 0}</span>
                </div>
                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  value={color[s.k] ?? (s.k === "brightness" || s.k === "contrast" || s.k === "saturate" ? 100 : 0)}
                  onChange={(e) => updateColor({ [s.k]: parseInt(e.target.value, 10) })}
                  className="w-full accent-[#00d2b8] h-1"
                />
              </label>
            ))}
          </div>
        )}

        {tab === "speed" && (
          <div className="space-y-3 text-slate-400">
            <span className="text-[10px] font-bold uppercase text-[#00d2b8]">Tốc độ đều &amp; Speed Ramping</span>
            <label className="block space-y-1">
              <div className="flex justify-between">
                <span>Tốc độ phát (Uniform Speed)</span>
                <span className="text-[#00d2b8] font-bold tabular-nums">{(clip.speed ?? 1).toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min="0.25"
                max="4"
                step="0.25"
                value={clip.speed ?? 1}
                onChange={(e) => onUpdate(clip.id, { speed: parseFloat(e.target.value) })}
                className="w-full accent-[#00d2b8] h-1"
              />
            </label>
            <div className="space-y-1.5 pt-2 border-t border-[#272b33]">
              {clip.serverMediaId && clip.kind === "video" && (
                <button
                  type="button"
                  disabled={isDenoising}
                  onClick={() => onReverseClip?.(clip)}
                  className="w-full py-1.5 rounded-lg bg-amber-500/15 border border-amber-400/45 text-amber-200 hover:bg-amber-500/25 font-bold text-xs mb-2 disabled:opacity-50"
                >
                  ⏪ Phát ngược Clip (Reverse Video + Audio)
                </button>
              )}
              <span className="text-[10px] font-bold text-slate-300">Speed Ramping Presets (Filmora 14)</span>
              {SPEED_RAMP_PRESETS.map((r) => {
                const act = (clip.speedRamp || "normal") === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onUpdate(clip.id, { speedRamp: r.id })}
                    className={`w-full px-2.5 py-1.5 rounded border text-left text-[11px] transition ${
                      act
                        ? "bg-[#00d2b8]/15 border-[#00d2b8] text-[#00d2b8] font-bold"
                        : "bg-[#121418] border-[#2d323c] text-slate-300 hover:border-slate-500"
                    }`}
                  >
                    {r.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
