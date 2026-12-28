import React, { useRef } from "react";
import {
  Copy,
  Eye,
  EyeOff,
  Film,
  Flag,
  Layers,
  Lock,
  Magnet,
  MousePointer2,
  Music,
  Scissors,
  Snowflake,
  Subtitles,
  Trash2,
  Type,
  Unlock,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

const TRACKS = [
  { id: "video", label: "T1 • Video & Intro", icon: Film, color: "from-cyan-500/35 to-blue-600/35 border-cyan-400/60" },
  { id: "overlay", label: "T2 • MC / Overlay", icon: Layers, color: "from-emerald-500/35 to-teal-600/35 border-emerald-400/60" },
  { id: "text", label: "T3 • Chữ & HUD", icon: Type, color: "from-amber-500/35 to-orange-600/35 border-amber-400/60" },
  { id: "subtitle", label: "T4 • Phụ đề AI", icon: Subtitles, color: "from-fuchsia-500/35 to-purple-600/35 border-fuchsia-400/60" },
  { id: "audio", label: "T5 • Âm thanh", icon: Music, color: "from-sky-500/35 to-indigo-600/35 border-sky-400/60" },
];

function fmt(sec) {
  const s = Math.max(0, sec || 0);
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export default function MultiTrackTimeline({
  clips,
  subtitleCues,
  playheadSec,
  totalDuration,
  selectedClipId,
  pxPerSec,
  onZoomChange,
  onSeek,
  onSelectClip,
  onMoveClip,
  onTrimClip,
  onSplitSelected,
  onSplitClipAt,
  toolMode = "select",
  onToolModeChange,
  inPoint = null,
  outPoint = null,
  onSetInPoint,
  onSetOutPoint,
  onClearInOut,
  onAutoCutSilenceSelected,
  onRippleDeleteSelected,
  onFreezeSelected,
  onAddMarker,
  markers = [],
  waveformsMap = {},
  onDuplicateSelected,
  onDeleteSelected,
  onLosslessCutSelected,
  canLosslessCut,
  canFreeze,
  canAutoCutSilence,
  isAutoCutting = false,
  trackStates = {},
  onToggleTrackState,
  magneticSnap = true,
  onToggleMagneticSnap,
  extraTracks = [],
  onAddExtraTrack,
  onCompoundSelected,
  onDuplicateClipTo,
  onSelectSideClips,
  hoverScrub = false,
  onToggleHoverScrub,
  timelineTabs = [],
  activeTimelineId = "main",
  onSwitchTimeline,
  onAddTimelineTab,
  heightPx = 240,
}) {
  const allTracks = [
    ...TRACKS,
    ...extraTracks.map((t) => ({
      id: t.id,
      label: t.label,
      icon: t.type === "audio" ? Music : Film,
      color:
        t.type === "audio"
          ? "from-indigo-500/35 to-violet-600/35 border-indigo-400/60"
          : "from-teal-500/35 to-cyan-600/35 border-teal-400/60",
    })),
  ];
  const scrollRef = useRef(null);
  const durationSpan = Math.max(20, Math.ceil(totalDuration + 6));
  const trackWidth = Math.max(760, Math.round(durationSpan * pxPerSec));

  const seekFromPointer = (e) => {
    const el = scrollRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left + el.scrollLeft;
    onSeek(Math.max(0, Math.min(durationSpan, x / pxPerSec)));
  };

  const startDragClip = (e, clip, mode) => {
    e.stopPropagation();
    if (trackStates[clip.track]?.locked) return;
    onSelectClip(clip.id);
    const startX = e.clientX;
    const origStart = clip.start;
    const origDur = clip.duration;
    const origOffset = clip.mediaOffset || 0;
    const isCtrlDup = mode === "move" && (e.ctrlKey || e.metaKey);
    let lastDxSec = 0;

    const onMove = (ev) => {
      const dxSec = (ev.clientX - startX) / pxPerSec;
      lastDxSec = dxSec;
      if (isCtrlDup) return;
      if (mode === "move") {
        let nextStart = Math.max(0, origStart + dxSec);
        // Filmora/CapCut Magnetic Snap to Playhead or adjacent clip edges within 0.25s
        if (magneticSnap) {
          const snapPoints = [0, playheadSec];
          for (const other of clips) {
            if (other.id !== clip.id) {
              snapPoints.push(other.start, other.start + other.duration);
            }
          }
          for (const sp of snapPoints) {
            if (Math.abs(nextStart - sp) < 0.25) {
              nextStart = sp;
              break;
            }
          }
        }
        onMoveClip(clip.id, Number(nextStart.toFixed(2)));
      } else if (mode === "trim-right") {
        onTrimClip(clip.id, origStart, Math.max(0.5, Number((origDur + dxSec).toFixed(2))), origOffset);
      } else if (mode === "trim-left") {
        const clampedDx = Math.max(-origStart, Math.min(origDur - 0.5, dxSec));
        onTrimClip(
          clip.id,
          Number((origStart + clampedDx).toFixed(2)),
          Number((origDur - clampedDx).toFixed(2)),
          Math.max(0, Number((origOffset + clampedDx).toFixed(2)))
        );
      }
    };
    const onUp = () => {
      if (isCtrlDup && Math.abs(lastDxSec) > 0.15) {
        onDuplicateClipTo?.(clip, Math.max(0, Number((origStart + lastDxSec).toFixed(2))));
      }
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // Ruler ticks every 2s or 5s depending on zoom
  const tickStep = pxPerSec >= 35 ? 2 : 5;
  const ticks = [];
  for (let t = 0; t <= durationSpan; t += tickStep) ticks.push(t);

  return (
    <section
      style={{ height: `${heightPx}px` }}
      className="shrink-0 border-t border-cyan-500/20 bg-[#060b19]/95 flex flex-col select-none"
    >
      {/* Multi-Timeline Tabs Strip */}
      {timelineTabs.length > 0 && (
        <div className="h-6 shrink-0 px-3 border-b border-slate-800/80 bg-[#040712] flex items-center gap-1 text-[10px]">
          {timelineTabs.map((tb) => (
            <button
              key={tb.id}
              type="button"
              onClick={() => onSwitchTimeline?.(tb.id)}
              className={`px-2.5 py-0.5 rounded-t font-bold transition ${
                tb.id === activeTimelineId
                  ? "bg-[#0d162a] text-[#00d2b8] border-t border-x border-[#00d2b8]/45"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {tb.name}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onAddTimelineTab?.()}
            className="px-2 py-0.5 rounded text-slate-400 hover:text-[#00d2b8] font-bold"
            title="Thêm Tab Timeline mới trong cùng dự án"
          >
            + Timeline
          </button>
          <span className="ml-auto text-[9.5px] text-slate-500">Mẹo: Giữ Ctrl + Kéo để nhân bản clip tức thì</span>
        </div>
      )}

      {/* Timeline Toolbar */}
      <div className="h-9 shrink-0 px-3 border-b border-slate-800/90 flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5">
          {/* FilmCraft Select (V) vs Razor (C) Tool */}
          <div className="flex bg-[#121418] rounded-md p-0.5 border border-[#2d323c]">
            <button
              type="button"
              onClick={() => onToolModeChange?.("select")}
              title="Công cụ Chọn & Kéo thả (Phím V)"
              className={`px-1.5 py-0.5 rounded flex items-center gap-1 ${
                toolMode === "select" ? "bg-[#00d2b8] text-slate-950 font-bold" : "text-slate-400 hover:text-white"
              }`}
            >
              <MousePointer2 className="w-3 h-3" /> V
            </button>
            <button
              type="button"
              onClick={() => onToolModeChange?.("razor")}
              title="Dao lam Cắt trực tiếp khi bấm vào clip (Phím C)"
              className={`px-1.5 py-0.5 rounded flex items-center gap-1 ${
                toolMode === "razor" ? "bg-amber-400 text-slate-950 font-bold" : "text-slate-400 hover:text-white"
              }`}
            >
              <Scissors className="w-3 h-3" /> C
            </button>
          </div>
          <button
            type="button"
            disabled={!selectedClipId}
            onClick={onSplitSelected}
            title="Cắt đôi clip tại vị trí Playhead (S)"
            className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-300 font-semibold disabled:opacity-35"
          >
            <Scissors className="w-3.5 h-3.5" /> Cắt
          </button>
          <button
            type="button"
            onClick={onSetInPoint}
            title="Đặt điểm Bắt đầu vùng xuất (Phím I)"
            className="px-1.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[#00d2b8] font-bold"
          >
            [ I
          </button>
          <button
            type="button"
            onClick={onSetOutPoint}
            title="Đặt điểm Kết thúc vùng xuất (Phím O)"
            className="px-1.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[#00d2b8] font-bold"
          >
            O ]
          </button>
          {(inPoint !== null || outPoint !== null) && (
            <button
              type="button"
              onClick={onClearInOut}
              title="Xóa vùng In/Out"
              className="px-1.5 py-1 rounded-md bg-slate-900 border border-slate-700 text-slate-400 hover:text-rose-300 text-[10px]"
            >
              × I/O
            </button>
          )}
          <button
            type="button"
            disabled={!canFreeze}
            onClick={onFreezeSelected}
            title="Đóng băng khung hình hiện tại thành ảnh tĩnh 3s (CapCut Freeze Frame)"
            className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sky-300 disabled:opacity-35"
          >
            <Snowflake className="w-3.5 h-3.5" /> Đóng băng
          </button>
          <button
            type="button"
            onClick={onAddMarker}
            title="Đánh dấu nhịp Beat Marker tại Playhead (M)"
            className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300"
          >
            <Flag className="w-3.5 h-3.5" /> Nhịp (M)
          </button>
          <button
            type="button"
            onClick={onToggleMagneticSnap}
            title="Bật/tắt Hút nam châm (Magnetic Snap)"
            className={`flex items-center gap-1 px-2 py-1 rounded-md border ${
              magneticSnap
                ? "bg-[#00d2b8]/15 border-[#00d2b8]/60 text-[#00d2b8]"
                : "bg-slate-900 border-slate-700 text-slate-400"
            }`}
          >
            <Magnet className="w-3.5 h-3.5" /> Snap
          </button>
          <button
            type="button"
            onClick={onToggleHoverScrub}
            title="Trục xem trước theo trỏ chuột (Hover Scrub Preview Axis)"
            className={`px-1.5 py-1 rounded-md border text-[10px] font-bold ${
              hoverScrub
                ? "bg-amber-400/20 border-amber-400/60 text-amber-300"
                : "bg-slate-900 border-slate-700 text-slate-400"
            }`}
          >
            👁 Hover
          </button>
          <button
            type="button"
            onClick={() => onSelectSideClips?.("left")}
            title="Chọn clip phía bên trái Playhead ([)"
            className="px-1.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-[10px]"
          >
            ⇤ [
          </button>
          <button
            type="button"
            onClick={() => onSelectSideClips?.("right")}
            title="Chọn clip phía bên phải Playhead (])"
            className="px-1.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-[10px]"
          >
            ] ⇥
          </button>
          <button
            type="button"
            disabled={!selectedClipId}
            onClick={onCompoundSelected}
            title="Gộp các clip chồng lên nhau tại vị trí này thành Compound Clip (Nhóm đồng bộ)"
            className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-purple-300 disabled:opacity-35"
          >
            📦 Gộp nhóm
          </button>
          <button
            type="button"
            disabled={!selectedClipId}
            onClick={onDuplicateSelected}
            className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 disabled:opacity-35"
          >
            <Copy className="w-3.5 h-3.5" /> Nhân bản
          </button>
          <button
            type="button"
            disabled={!selectedClipId}
            onClick={onDeleteSelected}
            className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900 hover:bg-rose-950 border border-slate-700 text-rose-300 disabled:opacity-35"
          >
            <Trash2 className="w-3.5 h-3.5" /> Xóa
          </button>
          <button
            type="button"
            disabled={!selectedClipId}
            onClick={onRippleDeleteSelected}
            title="Xóa clip và tự động dồn các clip phía sau lại (Ripple Delete)"
            className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900 hover:bg-rose-950 border border-slate-700 text-rose-200 disabled:opacity-35"
          >
            ⇤ Xóa Dồn
          </button>
          {canAutoCutSilence && (
            <button
              type="button"
              disabled={isAutoCutting}
              onClick={onAutoCutSilenceSelected}
              title="Tự động nhận diện và cắt bỏ mọi khoảng im lặng bằng FFmpeg (Cliprithm / Filmora Smart Cut)"
              className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#00d2b8]/15 border border-[#00d2b8]/55 text-[#00d2b8] hover:bg-[#00d2b8]/25 font-bold disabled:opacity-45"
            >
              {isAutoCutting ? "Đang cắt lặng..." : "✨ Cắt khoảng lặng"}
            </button>
          )}
          {canLosslessCut && (
            <button
              type="button"
              onClick={onLosslessCutSelected}
              title="Cắt & xuất nhanh đoạn clip này không render lại bằng FFmpeg -c copy (LosslessCut)"
              className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500/15 border border-amber-400/45 text-amber-200 hover:bg-amber-500/25 font-semibold"
            >
              ⚡ LosslessCut (FFmpeg)
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 text-slate-400">
          <span className="text-cyan-300 font-bold tabular-nums">{fmt(playheadSec)}</span>
          <span>/</span>
          <span className="tabular-nums">{fmt(totalDuration)}</span>
          <div className="flex items-center gap-1 ml-2">
            <button
              type="button"
              onClick={() => onZoomChange(Math.max(16, pxPerSec - 8))}
              className="p-1 rounded hover:bg-slate-800 text-slate-300"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min="16"
              max="80"
              step="4"
              value={pxPerSec}
              onChange={(e) => onZoomChange(parseInt(e.target.value, 10))}
              className="w-20 accent-cyan-400 h-1"
            />
            <button
              type="button"
              onClick={() => onZoomChange(Math.min(80, pxPerSec + 8))}
              className="p-1 rounded hover:bg-slate-800 text-slate-300"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Multi-Track Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Filmora 14 Track Labels + Eye / Mute / Lock + Dynamic Add Track */}
        <div className="w-48 shrink-0 border-r border-[#272b33] bg-[#16191f] flex flex-col overflow-y-auto">
          <div className="h-6 shrink-0 border-b border-[#272b33] px-2 flex items-center justify-between text-[10px] font-bold text-slate-500">
            <span>TRACKS ({allTracks.length})</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onAddExtraTrack?.("video")}
                title="Thêm Track Video mới"
                className="px-1 rounded bg-[#00d2b8]/15 text-[#00d2b8] hover:bg-[#00d2b8]/30 text-[9px]"
              >
                +V
              </button>
              <button
                type="button"
                onClick={() => onAddExtraTrack?.("audio")}
                title="Thêm Track Audio mới"
                className="px-1 rounded bg-sky-500/15 text-sky-300 hover:bg-sky-500/30 text-[9px]"
              >
                +A
              </button>
            </div>
          </div>
          {allTracks.map((tr) => {
            const Icon = tr.icon;
            const st = trackStates[tr.id] || {};
            return (
              <div
                key={tr.id}
                className={`flex-1 border-b border-[#232730] px-2 flex items-center justify-between gap-1 text-[10px] font-semibold ${
                  st.hidden ? "opacity-45" : "text-slate-300"
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <Icon className="w-3 h-3 text-[#00d2b8] shrink-0" />
                  <span className="truncate">{tr.label}</span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleTrackState?.(tr.id, "hidden")}
                    title="Ẩn / Hiện Track"
                    className={`p-0.5 rounded hover:bg-slate-800 ${st.hidden ? "text-rose-400" : "text-slate-400"}`}
                  >
                    {st.hidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleTrackState?.(tr.id, "muted")}
                    title="Tắt / Bật âm Track"
                    className={`p-0.5 rounded hover:bg-slate-800 ${st.muted ? "text-amber-400" : "text-slate-400"}`}
                  >
                    {st.muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleTrackState?.(tr.id, "locked")}
                    title="Khóa / Mở khóa Track"
                    className={`p-0.5 rounded hover:bg-slate-800 ${st.locked ? "text-[#00d2b8]" : "text-slate-400"}`}
                  >
                    {st.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Scrollable Ruler + Track Lanes + Playhead */}
        <div
          ref={scrollRef}
          onPointerMove={(e) => {
            if (hoverScrub && e.buttons === 0) seekFromPointer(e);
          }}
          className="flex-1 overflow-x-auto overflow-y-hidden relative bg-[#040814]"
        >
          <div style={{ width: `${trackWidth}px` }} className="h-full flex flex-col relative">
            {/* Time Ruler */}
            <div
              onPointerDown={seekFromPointer}
              className="h-6 border-b border-slate-800/80 relative cursor-pointer bg-slate-950/80"
            >
              {ticks.map((t) => (
                <div
                  key={t}
                  style={{ left: `${t * pxPerSec}px` }}
                  className="absolute top-0 bottom-0 border-l border-slate-700/70 pl-1 text-[9px] text-slate-400 tabular-nums flex items-center"
                >
                  {fmt(t)}
                </div>
              ))}
            </div>

            {/* Dynamic Multi-Track Lanes */}
            {allTracks.map((tr) => {
              const laneClips = tr.id === "subtitle" ? [] : clips.filter((c) => c.track === tr.id);
              return (
                <div
                  key={tr.id}
                  onPointerDown={seekFromPointer}
                  className="flex-1 border-b border-slate-800/50 relative"
                >
                  {tr.id === "subtitle"
                    ? (subtitleCues || []).map((cue) => {
                        const left = (cue.start_ms / 1000) * pxPerSec;
                        const w = Math.max(18, ((cue.end_ms - cue.start_ms) / 1000) * pxPerSec);
                        return (
                          <div
                            key={cue.id}
                            style={{ left: `${left}px`, width: `${w}px` }}
                            className={`absolute top-1 bottom-1 rounded px-1.5 bg-gradient-to-r ${tr.color} border text-[9px] text-white flex items-center truncate pointer-events-none`}
                          >
                            {cue.text}
                          </div>
                        );
                      })
                    : laneClips.map((clip) => {
                        const left = clip.start * pxPerSec;
                        const w = Math.max(24, clip.duration * pxPerSec);
                        const isSel = clip.id === selectedClipId;
                        return (
                          <div
                            key={clip.id}
                            onPointerDown={(e) => {
                              if (toolMode === "razor") {
                                e.stopPropagation();
                                const el = scrollRef.current;
                                if (!el) return;
                                const rect = el.getBoundingClientRect();
                                const clickSec = (e.clientX - rect.left + el.scrollLeft) / pxPerSec;
                                onSplitClipAt?.(clip.id, clickSec);
                                return;
                              }
                              startDragClip(e, clip, "move");
                            }}
                            style={{ left: `${left}px`, width: `${w}px` }}
                            className={`absolute top-1 bottom-1 rounded-md bg-gradient-to-r ${tr.color} border ${
                              toolMode === "razor" ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"
                            } flex items-center px-2 overflow-hidden ${
                              isSel ? "ring-2 ring-amber-400 border-amber-300 z-10" : ""
                            }`}
                          >
                            {/* Left Trim Handle */}
                            <div
                              onPointerDown={(e) => startDragClip(e, clip, "trim-left")}
                              className="absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-amber-300/70"
                            />
                            {/* OpenCut / Filmora Live Audio Waveform inside Video & Audio clips */}
                            {clip.serverMediaId && waveformsMap[clip.serverMediaId]?.length > 0 && (
                              <svg
                                viewBox={`0 0 ${waveformsMap[clip.serverMediaId].length} 24`}
                                preserveAspectRatio="none"
                                className="absolute inset-0 w-full h-full opacity-35 pointer-events-none"
                              >
                                {waveformsMap[clip.serverMediaId].map((pk, pi) => {
                                  const bh = Math.max(1.5, pk * 22);
                                  return (
                                    <rect
                                      key={pi}
                                      x={pi + 0.15}
                                      y={24 - bh}
                                      width={0.7}
                                      height={bh}
                                      fill="#00d2b8"
                                    />
                                  );
                                })}
                              </svg>
                            )}
                            <span className="relative z-10 text-[10px] font-bold text-white truncate pointer-events-none drop-shadow">
                              {clip.name || clip.text || clip.kind}
                            </span>
                            {/* Diamond Keyframe markers directly on clip bar */}
                            {(clip.keyframes || []).map((kf, ki) => (
                              <span
                                key={ki}
                                style={{ left: `${Math.max(4, Math.min(w - 8, kf.t * pxPerSec))}px` }}
                                className="absolute bottom-1 w-2 h-2 bg-amber-300 rotate-45 border border-slate-950 pointer-events-none"
                              />
                            ))}
                            {/* Right Trim Handle */}
                            <div
                              onPointerDown={(e) => startDragClip(e, clip, "trim-right")}
                              className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-amber-300/70"
                            />
                          </div>
                        );
                      })}
                </div>
              );
            })}

            {/* FilmCraft In -> Out Export Range Highlight */}
            {(inPoint !== null || outPoint !== null) && (
              <div
                style={{
                  left: `${(inPoint ?? 0) * pxPerSec}px`,
                  width: `${Math.max(4, ((outPoint ?? totalDuration) - (inPoint ?? 0)) * pxPerSec)}px`,
                }}
                className="absolute top-0 bottom-0 bg-[#00d2b8]/12 border-x-2 border-[#00d2b8] pointer-events-none z-10"
              />
            )}

            {/* Beat Markers on Timeline */}
            {markers.map((mSec, idx) => (
              <div
                key={`${mSec}-${idx}`}
                style={{ left: `${mSec * pxPerSec}px` }}
                className="absolute top-0 bottom-0 w-px bg-cyan-400/55 pointer-events-none z-10"
              >
                <div className="w-2 h-2 -ml-[3.5px] bg-cyan-400 rotate-45 mt-1" />
              </div>
            ))}

            {/* Red/Gold Playhead Line */}
            <div
              style={{ left: `${playheadSec * pxPerSec}px` }}
              className="absolute top-0 bottom-0 w-0.5 bg-amber-400 shadow-[0_0_8px_#fbbf24] pointer-events-none z-20"
            >
              <div className="w-3 h-3 -ml-[5px] bg-amber-400 rounded-b-sm" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
