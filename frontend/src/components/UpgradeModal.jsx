import React, { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, ExternalLink, KeyRound, Loader2, Mic, Sparkles, Video, X, Zap } from "lucide-react";

const KEY_LINKS = {
  fal: { label: "fal.ai Dashboard → Keys", url: "https://fal.ai/dashboard/keys" },
  did: { label: "D-ID Studio → API Key", url: "https://studio.d-id.com/account-settings" },
};

function StepCard({ num, title, done, children }) {
  return (
    <section className="glass-panel p-4">
      <div className="flex items-start gap-3">
        <span
          className={`shrink-0 w-9 h-9 rounded-lg flex items-center justify-center text-xs font-black tabular-nums ${
            done ? "bg-emerald-400 text-slate-950" : "gold-glow-btn text-slate-950"
          }`}
        >
          {done ? <CheckCircle2 className="w-4 h-4" /> : num}
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          <h3 className="text-sm font-bold text-white">{title}</h3>
          {children}
        </div>
      </div>
    </section>
  );
}

function detectExportSupport() {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") {
    return { mp4: false, webm: false, webcodecs: false };
  }
  const ok = (m) => {
    try {
      return MediaRecorder.isTypeSupported(m);
    } catch {
      return false;
    }
  };
  return {
    mp4: ok("video/mp4;codecs=avc1.640028,mp4a.40.2") || ok("video/mp4"),
    webm: ok("video/webm;codecs=vp9,opus") || ok("video/webm"),
    webcodecs: "VideoEncoder" in window,
  };
}

