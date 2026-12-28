// ICTC ProClip Studio — 60fps Multi-Track NLE Timeline Compositor
// Composites all 5 tracks at current Playhead time `playheadSec`:
//   T1: Intro Templates + Main Video/Image Clips (with Color Grading + Transitions)
//   T2: Overlay / MC / Logo (with optional WebGL Chroma-Key + drag/scale)
//   T3: Text / Lower-Third / HUD Callout
//   T4: Auto-Synced Karaoke Subtitles (Whisper / Edge-TTS / SRT)

import { renderIntroFrame } from "../data/introTemplates";
import { findActiveSubtitleAt } from "../utils/subtitleUtils";
import { applyCubeLutToCanvas, applyProColorPipeline, hasActiveProColor, processAIPortraitCutout } from "./aiPortraitCutout";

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
  const s = (color.saturate ?? 100) + (color.vibrance ?? 0);
  const h = (color.hue ?? 0) + (color.tint ?? 0);
  const temp = color.temperature ?? 0;
  const sep = Math.max(0, Math.min(100, (color.sepia ?? 0) + (temp > 0 ? temp * 0.55 : 0)));
  const coolHue = temp < 0 ? temp * 0.35 : 0;
  if (b === 100 && c === 100 && s === 100 && h === 0 && sep === 0 && coolHue === 0) return "none";
  return `brightness(${b}%) contrast(${c}%) saturate(${Math.max(0, s)}%) hue-rotate(${Math.round(h + coolHue)}deg) sepia(${Math.round(sep)}%)`;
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
  { id: "dip-black", name: "Chìm nền đen (Dip Black)", category: "Điện ảnh" },
  { id: "flash", name: "Chớp sáng (Flash White)", category: "Năng động" },
  { id: "film-burn", name: "Cháy phim Vàng (Film Burn)", category: "Điện ảnh" },
  { id: "blur-dissolve", name: "Mờ ống kính (Blur Fade)", category: "Điện ảnh" },
  { id: "zoom", name: "Phóng to (Zoom In)", category: "Thu phóng" },
  { id: "zoom-out", name: "Thu nhỏ (Zoom Out)", category: "Thu phóng" },
  { id: "spin-in", name: "Xoay vào (Spin In)", category: "Năng động" },
  { id: "slide", name: "Trượt trái (Slide Left)", category: "Trượt" },
  { id: "slide-right", name: "Trượt phải (Slide Right)", category: "Trượt" },
  { id: "slide-up", name: "Trượt lên (Slide Up)", category: "Trượt" },
  { id: "slide-down", name: "Trượt xuống (Slide Down)", category: "Trượt" },
  { id: "whip-pan", name: "Quét nhanh (Whip Pan)", category: "Năng động" },
  { id: "wipe-left", name: "Quét ngang Trái", category: "Quét" },
  { id: "wipe-right", name: "Quét ngang Phải", category: "Quét" },
  { id: "wipe-up", name: "Quét dọc Lên", category: "Quét" },
  { id: "split-open", name: "Mở màn đôi (Split Open)", category: "Sân khấu" },
  { id: "circle-iris", name: "Mở vòng tròn (Iris)", category: "Sân khấu" },
  { id: "glitch-cut", name: "Nhiễu sóng (Glitch Cut)", category: "Công nghệ" },
];

export const SPEED_RAMP_PRESETS = [
  { id: "normal", name: "Đều (Uniform)", mult: () => 1 },
  { id: "montage", name: "Montage (Nhanh đầu • Chậm giữa)", mult: (p) => (p < 0.25 || p > 0.75 ? 1.8 : 0.65) },
  { id: "hero", name: "Hero Moment (Chậm kịch tính)", mult: (p) => (p > 0.3 && p < 0.7 ? 0.45 : 1.5) },
  { id: "bullet", name: "Bullet Time (Rất chậm giữa)", mult: (p) => (p > 0.35 && p < 0.65 ? 0.35 : 1.9) },
  { id: "flash-in", name: "Flash In (Tăng tốc đầu)", mult: (p) => (p < 0.3 ? 2.2 : 1.0) },
];

