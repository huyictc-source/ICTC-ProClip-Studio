// Master 60fps Compositor: merges 3D VFX + Hologram HUD + Dual-Mode Avatar + Kinetic Typography + Word-Synced Subtitles
// onto a SINGLE Master Canvas so canvas.captureStream(60) captures 100% of visual layers cleanly.

import { VFX_THEMES } from "./vfxScene3D";
import { drawCyberMC } from "./cyberMcRenderer";
import { drawRealisticAvatar } from "./realisticAvatarRenderer";
import { findActiveSubtitleAt } from "../utils/subtitleUtils";

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

// Crisp corner brackets + gold hairline frame around the broadcast safe area
function drawFrameBrackets(ctx, { width, height, theme, timeSec }) {
  const inset = Math.round(Math.min(width, height) * 0.025);
  const len = Math.round(Math.min(width, height) * 0.05);
  ctx.save();
  ctx.lineWidth = 2;
  ctx.lineCap = "square";
  ctx.strokeStyle = theme.primary;
  ctx.globalAlpha = 0.55 + Math.sin(timeSec * 1.4) * 0.1;
  const corners = [
    [inset, inset, 1, 1],
    [width - inset, inset, -1, 1],
    [inset, height - inset, 1, -1],
    [width - inset, height - inset, -1, -1],
  ];
  for (const [x, y, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, y + sy * len + 0.5);
    ctx.lineTo(x + 0.5, y + 0.5);
    ctx.lineTo(x + sx * len + 0.5, y + 0.5);
    ctx.stroke();
  }
  ctx.strokeStyle = "#fbbf24";
  ctx.globalAlpha = 0.14;
  ctx.lineWidth = 1;
  ctx.strokeRect(inset + 6.5, inset + 6.5, width - inset * 2 - 13, height - inset * 2 - 13);
  ctx.restore();
}

function recordHitBox(hitBoxes, id, x, y, w, h, width, height) {
  if (!hitBoxes) return;
  hitBoxes[id] = {
    x: Math.max(0, Math.min(1, x / width)),
    y: Math.max(0, Math.min(1, y / height)),
    w: Math.max(0.02, Math.min(1, w / width)),
    h: Math.max(0.02, Math.min(1, h / height)),
  };
}

