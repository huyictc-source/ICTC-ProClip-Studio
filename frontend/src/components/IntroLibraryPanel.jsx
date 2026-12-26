import React, { useState } from "react";
import { Plus, Sparkles, Upload } from "lucide-react";
import { INTRO_TEMPLATES } from "../data/introTemplates";

export default function IntroLibraryPanel({ onInsertIntro }) {
  const [selectedTpl, setSelectedTpl] = useState(INTRO_TEMPLATES[0]);
  const [title, setTitle] = useState(INTRO_TEMPLATES[0].defaultTitle);
  const [subtitle, setSubtitle] = useState(INTRO_TEMPLATES[0].defaultSubtitle);
  const [primaryColor, setPrimaryColor] = useState(INTRO_TEMPLATES[0].primary);
  const [accentColor, setAccentColor] = useState(INTRO_TEMPLATES[0].accent);
  const [duration, setDuration] = useState(INTRO_TEMPLATES[0].duration);
  const [logoUrl, setLogoUrl] = useState("");
  const [logoName, setLogoName] = useState("");

  const pickTemplate = (tpl) => {
    setSelectedTpl(tpl);
    setTitle(tpl.defaultTitle);
    setSubtitle(tpl.defaultSubtitle);
    setPrimaryColor(tpl.primary);
    setAccentColor(tpl.accent);
    setDuration(tpl.duration);
  };

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoUrl(URL.createObjectURL(file));
    setLogoName(file.name);
  };

  const handleAdd = () => {
    onInsertIntro({
      templateId: selectedTpl.id,
      name: `Intro: ${selectedTpl.name}`,
      title,
      subtitle,
      primaryColor,
      accentColor,
      duration,
      logoUrl,
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5" /> Thư viện 8 Mẫu Intro ICTC
        </span>
      </div>

      {/* 8 Visual Intro Template Cards */}
      <div className="grid grid-cols-2 gap-1.5">
        {INTRO_TEMPLATES.map((tpl) => {
          const active = tpl.id === selectedTpl.id;
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => pickTemplate(tpl)}
              className={`rounded-lg overflow-hidden border text-left transition ${
                active
                  ? "border-cyan-400 ring-1 ring-cyan-400/50 shadow-md shadow-cyan-500/20"
                  : "border-slate-800 hover:border-slate-600"
              }`}
            >
              <div
                className="h-12 px-2 py-1.5 flex flex-col justify-between relative"
                style={{ background: `linear-gradient(135deg, ${tpl.bg1}, ${tpl.bg2})` }}
              >
                <span
                  className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-950/70 w-fit"
                  style={{ color: tpl.primary }}
                >
                  {tpl.category}
                </span>
                <div className="h-1 w-10 rounded-full" style={{ backgroundColor: tpl.accent }} />
              </div>
              <div className="px-2 py-1.5 bg-slate-950/90">
                <p className="text-[11px] font-bold text-white truncate">{tpl.name}</p>
                <p className="text-[9px] text-slate-400">{tpl.duration}s • Motion 60fps</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Intro Customizer */}
      <div className="rounded-xl bg-slate-950/75 border border-cyan-500/20 p-2.5 space-y-2 text-[11px]">
        <label className="block space-y-1">
          <span className="text-slate-400">Tiêu đề Intro</span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-md bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white focus:border-cyan-400 outline-none"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-slate-400">Slogan / Phụ đề dưới</span>
          <input
            type="text"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            className="w-full rounded-md bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white focus:border-cyan-400 outline-none"
          />
        </label>

        <div className="grid grid-cols-3 gap-2 items-center">
          <label className="space-y-1">
            <span className="text-slate-400 block">Màu chính</span>
            <input
              type="color"
              value={primaryColor}
              onChange={(e) => setPrimaryColor(e.target.value)}
              className="w-full h-7 rounded bg-transparent cursor-pointer"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400 block">Màu nhấn</span>
            <input
              type="color"
              value={accentColor}
              onChange={(e) => setAccentColor(e.target.value)}
              className="w-full h-7 rounded bg-transparent cursor-pointer"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400 block">Thời lượng</span>
            <input
              type="number"
              min="2"
              max="10"
              step="0.5"
              value={duration}
              onChange={(e) => setDuration(Math.max(2, Math.min(10, parseFloat(e.target.value || "4"))))}
              className="w-full rounded-md bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-white tabular-nums"
            />
          </label>
        </div>

        <label className="flex items-center justify-center gap-1.5 border border-dashed border-slate-700 hover:border-cyan-400 rounded-lg py-1.5 px-2 text-slate-300 cursor-pointer">
          <Upload className="w-3.5 h-3.5 text-cyan-300" />
          <span className="truncate">{logoName || "Tải Logo PNG thương hiệu (tùy chọn)"}</span>
          <input type="file" accept="image/png,image/webp,image/jpeg" onChange={handleLogoUpload} className="hidden" />
        </label>

        <button
          type="button"
          onClick={handleAdd}
          className="w-full py-2 rounded-lg gold-glow-btn text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 hover:brightness-110 transition"
        >
          <Plus className="w-4 h-4" /> Chèn Intro vào đầu Timeline
        </button>
      </div>
    </div>
  );
}