export const KEYFRAME_EASING_CURVES = [
  { id: "ease-in-out", name: "Smooth (Ease In-Out)" },
  { id: "linear", name: "Đều (Linear)" },
  { id: "ease-in", name: "Tăng tốc (Ease In)" },
  { id: "ease-out", name: "Chậm dần (Ease Out)" },
  { id: "bounce", name: "Nảy đàn hồi (Bounce)" },
];

function applyEasing(raw, mode = "ease-in-out") {
  const t = Math.max(0, Math.min(1, raw));
  if (mode === "linear") return t;
  if (mode === "ease-in") return t * t * t;
  if (mode === "ease-out") return 1 - Math.pow(1 - t, 3);
  if (mode === "bounce") {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }
  return t * t * (3 - 2 * t);
}

// Smooth Keyframe Interpolation for Filmora-style custom diamond keyframes on any clip
export function evaluateKeyframes(clip, localSec) {
  const base = {
    x: clip.x ?? 0.5,
    y: clip.y ?? 0.5,
    scale: clip.scale ?? 1,
    rotation: clip.rotation ?? 0,
    opacity: clip.opacity ?? 1,
  };
  const kfs = clip.keyframes;
  if (!kfs || kfs.length === 0) return base;
  const sorted = [...kfs].sort((a, b) => a.t - b.t);
  if (localSec <= sorted[0].t) return { ...base, ...sorted[0] };
  if (localSec >= sorted[sorted.length - 1].t) return { ...base, ...sorted[sorted.length - 1] };

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (localSec >= a.t && localSec <= b.t) {
      const span = Math.max(0.001, b.t - a.t);
      const raw = (localSec - a.t) / span;
      const p = applyEasing(raw, clip.keyframeEasing || "ease-in-out");
      return {
        x: a.x + (b.x - a.x) * p,
        y: a.y + (b.y - a.y) * p,
        scale: a.scale + (b.scale - a.scale) * p,
        rotation: a.rotation + (b.rotation - a.rotation) * p,
        opacity: a.opacity + (b.opacity - a.opacity) * p,
      };
    }
  }
  return base;
}

function computeTransition(clip, localSec, baseOpacity = 1) {
  const dur = Math.max(0.2, clip.duration);
  const tr = clip.transition || "fade";
  const trDur = Math.min(0.65, dur * 0.25);
  let alpha = baseOpacity;
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;
  let rotAdd = 0;
  let extraBlur = 0;
  let clipMode = null;
  let clipFrac = 1;
  let flashAmt = 0;
  let burnAmt = 0;

  if (tr === "none") return { alpha, scale, offsetX, offsetY, rotAdd, extraBlur, clipMode, clipFrac, flashAmt, burnAmt };

  if (localSec < trDur) {
    const t = localSec / trDur;
    const ease = 1 - Math.pow(1 - t, 3);
    if (tr === "fade" || tr === "dip-black") alpha *= ease;
    else if (tr === "flash") {
      alpha *= Math.min(1, t * 1.4);
      flashAmt = 1 - t;
    } else if (tr === "film-burn") {
      alpha *= ease;
      burnAmt = Math.sin(t * Math.PI);
    } else if (tr === "blur-dissolve") {
      alpha *= ease;
      extraBlur = (1 - ease) * 16;
    } else if (tr === "zoom") {
      alpha *= ease;
      scale = 0.82 + ease * 0.18;
    } else if (tr === "zoom-out") {
      alpha *= ease;
      scale = 1.24 - ease * 0.24;
    } else if (tr === "spin-in") {
      alpha *= ease;
      scale = 0.65 + ease * 0.35;
      rotAdd = (1 - ease) * -28;
    } else if (tr === "slide") {
      alpha *= ease;
      offsetX = (1 - ease) * 180;
    } else if (tr === "slide-right") {
      alpha *= ease;
      offsetX = -(1 - ease) * 180;
    } else if (tr === "slide-up") {
      alpha *= ease;
      offsetY = (1 - ease) * 140;
    } else if (tr === "slide-down") {
      alpha *= ease;
      offsetY = -(1 - ease) * 140;
    } else if (tr === "whip-pan") {
      offsetX = (1 - ease) * 320;
      extraBlur = (1 - ease) * 14;
    } else if (tr === "wipe-left" || tr === "wipe-right" || tr === "wipe-up" || tr === "split-open" || tr === "circle-iris") {
      clipMode = tr;
      clipFrac = ease;
    } else if (tr === "glitch-cut") {
      offsetX = Math.sin(t * 50) * (1 - t) * 28;
      alpha *= Math.min(1, t * 1.6);
    }
  } else if (localSec > dur - trDur) {
    const t = Math.max(0, (dur - localSec) / trDur);
    if (tr !== "none") alpha *= t;
  }

  return { alpha, scale, offsetX, offsetY, rotAdd, extraBlur, clipMode, clipFrac, flashAmt, burnAmt };
}

