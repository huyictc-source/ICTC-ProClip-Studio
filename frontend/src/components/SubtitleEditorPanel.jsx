import React, { useEffect, useState } from "react";
import {
  AlignCenter,
  Download,
  Film,
  Globe,
  Loader2,
  Play,
  Plus,
  Scissors,
  Sparkles,
  Subtitles,
  Trash2,
  Upload,
  Wand2,
} from "lucide-react";

export default function SubtitleEditorPanel({
  subtitleSource,
  onSourceChange,
  cues,
  onUpdateCue,
  onAddCue,
  onRemoveCue,
  onTextCutCue,
  onSeekToSec,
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
  dualLanguage = false,
  onDualLanguageChange,
  onTranslateSubtitles,
  isTranslating = false,
  hasClip,
  mediaBin = [],
  whisperConfig,
  onWhisperConfigChange,
  onTranscribeMedia,
  onBurnSubtitles,
  isBusyAI = false,
  isBurning = false,
  lastWhisperInfo = null,
}) {
  const playableMedia = mediaBin.filter((m) => m.kind === "video" || m.kind === "audio");
  const [selectedMediaId, setSelectedMediaId] = useState(playableMedia[0]?.id || "");
  const [translateTarget, setTranslateTarget] = useState("en");

  useEffect(() => {
    if (playableMedia.length && !playableMedia.some((m) => m.id === selectedMediaId)) {
      setSelectedMediaId(playableMedia[0].id);
    }
  }, [playableMedia, selectedMediaId]);

  const activeMedia = playableMedia.find((m) => m.id === selectedMediaId) || playableMedia[0] || null;
  const cfg = whisperConfig || {
    model: "base",
    language: "vi",
    task: "transcribe",
    useBatched: true,
    maxWords: 8,
    hotwords: "",
  };

  const patchCfg = (patch) => onWhisperConfigChange?.({ ...cfg, ...patch });

  return (
    <section className="glass-panel p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
          <Subtitles className="w-3.5 h-3.5" /> Phụ đề AI • Faster-Whisper ({cues.length} câu)
        </h2>
        {lastWhisperInfo && (
          <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-[9px] font-bold text-emerald-300">
            {lastWhisperInfo.model} • {String(lastWhisperInfo.language || "").toUpperCase()}
          </span>
        )}
      </div>

      {/* SYSTRAN/faster-whisper 1-Click Auto-Subtitle Engine */}
      <div className="rounded-xl bg-[#11151d] border border-[#00d2b8]/35 p-2.5 space-y-2 text-[11px]">
        <div className="flex items-center justify-between">
          <span className="font-bold text-[#00d2b8] flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5" /> Tạo phụ đề tự động (SYSTRAN/faster-whisper)
          </span>
          <label className="flex items-center gap-1 text-[10px] text-amber-300 cursor-pointer" title="BatchedInferencePipeline + Silero VAD tăng tốc 3-4x">
            <input
              type="checkbox"
              checked={Boolean(cfg.useBatched)}
              onChange={(e) => patchCfg({ useBatched: e.target.checked })}
              className="accent-[#00d2b8]"
            />
            Batched 4x
          </label>
        </div>

        {playableMedia.length > 0 ? (
          <select
            value={activeMedia?.id || ""}
            onChange={(e) => setSelectedMediaId(e.target.value)}
            className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs text-white"
          >
            {playableMedia.map((m) => (
              <option key={m.id} value={m.id}>
                🎬 {m.name} ({m.duration}s)
              </option>
            ))}
          </select>
        ) : (
          <p className="text-[10px] text-amber-300/90 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2 py-1.5">
            Chưa có clip trong Kho Media. Hãy vào tab <b>Media</b> để nạp video/audio trước khi tạo phụ đề tự động.
          </p>
        )}

        <div className="grid grid-cols-2 gap-1.5 text-[10px]">
          <label className="space-y-0.5 text-slate-400">
            <span>Mô hình AI</span>
            <select
              value={cfg.model}
              onChange={(e) => patchCfg({ model: e.target.value })}
              className="w-full rounded bg-slate-950 border border-slate-700 px-1.5 py-1 text-[11px] text-white"
            >
              <option value="tiny">Tiny (Siêu nhanh)</option>
              <option value="base">Base (Chuẩn)</option>
              <option value="small">Small (Chính xác)</option>
              <option value="medium">Medium (Rất chuẩn)</option>
              <option value="turbo">Large-v3-Turbo (Studio)</option>
            </select>
          </label>

          <label className="space-y-0.5 text-slate-400">
            <span>Ngôn ngữ nói</span>
            <select
              value={cfg.language}
              onChange={(e) => patchCfg({ language: e.target.value })}
              className="w-full rounded bg-slate-950 border border-slate-700 px-1.5 py-1 text-[11px] text-white"
            >
              <option value="vi">Tiếng Việt (vi)</option>
              <option value="auto">Tự nhận diện (auto)</option>
              <option value="en">English (en)</option>
              <option value="zh">Tiếng Trung (zh)</option>
              <option value="ja">Tiếng Nhật (ja)</option>
              <option value="ko">Tiếng Hàn (ko)</option>
            </select>
          </label>

          <label className="space-y-0.5 text-slate-400">
            <span>Số từ / câu</span>
            <select
              value={cfg.maxWords}
              onChange={(e) => patchCfg({ maxWords: parseInt(e.target.value, 10) })}
              className="w-full rounded bg-slate-950 border border-slate-700 px-1.5 py-1 text-[11px] text-white"
            >
              <option value={4}>4 từ (TikTok / Reels)</option>
              <option value={6}>6 từ (Shorts ngắn)</option>
              <option value={8}>8 từ (Chuẩn YouTube)</option>
              <option value={12}>12 từ (Bài giảng dài)</option>
            </select>
          </label>

          <label className="space-y-0.5 text-slate-400">
            <span>Tác vụ</span>
            <select
              value={cfg.task}
              onChange={(e) => patchCfg({ task: e.target.value })}
              className="w-full rounded bg-slate-950 border border-slate-700 px-1.5 py-1 text-[11px] text-white"
            >
              <option value="transcribe">Giữ nguyên ngôn ngữ</option>
              <option value="translate">Dịch sang Tiếng Anh</option>
            </select>
          </label>
        </div>

        <input
          type="text"
          value={cfg.hotwords || ""}
          onChange={(e) => patchCfg({ hotwords: e.target.value })}
          placeholder="Từ khóa ưu tiên (Hotwords): ICTC, AI, CapCut..."
          className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-[11px] text-white placeholder:text-slate-500 focus:border-[#00d2b8] outline-none"
        />

        <button
          type="button"
          disabled={!activeMedia || isBusyAI}
          onClick={() => activeMedia && onTranscribeMedia?.(activeMedia, cfg)}
          className="w-full py-1.5 rounded-lg f14-teal-btn font-black text-xs flex items-center justify-center gap-1.5 disabled:opacity-45"
        >
          {isBusyAI ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
          {isBusyAI ? "Faster-Whisper đang nhận diện..." : "Tạo phụ đề tự động vào Clip"}
        </button>

        {activeMedia?.kind === "video" && activeMedia?.serverMediaId && cues.length > 0 && (
          <button
            type="button"
            disabled={isBurning || isBusyAI}
            onClick={() => onBurnSubtitles?.(activeMedia)}
            className="w-full py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 font-bold text-[11px] flex items-center justify-center gap-1.5 disabled:opacity-45"
            title="Chèn cứng phụ đề ASS Karaoke trực tiếp vào file video gốc bằng FFmpeg (giữ nguyên độ phân giải HD/4K)"
          >
            {isBurning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Film className="w-3.5 h-3.5" />}
            {isBurning ? "FFmpeg đang chèn phụ đề cứng..." : "Xuất nhanh Clip + Phụ đề cứng (FFmpeg ASS)"}
          </button>
        )}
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
            <option value="pop">Pop / Bounce Viral (Phóng to từng từ)</option>
            <option value="tiktok">TikTok Bold (Viền đen nổi)</option>
            <option value="glass">Broadcast Glass (Kính mờ)</option>
            <option value="cinema">Cinema Classic (Điện ảnh)</option>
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

      {/* Dual-Language Auto-Translate Bar */}
      {cues.length > 0 && (
        <div className="rounded-lg bg-[#11151d] border border-cyan-500/25 p-2 flex flex-wrap items-center gap-1.5 text-[10px]">
          <label className="flex items-center gap-1 text-cyan-300 font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(dualLanguage)}
              onChange={(e) => onDualLanguageChange?.(e.target.checked)}
              className="accent-cyan-400"
            />
            Song ngữ
          </label>
          <select
            value={translateTarget}
            onChange={(e) => setTranslateTarget(e.target.value)}
            className="rounded bg-slate-950 border border-slate-700 px-1.5 py-0.5 text-white"
          >
            <option value="en">→ Tiếng Anh (EN)</option>
            <option value="vi">→ Tiếng Việt (VI)</option>
            <option value="zh-CN">→ Tiếng Trung (ZH)</option>
            <option value="ja">→ Tiếng Nhật (JA)</option>
            <option value="ko">→ Tiếng Hàn (KO)</option>
          </select>
          <button
            type="button"
            disabled={isTranslating}
            onClick={() => onTranslateSubtitles?.(translateTarget)}
            className="ml-auto flex items-center gap-1 px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 hover:bg-cyan-500/30 font-bold disabled:opacity-45"
          >
            {isTranslating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Globe className="w-3 h-3" />}
            Dịch song ngữ
          </button>
        </div>
      )}

      {/* Action Buttons: Auto-Align, Import SRT, Export SRT, Add Cue */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-800/80">
        <button
          type="button"
          onClick={onAutoAlignFromScript}
          className="flex items-center gap-1 px-2 py-1 rounded-md bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 hover:bg-cyan-500/25 text-[10px] font-semibold"
          title="Tự động chia kịch bản hiện tại thành các câu phụ đề canh đều theo thời lượng clip"
        >
          <AlignCenter className="w-3 h-3" /> Canh đều {hasClip ? "clip" : "kịch bản"}
        </button>

        <label className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900 border border-slate-700 text-slate-300 hover:text-white text-[10px] cursor-pointer">
          <Upload className="w-3 h-3" /> Nạp .SRT
          <input type="file" accept=".srt,.txt" onChange={onImportSrt} className="hidden" />
        </label>

        <button
          type="button"
          disabled={!cues.length}
          onClick={onExportSrt}
          className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900 border border-slate-700 text-slate-300 hover:text-amber-300 text-[10px] disabled:opacity-40"
        >
          <Download className="w-3 h-3" /> Xuất .SRT
        </button>

        <button
          type="button"
          onClick={onAddCue}
          className="ml-auto flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[10px]"
        >
          <Plus className="w-3 h-3" /> Thêm câu
        </button>
      </div>

      {/* Editable Cue List */}
      <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
        {cues.length === 0 ? (
          <p className="text-[11px] text-slate-500 py-2 text-center">
            Chưa có phụ đề. Bấm “Tạo phụ đề tự động vào Clip” phía trên hoặc “Nạp .SRT”.
          </p>
        ) : (
          cues.map((cue, idx) => (
            <div
              key={cue.id}
              className="rounded-lg bg-slate-950/75 border border-slate-800 p-2 space-y-1.5 hover:border-cyan-500/40 transition"
            >
              <div className="flex items-center gap-1.5 text-[10px]">
                <button
                  type="button"
                  onClick={() => onSeekToSec?.(cue.start_ms / 1000)}
                  className="flex items-center gap-0.5 text-cyan-400 hover:text-amber-300 font-bold"
                  title="Nhảy Playhead tới câu này"
                >
                  <Play className="w-2.5 h-2.5 fill-current" /> #{idx + 1}
                </button>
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
                  onClick={() => onTextCutCue?.(cue)}
                  className="ml-auto flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/35 text-rose-300 hover:bg-rose-500/30 font-semibold"
                  title="Dựng bằng văn bản (Descript): Xóa câu này & tự động cắt bỏ đúng đoạn video/âm thanh trên Timeline!"
                >
                  <Scissors className="w-2.5 h-2.5" /> Cắt clip
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveCue(cue.id)}
                  className="text-slate-500 hover:text-rose-400"
                  title="Chỉ xóa dòng phụ đề"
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
              {dualLanguage && (
                <input
                  type="text"
                  value={cue.text_secondary || ""}
                  placeholder="Dòng phụ đề song ngữ..."
                  onChange={(e) => onUpdateCue(cue.id, { text_secondary: e.target.value })}
                  className="w-full rounded bg-slate-950/90 border border-cyan-500/25 px-2 py-0.5 text-[11px] text-cyan-300 focus:border-cyan-400 outline-none"
                />
              )}
            </div>
          ))
        )}
      </div>
    </section>
  );
}
