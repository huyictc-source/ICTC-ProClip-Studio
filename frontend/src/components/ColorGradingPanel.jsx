import React, { useState } from "react";
import { RotateCcw } from "lucide-react";

const CURVE_CHANNELS = [
  { id: "rgb", label: "RGB", stroke: "#f8fafc" },
  { id: "r", label: "R", stroke: "#f43f5e" },
  { id: "g", label: "G", stroke: "#22c55e" },
  { id: "b", label: "B", stroke: "#38bdf8" },
];

const HSL_BANDS = [
  { id: "red", color: "#ef4444", label: "Đỏ" },
  { id: "orange", color: "#f97316", label: "Cam" },
  { id: "yellow", color: "#eab308", label: "Vàng" },
  { id: "green", color: "#22c55e", label: "Lục" },
  { id: "cyan", color: "#06b6d4", label: "Lơ" },
  { id: "blue", color: "#3b82f6", label: "Lam" },
  { id: "purple", color: "#a855f7", label: "Tím" },
  { id: "magenta", color: "#ec4899", label: "Hồng" },
];

function ColorWheel({ label, value = { x: 0, y: 0 }, onChange }) {
  const handlePointer = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width - 0.5) * 2));
    const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height - 0.5) * 2));
    onChange({ x: Number(nx.toFixed(2)), y: Number(ny.toFixed(2)) });
  };

  return (
    <div className="flex flex-col items-center gap-1">
      <div
        onPointerDown={(e) => {
          handlePointer(e);
          const onMove = (ev) => handlePointer({ currentTarget: e.currentTarget, clientX: ev.clientX, clientY: ev.clientY });
          const onUp = () => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
          };
          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
        }}
        className="w-16 h-16 rounded-full relative cursor-crosshair border border-slate-600 shadow-inner"
        style={{
          background:
            "conic-gradient(from 0deg, #ef4444, #eab308, #22c55e, #06b6d4, #3b82f6, #ec4899, #ef4444)",
        }}
      >
        <div
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{ background: "radial-gradient(circle, rgba(24,27,32,0.88) 0%, rgba(24,27,32,0.12) 100%)" }}
        />
        <div
          style={{
            left: `${50 + (value.x || 0) * 42}%`,
            top: `${50 + (value.y || 0) * 42}%`,
          }}
          className="w-2.5 h-2.5 -ml-1.5 -mt-1.5 rounded-full bg-white border border-slate-950 shadow absolute pointer-events-none"
        />
      </div>
      <span className="text-[9px] text-slate-400">{label}</span>
    </div>
  );
}

