import React, { useEffect, useRef, useState } from "react";

// FilmCraft-inspired Real-Time Broadcast Video Scopes (RGB Histogram, RGB Parade, YUV Vectorscope)
// Downsamples the master preview canvas to 120x68 at ~10Hz so main playback stays silky 60fps.
export default function VideoScopesPanel({ sourceCanvasRef }) {
  const [mode, setMode] = useState("histogram"); // "histogram" | "parade" | "vectorscope"
  const scopeCanvasRef = useRef(null);

  useEffect(() => {
    const sample = document.createElement("canvas");
    sample.width = 120;
    sample.height = 68;
    const sctx = sample.getContext("2d", { willReadFrequently: true });

    const drawScope = () => {
      const src = sourceCanvasRef?.current;
      const dst = scopeCanvasRef.current;
      if (!src || !dst || !src.width || !src.height) return;

      const ctx = dst.getContext("2d");
      const W = dst.width;
      const H = dst.height;
      ctx.fillStyle = "#0b0e14";
      ctx.fillRect(0, 0, W, H);

      // Subtle IRE grid lines
      ctx.strokeStyle = "rgba(148,163,184,0.12)";
      ctx.lineWidth = 1;
      for (let g = 1; g < 4; g++) {
        const gy = Math.round((H / 4) * g) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }

      try {
        sctx.drawImage(src, 0, 0, sample.width, sample.height);
        const data = sctx.getImageData(0, 0, sample.width, sample.height).data;

        if (mode === "histogram") {
          const bins = 64;
          const rH = new Uint32Array(bins);
          const gH = new Uint32Array(bins);
          const bH = new Uint32Array(bins);
          let maxV = 1;
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i] >> 2;
            const g = data[i + 1] >> 2;
            const b = data[i + 2] >> 2;
            if (++rH[r] > maxV) maxV = rH[r];
            if (++gH[g] > maxV) maxV = gH[g];
            if (++bH[b] > maxV) maxV = bH[b];
          }
          ctx.globalCompositeOperation = "screen";
          const drawChannel = (arr, col) => {
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.moveTo(0, H);
            for (let i = 0; i < bins; i++) {
              const x = (i / (bins - 1)) * W;
              const y = H - Math.min(1, Math.sqrt(arr[i] / maxV)) * (H - 6);
              ctx.lineTo(x, y);
            }
            ctx.lineTo(W, H);
            ctx.closePath();
            ctx.fill();
          };
          drawChannel(rH, "rgba(239, 68, 68, 0.65)");
          drawChannel(gH, "rgba(34, 197, 94, 0.65)");
          drawChannel(bH, "rgba(59, 130, 246, 0.7)");
          ctx.globalCompositeOperation = "source-over";
        } else if (mode === "parade") {
          const third = W / 3;
          const cols = sample.width;
          const rows = sample.height;
          ctx.globalCompositeOperation = "lighter";
          for (let x = 0; x < cols; x += 2) {
            const nx = x / cols;
            for (let y = 0; y < rows; y += 2) {
              const idx = (y * cols + x) * 4;
              const r = data[idx] / 255;
              const g = data[idx + 1] / 255;
              const b = data[idx + 2] / 255;
              ctx.fillStyle = "rgba(239,68,68,0.22)";
              ctx.fillRect(nx * third, H - r * H, 1.5, 1.5);
              ctx.fillStyle = "rgba(34,197,94,0.22)";
              ctx.fillRect(third + nx * third, H - g * H, 1.5, 1.5);
              ctx.fillStyle = "rgba(59,130,246,0.25)";
              ctx.fillRect(third * 2 + nx * third, H - b * H, 1.5, 1.5);
            }
          }
          ctx.globalCompositeOperation = "source-over";
        } else {
          // YUV Vectorscope (Cb/Cr chroma wheel)
          const cx = W / 2;
          const cy = H / 2;
          const rad = Math.min(W, H) * 0.44;
          ctx.strokeStyle = "rgba(0, 210, 184, 0.28)";
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(cx - rad, cy);
          ctx.lineTo(cx + rad, cy);
          ctx.moveTo(cx, cy - rad);
          ctx.lineTo(cx, cy + rad);
          ctx.stroke();

          ctx.fillStyle = "rgba(0, 210, 184, 0.35)";
          for (let i = 0; i < data.length; i += 8) {
            const r = data[i] / 255;
            const g = data[i + 1] / 255;
            const b = data[i + 2] / 255;
            const cb = -0.1687 * r - 0.3313 * g + 0.5 * b;
            const cr = 0.5 * r - 0.4187 * g - 0.0813 * b;
            const px = cx + cb * rad * 2.1;
            const py = cy - cr * rad * 2.1;
            ctx.fillRect(px, py, 1.5, 1.5);
          }
        }
      } catch {}
    };

    drawScope();
    const id = setInterval(drawScope, 110);
    return () => clearInterval(id);
  }, [sourceCanvasRef, mode]);

  return (
    <div className="rounded-lg border border-[#2d323c] bg-[#0b0e14] p-2 space-y-1.5">
      <div className="flex items-center justify-between text-[10px]">
        <span className="font-bold text-[#00d2b8] uppercase">FilmCraft Scopes</span>
        <div className="flex gap-1">
          {[
            { id: "histogram", label: "Hist" },
            { id: "parade", label: "Parade" },
            { id: "vectorscope", label: "Vector" },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`px-1.5 py-0.5 rounded font-semibold ${
                mode === m.id ? "bg-[#00d2b8] text-slate-950" : "bg-[#181b20] text-slate-400 hover:text-white"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <canvas ref={scopeCanvasRef} width={240} height={96} className="w-full h-24 rounded border border-[#1f232a]" />
    </div>
  );
}