function applyTransitionClip(ctx, mode, frac, width, height) {
  if (!mode || frac >= 0.999) return;
  ctx.beginPath();
  if (mode === "wipe-left") ctx.rect(0, 0, width * frac, height);
  else if (mode === "wipe-right") ctx.rect(width * (1 - frac), 0, width * frac, height);
  else if (mode === "wipe-up") ctx.rect(0, height * (1 - frac), width, height * frac);
  else if (mode === "split-open") ctx.rect((width * (1 - frac)) / 2, 0, width * frac, height);
  else if (mode === "circle-iris") ctx.arc(width / 2, height / 2, Math.hypot(width, height) * 0.55 * frac, 0, Math.PI * 2);
  ctx.clip();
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

export const ANIMATIONS_IN = [
  { id: "none", name: "Không" },
  { id: "fade-in", name: "Mờ hiện (Fade In)" },
  { id: "pop-in", name: "Nảy bật (Pop Bounce)" },
  { id: "zoom-in", name: "Phóng vào (Zoom In)" },
  { id: "zoom-out-in", name: "Thu vào (Zoom Drop)" },
  { id: "slide-left", name: "Trượt từ Trái" },
  { id: "slide-right", name: "Trượt từ Phải" },
  { id: "slide-up", name: "Trượt từ Dưới" },
  { id: "slide-down", name: "Trượt từ Trên" },
  { id: "spin-in", name: "Xoay lốc (Spin In)" },
  { id: "shake-in", name: "Rung mạnh (Shake)" },
  { id: "glitch-in", name: "Nhiễu Glitch" },
];

export const ANIMATIONS_OUT = [
  { id: "none", name: "Không" },
  { id: "fade-out", name: "Mờ dần (Fade Out)" },
  { id: "zoom-out", name: "Thu nhỏ biến mất" },
  { id: "pop-out", name: "Nảy biến mất" },
  { id: "slide-left-out", name: "Trượt ra Trái" },
  { id: "slide-right-out", name: "Trượt ra Phải" },
  { id: "slide-down-out", name: "Rơi xuống" },
  { id: "spin-out", name: "Xoay biến mất" },
];

export const ANIMATIONS_COMBO = [
  { id: "none", name: "Không" },
  { id: "pendulum", name: "Con lắc (Pendulum)" },
  { id: "heartbeat", name: "Nhịp tim (Heartbeat)" },
  { id: "wobble", name: "Lắc lư (Wobble)" },
  { id: "float-wave", name: "Bồng bềnh (Wave)" },
  { id: "zoom-breathe", name: "Nhịp thở (Breathe)" },
  { id: "shake-beat", name: "Rung theo nhịp" },
  { id: "bounce-loop", name: "Nảy liên tục" },
  { id: "tilt-3d", name: "Nghiêng điện ảnh" },
  { id: "glitch-pulse", name: "Xung Glitch" },
  { id: "flash-strobe", name: "Chớp sân khấu" },
];

function computeInOutComboAnim(clip, localSec) {
  const dur = Math.max(0.2, clip.duration || 1);
  const inDur = Math.min(0.6, dur * 0.3);
  const outDur = Math.min(0.6, dur * 0.3);
  let alpha = 1, scale = 1, dx = 0, dy = 0, rot = 0;

  const aIn = clip.animIn || "none";
  if (aIn !== "none" && localSec < inDur) {
    const t = Math.max(0, Math.min(1, localSec / inDur));
    const ease = 1 - Math.pow(1 - t, 3);
    if (aIn === "fade-in") alpha *= ease;
    else if (aIn === "pop-in") { alpha *= ease; scale *= 0.4 + 0.6 * (1 + Math.sin(t * Math.PI) * 0.25); }
    else if (aIn === "zoom-in") { alpha *= ease; scale *= 0.65 + 0.35 * ease; }
    else if (aIn === "zoom-out-in") { alpha *= ease; scale *= 1.4 - 0.4 * ease; }
    else if (aIn === "slide-left") { alpha *= ease; dx -= (1 - ease) * 200; }
    else if (aIn === "slide-right") { alpha *= ease; dx += (1 - ease) * 200; }
    else if (aIn === "slide-up") { alpha *= ease; dy += (1 - ease) * 160; }
    else if (aIn === "slide-down") { alpha *= ease; dy -= (1 - ease) * 160; }
    else if (aIn === "spin-in") { alpha *= ease; scale *= 0.5 + 0.5 * ease; rot += (1 - ease) * -180; }
    else if (aIn === "shake-in") { dx += Math.sin(t * 36) * (1 - t) * 26; }
    else if (aIn === "glitch-in") { dx += (Math.sin(t * 70) > 0 ? 1 : -1) * (1 - t) * 32; alpha *= Math.min(1, t * 2); }
  }

  const aOut = clip.animOut || "none";
  if (aOut !== "none" && localSec > dur - outDur) {
    const t = Math.max(0, Math.min(1, (dur - localSec) / outDur));
    const ease = t * t * (3 - 2 * t);
    if (aOut === "fade-out") alpha *= ease;
    else if (aOut === "zoom-out") { alpha *= ease; scale *= 0.55 + 0.45 * ease; }
    else if (aOut === "pop-out") { alpha *= ease; scale *= 0.3 + 0.8 * ease; }
    else if (aOut === "slide-left-out") { alpha *= ease; dx -= (1 - ease) * 200; }
    else if (aOut === "slide-right-out") { alpha *= ease; dx += (1 - ease) * 200; }
    else if (aOut === "slide-down-out") { alpha *= ease; dy += (1 - ease) * 160; }
    else if (aOut === "spin-out") { alpha *= ease; scale *= ease; rot += (1 - ease) * 180; }
  }

  const combo = clip.animCombo || "none";
  if (combo === "pendulum") rot += Math.sin(localSec * 3.5) * 9;
  else if (combo === "heartbeat") scale *= 1 + Math.pow(Math.max(0, Math.sin(localSec * 5.2)), 4) * 0.1;
  else if (combo === "wobble") { rot += Math.sin(localSec * 6) * 5; dx += Math.cos(localSec * 6) * 8; }
  else if (combo === "float-wave") dy += Math.sin(localSec * 2.6) * 14;
  else if (combo === "zoom-breathe") scale *= 1 + Math.sin(localSec * 2.2) * 0.06;
  else if (combo === "shake-beat") { dx += Math.sin(localSec * 22) * 5; dy += Math.cos(localSec * 19) * 4; }
  else if (combo === "bounce-loop") dy -= Math.abs(Math.sin(localSec * 4.2)) * 18;
  else if (combo === "tilt-3d") rot += Math.sin(localSec * 1.8) * 4;
  else if (combo === "glitch-pulse" && Math.sin(localSec * 9) > 0.85) dx += 14;
  else if (combo === "flash-strobe" && Math.sin(localSec * 12) > 0.85) alpha *= 0.65;

  return { alpha, scale, dx, dy, rot };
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
  const kf = evaluateKeyframes(clip, localSec);
  const { alpha, scale } = computeTransition(clip, localSec, kf.opacity);
  const mot = computeMotionPreset(clip, localSec);
  const isPortrait = height > width;
  const cx = kf.x * width + mot.dx;
  const cy = kf.y * height + mot.dy;
  const finalScale = kf.scale * scale * mot.scale;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  if (kf.rotation) {
    ctx.translate(cx, cy);
    ctx.rotate((kf.rotation * Math.PI) / 180);
    ctx.translate(-cx, -cy);
  }

  // Tutorial Callout Shapes (Glowing Arrow & Highlight Focus Box)
  if (clip.style === "callout-box") {
    const bw = 260 * finalScale;
    const bh = 130 * finalScale;
    const bx = cx - bw / 2;
    const by = cy - bh / 2;
    ctx.strokeStyle = clip.accentColor || "#ef4444";
    ctx.lineWidth = 4;
    ctx.shadowColor = clip.accentColor || "#ef4444";
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 14);
    ctx.stroke();
    recordHitBox(hitBoxes, clip.id, bx, by, bw, bh, width, height);
    ctx.restore();
    return;
  }

  if (clip.style === "callout-arrow") {
    const len = 140 * finalScale;
    const bx = cx - len / 2;
    const by = cy - 28 * finalScale;
    ctx.strokeStyle = clip.accentColor || "#fbbf24";
    ctx.fillStyle = clip.accentColor || "#fbbf24";
    ctx.lineWidth = 6 * finalScale;
    ctx.lineCap = "round";
    ctx.shadowColor = clip.accentColor || "#fbbf24";
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(bx, cy);
    ctx.lineTo(bx + len - 22 * finalScale, cy);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(bx + len, cy);
    ctx.lineTo(bx + len - 28 * finalScale, cy - 16 * finalScale);
    ctx.lineTo(bx + len - 28 * finalScale, cy + 16 * finalScale);
    ctx.closePath();
    ctx.fill();
    recordHitBox(hitBoxes, clip.id, bx, by, len, 56 * finalScale, width, height);
    ctx.restore();
    return;
  }

  const baseFont = clip.style === "sticker" ? (isPortrait ? 22 : 24) : isPortrait ? 34 : 44;
  const fontSize = Math.round(baseFont * finalScale);
  const text = clip.text || "TIÊU ĐỀ MỚI";
  const subtext = clip.subtext || "";
  const fontFam = clip.fontFamily ? `'${clip.fontFamily}', 'Segoe UI', system-ui, sans-serif` : `'Segoe UI', system-ui, sans-serif`;

  ctx.font = `${clip.style === "sticker" ? "900" : "800"} ${fontSize}px ${fontFam}`;
  const textW = Math.min(width * 0.86, ctx.measureText(text).width);
  const padX = clip.style === "sticker" ? 18 : 22;
  const padY = clip.style === "sticker" ? 10 : 14;
  const boxW = textW + padX * 2;
  const boxH = fontSize + (subtext ? 26 : 0) + padY * 2;
  const bx = cx - boxW / 2;
  const by = cy - boxH / 2;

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
  const dualLanguage = Boolean(subConfig?.dualLanguage);
  const secondaryText = dualLanguage ? String(hit.cue?.text_secondary || "").trim() : "";
  const maxWidth = width * 0.88;

  ctx.save();
  const subFontFam = subConfig?.fontFamily ? `'${subConfig.fontFamily}', 'Segoe UI', system-ui, sans-serif` : `'Segoe UI', system-ui, sans-serif`;
  ctx.font = `${style === "tiktok" || style === "pop" ? "900" : "700"} ${fontSize}px ${subFontFam}`;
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
  const secFontSize = Math.max(14, Math.round(fontSize * 0.72));
  const secH = secondaryText ? Math.round(secFontSize * 1.38) : 0;
  const padX = 24;
  const padY = 12;
  const maxLineW = Math.max(...lines.map((ln) => ctx.measureText(ln.map((w) => w.text).join(" ")).width));
  let secW = 0;
  if (secondaryText) {
    ctx.save();
    ctx.font = `700 ${secFontSize}px 'Segoe UI', system-ui, sans-serif`;
    secW = Math.min(maxWidth - padX * 2, ctx.measureText(secondaryText).width);
    ctx.restore();
  }
  const boxW = Math.min(maxWidth, Math.max(maxLineW, secW) + padX * 2);
  const boxH = lines.length * lineH + secH + padY * 2 - 4;

  const anchorX = (subConfig?.x ?? 0.5) * width;
  const anchorY = (subConfig?.y ?? 0.89) * height;
  const boxX = Math.max(10, Math.min(width - boxW - 10, anchorX - boxW / 2));
  const boxY = Math.max(10, Math.min(height - boxH - 10, anchorY - boxH / 2));

  if (style !== "tiktok" && style !== "cinema" && style !== "pop") {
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
      const highlight = w.active && style !== "glass" && style !== "cinema";
      ctx.save();
      if (style === "pop" && highlight) {
        // Viral CapCut/Submagic active-word pop scale bounce
        ctx.translate(cursorX + ww / 2, -fontSize * 0.25);
        ctx.scale(1.18, 1.18);
        ctx.translate(-(cursorX + ww / 2), fontSize * 0.25);
      }
      if (style === "tiktok" || style === "cinema" || style === "pop") {
        ctx.lineJoin = "round";
        ctx.lineWidth = style === "cinema" ? Math.max(3, Math.round(fontSize * 0.14)) : Math.max(5, Math.round(fontSize * 0.22));
        ctx.strokeStyle = "rgba(2, 6, 18, 0.96)";
        ctx.strokeText(w.text, cursorX, 0);
      }
      if (highlight) {
        ctx.fillStyle = style === "pop" ? "#00f5d4" : "#fbbf24";
        ctx.shadowColor = style === "pop" ? "#00f5d4" : "#fbbf24";
        ctx.shadowBlur = 14;
      } else {
        ctx.fillStyle = style === "cinema" ? "#fef3c7" : "#f8fafc";
        ctx.shadowBlur = style === "tiktok" || style === "cinema" || style === "pop" ? 6 : 0;
        ctx.shadowColor = "rgba(0,0,0,0.9)";
      }
      ctx.fillText(w.text, cursorX, 0);
      ctx.restore();
      cursorX += ww + spaceW;
    }
    ctx.restore();
  });

  if (secondaryText) {
    ctx.save();
    ctx.font = `700 ${secFontSize}px 'Segoe UI', system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(2, 6, 18, 0.95)";
    const secY = boxY + padY + lines.length * lineH + secFontSize * 0.85;
    ctx.strokeText(secondaryText, boxX + boxW / 2, secY, boxW - 20);
    ctx.fillStyle = "#38bdf8";
    ctx.fillText(secondaryText, boxX + boxW / 2, secY, boxW - 20);
    ctx.restore();
  }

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

  // Track 1+: Main Video / Intro / Image (supports dynamic extra video tracks)
  const mainClips = active.filter((c) => String(c.track || "").startsWith("video"));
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
    const kf = evaluateKeyframes(clip, localSec);
    const { alpha, scale, offsetX, offsetY, rotAdd, extraBlur, clipMode, clipFrac, flashAmt, burnAmt } =
      computeTransition(clip, localSec, kf.opacity);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.globalCompositeOperation = clip.blendMode || "source-over";
    const baseFilter = buildFilterString(clip.color);
    ctx.filter = extraBlur > 0.2 ? `${baseFilter === "none" ? "" : `${baseFilter} `}blur(${extraBlur.toFixed(1)}px)` : baseFilter;

    applyTransitionClip(ctx, clipMode, clipFrac, width, height);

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
        const anim = computeInOutComboAnim(clip, localSec);
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha * anim.alpha));
        const sc = kf.scale * scale * mot.scale * anim.scale;
        const boxW = width * sc;
        const boxH = height * sc;
        const cx = kf.x * width + offsetX + mot.dx + anim.dx;
        const cy = kf.y * height + offsetY + mot.dy + anim.dy;
        const bx = cx - boxW / 2;
        const by = cy - boxH / 2;

        ctx.save();
        ctx.translate(cx, cy);
        const totalRot = (kf.rotation || 0) + rotAdd + anim.rot;
        if (totalRot) ctx.rotate((totalRot * Math.PI) / 180);
        if (clip.flipH || clip.flipV) ctx.scale(clip.flipH ? -1 : 1, clip.flipV ? -1 : 1);
        ctx.translate(-cx, -cy);
        applyMaskClip(ctx, clip.mask || "none", bx, by, boxW, boxH, clip.borderRadius || 0);
        let drawSrc = el;
        if (hasActiveProColor(clip)) {
          drawSrc = applyProColorPipeline(drawSrc, clip);
        }
        if (clip.customLut?.data) {
          drawSrc = applyCubeLutToCanvas(drawSrc, clip.customLut, clip.customLutIntensity ?? 0.85);
        }
        drawMediaFitted(ctx, drawSrc, bx, by, boxW, boxH, clip.fit || "contain");
        ctx.restore();
        recordHitBox(hitBoxes, clip.id, bx, by, boxW, boxH, width, height);
      }
    }

    if (flashAmt > 0.02) {
      ctx.filter = "none";
      ctx.fillStyle = `rgba(255,255,255,${(flashAmt * 0.75).toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
    }
    if (burnAmt > 0.02) {
      ctx.filter = "none";
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = `rgba(251, 146, 60, ${(burnAmt * 0.65).toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
  }

  // Track 2+: Overlay / MC / Logo (supports Chroma-Key + AI Portrait Cutout + .CUBE 3D LUT + Keyframes)
  const overlayClips = active.filter((c) => String(c.track || "").startsWith("overlay"));
  for (const clip of overlayClips) {
    const el = mediaElementsMap.get(clip.mediaId);
    if (!el || (el.readyState !== undefined && el.readyState < 2)) continue;
    const localSec = Math.max(0, playheadSec - clip.start);
    const kf = evaluateKeyframes(clip, localSec);
    const { alpha, scale } = computeTransition(clip, localSec, kf.opacity);

    let src = el;
    if (clip.aiCutout?.enabled) {
      src = processAIPortraitCutout(src, clip.aiCutout);
    } else if (clip.chromaKey?.enabled && chromaKey) {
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
    if (hasActiveProColor(clip)) {
      src = applyProColorPipeline(src, clip);
    }
    if (clip.customLut?.data) {
      src = applyCubeLutToCanvas(src, clip.customLut, clip.customLutIntensity ?? 0.85);
    }

    const anim = computeInOutComboAnim(clip, localSec);
    const mw = src.videoWidth || src.naturalWidth || src.width || 640;
    const mh = src.videoHeight || src.naturalHeight || src.height || 640;
    const ratio = mw / Math.max(1, mh);
    const targetH = height * 0.46 * kf.scale * scale * anim.scale;
    const targetW = targetH * ratio;
    const cx = kf.x * width + anim.dx;
    const cy = kf.y * height + anim.dy;
    const bx = cx - targetW / 2;
    const by = cy - targetH / 2;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha * anim.alpha));
    ctx.globalCompositeOperation = clip.blendMode || "source-over";
    ctx.filter = buildFilterString(clip.color);
    applyMaskClip(ctx, clip.mask || "none", bx, by, targetW, targetH, clip.borderRadius || 0);
    ctx.drawImage(src, bx, by, targetW, targetH);
    ctx.restore();

    recordHitBox(hitBoxes, clip.id, bx, by, targetW, targetH, width, height);
  }

  // Track 3+: Text / Lower-Third / Callout / Privacy Blur & Mosaic Motion-Tracked Overlay
  const textClips = active.filter((c) => String(c.track || "").startsWith("text"));
  for (const clip of textClips) {
    if (clip.kind === "blur") {
      const localSec = Math.max(0, playheadSec - clip.start);
      const kf = evaluateKeyframes(clip, localSec);
      const bw = Math.max(48, Math.round(width * 0.24 * kf.scale));
      const bh = Math.max(36, Math.round(height * 0.16 * kf.scale));
      const bx = Math.max(0, Math.min(width - bw, Math.round(kf.x * width - bw / 2)));
      const by = Math.max(0, Math.min(height - bh, Math.round(kf.y * height - bh / 2)));
      ctx.save();
      ctx.beginPath();
      if (clip.blurShape === "ellipse") {
        ctx.ellipse(bx + bw / 2, by + bh / 2, bw / 2, bh / 2, 0, 0, Math.PI * 2);
      } else {
        ctx.roundRect(bx, by, bw, bh, 12);
      }
      ctx.clip();
      if (clip.blurMode === "mosaic") {
        const block = Math.max(8, Math.min(28, clip.blurStrength || 14));
        const sw = Math.max(4, Math.floor(bw / block));
        const sh = Math.max(4, Math.floor(bh / block));
        const tmp = document.createElement("canvas");
        tmp.width = sw;
        tmp.height = sh;
        const tctx = tmp.getContext("2d");
        tctx.imageSmoothingEnabled = false;
        tctx.drawImage(canvas, bx, by, bw, bh, 0, 0, sw, sh);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(tmp, 0, 0, sw, sh, bx, by, bw, bh);
      } else {
        ctx.filter = `blur(${Math.max(6, Math.min(36, clip.blurStrength || 18))}px)`;
        ctx.drawImage(canvas, bx, by, bw, bh, bx, by, bw, bh);
      }
      ctx.restore();
      recordHitBox(hitBoxes, clip.id, bx, by, bw, bh, width, height);
      continue;
    }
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