function drawHologramHUD(ctx, { width, height, mcX, timeSec, voiceEnergy, scene, theme, activeKeyword, stageLayout, hitBoxes }) {
  drawFrameBrackets(ctx, { width, height, theme, timeSec });
  ctx.save();

  const badgeCfg = stageLayout?.badge || { x: 0.032, y: 0.035, scale: 1, visible: true };
  if (badgeCfg.visible !== false) {
    const bs = badgeCfg.scale ?? 1;
    const bw = 240 * bs;
    const bh = 44 * bs;
    const bx = Math.round(badgeCfg.x * width);
    const by = Math.round(badgeCfg.y * height);

    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(bs, bs);
    const badgeGrad = ctx.createLinearGradient(0, 0, 240, 44);
    badgeGrad.addColorStop(0, "rgba(8, 18, 38, 0.78)");
    badgeGrad.addColorStop(1, "rgba(8, 18, 38, 0.45)");
    ctx.strokeStyle = theme.primary;
    ctx.fillStyle = badgeGrad;
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, 0.5, 0.5, 240, 44, 10);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "rgba(251, 191, 36, 0.55)";
    ctx.beginPath();
    ctx.moveTo(14, 44.5);
    ctx.lineTo(90, 44.5);
    ctx.stroke();

    ctx.fillStyle = theme.primary;
    ctx.beginPath();
    ctx.arc(18, 22, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = "600 13px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = "#e2e8f0";
    ctx.fillText(`AI STUDIO • ${scene.vfxPreset.toUpperCase()}`, 32, 26);
    ctx.restore();

    recordHitBox(hitBoxes, "badge", bx, by, bw, bh, width, height);
  }

  // Subtle horizontal scanline sweep
  const scanY = ((timeSec * 90) % (height + 80)) - 40;
  const scanGrad = ctx.createLinearGradient(0, scanY - 22, 0, scanY + 22);
  scanGrad.addColorStop(0, "rgba(34,211,238,0)");
  scanGrad.addColorStop(0.5, "rgba(34,211,238,0.08)");
  scanGrad.addColorStop(1, "rgba(34,211,238,0)");
  ctx.fillStyle = scanGrad;
  ctx.fillRect(0, scanY - 22, width, 44);

  // Floating Hologram Data Callout (positioned via stageLayout.callout so user can move/resize/hide freely)
  const calloutCfg = stageLayout?.callout || { x: 0.5, y: 0.69, scale: 1, visible: true };
  if (activeKeyword && calloutCfg.visible !== false) {
    const cs = calloutCfg.scale ?? 1;
    const baseW = Math.min(320, width * 0.44);
    const baseH = 92;
    const cardW = baseW * cs;
    const cardH = baseH * cs;
    const floatY = Math.sin(timeSec * 3.2) * 4;
    const cardX = Math.max(12, Math.min(width - cardW - 12, calloutCfg.x * width - cardW / 2));
    const cardY = Math.max(12, Math.min(height - cardH - 12, calloutCfg.y * height - cardH / 2 + floatY));

    ctx.save();
    ctx.translate(cardX, cardY);
    ctx.scale(cs, cs);

    ctx.fillStyle = "rgba(8, 18, 38, 0.86)";
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2;
    ctx.shadowColor = theme.accent;
    ctx.shadowBlur = 16 + voiceEnergy * 10;
    drawRoundedRect(ctx, 0, 0, baseW, baseH, 14);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = theme.accent;
    ctx.font = "700 11px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("✦ ĐIỂM NHẤN HOLOGRAM", 16, 26);

    ctx.fillStyle = "#ffffff";
    ctx.font = "700 22px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(activeKeyword.toUpperCase(), 16, 58, baseW - 32);

    // Mini audio bar inside HUD
    for (let i = 0; i < 10; i++) {
      const bh = 4 + Math.abs(Math.sin(timeSec * 12 + i)) * (6 + voiceEnergy * 16);
      ctx.fillStyle = i % 2 === 0 ? theme.primary : theme.accent;
      ctx.fillRect(16 + i * 14, baseH - 12 - bh * 0.4, 8, bh * 0.4);
    }
    ctx.restore();

    recordHitBox(hitBoxes, "callout", cardX, cardY, cardW, cardH, width, height);
  }

  ctx.restore();
}

function drawKineticTitle(ctx, { width, height, scene, theme, titleAnim, stageLayout, hitBoxes }) {
  const titleCfg = stageLayout?.title || { x: 0.045, y: 0.13, scale: 1, visible: true };
  if (!scene.title || titleCfg.visible === false) return;
  ctx.save();
  const alpha = Math.max(0, Math.min(1, titleAnim.opacity ?? 1));
  const slideY = titleAnim.yOffset ?? 0;
  ctx.globalAlpha = alpha;

  const isPortrait = height > width;
  const ts = titleCfg.scale ?? 1;
  const x = Math.round(titleCfg.x * width);
  const y = Math.round(titleCfg.y * height) + slideY;
  const maxTextW = Math.max(160, (width - x - 24) / ts);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(ts, ts);

  // Accent bar
  ctx.fillStyle = theme.accent;
  ctx.shadowColor = theme.accent;
  ctx.shadowBlur = 14;
  ctx.fillRect(0, -24, 6, 62);
  ctx.shadowBlur = 0;

  // Kicker label
  ctx.font = "700 13px 'Segoe UI', system-ui, sans-serif";
  ctx.fillStyle = theme.primary;
  ctx.fillText(`PHÂN CẢNH • ${scene.cameraAngle.toUpperCase()}`, 18, -6, maxTextW);

  // Main Kinetic Title
  const titleSize = isPortrait ? 28 : 36;
  ctx.font = `800 ${titleSize}px 'Segoe UI', system-ui, sans-serif`;
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "rgba(0,0,0,0.65)";
  ctx.shadowBlur = 12;
  ctx.fillText(scene.title, 18, titleSize - 2, maxTextW);
  const measuredW = Math.min(maxTextW + 24, ctx.measureText(scene.title).width + 26);
  ctx.restore();

  recordHitBox(hitBoxes, "title", x, y - 26 * ts, measuredW * ts, 68 * ts, width, height);
  ctx.restore();
}

