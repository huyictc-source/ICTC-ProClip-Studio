import React, { useEffect, useState } from "react";
import { Check, Sparkles, User } from "lucide-react";

// In-memory cache of chroma-keyed dark-studio portrait thumbnails (avoids green squares in UI)
const thumbCache = new Map();

function hexToRgb(hex) {
  const clean = (hex || "#00ee00").replace("#", "");
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgb2cbcr(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  return [
    -0.168736 * rn - 0.331264 * gn + 0.5 * bn,
    0.5 * rn - 0.418688 * gn - 0.081312 * bn,
  ];
}

function keyThumbnailToDataUrl(img, keyColor) {
  const w = 132;
  const h = 176;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  // Slight head-and-shoulders crop for crisp studio card framing
  ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight * 0.88, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const [kr, kg, kb] = hexToRgb(keyColor || "#00ee00");
  const [kcb, kcr] = rgb2cbcr(kr, kg, kb);

  const edge0 = 0.21;
  const edge1 = 0.31;

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const [cb, cr] = rgb2cbcr(r, g, b);
    const dist = Math.hypot(cb - kcb, cr - kcr);

    let mask = (dist - edge0) / (edge1 - edge0);
    if (mask <= 0) {
      d[i + 3] = 0;
      continue;
    }
    if (mask > 1) mask = 1;

    // Smoothstep
    mask = mask * mask * (3 - 2 * mask);
    d[i + 3] = Math.round(d[i + 3] * mask);

    // Despill green fringe
    const greenExcess = g - Math.max(r, b);
    if (greenExcess > 6) {
      d[i + 1] = Math.round(g - greenExcess * 0.88);
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return c.toDataURL("image/png");
}

function StudioThumb({ character }) {
  const [src, setSrc] = useState(() => thumbCache.get(character.id) || "");

  useEffect(() => {
    if (character.type !== "realistic" || !character.imageUrl) return;
    if (thumbCache.has(character.id)) {
      setSrc(thumbCache.get(character.id));
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;
      try {
        const url = keyThumbnailToDataUrl(img, character.keyColor);
        thumbCache.set(character.id, url);
        setSrc(url);
      } catch {
        setSrc(character.imageUrl);
      }
    };
    img.src = character.imageUrl;
    return () => {
      cancelled = true;
    };
  }, [character.id, character.imageUrl, character.keyColor, character.type]);

  if (character.type === "cyber") {
    return (
      <div
        className="w-full h-full flex flex-col items-center justify-center relative overflow-hidden"
        style={{ background: character.thumbBg }}
      >
        <div className="w-11 h-11 rounded-full border border-cyan-400/60 bg-cyan-500/15 flex items-center justify-center shadow-lg shadow-cyan-500/25">
          <Sparkles className="w-5 h-5 text-cyan-300" />
        </div>
        <span className="mt-1.5 text-[9px] font-semibold tracking-wider text-cyan-300/80 uppercase">
          Hologram 2D
        </span>
      </div>
    );
  }

  return (
    <div
      className="w-full h-full relative overflow-hidden flex items-end justify-center"
      style={{ background: character.thumbBg }}
    >
      {src ? (
        <img
          src={src}
          alt={character.name}
          className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
          draggable={false}
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-slate-600">
          <User className="w-6 h-6 animate-pulse" />
        </div>
      )}
    </div>
  );
}

export default function CharacterGallery({
  characters,
  selectedId,
  onSelect,
  avatarScale,
  onScaleChange,
  rimStrength,
  onRimChange,
  disabled,
}) {
  const [genderFilter, setGenderFilter] = useState("all"); // all | Nữ | Nam

  const filtered =
    genderFilter === "all"
      ? characters
      : characters.filter((c) => c.gender === genderFilter);

  return (
    <div className="space-y-2.5 pt-1">
      {/* Header + Gender Filter */}
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-slate-300">
          Thư viện MC 8K ({filtered.length})
        </span>
        <div className="flex items-center gap-1 bg-slate-950/90 p-0.5 rounded-lg border border-slate-800 text-[10px]">
          {[
            { id: "all", label: "Tất cả" },
            { id: "Nữ", label: "Nữ" },
            { id: "Nam", label: "Nam" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setGenderFilter(tab.id)}
              className={`px-2 py-0.5 rounded-md font-medium transition ${
                genderFilter === tab.id
                  ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Horizontal Scrollable Studio Portrait Cards */}
      <div className="flex gap-2 overflow-x-auto pb-1.5">
        {filtered.map((ch) => {
          const active = ch.id === selectedId;
          return (
            <button
              key={ch.id}
              type="button"
              disabled={disabled}
              onClick={() => onSelect(ch)}
              className={`group shrink-0 w-[96px] rounded-xl overflow-hidden border text-left transition-all relative ${
                active
                  ? "border-cyan-400 ring-2 ring-cyan-400/35 bg-slate-900 glass-card-active"
                  : "glass-card"
              } disabled:opacity-50`}
            >
              {/* Portrait Thumbnail */}
              <div className="w-full h-[108px] relative overflow-hidden">
                <StudioThumb character={ch} />

                {/* Top-left style badge */}
                <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-950/80 backdrop-blur-sm text-cyan-200 border border-white/10">
                  {ch.badge}
                </span>

                {/* Active checkmark */}
                {active && (
                  <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-cyan-400 text-slate-950 flex items-center justify-center shadow">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                )}

                {/* Bottom subtle gradient for legibility */}
                <div className="absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-slate-950 via-slate-950/60 to-transparent" />
              </div>

              {/* Character Name & Role */}
              <div className="px-2 py-1.5 bg-slate-950/95">
                <p className="text-[11px] font-bold text-white truncate leading-tight">
                  {ch.name}
                </p>
                <p className="text-[9px] text-slate-400 truncate mt-0.5">
                  {ch.role}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Compact Studio Tuning Sliders: Scale & Rim Light */}
      <div className="grid grid-cols-2 gap-3 pt-1 border-t border-slate-800/80 text-[11px] text-slate-400">
        <label className="space-y-1">
          <div className="flex justify-between">
            <span>Tỷ lệ nhân vật</span>
            <span className="text-cyan-300 font-semibold">{Math.round(avatarScale * 100)}%</span>
          </div>
          <input
            type="range"
            min="0.8"
            max="1.2"
            step="0.02"
            value={avatarScale}
            onChange={(e) => onScaleChange(parseFloat(e.target.value))}
            className="w-full accent-cyan-400 h-1.5"
          />
        </label>

        <label className="space-y-1">
          <div className="flex justify-between">
            <span>Viền sáng VFX</span>
            <span className="text-cyan-300 font-semibold">{Math.round(rimStrength * 100)}%</span>
          </div>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={rimStrength}
            onChange={(e) => onRimChange(parseFloat(e.target.value))}
            className="w-full accent-cyan-400 h-1.5"
          />
        </label>
      </div>
    </div>
  );
}
