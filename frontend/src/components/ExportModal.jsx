import React, { useState } from "react";
import { Download, Film, Loader2, Subtitles, Video, X, Zap } from "lucide-react";

// Filmora 14 Style Export Dialog
export default function ExportModal({
  open,
  onClose,
  aspectRatio,
  totalDuration,
  isExporting,
  exportStatus,
  onExportMp4,
  onExportWebm,
  onExportSrt,
  hasSubtitles,
}) {
  const [format, setFormat] = useState("mp4"); // "mp4" | "webm"
  const [fps, setFps] = useState(60);
  const [filename, setFilename] = useState(`ICTC_ProClip_${aspectRatio.replace(":", "x")}`);

  if (!open) return null;

  const estMb = Math.max(1, Math.round((totalDuration * (fps === 60 ? 1.4 : 0.9))));

  const handleStart = () => {
    if (format === "mp4") onExportMp4(filename, fps);
    else onExportWebm(filename);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={!isExporting ? onClose : undefined} />
      <div className="relative w-full max-w-lg rounded-xl border border-[#2d323c] bg-[#181b20] shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#272b33] bg-[#14171c] flex items-center justify-between">
          <h2 className="text-sm font-black text-white flex items-center gap-2">
            <Video className="w-4 h-4 text-[#00d2b8]" /> Xuất Video • ICTC ProClip Studio
          </h2>
          {!isExporting && (
            <button type="button" onClick={onClose} className="text-slate-400 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="p-5 space-y-4 text-xs">
          <label className="block space-y-1 text-slate-300">
            <span className="font-semibold">Tên file xuất</span>
            <input
              type="text"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              className="w-full rounded-lg bg-[#121418] border border-[#2d323c] px-3 py-2 text-white focus:border-[#00d2b8] outline-none"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setFormat("mp4")}
              className={`p-3 rounded-lg border text-left transition ${
                format === "mp4"
                  ? "border-[#00d2b8] bg-[#00d2b8]/10 text-white"
                  : "border-[#2d323c] bg-[#14171c] text-slate-400 hover:border-slate-500"
              }`}
            >
              <p className="font-bold flex items-center gap-1.5 text-white">
                <Film className="w-4 h-4 text-[#00d2b8]" /> MP4 (H.264 FFmpeg)
              </p>
              <p className="text-[10px] text-slate-400 mt-1">Chuẩn YouTube, TikTok, Facebook • Tăng tốc phần cứng</p>
            </button>

            <button
              type="button"
              onClick={() => setFormat("webm")}
              className={`p-3 rounded-lg border text-left transition ${
                format === "webm"
                  ? "border-[#00d2b8] bg-[#00d2b8]/10 text-white"
                  : "border-[#2d323c] bg-[#14171c] text-slate-400 hover:border-slate-500"
              }`}
            >
              <p className="font-bold flex items-center gap-1.5 text-white">
                <Zap className="w-4 h-4 text-amber-400" /> WebM VP9 (Nhanh)
              </p>
              <p className="text-[10px] text-slate-400 mt-1">Xuất trực tiếp trên trình duyệt không qua bước chuyển mã</p>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2.5 bg-[#121418] rounded-lg p-3 border border-[#272b33] text-[11px]">
            <div>
              <p className="text-slate-500">Độ phân giải</p>
              <p className="font-bold text-white mt-0.5">{aspectRatio === "9:16" ? "720 × 1280" : "1280 × 720"} HD</p>
            </div>
            <div>
              <p className="text-slate-500">Tốc độ khung hình</p>
              <select
                value={fps}
                onChange={(e) => setFps(parseInt(e.target.value, 10))}
                className="mt-0.5 rounded bg-[#1b1f26] border border-[#2d323c] px-1.5 py-0.5 text-white font-bold"
              >
                <option value={60}>60 FPS</option>
                <option value={30}>30 FPS</option>
              </select>
            </div>
            <div>
              <p className="text-slate-500">Thời lượng / Dự kiến</p>
              <p className="font-bold text-[#00d2b8] mt-0.5 tabular-nums">
                {totalDuration.toFixed(1)}s • ~{estMb} MB
              </p>
            </div>
          </div>

          {isExporting && (
            <div className="rounded-lg bg-[#00d2b8]/10 border border-[#00d2b8]/40 px-3.5 py-2.5 flex items-center gap-2.5 text-[#00d2b8] font-semibold">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>{exportStatus || "Đang xuất video..."}</span>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[#272b33] bg-[#14171c] flex items-center justify-between">
          <button
            type="button"
            disabled={!hasSubtitles || isExporting}
            onClick={onExportSrt}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1f232a] hover:bg-[#2a303a] border border-[#2d323c] text-xs text-slate-200 disabled:opacity-40"
          >
            <Subtitles className="w-3.5 h-3.5 text-[#00d2b8]" /> Xuất file .SRT
          </button>

          <div className="flex items-center gap-2">
            {!isExporting && (
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg bg-[#1f232a] text-slate-300 hover:text-white text-xs font-semibold"
              >
                Đóng
              </button>
            )}
            <button
              type="button"
              disabled={isExporting}
              onClick={handleStart}
              className="px-5 py-2 rounded-lg f14-teal-btn font-black text-xs flex items-center gap-1.5 disabled:opacity-50"
            >
              <Download className="w-4 h-4" /> Xuất ngay
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