// Pro Color Grading Suite (RGB Curves + 3-Way Color Wheels + 8-Band HSL)
export default function ColorGradingPanel({ clip, onUpdate }) {
  const [section, setSection] = useState("curves"); // "curves" | "wheels" | "hsl"
  const [curveCh, setCurveCh] = useState("rgb");
  const [hslBand, setHslBand] = useState("red");

  const curves = clip.colorCurves || {
    enabled: false,
    rgb: [[0, 0], [0.25, 0.25], [0.5, 0.5], [0.75, 0.75], [1, 1]],
  };
  const activePts = curves[curveCh] || [[0, 0], [0.25, 0.25], [0.5, 0.5], [0.75, 0.75], [1, 1]];

  const updateCurvePoint = (idx, nextY) => {
    const pts = activePts.map((p, i) => (i === idx ? [p[0], Math.max(0, Math.min(1, Number(nextY.toFixed(2))))] : p));
    onUpdate(clip.id, { colorCurves: { ...curves, enabled: true, [curveCh]: pts } });
  };

  const wheels = clip.colorWheels || { enabled: false, shadows: { x: 0, y: 0 }, midtones: { x: 0, y: 0 }, highlights: { x: 0, y: 0 } };
  const hsl = clip.hsl || {};
  const bandVal = hsl[hslBand] || { h: 0, s: 0, l: 0 };

  const chMeta = CURVE_CHANNELS.find((c) => c.id === curveCh) || CURVE_CHANNELS[0];
  const polyPoints = activePts.map(([x, y]) => `${(x * 180).toFixed(1)},${((1 - y) * 110).toFixed(1)}`).join(" ");

  return (
    <div className="rounded-lg bg-[#121418] border border-[#2d323c] p-2 space-y-2">
      <div className="flex items-center justify-between gap-1">
        <div className="flex gap-1 text-[9.5px] font-bold">
          {[
            { id: "curves", label: "Curves" },
            { id: "wheels", label: "Color Wheels" },
            { id: "hsl", label: "HSL 8-Band" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              className={`px-2 py-0.5 rounded ${
                section === t.id ? "bg-[#00d2b8] text-slate-950" : "bg-[#181b20] text-slate-400 hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => onUpdate(clip.id, { colorCurves: null, colorWheels: null, hsl: null })}
          title="Đặt lại Curves / Wheels / HSL"
          className="text-slate-500 hover:text-rose-400"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
      </div>

      {section === "curves" && (
        <div className="space-y-1.5">
          <div className="flex gap-1">
            {CURVE_CHANNELS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCurveCh(c.id)}
                className={`flex-1 py-0.5 rounded text-[9.5px] font-bold border ${
                  curveCh === c.id ? "border-white text-white" : "border-slate-800 text-slate-500"
                }`}
                style={{ color: curveCh === c.id ? c.stroke : undefined }}
              >
                {c.label}
              </button>
            ))}
          </div>
          <svg viewBox="0 0 180 110" className="w-full h-24 bg-slate-950 rounded border border-slate-800">
            <line x1="0" y1="110" x2="180" y2="0" stroke="rgba(148,163,184,0.22)" strokeDasharray="3 3" />
            <line x1="60" y1="0" x2="60" y2="110" stroke="rgba(148,163,184,0.12)" />
            <line x1="120" y1="0" x2="120" y2="110" stroke="rgba(148,163,184,0.12)" />
            <polyline fill="none" stroke={chMeta.stroke} strokeWidth="2" points={polyPoints} />
            {activePts.map(([x, y], i) => (
              <circle key={i} cx={x * 180} cy={(1 - y) * 110} r="3.5" fill={chMeta.stroke} stroke="#020617" />
            ))}
          </svg>
          <div className="grid grid-cols-3 gap-1.5 text-[9.5px] text-slate-400">
            {[
              { idx: 1, label: "Vùng tối" },
              { idx: 2, label: "Trung tính" },
              { idx: 3, label: "Vùng sáng" },
            ].map((pt) => (
              <label key={pt.idx} className="space-y-0.5">
                <span>{pt.label}</span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.02"
                  value={activePts[pt.idx]?.[1] ?? pt.idx * 0.25}
                  onChange={(e) => updateCurvePoint(pt.idx, parseFloat(e.target.value))}
                  className="w-full accent-[#00d2b8] h-1"
                />
              </label>
            ))}
          </div>
        </div>
      )}

      {section === "wheels" && (
        <div className="flex items-center justify-around py-1">
          <ColorWheel
            label="Shadows"
            value={wheels.shadows}
            onChange={(v) => onUpdate(clip.id, { colorWheels: { ...wheels, enabled: true, shadows: v } })}
          />
          <ColorWheel
            label="Midtones"
            value={wheels.midtones}
            onChange={(v) => onUpdate(clip.id, { colorWheels: { ...wheels, enabled: true, midtones: v } })}
          />
          <ColorWheel
            label="Highlights"
            value={wheels.highlights}
            onChange={(v) => onUpdate(clip.id, { colorWheels: { ...wheels, enabled: true, highlights: v } })}
          />
        </div>
      )}

      {section === "hsl" && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-1">
            {HSL_BANDS.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setHslBand(b.id)}
                title={b.label}
                className={`w-5 h-5 rounded-full border-2 transition ${
                  hslBand === b.id ? "border-white scale-110" : "border-transparent opacity-70"
                }`}
                style={{ backgroundColor: b.color }}
              />
            ))}
          </div>
          {[
            { k: "h", label: "Sắc độ (Hue)", min: -45, max: 45 },
            { k: "s", label: "Bão hòa (Sat)", min: -80, max: 80 },
            { k: "l", label: "Độ sáng (Lum)", min: -50, max: 50 },
          ].map((s) => (
            <label key={s.k} className="block space-y-0.5 text-[10px] text-slate-400">
              <div className="flex justify-between">
                <span>{s.label}</span>
                <span className="text-[#00d2b8] tabular-nums">{bandVal[s.k] || 0}</span>
              </div>
              <input
                type="range"
                min={s.min}
                max={s.max}
                value={bandVal[s.k] || 0}
                onChange={(e) =>
                  onUpdate(clip.id, {
                    hsl: { ...hsl, [hslBand]: { ...bandVal, [s.k]: parseInt(e.target.value, 10) } },
                  })
                }
                className="w-full accent-[#00d2b8] h-1"
              />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
