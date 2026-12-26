// ICTC ProClip Studio — 60fps Multi-Track NLE Timeline Compositor
// Composites all 5 tracks at current Playhead time `playheadSec`:
//   T1: Intro Templates + Main Video/Image Clips (with Color Grading + Transitions)
//   T2: Overlay / MC / Logo (with optional WebGL Chroma-Key + drag/scale)
//   T3: Text / Lower-Third / HUD Callout
//   T4: Auto-Synced Karaoke Subtitles (Whisper / Edge-TTS / SRT)

import { renderIntroFrame } from "../data/introTemplates";
import { findActiveSubtitleAt } from "../utils/subtitleUtils";

function recordHitBox(hitBoxes, id, x, y, w, h, width, height) {
  if (!hitBoxes) return;
  hitBoxes[id] = {
    x: Math.max(0, Math.min(1, x / width)),
    y: Math.max(0, Math.min(1, y / height)),
    w: Math.max(0.03, Math.min(1, w / width)),
    h: Math.max(0.03, Math.min(1, h / height)),
  };
}

function buildFilterString(color) {
  if (!color) return "none";
  const b = color.brightness ?? 100;
  const c = color.contrast ?? 100;
  const s = color.saturate ?? 100;
  const h = color.hue ?? 0;
  const sep = color.sepia ?? 0;
  if (b === 100 && c === 100 && s === 100 && h === 0 && sep === 0) return "none";
  return `brightness(${b}%) contrast(${c}%) saturate(${s}%) hue-rotate(${h}deg) sepia(${sep}%)`;
}

function drawMediaFitted(ctx, mediaEl, x, y, w, h, fit = "contain") {
  const mw = mediaEl.videoWidth || mediaEl.naturalWidth || 1280;
  const mh = mediaEl.videoHeight || mediaEl.naturalHeight || 720;
  if (!mw || !mh) return;
  const mr = mw / mh;
  const br = w / h;

  // CapCut signature Blur-Fill: zoomed blurred video background + crisp centered foreground (zero black bars on 9:16)
  if (fit === "blur-fill") {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    const prevFilter = ctx.filter && ctx.filter !== "none" ? `${ctx.filter} ` : "";
    ctx.filter = `${prevFilter}blur(22px) brightness(68%)`;
    let bw = w;
    let bh = h;
    let bx = x;
    let by = y;
    if (mr > br) {
      bw = h * mr * 1.08;
      bh = h * 1.08;
      bx = x - (bw - w) / 2;
      by = y - (bh - h) / 2;
    } else {
      bh = (w / mr) * 1.08;
      bw = w * 1.08;
      bx = x - (bw - w) / 2;
      by = y - (bh - h) / 2;
    }
    ctx.drawImage(mediaEl, bx, by, bw, bh);
    ctx.restore();
    drawMediaFitted(ctx, mediaEl, x, y, w, h, "contain");
    return;
  }

  let dx = x;
  let dy = y;
  let dw = w;
  let dh = h;

  if (fit === "cover") {
    if (mr > br) {
      dw = h * mr;
      dx = x - (dw - w) / 2;
    } else {
      dh = w / mr;
      dy = y - (dh - h) / 2;
    }
  } else {
    if (mr > br) {
      dh = w / mr;
      dy = y + (h - dh) / 2;
    } else {
      dw = h * mr;
      dx = x + (w - dw) / 2;
    }
  }
  ctx.drawImage(mediaEl, dx, dy, dw, dh);
}

export const FILMORA_TRANSITIONS = [
  { id: "none", name: "Cắt thẳng (Cut)", category: "Cơ bản" },
  { id: "fade", name: "Mờ dần (Cross Dissolve)", category: "Cơ bản" },
  { id: "dip-black", name: "Chìm nền đen (Dip to Black)", category: "Điện ảnh" },
  { id: "flash", name: "Chớp sáng (Flash White)", category: "Năng động" },
  { id: "zoom", name: "Phóng to (Zoom In)", category: "Năng động" },
  { id: "zoom-out", name: "Thu nhỏ (Zoom Out)", category: "Năng động" },
  { id: "slide", name: "Trượt trái (Slide Left)", category: "Trượt" },
  { id: "slide-right", name: "Trượt phải (Slide Right)", category: "Trượt" },
  { id: "wipe-left", name: "Quét ngang (Wipe Left)", category: "Quét" },
];

