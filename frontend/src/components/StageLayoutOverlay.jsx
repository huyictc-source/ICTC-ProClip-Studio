import React, { useEffect, useRef, useState } from "react";
import { STAGE_LAYERS } from "../data/defaultStageLayout";

// Transparent direct-manipulation overlay aligned 1:1 over the Master Canvas.
// Selection outlines & resize handles live here (HTML) so they NEVER appear in the recorded 60fps video!
export default function StageLayoutOverlay({
  enabled,
  stageLayout,
  hitBoxesRef,
  selectedLayerId,
  onSelectLayer,
  onUpdateLayer,
}) {
  const overlayRef = useRef(null);
  const dragRef = useRef(null);
  const [boxes, setBoxes] = useState({});

  // Sync rendered bounding boxes from the 60fps compositor at ~12Hz when edit mode is active
  useEffect(() => {
    if (!enabled) return undefined;
    const sync = () => {
      if (hitBoxesRef.current) {
        setBoxes({ ...hitBoxesRef.current });
      }
    };
    sync();
    const id = setInterval(sync, 80);
    return () => clearInterval(id);
  }, [enabled, hitBoxesRef]);

  useEffect(() => {
    const onMove = (e) => {
      const drag = dragRef.current;
      const el = overlayRef.current;
      if (!drag || !el) return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const dxNorm = (e.clientX - drag.startClientX) / rect.width;
      const dyNorm = (e.clientY - drag.startClientY) / rect.height;

      if (drag.mode === "move") {
        const nextX = Math.max(0.01, Math.min(0.99, drag.origX + dxNorm));
        const nextY = Math.max(0.01, Math.min(0.99, drag.origY + dyNorm));
        onUpdateLayer(drag.layerId, { x: nextX, y: nextY });
      } else if (drag.mode === "resize") {
        const delta = (dxNorm + dyNorm) * 1.4;
        const nextScale = Math.max(0.4, Math.min(1.85, drag.origScale + delta));
        onUpdateLayer(drag.layerId, { scale: Number(nextScale.toFixed(2)) });
      }
    };

    const onUp = () => {
      dragRef.current = null;
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [onUpdateLayer]);

  if (!enabled) return null;

  const startDrag = (e, layerId, mode) => {
    e.stopPropagation();
    e.preventDefault();
    onSelectLayer(layerId);
    const layer = stageLayout[layerId];
    if (!layer) return;
    dragRef.current = {
      layerId,
      mode,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: layer.x,
      origY: layer.y,
      origScale: layer.scale ?? 1.0,
    };
  };

  return (
    <div
      ref={overlayRef}
      onPointerDown={() => onSelectLayer(null)}
      className="absolute inset-0 z-10 select-none overflow-hidden rounded-xl"
    >
      {STAGE_LAYERS.map((meta) => {
        const box = boxes[meta.id];
        const layer = stageLayout[meta.id];
        if (!box || !layer?.visible) return null;
        const isSelected = selectedLayerId === meta.id;

        return (
          <div
            key={meta.id}
            onPointerDown={(e) => startDrag(e, meta.id, "move")}
            style={{
              left: `${box.x * 100}%`,
              top: `${box.y * 100}%`,
              width: `${box.w * 100}%`,
              height: `${box.h * 100}%`,
              borderColor: isSelected ? meta.color : "rgba(255,255,255,0.22)",
              boxShadow: isSelected ? `0 0 0 1px ${meta.color}, 0 0 18px -4px ${meta.color}` : "none",
            }}
            className={`absolute rounded-lg border border-dashed cursor-move transition-colors ${
              isSelected ? "bg-cyan-400/5" : "hover:border-cyan-300/65 hover:bg-cyan-400/5"
            }`}
            title={`Kéo để di chuyển: ${meta.label}`}
          >
            {/* Compact label pill on top-left when selected or hovered */}
            {isSelected && (
              <span
                style={{ backgroundColor: meta.color }}
                className="absolute -top-5 left-0 px-1.5 py-0.5 rounded text-[9px] font-black text-slate-950 whitespace-nowrap shadow pointer-events-none"
              >
                {meta.label} • {Math.round((layer.scale ?? 1) * 100)}%
              </span>
            )}

            {/* Bottom-right resize handle */}
            {isSelected && (
              <div
                onPointerDown={(e) => startDrag(e, meta.id, "resize")}
                style={{ backgroundColor: meta.color }}
                className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 rounded-full border-2 border-slate-950 cursor-nwse-resize shadow"
                title="Kéo để phóng to / thu nhỏ"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
