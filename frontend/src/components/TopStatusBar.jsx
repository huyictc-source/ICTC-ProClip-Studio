import React, { useEffect, useRef, useState } from "react";
import { Bell, Settings } from "lucide-react";

function useClickOutside(ref, onOutside, active) {
  useEffect(() => {
    if (!active) return undefined;
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onOutside();
    };
    const onKey = (e) => e.key === "Escape" && onOutside();
    document.addEventListener("mousedown", handler);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("keydown", onKey);
    };
  }, [ref, onOutside, active]);
}

function Toggle({ label, checked, onChange }) {
  return (
    <label className="flex items-center justify-between gap-3 py-1.5 text-xs text-slate-200 cursor-pointer">
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative w-9 h-5 rounded-full transition ${checked ? "bg-cyan-500" : "bg-slate-700"}`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-4" : ""
          }`}
        />
      </button>
    </label>
  );
}

export default function TopStatusBar({ fpsRef, notifications, settings }) {
  const [fps, setFps] = useState(60);
  const [openMenu, setOpenMenu] = useState(null); // "settings" | "notify" | null
  const [seenCount, setSeenCount] = useState(0);
  const wrapRef = useRef(null);

  useClickOutside(wrapRef, () => setOpenMenu(null), openMenu !== null);

  // Poll the render loop's measured FPS without re-rendering every frame
  useEffect(() => {
    const id = setInterval(() => setFps(fpsRef.current || 0), 500);
    return () => clearInterval(id);
  }, [fpsRef]);

  const unread = Math.max(0, notifications.length - seenCount);
  const healthy = fps >= 50;

  return (
    <div ref={wrapRef} className="flex items-center gap-2 relative">
      {/* Engine status badge */}
      <span
        className="hidden md:flex items-center gap-2 px-3 py-1 rounded-full glass-bar text-[11px] font-semibold tabular-nums"
        title="Tốc độ khung hình đo trực tiếp từ vòng lặp render"
      >
        <span className="relative flex w-2 h-2">
          <span
            className={`absolute inline-flex w-full h-full rounded-full opacity-70 animate-ping ${
              healthy ? "bg-emerald-400" : "bg-amber-400"
            }`}
          />
          <span className={`relative inline-flex w-2 h-2 rounded-full ${healthy ? "bg-emerald-400" : "bg-amber-400"}`} />
        </span>
        <span className={healthy ? "text-emerald-300" : "text-amber-300"}>{fps} FPS</span>
        <span className="text-slate-500">•</span>
        <span className="text-cyan-200">4K Engine Ready</span>
      </span>

      {/* Settings */}
      <button
        type="button"
        aria-label="Cài đặt"
        onClick={() => setOpenMenu((m) => (m === "settings" ? null : "settings"))}
        className={`w-8 h-8 rounded-lg glass-bar flex items-center justify-center text-slate-300 hover:text-cyan-300 transition ${
          openMenu === "settings" ? "text-cyan-300 border-cyan-400/50" : ""
        }`}
      >
        <Settings className="w-4 h-4" />
      </button>

      {/* Notifications */}
      <button
        type="button"
        aria-label={`Thông báo${unread ? ` (${unread} mới)` : ""}`}
        onClick={() => {
          setOpenMenu((m) => (m === "notify" ? null : "notify"));
          setSeenCount(notifications.length);
        }}
        className={`relative w-8 h-8 rounded-lg glass-bar flex items-center justify-center text-slate-300 hover:text-cyan-300 transition ${
          openMenu === "notify" ? "text-cyan-300 border-cyan-400/50" : ""
        }`}
      >
        <Bell className="w-4 h-4" />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-400 text-[9px] font-bold text-slate-950 flex items-center justify-center tabular-nums">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {/* User avatar */}
      <div
        className="w-8 h-8 rounded-full p-[1.5px] bg-gradient-to-br from-cyan-400 to-amber-400"
        title="Tài khoản Studio"
      >
        <div className="w-full h-full rounded-full bg-slate-900 flex items-center justify-center text-[11px] font-bold text-white">
          AD
        </div>
      </div>

      {openMenu === "settings" && (
        <div className="absolute right-10 top-11 z-50 w-64 glass-panel p-3 shadow-2xl">
          <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-300 mb-1">Cài đặt sân khấu</p>
          <Toggle label="Sàn Hologram vàng" checked={settings.showFloor} onChange={settings.setShowFloor} />
          <Toggle label="Bảng HUD Hologram" checked={settings.showHud} onChange={settings.setShowHud} />
          <Toggle label="Phụ đề đồng bộ từng từ" checked={settings.showSubs} onChange={settings.setShowSubs} />
        </div>
      )}

      {openMenu === "notify" && (
        <div className="absolute right-0 top-11 z-50 w-80 glass-panel p-3 shadow-2xl">
          <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-300 mb-2">Hoạt động gần đây</p>
          {notifications.length === 0 ? (
            <p className="text-xs text-slate-400 py-2">Chưa có thông báo nào.</p>
          ) : (
            <ul className="space-y-1.5 max-h-64 overflow-y-auto">
              {[...notifications].reverse().map((n) => (
                <li key={n.id} className="rounded-lg bg-slate-950/50 border border-white/5 px-2.5 py-1.5">
                  <p className="text-xs text-slate-200 leading-snug">{n.text}</p>
                  <p className="text-[10px] text-slate-500 mt-0.5 tabular-nums">{n.time}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