export const SPEED_RAMP_PRESETS = [
  { id: "normal", name: "Đều (Uniform)", mult: () => 1 },
  { id: "montage", name: "Montage (Nhanh đầu • Chậm giữa)", mult: (p) => (p < 0.25 || p > 0.75 ? 1.8 : 0.65) },
  { id: "hero", name: "Hero Moment (Chậm kịch tính)", mult: (p) => (p > 0.3 && p < 0.7 ? 0.45 : 1.5) },
  { id: "bullet", name: "Bullet Time (Rất chậm giữa)", mult: (p) => (p > 0.35 && p < 0.65 ? 0.35 : 1.9) },
  { id: "flash-in", name: "Flash In (Tăng tốc đầu)", mult: (p) => (p < 0.3 ? 2.2 : 1.0) },
];

function computeTransition(clip, localSec) {
  const dur = Math.max(0.2, clip.duration);
  const tr = clip.transition || "fade";
  const trDur = Math.min(0.65, dur * 0.25);
  let alpha = clip.opacity ?? 1;
  let scale = 1;
  let offsetX = 0;
  let wipeFrac = 1;
  let flashAmt = 0;

  if (tr === "none") return { alpha, scale, offsetX, wipeFrac, flashAmt };

  if (localSec < trDur) {
    const t = localSec / trDur;
    if (tr === "fade" || tr === "dip-black") alpha *= t;
    else if (tr === "flash") {
      alpha *= Math.min(1, t * 1.4);
      flashAmt = 1 - t;
    } else if (tr === "zoom") {
      alpha *= t;
      scale = 0.85 + t * 0.15;
    } else if (tr === "zoom-out") {
      alpha *= t;
      scale = 1.2 - t * 0.2;
    } else if (tr === "slide") {
      alpha *= t;
      offsetX = (1 - t) * 140;
    } else if (tr === "slide-right") {
      alpha *= t;
      offsetX = -(1 - t) * 140;
    } else if (tr === "wipe-left") {
      wipeFrac = t;
    }
  } else if (localSec > dur - trDur) {
    const t = Math.max(0, (dur - localSec) / trDur);
    if (tr === "fade" || tr === "dip-black" || tr === "zoom" || tr === "zoom-out" || tr === "slide" || tr === "slide-right") {
      alpha *= t;
    }
  }

  return { alpha, scale, offsetX, wipeFrac, flashAmt };
}

function applyMaskClip(ctx, mask, bx, by, boxW, boxH, radius = 0) {
  if (mask === "circle") {
    const r = Math.min(boxW, boxH) / 2;
    ctx.beginPath();
    ctx.arc(bx + boxW / 2, by + boxH / 2, r, 0, Math.PI * 2);
    ctx.clip();
  } else if (mask === "rounded") {
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, Math.max(24, radius || 32));
    ctx.clip();
  } else if (mask === "split-left") {
    ctx.beginPath();
    ctx.rect(bx, by, boxW / 2, boxH);
    ctx.clip();
  } else if (mask === "split-right") {
    ctx.beginPath();
    ctx.rect(bx + boxW / 2, by, boxW / 2, boxH);
    ctx.clip();
  } else if (radius > 0) {
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, radius);
    ctx.clip();
  }
}

function computeMotionPreset(clip, localSec) {
  const dur = Math.max(0.2, clip.duration || 1);
  const p = Math.max(0, Math.min(1, localSec / dur));
  const m = clip.motion || "none";
  if (m === "ken-burns-in") return { scale: 1 + p * 0.16, dx: 0, dy: 0 };
  if (m === "ken-burns-out") return { scale: 1.16 - p * 0.16, dx: 0, dy: 0 };
  if (m === "pan-left") return { scale: 1.1, dx: (0.5 - p) * 64, dy: 0 };
  if (m === "pan-right") return { scale: 1.1, dx: (p - 0.5) * 64, dy: 0 };
  if (m === "float") return { scale: 1, dx: 0, dy: Math.sin(localSec * 2.8) * 10 };
  if (m === "pulse") return { scale: 1 + Math.sin(localSec * 4.2) * 0.045, dx: 0, dy: 0 };
  return { scale: 1, dx: 0, dy: 0 };
}

