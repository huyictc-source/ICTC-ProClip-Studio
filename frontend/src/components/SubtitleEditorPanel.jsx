import React from "react";
import { AlignCenter, Download, Plus, Subtitles, Trash2, Upload } from "lucide-react";

export default function SubtitleEditorPanel({
  subtitleSource,
  onSourceChange,
  cues,
  onUpdateCue,
  onAddCue,
  onRemoveCue,
  onAutoAlignFromScript,
  onImportSrt,
  onExportSrt,
  subStyle,
  onSubStyleChange,
  subPosition,
  onSubPositionChange,
  subFontScale,
  onSubFontScaleChange,
  subOffsetMs,
  onSubOffsetChange,
  hasClip,
}) {
  return (
    <section className="glass-panel p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
          <Subtitles className="w-3.5 h-3.5" /> Phụ đề Thông minh ({cues.length} câu)
        </h2>

        <div className="flex bg-slate-950 rounded-lg p-0.5 border border-slate-800 text-[10px]">
          <button
            type="button"
            onClick={() => onSourceChange("tts")}
            className={`px-2 py-0.5 rounded-md font-semibold transition ${
              subtitleSource === "tts" ? "bg-cyan-500 text-slate-950" : "text-slate-400 hover:text-white"
            }`}
          >
            Theo giọng AI
          </button>
          <button
            type="button"
            onClick={() => onSourceChange("custom")}
            className={`px-2 py-0.5 rounded-md font-semibold transition ${
              subtitleSource === "custom" ? "bg-amber-400 text-slate-950" : "text-slate-400 hover:text-white"
            }`}
          >
            Bảng phụ đề / Clip
          </button>
        </div>
      </div>

      {/* Style, Position, Font Scale & Audio Sync Offset */}
      <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400">
        <label className="space-y-1">
          <span>Kiểu phụ đề</span>
          <select
            value={subStyle}
            onChange={(e) => onSubStyleChange(e.target.value)}
            className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs text-white"
          >
            <option value="karaoke">Karaoke Highlight (Tô từng từ)</option>
            <option value="glass">Broadcast Glass (Kính mờ)</option>
            <option value="tiktok">TikTok Bold (Viền đen nổi)</option>
          </select>
        </label>

        <label className="space-y-1">
          <span>Vị trí canh chỉnh</span>
          <select
            value={subPosition}
            onChange={(e) => onSubPositionChange(e.target.value)}
            className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs text-white"
          >
            <option value="bottom">Dưới cùng (Chuẩn)</option>
            <option value="middle">Giữa khung</option>
            <option value="top">Phía trên</option>
          </select>
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3 text-[11px] text-slate-400">
        <label className="space-y-1">
          <div className="flex justify-between">
            <span>Cỡ chữ</span>
            <span className="text-cyan-300 font-semibold">{Math.round(subFontScale * 100)}%</span>
          </div>
          <input
            type="range"
            min="0.75"
            max="1.4"
            step="0.05"
            value={subFontScale}
            onChange={(e) => onSubFontScaleChange(parseFloat(e.target.value))}
            className="w-full accent-cyan-400 h-1"
          />
        </label>

        <label className="space-y-1">
          <div className="flex justify-between">
            <span>Canh lệch tiếng</span>
            <span className="text-amber-300 font-semibold tabular-nums">
              {subOffsetMs > 0 ? `+${subOffsetMs}` : subOffsetMs}ms
            </span>
          </div>
          <input
            type="range"
            min="-500"
            max="500"
            step="25"
            value={subOffsetMs}
            onChange={(e) => onSubOffsetChange(parseInt(e.target.value, 10))}
            className="w-full accent-amber-400 h-1"
          />
        </label>
      </div>

      {/* Action Buttons: Auto-Align, Import SRT, Export SRT, Add Cue */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-800/80">
        <button
          type="button"
          onClick={onAutoAlignFromScript}
          className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 hover:bg-cyan-500/25 text-[11px] font-semibold"
          title="Tự động chia kịch bản hiện tại thành các câu phụ đề canh đều theo thời lượng clip"
        >
          <AlignCenter className="w-3 h-3" /> Canh đều theo {hasClip ? "clip" : "kịch bản"}
        </button>

        <label className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900 border border-slate-700 text-slate-300 hover:text-white text-[11px] cursor-pointer">
          <Upload className="w-3 h-3" /> Nạp .SRT
          <input type="file" accept=".srt,.txt" onChange={onImportSrt} className="hidden" />
        </label>

        <button
          type="button"
          disabled={!cues.length}
          onClick={onExportSrt}
          className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900 border border-slate-700 text-slate-300 hover:text-amber-300 text-[11px] disabled:opacity-40"
        >
          <Download className="w-3 h-3" /> Xuất .SRT
        </button>

        <button
          type="button"
          onClick={onAddCue}
          className="ml-auto flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[11px]"
        >
          <Plus className="w-3 h-3" /> Thêm câu
        </button>
      </div>

      {/* Editable Cue List (shown when in custom/clip mode or when cues exist) */}
      {subtitleSource === "custom" && (
        <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
          {cues.length === 0 ? (
            <p className="text-[11px] text-slate-500 py-2 text-center">
              Chưa có câu phụ đề. Bấm “Tự động tạo phụ đề từ tiếng clip (Whisper)”, “Canh đều” hoặc “Nạp .SRT”.
            </p>
          ) : (
            cues.map((cue, idx) => (
              <div
                key={cue.id}
                className="rounded-lg bg-slate-950/75 border border-slate-800 p-2 space-y-1.5"
              >
                <div className="flex items-center gap-1.5 text-[10px]">
                  <span className="text-cyan-400 font-bold w-6">#{idx + 1}</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={(cue.start_ms / 1000).toFixed(1)}
                    onChange={(e) =>
                      onUpdateCue(cue.id, { start_ms: Math.max(0, Math.round(parseFloat(e.target.value || "0") * 1000)) })
                    }
                    className="w-14 rounded bg-slate-900 border border-slate-700 px-1.5 py-0.5 text-slate-200 tabular-nums"
                    title="Giây bắt đầu"
                  />
                  <span className="text-slate-500">→</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={(cue.end_ms / 1000).toFixed(1)}
                    onChange={(e) =>
                      onUpdateCue(cue.id, { end_ms: Math.max(0, Math.round(parseFloat(e.target.value || "0") * 1000)) })
                    }
                    className="w-14 rounded bg-slate-900 border border-slate-700 px-1.5 py-0.5 text-slate-200 tabular-nums"
                    title="Giây kết thúc"
                  />
                  <span className="text-slate-500">s</span>
                  <button
                    type="button"
                    onClick={() => onRemoveCue(cue.id)}
                    className="ml-auto text-slate-500 hover:text-rose-400"
                    title="Xóa câu"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
                <input
                  type="text"
                  value={cue.text}
                  onChange={(e) => onUpdateCue(cue.id, { text: e.target.value })}
                  className="w-full rounded bg-slate-900/90 border border-slate-800 px-2 py-1 text-xs text-white focus:border-cyan-400 outline-none"
                />
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}