function drawVideoFitted(ctx, videoEl, x, y, w, h, fit = "contain") {
  const vw = videoEl.videoWidth || 1280;
  const vh = videoEl.videoHeight || 720;
  if (!vw || !vh) return;
  const vr = vw / vh;
  const br = w / h;

  let dx = x;
  let dy = y;
  let dw = w;
  let dh = h;

  if (fit === "cover") {
    if (vr > br) {
      dw = h * vr;
      dx = x - (dw - w) / 2;
    } else {
      dh = w / vr;
      dy = y - (dh - h) / 2;
    }
  } else {
    // contain
    if (vr > br) {
      dh = w / vr;
      dy = y + (h - dh) / 2;
    } else {
      dw = h * vr;
      dx = x + (w - dw) / 2;
    }
  }

  ctx.drawImage(videoEl, dx, dy, dw, dh);
}

function drawScreenClipLayer(ctx, { videoEl, width, height, layout = "pip", fit = "contain", theme, stageLayout, hitBoxes }) {
  const clipCfg = stageLayout?.clip || { x: 0.5, y: 0.42, scale: 1, visible: true };
  if (!videoEl || videoEl.readyState < 2 || clipCfg.visible === false) return false;
  const isPortrait = height > width;
  const sc = clipCfg.scale ?? 1;

  ctx.save();
  if (layout === "pip" && Math.abs(sc - 1) < 0.02 && Math.abs(clipCfg.x - 0.5) < 0.02 && Math.abs(clipCfg.y - (isPortrait ? 0.41 : 0.52)) < 0.02) {
    // Default full-frame screen recording
    ctx.fillStyle = "#040814";
    ctx.fillRect(0, 0, width, height);
    drawVideoFitted(ctx, videoEl, 0, 0, width, height, fit);
    recordHitBox(hitBoxes, "clip", 0, 0, width, height, width, height);
    ctx.restore();
    return true;
  }

  // Draggable & resizable showcase/split/pip window centered on (clipCfg.x, clipCfg.y)
  const baseW = layout === "pip" ? width * 0.92 : isPortrait ? width * 0.90 : width * 0.68;
  const baseH = layout === "pip" ? height * 0.78 : isPortrait ? height * 0.36 : height * 0.64;
  const boxW = Math.min(width, Math.max(160, Math.round(baseW * sc)));
  const boxH = Math.min(height, Math.max(120, Math.round(baseH * sc)));
  const boxX = Math.round(clipCfg.x * width - boxW / 2);
  const boxY = Math.round(clipCfg.y * height - boxH / 2);

  // Soft cyan/gold ambient halo behind glass window
  ctx.shadowColor = theme.primary;
  ctx.shadowBlur = 24;
  ctx.fillStyle = "rgba(6, 12, 26, 0.88)";
  drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 16);
  ctx.fill();
  ctx.shadowBlur = 0;

  // Clip video inside rounded glass window (leaving a slim 26px studio title bar)
  const barH = 26;
  ctx.save();
  drawRoundedRect(ctx, boxX + 2, boxY + barH, boxW - 4, boxH - barH - 2, 12);
  ctx.clip();
  ctx.fillStyle = "#020612";
  ctx.fillRect(boxX + 2, boxY + barH, boxW - 4, boxH - barH - 2);
  drawVideoFitted(ctx, videoEl, boxX + 2, boxY + barH, boxW - 4, boxH - barH - 2, fit);
  ctx.restore();

  // Glass window header dots & border
  const dotColors = ["#f43f5e", "#fbbf24", "#34d399"];
  dotColors.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(boxX + 16 + i * 13, boxY + barH / 2, 3.8, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.font = "600 11px 'Segoe UI', system-ui, sans-serif";
  ctx.fillStyle = "rgba(226, 232, 240, 0.72)";
  ctx.fillText("SCREEN CAPTURE • HD", boxX + 62, boxY + barH / 2 + 4);

  ctx.strokeStyle = theme.primary;
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = 1.6;
  drawRoundedRect(ctx, boxX + 0.5, boxY + 0.5, boxW - 1, boxH - 1, 16);
  ctx.stroke();

  recordHitBox(hitBoxes, "clip", boxX, boxY, boxW, boxH, width, height);
  ctx.restore();
  return true;
}