export default function UpgradeModal({
  open,
  onClose,
  cloudProvider,
  onProviderChange,
  cloudApiKey,
  onSaveKey,
  voice,
  onGoMode,
}) {
  const dialogRef = useRef(null);
  const [ttsState, setTtsState] = useState("idle"); // idle | checking | ok | error
  const [ttsMsg, setTtsMsg] = useState("");
  const exportSupport = useMemo(detectExportSupport, []);
  const hasKey = cloudApiKey.trim().length >= 6;

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    dialogRef.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const testVoice = async () => {
    setTtsState("checking");
    setTtsMsg("");
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "Xin chào, đây là giọng đọc thử của AI Studio.", voice, rate: "+0%" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Máy chủ TTS không phản hồi");
      const audio = new Audio(`data:${data.mime_type || "audio/mpeg"};base64,${data.audio_base64}`);
      await audio.play();
      setTtsState("ok");
      setTtsMsg(`Đang phát qua ${data.provider} • ${data.words?.length || 0} mốc thời gian từng từ`);
    } catch (err) {
      setTtsState("error");
      setTtsMsg(`${err.message}. Hãy chạy start_studio.bat để bật backend cổng 8001.`);
    }
  };

  if (!open) return null;

  const link = KEY_LINKS[cloudProvider] || KEY_LINKS.fal;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={onClose} />
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="upgrade-title"
        className="relative w-full max-w-2xl max-h-[88vh] overflow-y-auto glass-panel p-5 space-y-4 outline-none shadow-2xl shadow-cyan-950/50"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="upgrade-title" className="text-lg font-black text-white flex items-center gap-2">
              <Zap className="w-5 h-5 text-amber-300 fill-amber-300" /> Nâng cấp Miễn phí trong 4 bước
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Mọi tính năng chạy trên máy bạn hoặc gói miễn phí của nhà cung cấp. Không watermark, không thư viện trả phí.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 rounded-lg glass-bar flex items-center justify-center text-slate-300 hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <StepCard num="01" title="Lưu API Key Lip-Sync (fal.ai SadTalker hoặc D-ID Talks)" done={hasKey}>
          <p className="text-xs text-slate-400 leading-relaxed">
            Đăng ký tài khoản, lấy key ở trang dưới đây rồi dán vào ô. Key chỉ lưu trong <code className="text-cyan-300">localStorage</code> của
            trình duyệt này. Khi chưa có key, Studio tự nhép miệng bằng phân tích âm thanh tại chỗ.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={cloudProvider}
              onChange={(e) => onProviderChange(e.target.value)}
              className="rounded-lg bg-slate-950/80 border border-slate-700 px-2 py-1.5 text-xs text-white"
            >
              <option value="fal">fal.ai (SadTalker)</option>
              <option value="did">D-ID Talks</option>
            </select>
            <a
              href={link.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 hover:text-amber-200"
            >
              {link.label} <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
          <div className="relative">
            <KeyRound className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="password"
              value={cloudApiKey}
              onChange={(e) => onSaveKey(e.target.value)}
              placeholder={cloudProvider === "fal" ? "Dán fal.ai API Key" : "Dán D-ID API Key (Basic base64)"}
              className="w-full rounded-lg bg-slate-950/80 border border-slate-700 pl-8 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 outline-none"
            />
          </div>
          {hasKey && <p className="text-[11px] text-emerald-300">Đã lưu key. Chuyển sang tab “Ảnh 8K + AI” để render người thật.</p>}
        </StepCard>

        <StepCard num="02" title="Giọng đọc Edge-TTS tiếng Việt miễn phí + phụ đề & sóng âm tự đồng bộ" done={ttsState === "ok"}>
          <p className="text-xs text-slate-400 leading-relaxed">
            Backend dùng Microsoft Edge-TTS (Nam Minh / Hoài My) kèm mốc thời gian từng từ để chạy phụ đề, sóng âm và khẩu hình. Không giới hạn số
            phân cảnh; mỗi phân cảnh tối đa 2.500 ký tự. Nếu Edge-TTS bận, hệ thống tự chuyển sang Google TTS.
          </p>
          <button
            type="button"
            onClick={testVoice}
            disabled={ttsState === "checking"}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 text-xs font-semibold hover:bg-cyan-500/25 disabled:opacity-50"
          >
            {ttsState === "checking" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mic className="w-3.5 h-3.5" />}
            Nghe thử giọng hiện tại
          </button>
          {ttsMsg && (
            <p className={`text-[11px] ${ttsState === "ok" ? "text-emerald-300" : "text-rose-300"}`}>{ttsMsg}</p>
          )}
        </StepCard>

        <StepCard num="03" title="Thư viện MC, sân khấu 3D Particle / Hologram HUD và Chroma-Key" done>
          <p className="text-xs text-slate-400 leading-relaxed">
            Toàn bộ đã mở sẵn: MC 3D VRM/GLB nhép miệng thời gian thực, thư viện ảnh MC 8K, 4 preset hạt 3D, sàn Hologram vàng và tách phông xanh
            WebGL.
          </p>
          <div className="flex flex-wrap gap-2">
            {[
              { id: "3d", label: "MC 3D Live" },
              { id: "cloud", label: "Thư viện MC 8K" },
              { id: "custom", label: "Chroma-Key" },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onGoMode(m.id);
                  onClose();
                }}
                className="px-3 py-1.5 rounded-lg glass-card border text-xs font-semibold text-slate-200 hover:text-cyan-200"
              >
                <Sparkles className="w-3.5 h-3.5 inline mr-1 text-amber-300" />
                {m.label}
              </button>
            ))}
          </div>
        </StepCard>

        <StepCard num="04" title="Xuất video 60fps ngay trên trình duyệt, không watermark" done={exportSupport.mp4 || exportSupport.webm}>
          <p className="text-xs text-slate-400 leading-relaxed">
            Nút “Render &amp; Tải Video” ghi trực tiếp canvas 60fps cùng âm thanh bằng MediaRecorder, ưu tiên MP4 (H.264) nếu trình duyệt hỗ trợ,
            nếu không sẽ dùng WebM VP9.
          </p>
          <div className="flex flex-wrap gap-2 text-[11px]">
            {[
              { k: "mp4", label: "MP4 H.264" },
              { k: "webm", label: "WebM VP9" },
              { k: "webcodecs", label: "WebCodecs API" },
            ].map((f) => (
              <span
                key={f.k}
                className={`px-2 py-1 rounded-md border font-semibold ${
                  exportSupport[f.k]
                    ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
                    : "border-slate-700 bg-slate-900/60 text-slate-500"
                }`}
              >
                <Video className="w-3 h-3 inline mr-1" />
                {f.label}: {exportSupport[f.k] ? "Hỗ trợ" : "Không có"}
              </span>
            ))}
          </div>
        </StepCard>
      </div>
    </div>
  );
}
