// Per-element normalized [0..1] Stage Layout presets (separate clean defaults for 16:9 and 9:16)
// Every element can be dragged, resized, hidden/shown, or reset directly on the Preview Canvas.

export const STAGE_LAYERS = [
  { id: "clip", label: "Clip màn hình", color: "#fbbf24" },
  { id: "title", label: "Tiêu đề", color: "#22d3ee" },
  { id: "callout", label: "Thẻ Hologram", color: "#f59e0b" },
  { id: "badge", label: "Nhãn góc trên", color: "#38bdf8" },
  { id: "avatar", label: "MC Ảo", color: "#34d399" },
  { id: "subtitle", label: "Phụ đề", color: "#e879f9" },
];

export function createDefaultStageLayout(aspectRatio = "16:9") {
  if (aspectRatio === "9:16") {
    return {
      badge: { x: 0.04, y: 0.03, scale: 1.0, visible: true },
      title: { x: 0.045, y: 0.115, scale: 0.92, visible: true },
      clip: { x: 0.5, y: 0.41, scale: 1.0, visible: true },
      callout: { x: 0.5, y: 0.69, scale: 0.95, visible: true },
      avatar: { x: 0.5, y: 0.93, scale: 1.0, visible: true },
      subtitle: { x: 0.5, y: 0.89, scale: 1.0, visible: true },
    };
  }

  return {
    badge: { x: 0.032, y: 0.035, scale: 1.0, visible: true },
    title: { x: 0.045, y: 0.175, scale: 1.0, visible: true },
    clip: { x: 0.5, y: 0.52, scale: 1.0, visible: true },
    callout: { x: 0.78, y: 0.42, scale: 1.0, visible: true },
    avatar: { x: 0.5, y: 0.98, scale: 1.0, visible: true },
    subtitle: { x: 0.5, y: 0.91, scale: 1.0, visible: true },
  };
}