function wrapSubtitleWords(ctx, displayWords, maxLineWidth) {
  const lines = [];
  let current = [];
  let currentW = 0;
  const spaceW = ctx.measureText(" ").width;

  for (const w of displayWords) {
    const ww = ctx.measureText(w.text).width;
    if (current.length > 0 && currentW + spaceW + ww > maxLineWidth && lines.length < 1) {
      lines.push(current);
      current = [w];
      currentW = ww;
    } else {
      current.push(w);
      currentW += (current.length > 1 ? spaceW : 0) + ww;
    }
  }
  if (current.length) lines.push(current);
  return lines;
}

function drawSubtitles(ctx, {
  width,
  height,
  words,
  currentMs,
  fallbackText,
  theme,
  subtitleSource = "tts",
  subtitleCues = [],
  clipCurrentMs = 0,
  subStyle = "karaoke",
  subPosition = "bottom",
  subFontScale = 1.0,
  subOffsetMs = 0,
  stageLayout,
  hitBoxes,
}) {
  const subCfg = stageLayout?.subtitle;
  if (subCfg && subCfg.visible === false) return;

  const isPortrait = height > width;
  const maxWidth = width * 0.88;
  const baseFontSize = isPortrait ? 24 : 26;
  const layerScale = subCfg?.scale ?? 1.0;
  const fontSize = Math.round(baseFontSize * Math.max(0.6, Math.min(1.65, (subFontScale || 1.0) * layerScale)));

  ctx.save();
  ctx.font = `${subStyle === "tiktok" ? "900" : "700"} ${fontSize}px 'Segoe UI', system-ui, sans-serif`;
  ctx.textAlign = "left";

  let displayWords = [];

  if (subtitleSource === "custom" && subtitleCues && subtitleCues.length > 0) {
    const hit = findActiveSubtitleAt(subtitleCues, clipCurrentMs, subOffsetMs);
    if (hit) {
      displayWords = hit.words;
    }
  } else if (words && words.length > 0) {
    const shiftedMs = currentMs + (subOffsetMs || 0);
    let activeIdx = words.findIndex((w) => shiftedMs >= w.start_ms && shiftedMs <= w.end_ms + 120);
    if (activeIdx === -1 && shiftedMs > 0) {
      activeIdx = words.reduce((best, w, i) => (w.start_ms <= shiftedMs ? i : best), 0);
    }
    const windowSize = isPortrait ? 8 : 12;
    const pageStart = Math.max(0, Math.floor(Math.max(0, activeIdx) / windowSize) * windowSize);
    displayWords = words.slice(pageStart, pageStart + windowSize).map((w, idx) => ({
      text: w.text,
      active: pageStart + idx === activeIdx,
    }));
  } else if (fallbackText && subtitleSource === "tts") {
    displayWords = fallbackText.split(/\s+/).slice(0, 10).map((t) => ({ text: t, active: false }));
  }

  if (!displayWords.length) {
    ctx.restore();
    return;
  }

  const lines = wrapSubtitleWords(ctx, displayWords, maxWidth - 44);
  const lineHeight = Math.round(fontSize * 1.32);
  const padX = 24;
  const padY = 14;
  const maxLineW = Math.max(
    ...lines.map((ln) => ctx.measureText(ln.map((w) => w.text).join(" ")).width)
  );
  const boxW = Math.min(maxWidth, maxLineW + padX * 2);
  const boxH = lines.length * lineHeight + padY * 2 - 4;
  const anchorX = subCfg ? subCfg.x * width : width / 2;
  const boxX = Math.max(10, Math.min(width - boxW - 10, anchorX - boxW / 2));

  let boxY;
  if (subCfg) {
    boxY = Math.max(10, Math.min(height - boxH - 10, subCfg.y * height - boxH / 2));
  } else if (subPosition === "top") {
    boxY = Math.round(height * 0.08);
  } else if (subPosition === "middle") {
    boxY = Math.round((height - boxH) / 2);
  } else {
    boxY = height - boxH - (isPortrait ? 44 : 28);
  }
  recordHitBox(hitBoxes, "subtitle", boxX, boxY, boxW, boxH, width, height);

  // Draw backdrop pill for Glass & Karaoke modes (TikTok mode uses bold outlined floating text)
  if (subStyle !== "tiktok") {
    ctx.fillStyle = subStyle === "glass" ? "rgba(6, 12, 28, 0.82)" : "rgba(4, 9, 22, 0.78)";
    ctx.strokeStyle = subStyle === "glass" ? "rgba(251, 191, 36, 0.42)" : "rgba(56, 189, 248, 0.42)";
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 14);
    ctx.fill();
    ctx.stroke();
  }

  const spaceW = ctx.measureText(" ").width;

  lines.forEach((ln, lineIdx) => {
    const lineStr = ln.map((w) => w.text).join(" ");
    const totalW = ctx.measureText(lineStr).width;
    const scaleX = totalW > boxW - 24 ? (boxW - 24) / totalW : 1;
    const baseY = boxY + padY + lineIdx * lineHeight + fontSize * 0.85;

    ctx.save();
    ctx.translate(boxX + boxW / 2, baseY);
    ctx.scale(scaleX, 1);
    let cursorX = -totalW / 2;

    for (const w of ln) {
      const ww = ctx.measureText(w.text).width;
      const highlight = w.active && subStyle !== "glass";

      if (subStyle === "tiktok") {
        ctx.lineJoin = "round";
        ctx.lineWidth = Math.max(5, Math.round(fontSize * 0.22));
        ctx.strokeStyle = "rgba(2, 6, 18, 0.95)";
        ctx.strokeText(w.text, cursorX, 0);
      }

      if (highlight) {
        ctx.fillStyle = "#fbbf24";
        ctx.shadowColor = "#fbbf24";
        ctx.shadowBlur = 14;
      } else {
        ctx.fillStyle = "#f8fafc";
        ctx.shadowBlur = subStyle === "tiktok" ? 4 : 0;
        ctx.shadowColor = "rgba(0,0,0,0.85)";
      }
      ctx.fillText(w.text, cursorX, 0);
      cursorX += ww + spaceW;
    }
    ctx.restore();
  });

  ctx.restore();
}

