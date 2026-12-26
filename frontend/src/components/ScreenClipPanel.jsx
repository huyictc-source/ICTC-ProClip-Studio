import React from "react";
import { Film, Loader2, MonitorPlay, Trash2, Upload, Volume2, VolumeX, Wand2 } from "lucide-react";

function formatDur(sec) {
  if (!sec || !Number.isFinite(sec)) return "00:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function ScreenClipPanel({
  clipMeta,
  onUploadClip,
  onRemoveClip,
  clipLayout,
  onLayoutChange,
  clipFit,
  onFitChange,
  clipVolume,
  onVolumeChange,
  clipAutoFitSpeed,
  onAutoFitSpeedChange,
  onTranscribeClip,
  isTranscribing,
  whisperModel,
  onWhisperModelChange,
  disabled,
}) {
  return (
    <section className="glass-panel p-3.5 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
          <MonitorPlay className="w-3.5 h-3.5" /> Clip Quay Màn Hình
        </h2>
        {clipMeta && (
          <button
            type="button"
            disabled={disabled || isTranscribing}
            onClick={onRemoveClip}
            className="text-[11px] text-slate-400 hover:text-rose-400 flex items-center gap-1 disabled:opacity-40"
          >
            <Trash2 className="w-3 h-3" /> Gỡ clip
          </button>
        )}
      </div>

      {!clipMeta ? (
        <label className="flex flex-col items-center justify-center gap-1.5 border border-dashed border-amber-400/45 rounded-xl p-3.5 bg-slate-950/60 hover:border-amber-300 hover:bg-amber-500/5 cursor-pointer transition text-center">
          <Upload className="w-5 h-5 text-amber-300" />
          <span className="text-xs font-semibold text-amber-200">
            Chèn 01 clip quay màn hình (.mp4, .webm, .mov)
          </span>
          <span className="text-[10px] text-slate-400">
            Tự động ghép khung kính / toàn màn hình + tách phụ đề theo tiếng &amp; xuất video 60fps
          </span>
          <input
            type="file"
            accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
            onChange={onUploadClip}
            disabled={disabled}
            className="hidden"
          />
        </label>
      ) : (
        <div className="space-y-2.5">
          {/* Active Clip Summary Bar */}
          <div className="rounded-lg bg-slate-950/80 border border-amber-400/30 px-2.5 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-md bg-amber-400/15 border border-amber-400/35 flex items-center justify-center shrink-0">
                <Film className="w-3.5 h-3.5 text-amber-300" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">{clipMeta.name}</p>
                <p className="text-[10px] text-slate-400 tabular-nums">
                  {clipMeta.width}×{clipMeta.height} • {formatDur(clipMeta.duration)}
                </p>
              </div>
            </div>
            <label className="shrink-0 px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-cyan-300 cursor-pointer">
              Đổi clip
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                onChange={onUploadClip}
                disabled={disabled}
                className="hidden"
              />
            </label>
          </div>

          {/* Layout & Fit Selectors */}
          <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400">
            <label className="space-y-1">
              <span>Bố cục hiển thị</span>
              <select
                value={clipLayout}
                onChange={(e) => onLayoutChange(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs text-white"
              >
                <option value="pip">Toàn màn hình + MC góc</option>
                <option value="showcase">Khung kính 3D + MC bên</option>
                <option value="split">Chia đôi (Tối ưu 9:16)</option>
              </select>
            </label>

            <label className="space-y-1">
              <span>Tỷ lệ khung clip</span>
              <select
                value={clipFit}
                onChange={(e) => onFitChange(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs text-white"
              >
                <option value="contain">Giữ nguyên toàn bộ (Contain)</option>
                <option value="cover">Phủ đầy khung (Cover)</option>
              </select>
            </label>
          </div>

          {/* Clip Original Audio & Auto-Fit Speed */}
          <div className="flex items-center justify-between gap-3 text-[11px] text-slate-300 pt-0.5">
            <div className="flex items-center gap-1.5 flex-1">
              <button
                type="button"
                onClick={() => onVolumeChange(clipVolume > 0 ? 0 : 0.85)}
                className="text-slate-300 hover:text-amber-300"
                title="Bật/tắt âm gốc của clip"
              >
                {clipVolume > 0 ? <Volume2 className="w-3.5 h-3.5 text-amber-300" /> : <VolumeX className="w-3.5 h-3.5 text-slate-500" />}
              </button>
              <span className="text-[10px] text-slate-400 shrink-0">Âm gốc clip:</span>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={clipVolume}
                onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
                className="flex-1 accent-amber-400 h-1"
              />
              <span className="text-[10px] text-amber-300 font-semibold w-7 text-right tabular-nums">
                {Math.round(clipVolume * 100)}%
              </span>
            </div>

            <label className="flex items-center gap-1.5 cursor-pointer shrink-0 text-[10px] text-slate-300" title="Tự điều chỉnh tốc độ clip (0.75x - 1.5x) khớp với độ dài lời dẫn">
              <input
                type="checkbox"
                checked={clipAutoFitSpeed}
                onChange={(e) => onAutoFitSpeedChange(e.target.checked)}
                className="accent-cyan-400"
              />
              Khớp tốc độ
            </label>
          </div>

          {/* Offline Whisper Auto-Caption Button */}
          <div className="pt-1.5 border-t border-slate-800/80 flex items-center gap-2">
            <button
              type="button"
              disabled={disabled || isTranscribing}
              onClick={onTranscribeClip}
              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-gradient-to-r from-amber-500/20 to-cyan-500/20 border border-amber-400/45 hover:border-amber-300 text-amber-200 text-xs font-bold transition disabled:opacity-50"
            >
              {isTranscribing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Đang tách tiếng &amp; tạo phụ đề...
                </>
              ) : (
                <>
                  <Wand2 className="w-3.5 h-3.5" /> Tự động tạo phụ đề từ tiếng clip (Whisper)
                </>
              )}
            </button>
            <select
              value={whisperModel}
              onChange={(e) => onWhisperModelChange(e.target.value)}
              disabled={isTranscribing}
              title="Độ chính xác model Whisper offline"
              className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-2 text-[11px] text-slate-200"
            >
              <option value="tiny">Nhanh</option>
              <option value="base">Chuẩn</option>
              <option value="small">Chính xác</option>
            </select>
          </div>
        </div>
      )}
    </section>
  );
}