function drawGlobalStageFX(ctx, { width, height, playheadSec, totalDuration, stageFX }) {
  if (!stageFX) return;
  ctx.save();

  // 1. Cinematic Vignette
  if (stageFX.vignette) {
    const rad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.34,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72
    );
    rad.addColorStop(0, "rgba(0,0,0,0)");
    rad.addColorStop(1, "rgba(2,6,18,0.62)");
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, width, height);
  }

  // 2. Warm Golden Light Leak Sweep
  if (stageFX.lightLeak) {
    ctx.globalCompositeOperation = "screen";
    const lx = width * (0.2 + 0.6 * (0.5 + 0.5 * Math.sin(playheadSec * 0.65)));
    const leak = ctx.createRadialGradient(lx, height * 0.15, 10, lx, height * 0.15, width * 0.55);
    leak.addColorStop(0, "rgba(251, 191, 36, 0.24)");
    leak.addColorStop(0.5, "rgba(249, 115, 22, 0.09)");
    leak.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = leak;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
  }

  // 3. Subtle Broadcast Scanlines
  if (stageFX.scanlines) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.14)";
    for (let y = 0; y < height; y += 4) {
      ctx.fillRect(0, y, width, 1);
    }
  }

  // 4. Sleek Top Video Progress Bar (popular Filmora / Shorts effect)
  if (stageFX.progressBar && totalDuration > 0) {
    const pct = Math.max(0, Math.min(1, playheadSec / totalDuration));
    ctx.fillStyle = "rgba(15, 23, 42, 0.55)";
    ctx.fillRect(0, 0, width, 5);
    const barGrad = ctx.createLinearGradient(0, 0, width, 0);
    barGrad.addColorStop(0, "#22d3ee");
    barGrad.addColorStop(1, "#fbbf24");
    ctx.fillStyle = barGrad;
    ctx.fillRect(0, 0, width * pct, 5);
  }

  // 5. CapCut TikTok / Reels 9:16 Safe-Zone Guide (preview aid — only when enabled)
  if (stageFX.safeZone && height > width) {
    ctx.strokeStyle = "rgba(34, 211, 238, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([8, 6]);
    const topSafe = height * 0.11;
    const botSafe = height * 0.78;
    const rightSafe = width * 0.84;
    ctx.strokeRect(18, topSafe, rightSafe - 18, botSafe - topSafe);
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(34, 211, 238, 0.75)";
    ctx.font = "700 11px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("VÙNG AN TOÀN TIKTOK / REELS", 26, topSafe + 18);
  }

  ctx.restore();
}

