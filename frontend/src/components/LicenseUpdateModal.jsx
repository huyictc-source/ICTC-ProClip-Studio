import React, { useState } from "react";
import { CheckCircle2, Copy, ExternalLink, KeyRound, Loader2, RefreshCw, ShieldCheck, X } from "lucide-react";

export default function LicenseUpdateModal({
  open,
  onClose,
  appInfo,
  license,
  onLicenseChanged,
  updateInfo,
  onCheckUpdate,
  isCheckingUpdate,
}) {
  const [keyInput, setKeyInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const copyMachineId = () => {
    navigator.clipboard?.writeText(license?.machine_id || "").catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleActivate = async () => {
    setErr("");
    setMsg("");
    setBusy(true);
    try {
      const res = await fetch("/api/license/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: keyInput }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Key không hợp lệ.");
      onLicenseChanged(data.license);
      setKeyInput("");
      setMsg("✅ Kích hoạt bản quyền ICTC PRO thành công!");
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeactivate = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/license/deactivate", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        onLicenseChanged(data.license);
        setMsg("Đã hủy kích hoạt key trên máy này.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGitPullUpdate = async () => {
    setErr("");
    setMsg("");
    setBusy(true);
    try {
      const res = await fetch("/api/app/update-pull", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Không thể tự động cập nhật.");
      setMsg(`✅ ${data.output} — Vui lòng khởi động lại ứng dụng.`);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const isPro = license?.status === "licensed";
  const isTrial = license?.status === "trial";

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-xl glass-panel p-5 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-base font-black text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-amber-300" /> {appInfo?.app_name || "ICTC ProClip Studio"} • v{appInfo?.version || "1.0.0"}
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Bản quyền chính hãng ICTC Technology • Tự động cập nhật qua GitHub Releases
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg glass-bar text-slate-300 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* License Status Card */}
        <div className="rounded-xl border border-cyan-500/25 bg-slate-950/75 p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white">Trạng thái bản quyền</span>
            {isPro ? (
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-[11px] font-bold">
                PRO ACTIVE ({license.expiry})
              </span>
            ) : isTrial ? (
              <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[11px] font-bold">
                DÙNG THỬ • Còn {license.trial_days_left} ngày
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/50 text-rose-300 text-[11px] font-bold">
                HẾT HẠN DÙNG THỬ
              </span>
            )}
          </div>

          <div className="flex items-center justify-between text-xs bg-slate-900/90 rounded-lg px-3 py-2 border border-slate-800">
            <span className="text-slate-400">
              Machine ID: <strong className="text-cyan-300 font-mono">{license?.machine_id || "—"}</strong>
            </span>
            <button
              type="button"
              onClick={copyMachineId}
              className="flex items-center gap-1 text-[11px] text-amber-300 hover:text-amber-200 font-semibold"
            >
              <Copy className="w-3.5 h-3.5" /> {copied ? "Đã chép!" : "Sao chép"}
            </button>
          </div>

          {isPro ? (
            <div className="flex items-center justify-between text-xs">
              <span className="text-emerald-300 font-mono">{license.masked_key}</span>
              <button
                type="button"
                disabled={busy}
                onClick={handleDeactivate}
                className="text-[11px] text-slate-400 hover:text-rose-400"
              >
                Gỡ key khỏi máy này
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <div className="relative flex-1">
                <KeyRound className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  placeholder="ICTC-PRO-LIFE-XXXX-XXXX-XXXX"
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 pl-8 pr-2.5 py-1.5 text-xs text-white font-mono focus:border-amber-400 outline-none"
                />
              </div>
              <button
                type="button"
                disabled={busy || keyInput.trim().length < 10}
                onClick={handleActivate}
                className="px-3.5 py-1.5 rounded-lg gold-glow-btn text-slate-950 font-black text-xs disabled:opacity-40"
              >
                Kích hoạt
              </button>
            </div>
          )}
        </div>

        {/* Auto-Update Card */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-white">Cập nhật phần mềm tự động</p>
              <p className="text-[11px] text-slate-400">
                Hiện tại: <b className="text-cyan-300">v{appInfo?.version || "1.0.0"}</b> • Mới nhất:{" "}
                <b className="text-amber-300">v{updateInfo?.latest_version || appInfo?.version || "1.0.0"}</b>
              </p>
            </div>
            <button
              type="button"
              disabled={isCheckingUpdate}
              onClick={onCheckUpdate}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-cyan-300 font-semibold"
            >
              {isCheckingUpdate ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              Kiểm tra bản mới
            </button>
          </div>

          <p className="text-[11px] text-slate-400">{updateInfo?.release_notes || "Nhấn kiểm tra để kết nối GitHub Releases."}</p>

          <div className="flex flex-wrap items-center gap-2">
            {updateInfo?.has_update && updateInfo?.can_git_pull && (
              <button
                type="button"
                disabled={busy}
                onClick={handleGitPullUpdate}
                className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs hover:bg-emerald-400"
              >
                ⬇ Tự động cập nhật ngay
              </button>
            )}
            <a
              href={updateInfo?.release_url || `https://github.com/${appInfo?.github_repo || "huyictc-source/ICTC-ProClip-Studio"}/releases`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs text-cyan-300 hover:text-cyan-200 font-semibold"
            >
              Mở trang GitHub Releases <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {msg && (
          <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/40 px-3 py-2 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" /> {msg}
          </div>
        )}
        {err && (
          <div className="rounded-lg bg-rose-500/10 border border-rose-500/40 px-3 py-2 text-xs text-rose-300">
            ⚠️ {err}
          </div>
        )}
      </div>
    </div>
  );
}