function drawStageSpotlights(ctx, { width, height, mcX, timeSec, voiceEnergy, theme, showFloor }) {
  ctx.save();
  ctx.globalCompositeOperation = "screen";

  const sway = Math.sin(timeSec * 0.45) * width * 0.025;
  const energyAlpha = 0.08 + voiceEnergy * 0.05;

  // Left cyan overhead volumetric spotlight cone
  const leftCone = ctx.createLinearGradient(width * 0.18 + sway, 0, mcX, height * 0.88);
  leftCone.addColorStop(0, `${theme.primary}38`);
  leftCone.addColorStop(0.55, `${theme.primary}12`);
  leftCone.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = leftCone;
  ctx.beginPath();
  ctx.moveTo(width * 0.14 + sway, 0);
  ctx.lineTo(width * 0.24 + sway, 0);
  ctx.lineTo(mcX + width * 0.24, height * 0.92);
  ctx.lineTo(mcX - width * 0.16, height * 0.92);
  ctx.closePath();
  ctx.fill();

  // Right golden overhead volumetric spotlight cone
  const rightCone = ctx.createLinearGradient(width * 0.82 - sway, 0, mcX, height * 0.88);
  rightCone.addColorStop(0, "rgba(251, 191, 36, 0.22)");
  rightCone.addColorStop(0.55, "rgba(251, 191, 36, 0.07)");
  rightCone.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = rightCone;
  ctx.beginPath();
  ctx.moveTo(width * 0.76 - sway, 0);
  ctx.lineTo(width * 0.86 - sway, 0);
  ctx.lineTo(mcX + width * 0.16, height * 0.92);
  ctx.lineTo(mcX - width * 0.24, height * 0.92);
  ctx.closePath();
  ctx.fill();

  // Soft golden-cyan reflective stage floor pool under presenter
  if (showFloor) {
    const floorGrad = ctx.createRadialGradient(
      mcX,
      height * 0.94,
      width * 0.03,
      mcX,
      height * 0.94,
      width * 0.36
    );
    floorGrad.addColorStop(0, `rgba(251, 191, 36, ${(energyAlpha * 2.1).toFixed(3)})`);
    floorGrad.addColorStop(0.45, `${theme.primary}1c`);
    floorGrad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = floorGrad;
    ctx.beginPath();
    ctx.ellipse(mcX, height * 0.94, width * 0.36, height * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function compositeFrame(masterCanvas, {
  vfx3D,
  avatar3D,
  chromaKey,
  scene,
  avatarMode,
  avatarPosition,
  avatarScale = 1.0,
  rimStrength = 0.52,
  showHud = true,
  showFloor = true,
  showSubs = true,
  localLipSync = true,
  character,
  cloudVideoEl,
  customMediaEl,
  screenClipEl,
  clipLayout = "pip",
  clipFit = "contain",
  subtitleSource = "tts",
  subtitleCues = [],
  clipCurrentMs = 0,
  subStyle = "karaoke",
  subPosition = "bottom",
  subFontScale = 1.0,
  subOffsetMs = 0,
  stageLayout,
  hitBoxes,
  chromaOpts,
  timeSec,
  sceneElapsedSec,
  currentAudioMs,
  words,
  voiceEnergy,
  lowFreq,
  midFreq,
  highFreq,
  isSpeaking,
  titleAnim,
}) {
  const ctx = masterCanvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const width = masterCanvas.width;
  const height = masterCanvas.height;
  const theme = VFX_THEMES[scene.vfxPreset] || VFX_THEMES["Cyber Grid"];
  if (hitBoxes) {
    for (const k of Object.keys(hitBoxes)) delete hitBoxes[k];
  }

  // 1. Deep gradient studio backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, theme.bgTop);
  bg.addColorStop(1, theme.bgBot);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // 2. Three.js 3D Particle Morphing VFX Layer
  vfx3D.resize(width, height);
  vfx3D.setPreset(scene.vfxPreset);
  vfx3D.setCameraMode(scene.cameraAngle);
  vfx3D.setFloorVisible(showFloor);
  const vfxCanvas = vfx3D.render(timeSec, voiceEnergy, sceneElapsedSec);
  ctx.drawImage(vfxCanvas, 0, 0, width, height);

  // Compute MC horizontal anchor based on Left / Center / Right setting
  const hasVisibleAvatar =
    avatarMode !== "none" &&
    ((avatarMode === "3d" && Boolean(avatar3D?.isLoaded)) ||
      (avatarMode === "cloud" && Boolean(character)) ||
      (avatarMode === "custom" && Boolean(customMediaEl)));

  const hasScreenClip = Boolean(screenClipEl && screenClipEl.readyState >= 2);
  const isPipWithClip = hasScreenClip && clipLayout === "pip";

  // Anchor MC from stageLayout.avatar (draggable anywhere on canvas)
  const avatarCfg = stageLayout?.avatar || { x: 0.5, y: 0.96, scale: 1, visible: true };
  let mcX = avatarCfg.x * width;
  const mcBaseY = avatarCfg.y * height;

  // 2.5. Screen Recording Clip Layer (or Volumetric Spotlights on pure 3D VFX stage)
  if (hasScreenClip) {
    drawScreenClipLayer(ctx, {
      videoEl: screenClipEl,
      width,
      height,
      layout: clipLayout,
      fit: clipFit,
      theme,
      stageLayout,
      hitBoxes,
    });
  } else {
    drawStageSpotlights(ctx, { width, height, mcX, timeSec, voiceEnergy, theme, showFloor });
  }

  // Detect active highlight keyword in scene script
  let activeKeyword = "";
  const keywords = (scene.keywords || "")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
  if (keywords.length > 0) {
    if (isSpeaking && words && words.length > 0) {
      const spokenSoFar = words
        .filter((w) => w.start_ms <= currentAudioMs + 400)
        .map((w) => w.text)
        .join(" ")
        .toLowerCase();
      activeKeyword = keywords.find((k) => spokenSoFar.includes(k.toLowerCase())) || keywords[0];
    } else {
      activeKeyword = keywords[0];
    }
  }

  // 3. Hologram HUD & Data Overlay
  if (showHud) {
    drawHologramHUD(ctx, { width, height, mcX, timeSec, voiceEnergy, scene, theme, activeKeyword, stageLayout, hitBoxes });
  }

  // 4. Hybrid Pro Digital Avatar Layer
  const isPortrait = height > width;
  const pipMultiplier = isPipWithClip ? 0.52 : hasScreenClip && clipLayout === "split" ? 0.62 : 1.0;
  const clampedScale = Math.max(0.4, Math.min(1.85, (avatarScale || 1.0) * (avatarCfg.scale ?? 1.0))) * pipMultiplier;

  if (avatarMode === "none" || avatarCfg.visible === false) {
    // Hidden MC
  } else if (avatarMode === "3d" && avatar3D?.isLoaded) {
    const targetH = (isPortrait ? height * 0.72 : height * 0.92) * clampedScale;
    const targetW = targetH * 0.75;
    avatar3D.resize(Math.round(targetW), Math.round(targetH));

    // Subtle futuristic studio halo behind 3D presenter
    ctx.save();
    const haloY = mcBaseY - targetH * 0.62;
    const haloR = targetW * 0.36;
    const glow = ctx.createRadialGradient(mcX, haloY, haloR * 0.1, mcX, haloY, haloR * 1.4);
    glow.addColorStop(0, `${theme.primary}2e`);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(mcX, haloY, haloR * 1.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = theme.primary;
    ctx.globalAlpha = 0.24 + voiceEnergy * 0.34;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(mcX, haloY, haloR + voiceEnergy * 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const avatarCanvas = avatar3D.render({
      timeSec,
      voiceEnergy,
      lowFreq,
      midFreq,
      highFreq,
      isSpeaking,
      primaryColor: theme.primary,
      rimStrength,
    });

    if (avatarCanvas) {
      const drawX = mcX - targetW / 2;
      const drawY = mcBaseY - targetH;
      ctx.save();
      ctx.drawImage(avatarCanvas, drawX, drawY, targetW, targetH);
      ctx.restore();
      recordHitBox(hitBoxes, "avatar", drawX, drawY, targetW, targetH, width, height);
    }
  } else if (avatarMode === "cloud" && cloudVideoEl && cloudVideoEl.readyState >= 2) {
    const keyedCanvas = chromaKey.process(cloudVideoEl, {
      enableChromaKey: true,
      keyColor: character?.keyColor || "#00ee00",
      similarity: 0.36,
      smoothness: 0.15,
      spill: 0.92,
      rimColor: theme.primary,
      rimStrength: Math.min(0.95, rimStrength + voiceEnergy * 0.3),
    });
    if (keyedCanvas) {
      const targetH = (isPortrait ? height * 0.64 : height * 0.84) * clampedScale;
      const ratio = keyedCanvas.width / keyedCanvas.height;
      const targetW = targetH * ratio;
      const drawX = mcX - targetW / 2;
      const drawY = mcBaseY - targetH;
      ctx.save();
      ctx.shadowColor = theme.primary;
      ctx.shadowBlur = 14 + voiceEnergy * 14;
      ctx.drawImage(keyedCanvas, drawX, drawY, targetW, targetH);
      ctx.restore();
      recordHitBox(hitBoxes, "avatar", drawX, drawY, targetW, targetH, width, height);
    }
  } else if (avatarMode === "custom" && customMediaEl) {
    const keyedCanvas = chromaKey.process(customMediaEl, {
      ...chromaOpts,
      rimColor: theme.primary,
    });
    if (keyedCanvas) {
      const targetH = (isPortrait ? height * 0.62 : height * 0.80) * clampedScale;
      const ratio = keyedCanvas.width / keyedCanvas.height;
      const targetW = targetH * ratio;
      const bob = Math.sin(timeSec * 2.0) * 3 + (isSpeaking ? -voiceEnergy * 5 : 0);
      const drawX = mcX - targetW / 2;
      const drawY = mcBaseY - targetH + bob;
      ctx.save();
      ctx.shadowColor = theme.primary;
      ctx.shadowBlur = 14 + voiceEnergy * 14;
      ctx.drawImage(keyedCanvas, drawX, drawY, targetW, targetH);
      ctx.restore();
      recordHitBox(hitBoxes, "avatar", drawX, drawY, targetW, targetH, width, height);
    }
  } else if (avatarMode === "cloud" && character?.type === "realistic") {
    const targetH = (isPortrait ? height * 0.64 : height * 0.84) * clampedScale;
    const drewRealistic = drawRealisticAvatar(ctx, {
      character,
      chromaKey,
      cx: mcX,
      baseY: mcBaseY,
      targetH,
      timeSec,
      voiceEnergy,
      lowFreq,
      midFreq,
      highFreq,
      isSpeaking: localLipSync ? isSpeaking : false,
      primaryColor: theme.primary,
      accentColor: theme.accent,
      rimStrength,
    });

    if (drewRealistic) {
      const estW = targetH * 0.75;
      recordHitBox(hitBoxes, "avatar", mcX - estW / 2, mcBaseY - targetH, estW, targetH, width, height);
    }
  } else if (avatarMode === "3d") {
    // Waiting for user to upload a new .VRM / .GLB presenter — leave stage clean
  } else {
    const mcScale = (isPortrait ? 1.15 : 1.12) * clampedScale;
    drawCyberMC(ctx, {
      cx: mcX,
      baseY: mcBaseY,
      scale: mcScale,
      timeSec,
      voiceEnergy,
      lowFreq,
      midFreq,
      highFreq,
      isSpeaking,
      primaryColor: theme.primary,
      accentColor: theme.accent,
    });
    recordHitBox(hitBoxes, "avatar", mcX - 130 * mcScale, mcBaseY - 380 * mcScale, 260 * mcScale, 380 * mcScale, width, height);
  }

  // 5. Kinetic Typography Motion Title
  drawKineticTitle(ctx, { width, height, scene, theme, titleAnim, stageLayout, hitBoxes });

  // 6. Smart Word-Synced Subtitles (Edge-TTS / Whisper / Custom SRT)
  if (showSubs) {
    drawSubtitles(ctx, {
      width,
      height,
      words,
      currentMs: currentAudioMs,
      fallbackText: scene.script,
      theme,
      subtitleSource,
      subtitleCues,
      clipCurrentMs,
      subStyle,
      subPosition,
      subFontScale,
      subOffsetMs,
      stageLayout,
      hitBoxes,
    });
  }
}