function drawTextLayer(ctx, { clip, width, height, localSec, hitBoxes }) {
  const { alpha, scale } = computeTransition(clip, localSec);
  const mot = computeMotionPreset(clip, localSec);
  const isPortrait = height > width;
  const baseFont = clip.style === "sticker" ? (isPortrait ? 22 : 24) : isPortrait ? 34 : 44;
  const fontSize = Math.round(baseFont * (clip.scale ?? 1) * scale * mot.scale);
  const cx = (clip.x ?? 0.5) * width + mot.dx;
  const cy = (clip.y ?? 0.18) * height + mot.dy;
  const text = clip.text || "TIÊU ĐỀ MỚI";
  const subtext = clip.subtext || "";

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.font = `${clip.style === "sticker" ? "900" : "800"} ${fontSize}px 'Segoe UI', system-ui, sans-serif`;
  const textW = Math.min(width * 0.86, ctx.measureText(text).width);
  const padX = clip.style === "sticker" ? 18 : 22;
  const padY = clip.style === "sticker" ? 10 : 14;
  const boxW = textW + padX * 2;
  const boxH = fontSize + (subtext ? 26 : 0) + padY * 2;
  const bx = cx - boxW / 2;
  const by = cy - boxH / 2;

  if (clip.rotation) {
    ctx.translate(cx, cy);
    ctx.rotate((clip.rotation * Math.PI) / 180);
    ctx.translate(-cx, -cy);
  }

  if (clip.style === "capcut-hook") {
    // CapCut Viral Yellow Highlight Box Hook
    ctx.fillStyle = clip.accentColor || "#fbbf24";
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 12);
    ctx.fill();
    ctx.shadowBlur = 0;
  } else if (clip.style === "capcut-neon") {
    ctx.fillStyle = "rgba(4, 9, 22, 0.72)";
    ctx.strokeStyle = clip.accentColor || "#22d3ee";
    ctx.lineWidth = 2.5;
    ctx.shadowColor = clip.accentColor || "#22d3ee";
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 14);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
  } else if (clip.style === "sticker") {
    const bgCol = clip.accentColor || "#ef4444";
    ctx.fillStyle = bgCol;
    ctx.shadowColor = bgCol;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 999);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else if (clip.style === "lower-third") {
    ctx.fillStyle = "rgba(7, 14, 30, 0.84)";
    ctx.strokeStyle = clip.accentColor || "#22d3ee";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = clip.accentColor || "#fbbf24";
    ctx.fillRect(bx, by + 8, 5, boxH - 16);
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = clip.color || "#ffffff";
  ctx.shadowColor = "rgba(0,0,0,0.75)";
  ctx.shadowBlur = clip.style === "sticker" ? 4 : 12;
  ctx.fillText(text, cx, by + padY + fontSize * 0.52, width * 0.86);

  if (subtext && clip.style !== "sticker") {
    ctx.shadowBlur = 0;
    ctx.font = `600 ${Math.max(13, Math.round(fontSize * 0.42))}px 'Segoe UI', system-ui, sans-serif`;
    ctx.fillStyle = clip.accentColor || "#22d3ee";
    ctx.fillText(subtext, cx, by + padY + fontSize + 16, width * 0.84);
  }

  recordHitBox(hitBoxes, clip.id, bx, by, boxW, boxH, width, height);
  ctx.restore();
}

function drawSubtitlesTrack(ctx, { width, height, cues, playheadMs, subConfig, hitBoxes }) {
  if (!cues || !cues.length || subConfig?.visible === false) return;
  const hit = findActiveSubtitleAt(cues, playheadMs, subConfig?.offsetMs || 0);
  if (!hit || !hit.words?.length) return;

  const isPortrait = height > width;
  const fontSize = Math.round((isPortrait ? 24 : 28) * (subConfig?.fontScale || 1.0));
  const style = subConfig?.style || "karaoke";
  const maxWidth = width * 0.88;

  ctx.save();
  ctx.font = `${style === "tiktok" ? "900" : "700"} ${fontSize}px 'Segoe UI', system-ui, sans-serif`;
  ctx.textAlign = "left";

  // Wrap into up to 2 balanced lines
  const lines = [];
  let cur = [];
  let curW = 0;
  const spaceW = ctx.measureText(" ").width;
  for (const w of hit.words) {
    const ww = ctx.measureText(w.text).width;
    if (cur.length > 0 && curW + spaceW + ww > maxWidth - 44 && lines.length < 1) {
      lines.push(cur);
      cur = [w];
      curW = ww;
    } else {
      cur.push(w);
      curW += (cur.length > 1 ? spaceW : 0) + ww;
    }
  }
  if (cur.length) lines.push(cur);

  const lineH = Math.round(fontSize * 1.32);
  const padX = 24;
  const padY = 12;
  const maxLineW = Math.max(...lines.map((ln) => ctx.measureText(ln.map((w) => w.text).join(" ")).width));
  const boxW = Math.min(maxWidth, maxLineW + padX * 2);
  const boxH = lines.length * lineH + padY * 2 - 4;

  const anchorX = (subConfig?.x ?? 0.5) * width;
  const anchorY = (subConfig?.y ?? 0.89) * height;
  const boxX = Math.max(10, Math.min(width - boxW - 10, anchorX - boxW / 2));
  const boxY = Math.max(10, Math.min(height - boxH - 10, anchorY - boxH / 2));

  if (style !== "tiktok") {
    ctx.fillStyle = style === "glass" ? "rgba(6, 12, 28, 0.82)" : "rgba(4, 9, 22, 0.80)";
    ctx.strokeStyle = style === "glass" ? "rgba(251, 191, 36, 0.45)" : "rgba(56, 189, 248, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 14);
    ctx.fill();
    ctx.stroke();
  }

  lines.forEach((ln, li) => {
    const lineStr = ln.map((w) => w.text).join(" ");
    const totalW = ctx.measureText(lineStr).width;
    const sx = totalW > boxW - 24 ? (boxW - 24) / totalW : 1;
    const baseY = boxY + padY + li * lineH + fontSize * 0.84;

    ctx.save();
    ctx.translate(boxX + boxW / 2, baseY);
    ctx.scale(sx, 1);
    let cursorX = -totalW / 2;

    for (const w of ln) {
      const ww = ctx.measureText(w.text).width;
      const highlight = w.active && style !== "glass";
      if (style === "tiktok") {
        ctx.lineJoin = "round";
        ctx.lineWidth = Math.max(5, Math.round(fontSize * 0.22));
        ctx.strokeStyle = "rgba(2, 6, 18, 0.96)";
        ctx.strokeText(w.text, cursorX, 0);
      }
      if (highlight) {
        ctx.fillStyle = "#fbbf24";
        ctx.shadowColor = "#fbbf24";
        ctx.shadowBlur = 14;
      } else {
        ctx.fillStyle = "#f8fafc";
        ctx.shadowBlur = style === "tiktok" ? 4 : 0;
        ctx.shadowColor = "rgba(0,0,0,0.85)";
      }
      ctx.fillText(w.text, cursorX, 0);
      cursorX += ww + spaceW;
    }
    ctx.restore();
  });

  recordHitBox(hitBoxes, "__subtitle__", boxX, boxY, boxW, boxH, width, height);
  ctx.restore();
}

