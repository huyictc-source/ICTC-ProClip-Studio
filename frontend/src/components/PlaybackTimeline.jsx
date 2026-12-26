import React, { useEffect, useRef } from "react";
import { Maximize2, Minimize2, Pause, Play, SkipForward, Volume2, VolumeX } from "lucide-react";

export function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = String(Math.floor(s / 3600)).padStart(2, "0");
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${h}:${m}:${ss}`;
}

// Live audio waveform: reads the shared AnalyserNode in its own lightweight rAF loop
function Waveform({ analyserRef, activeRef }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const BARS = 40;
    const smooth = new Float32Array(BARS);
    const data = new Uint8Array(128);
    let raf = 0;

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.round(r.width * dpr));
      canvas.height = Math.max(1, Math.round(r.height * dpr));
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const draw = (now) => {
      raf = requestAnimationFrame(draw);
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const analyser = analyserRef.current;
      const live = activeRef.current && analyser;
      if (live) analyser.getByteFrequencyData(data);

      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, "#22d3ee");
      grad.addColorStop(1, "#fbbf24");
      ctx.fillStyle = grad;

      const gap = 2 * dpr;
      const bw = (w - gap * (BARS - 1)) / BARS;
      for (let i = 0; i < BARS; i++) {
        const target = live
          ? data[2 + Math.floor((i / BARS) * 60)] / 255
          : 0.08 + Math.abs(Math.sin(now * 0.0016 + i * 0.45)) * 0.06;
        smooth[i] += (target - smooth[i]) * 0.35;
        const bh = Math.max(2 * dpr, smooth[i] * h);
        const x = i * (bw + gap);
        ctx.globalAlpha = live ? 0.95 : 0.45;
        ctx.beginPath();
        ctx.roundRect(x, (h - bh) / 2, bw, bh, bw / 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [analyserRef, activeRef]);

  return <canvas ref={canvasRef} className="w-28 lg:w-40 h-7" aria-hidden="true" />;
}

export default function PlaybackTimeline({
  isPlaying,
  isPaused,
  canControl,
  onPlayPause,
  onNext,
  currentSec,
  totalSec,
  sceneMarkers,
  volume,
  muted,
  onVolume,
  onToggleMute,
  isFullscreen,
  onToggleFullscreen,
  analyserRef,
  waveActiveRef,
}) {
  const pct = totalSec > 0 ? Math.min(100, (currentSec / totalSec) * 100) : 0;
  const showPause = isPlaying && !isPaused;

  return (
    <div className="shrink-0 glass-panel px-3 py-2.5 flex items-center gap-3">
      <button
        type="button"
        onClick={onPlayPause}
        disabled={!canControl}
        aria-label={showPause ? "Tạm dừng" : "Phát"}
        className="w-9 h-9 rounded-full bg-gradient-to-br from-cyan-400 to-blue-600 text-slate-950 flex items-center justify-center shadow-lg shadow-cyan-500/30 hover:brightness-110 disabled:opacity-40 shrink-0"
      >
        {showPause ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
      </button>

      <button
        type="button"
        onClick={onNext}
        aria-label="Phân cảnh tiếp theo"
        className="w-8 h-8 rounded-lg glass-bar flex items-center justify-center text-slate-300 hover:text-cyan-300 shrink-0"
      >
        <SkipForward className="w-4 h-4" />
      </button>

      <span className="text-[11px] font-semibold text-cyan-200 tabular-nums shrink-0">{formatTime(currentSec)}</span>

      {/* Progress track with scene markers */}
      <div className="relative flex-1 min-w-[80px] h-2 rounded-full bg-slate-800/80 overflow-visible" role="progressbar" aria-valuemin={0} aria-valuemax={Math.round(totalSec)} aria-valuenow={Math.round(currentSec)}>
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-cyan-400 via-sky-400 to-amber-400"
          style={{ width: `${pct}%`, transition: "width 200ms linear" }}
        />
        {sceneMarkers.map((m, i) =>
          i === 0 ? null : (
            <span
              key={i}
              className="absolute top-1/2 -translate-y-1/2 w-0.5 h-3 bg-amber-300/70 rounded"
              style={{ left: `${totalSec > 0 ? (m / totalSec) * 100 : 0}%` }}
            />
          )
        )}
        <span
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-white shadow shadow-cyan-400/60"
          style={{ left: `${pct}%`, transition: "left 200ms linear" }}
        />
      </div>

      <span className="text-[11px] text-slate-400 tabular-nums shrink-0">{formatTime(totalSec)}</span>

      <Waveform analyserRef={analyserRef} activeRef={waveActiveRef} />

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? "Bật âm thanh" : "Tắt âm thanh"}
          className="text-slate-300 hover:text-cyan-300"
        >
          {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
        <input
          type="range"
          min="0"
          max="1"
          step="0.02"
          value={muted ? 0 : volume}
          onChange={(e) => onVolume(parseFloat(e.target.value))}
          aria-label="Âm lượng"
          className="w-16 accent-cyan-400 h-1"
        />
      </div>

      <button
        type="button"
        onClick={onToggleFullscreen}
        aria-label={isFullscreen ? "Thoát toàn màn hình" : "Toàn màn hình"}
        className="w-8 h-8 rounded-lg glass-bar flex items-center justify-center text-slate-300 hover:text-cyan-300 shrink-0"
      >
        {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
      </button>
    </div>
  );
}