export function compositeTimelineFrame(canvas, {
  clips,
  playheadSec,
  totalDuration = 10,
  mediaElementsMap,
  logoImagesMap,
  chromaKey,
  subtitleCues,
  subConfig,
  stageFX,
  trackStates = {},
  hitBoxes,
}) {
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const width = canvas.width;
  const height = canvas.height;

  if (hitBoxes) {
    for (const k of Object.keys(hitBoxes)) delete hitBoxes[k];
  }

  // Deep studio canvas backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, "#050914");
  bg.addColorStop(1, "#0b1329");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Active clips at current playhead (respecting Filmora Track Hide/Show eye button)
  const active = clips.filter(
    (c) =>
      c.visible !== false &&
      !trackStates[c.track]?.hidden &&
      playheadSec >= c.start &&
      playheadSec < c.start + c.duration
  );

  // Track 1: Main Video / Intro / Image
  const mainClips = active.filter((c) => c.track === "video");
  if (mainClips.length === 0) {
    // Clean empty-stage guide
    ctx.save();
    ctx.fillStyle = "rgba(148, 163, 184, 0.35)";
    ctx.font = "600 18px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("ICTC PROCLIP STUDIO • Chọn Intro từ Thư viện hoặc Tải Video vào Track 1", width / 2, height / 2);
    ctx.restore();
  }

  for (const clip of mainClips) {
    const localSec = Math.max(0, playheadSec - clip.start);
    const { alpha, scale, offsetX, wipeFrac, flashAmt } = computeTransition(clip, localSec);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.globalCompositeOperation = clip.blendMode || "source-over";
    ctx.filter = buildFilterString(clip.color);

    if (wipeFrac < 0.999) {
      ctx.beginPath();
      ctx.rect(0, 0, width * wipeFrac, height);
      ctx.clip();
    }

    if (clip.kind === "intro") {
      const logoImg = clip.logoUrl ? logoImagesMap.get(clip.logoUrl) : null;
      renderIntroFrame(ctx, {
        width,
        height,
        clip,
        progress: localSec / Math.max(0.2, clip.duration),
        logoImg,
      });
      recordHitBox(hitBoxes, clip.id, 0, 0, width, height, width, height);
    } else {
      const el = mediaElementsMap.get(clip.mediaId);
      if (el && (el.readyState === undefined || el.readyState >= 2)) {
        const mot = computeMotionPreset(clip, localSec);
        const sc = (clip.scale ?? 1) * scale * mot.scale;
        const boxW = width * sc;
        const boxH = height * sc;
        const cx = (clip.x ?? 0.5) * width + offsetX + mot.dx;
        const cy = (clip.y ?? 0.5) * height + mot.dy;
        const bx = cx - boxW / 2;
        const by = cy - boxH / 2;

        ctx.save();
        ctx.translate(cx, cy);
        if (clip.rotation) ctx.rotate((clip.rotation * Math.PI) / 180);
        if (clip.flipH || clip.flipV) ctx.scale(clip.flipH ? -1 : 1, clip.flipV ? -1 : 1);
        ctx.translate(-cx, -cy);
        applyMaskClip(ctx, clip.mask || "none", bx, by, boxW, boxH, clip.borderRadius || 0);
        drawMediaFitted(ctx, el, bx, by, boxW, boxH, clip.fit || "contain");
        ctx.restore();
        recordHitBox(hitBoxes, clip.id, bx, by, boxW, boxH, width, height);
      }
    }

    if (flashAmt > 0.02) {
      ctx.filter = "none";
      ctx.fillStyle = `rgba(255,255,255,${(flashAmt * 0.75).toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
  }

  // Track 2: Overlay / MC / Logo (supports Chroma-Key + direct drag/scale)
  const overlayClips = active.filter((c) => c.track === "overlay");
  for (const clip of overlayClips) {
    const el = mediaElementsMap.get(clip.mediaId);
    if (!el || (el.readyState !== undefined && el.readyState < 2)) continue;
    const localSec = Math.max(0, playheadSec - clip.start);
    const { alpha, scale } = computeTransition(clip, localSec);

    let src = el;
    if (clip.chromaKey?.enabled && chromaKey) {
      const keyed = chromaKey.process(el, {
        enableChromaKey: true,
        keyColor: clip.chromaKey.keyColor || "#00b140",
        similarity: clip.chromaKey.similarity ?? 0.36,
        smoothness: clip.chromaKey.smoothness ?? 0.14,
        spill: 0.85,
        rimColor: "#22d3ee",
        rimStrength: 0.45,
      });
      if (keyed) src = keyed;
    }

    const mw = src.videoWidth || src.naturalWidth || src.width || 640;
    const mh = src.videoHeight || src.naturalHeight || src.height || 640;
    const ratio = mw / Math.max(1, mh);
    const targetH = height * 0.46 * (clip.scale ?? 1) * scale;
    const targetW = targetH * ratio;
    const cx = (clip.x ?? 0.82) * width;
    const cy = (clip.y ?? 0.72) * height;
    const bx = cx - targetW / 2;
    const by = cy - targetH / 2;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.globalCompositeOperation = clip.blendMode || "source-over";
    ctx.filter = buildFilterString(clip.color);
    applyMaskClip(ctx, clip.mask || "none", bx, by, targetW, targetH, clip.borderRadius || 0);
    ctx.drawImage(src, bx, by, targetW, targetH);
    ctx.restore();

    recordHitBox(hitBoxes, clip.id, bx, by, targetW, targetH, width, height);
  }

  // Track 3: Text / Lower-Third / Callout
  const textClips = active.filter((c) => c.track === "text");
  for (const clip of textClips) {
    drawTextLayer(ctx, {
      clip,
      width,
      height,
      localSec: Math.max(0, playheadSec - clip.start),
      hitBoxes,
    });
  }

  // Track 4: Auto-Synced Karaoke Subtitles
  if (!trackStates.subtitle?.hidden) {
    drawSubtitlesTrack(ctx, {
      width,
      height,
      cues: subtitleCues,
      playheadMs: playheadSec * 1000,
      subConfig,
      hitBoxes,
    });
  }

  // Global Filmora Stage FX (Vignette, Light Leak, Scanlines, Top Progress Bar)
  drawGlobalStageFX(ctx, { width, height, playheadSec, totalDuration, stageFX });
}
