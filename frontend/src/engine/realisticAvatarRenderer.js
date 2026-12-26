// Photorealistic 8K Studio Avatar Live-Rigging & Lip-Sync Engine (60fps)
// Features:
// - Broadcast YCbCr WebGL Chroma-Key + VFX-synced Rim-Light
// - Natural chest breathing, subtle speaking cadence sway & micro head-nod
// - Calibrated photorealistic natural eye blinking with skin-matched eyelids
// - Smooth temporally-filtered 6-viseme realistic mouth animation (no harsh snapping)
// - Modern futuristic hologram halo & audio equalizer ring behind presenter

import { pickViseme } from "./cyberMcRenderer";

// Image cache for instant switching between all 6 studio presenters
const imageCache = new Map();

// Temporal smoothing state for silky-smooth 60fps animation
const rigState = {
  mouthOpen: 0,
  mouthWidth: 1,
  mouthRound: 0,
  teethAlpha: 0,
  energySmooth: 0,
  lastViseme: "closed",
};

export function preloadCharacterImages(characters) {
  for (const ch of characters) {
    if (ch.type === "realistic" && ch.imageUrl && !imageCache.has(ch.id)) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = ch.imageUrl;
      imageCache.set(ch.id, img);
    }
  }
}

export function getCharacterImage(character) {
  if (!character?.imageUrl) return null;
  let img = imageCache.get(character.id);
  if (!img) {
    img = new Image();
    img.crossOrigin = "anonymous";
    img.src = character.imageUrl;
    imageCache.set(character.id, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

function shadeHex(hex, factor) {
  const clean = (hex || "#d8a48c").replace("#", "");
  const n = parseInt(clean, 16);
  const r = Math.max(0, Math.min(255, Math.round(((n >> 16) & 255) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(((n >> 8) & 255) * factor)));
  const b = Math.max(0, Math.min(255, Math.round((n & 255) * factor)));
  return `rgb(${r},${g},${b})`;
}

function drawStudioHalo(ctx, { cx, cy, radius, timeSec, energy, primaryColor, accentColor, isSpeaking }) {
  ctx.save();
  ctx.translate(cx, cy);

  // Soft volumetric studio backlight glow behind head & shoulders
  const glow = ctx.createRadialGradient(0, 0, radius * 0.15, 0, 0, radius * 1.45);
  glow.addColorStop(0, `${primaryColor}33`);
  glow.addColorStop(0.5, `${primaryColor}14`);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.45, 0, Math.PI * 2);
  ctx.fill();

  // Sleek ultra-thin modern glass-tech ring
  ctx.strokeStyle = primaryColor;
  ctx.globalAlpha = 0.22 + energy * 0.32;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, radius + energy * 14, 0, Math.PI * 2);
  ctx.stroke();

  // Counter-rotating dashed precision arc
  ctx.save();
  ctx.rotate(-timeSec * 0.22);
  ctx.setLineDash([18, 14, 6, 14]);
  ctx.strokeStyle = accentColor;
  ctx.globalAlpha = 0.24 + energy * 0.28;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.09 + energy * 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Subtle audio-reactive spectrum ticks along outer rim
  const segs = 36;
  const baseR = radius * 1.13 + energy * 12;
  for (let i = 0; i < segs; i++) {
    const ang = (i / segs) * Math.PI * 2 + timeSec * 0.3;
    const wave = isSpeaking
      ? Math.abs(Math.sin(timeSec * 10.5 + i * 0.65)) * energy * 18
      : Math.abs(Math.sin(timeSec * 1.6 + i * 0.4)) * 3;
    const x1 = Math.cos(ang) * baseR;
    const y1 = Math.sin(ang) * baseR;
    const x2 = Math.cos(ang) * (baseR + 3 + wave);
    const y2 = Math.sin(ang) * (baseR + 3 + wave);
    ctx.strokeStyle = i % 6 === 0 ? accentColor : primaryColor;
    ctx.globalAlpha = 0.26 + energy * 0.45;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawRealisticBlink(ctx, eye, drawX, drawY, drawW, drawH, blinkAmt, skinTone) {
  if (blinkAmt <= 0.03) return;
  const ex = drawX + eye.x * drawW;
  const ey = drawY + eye.y * drawH;
  const rx = eye.w * drawW * 0.64;
  const ry = Math.max(3.5, eye.h * drawH * 0.92);

  ctx.save();
  // Clip to an expanded eye socket ellipse so the descending eyelid blends seamlessly
  ctx.beginPath();
  ctx.ellipse(ex, ey, rx * 1.15, ry * 1.35, 0, 0, Math.PI * 2);
  ctx.clip();

  const lidBottomY = ey - ry * 1.15 + blinkAmt * (ry * 2.25);

  // Soft skin-matched upper eyelid descending over the eye
  const lidGrad = ctx.createLinearGradient(ex, ey - ry * 1.3, ex, lidBottomY + 2);
  lidGrad.addColorStop(0, shadeHex(skinTone, 0.96));
  lidGrad.addColorStop(0.75, shadeHex(skinTone, 0.92));
  lidGrad.addColorStop(1, shadeHex(skinTone, 0.78));

  ctx.globalAlpha = Math.min(0.95, 0.25 + blinkAmt * 0.75);
  ctx.fillStyle = lidGrad;
  ctx.beginPath();
  ctx.rect(ex - rx * 1.25, ey - ry * 1.5, rx * 2.5, lidBottomY - (ey - ry * 1.5));
  ctx.fill();

  // Natural dark eyelash curve along the closing edge
  ctx.strokeStyle = "rgba(24, 16, 14, 0.72)";
  ctx.lineWidth = Math.max(1.4, ry * 0.22);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(ex - rx * 0.92, lidBottomY - ry * 0.12);
  ctx.quadraticCurveTo(ex, lidBottomY + ry * 0.28 * blinkAmt, ex + rx * 0.92, lidBottomY - ry * 0.12);
  ctx.stroke();

  ctx.restore();
}

function drawRealisticMouth(ctx, mouth, drawX, drawY, drawW, drawH, { open, widthScale, roundness, teethAlpha }, lipColor, skinTone) {
  if (open <= 0.04) return;

  const mx = drawX + mouth.x * drawW;
  const my = drawY + mouth.y * drawH;
  const baseRx = mouth.w * drawW * 0.44;
  const baseRy = Math.max(3, mouth.h * drawH * 0.46);

  const rx = baseRx * widthScale;
  const openRy = baseRy * (0.28 + open * 1.18);
  const centerY = my + open * baseRy * 0.35;

  ctx.save();

  // 1. Subtle soft lip-blend shadow around mouth opening
  const outerGrad = ctx.createRadialGradient(mx, centerY, rx * 0.2, mx, centerY, rx * 1.25);
  outerGrad.addColorStop(0, "rgba(42, 12, 16, 0.55)");
  outerGrad.addColorStop(0.7, `${lipColor}66`);
  outerGrad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = outerGrad;
  ctx.beginPath();
  ctx.ellipse(mx, centerY, rx * 1.22, openRy * 1.55, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. Sculpted inner mouth cavity (natural Cupid's bow upper arch + rounded lower jaw)
  ctx.save();
  ctx.beginPath();
  const topY = centerY - openRy * (0.72 - roundness * 0.12);
  const botY = centerY + openRy * (0.98 + roundness * 0.15);
  ctx.moveTo(mx - rx, centerY - openRy * 0.08);
  ctx.quadraticCurveTo(mx, topY, mx + rx, centerY - openRy * 0.08);
  ctx.quadraticCurveTo(mx, botY, mx - rx, centerY - openRy * 0.08);
  ctx.closePath();

  const cavGrad = ctx.createLinearGradient(mx, topY, mx, botY);
  cavGrad.addColorStop(0, "#24080d");
  cavGrad.addColorStop(0.55, "#46141d");
  cavGrad.addColorStop(1, "#66202a");
  ctx.fillStyle = cavGrad;
  ctx.globalAlpha = Math.min(0.92, 0.35 + open * 0.65);
  ctx.fill();

  // Clip inside mouth cavity for teeth & tongue
  ctx.clip();

  // 3. Soft realistic upper teeth (natural warm ivory, never harsh white)
  if (teethAlpha > 0.08 && openRy > 2.2) {
    const teethH = Math.min(openRy * 0.56, baseRy * 0.65);
    const teethGrad = ctx.createLinearGradient(mx, topY, mx, topY + teethH);
    teethGrad.addColorStop(0, "rgba(218, 208, 200, 0.92)");
    teethGrad.addColorStop(0.6, "rgba(242, 237, 232, 0.95)");
    teethGrad.addColorStop(1, "rgba(205, 192, 185, 0.78)");
    ctx.fillStyle = teethGrad;
    ctx.globalAlpha = teethAlpha * Math.min(1, open * 1.4);
    ctx.beginPath();
    ctx.roundRect(mx - rx * 0.72, topY - 1, rx * 1.44, teethH, 3);
    ctx.fill();
  }

  // 4. Subtle tongue depth on wide vowels ("aa", "oh")
  if (open > 0.42) {
    ctx.fillStyle = "rgba(150, 58, 66, 0.52)";
    ctx.globalAlpha = (open - 0.35) * 0.9;
    ctx.beginPath();
    ctx.ellipse(mx, botY + openRy * 0.1, rx * 0.58, openRy * 0.55, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore(); // end mouth cavity clip

  // 5. Softly shaded lower lip contour moving naturally with jaw
  ctx.strokeStyle = shadeHex(lipColor, 0.94);
  ctx.globalAlpha = Math.min(0.75, 0.25 + open * 0.55);
  ctx.lineWidth = Math.max(1.8, baseRy * 0.42);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(mx - rx * 0.88, centerY + openRy * 0.08);
  ctx.quadraticCurveTo(mx, botY + baseRy * 0.22, mx + rx * 0.88, centerY + openRy * 0.08);
  ctx.stroke();

  // Subtle chin highlight blend just below lower lip on wide vowels
  if (open > 0.35) {
    ctx.strokeStyle = shadeHex(skinTone, 0.86);
    ctx.globalAlpha = (open - 0.3) * 0.32;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mx - rx * 0.5, botY + baseRy * 0.52);
    ctx.quadraticCurveTo(mx, botY + baseRy * 0.68, mx + rx * 0.5, botY + baseRy * 0.52);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawRealisticAvatar(ctx, {
  character,
  chromaKey,
  cx,
  baseY,
  targetH,
  timeSec,
  voiceEnergy,
  lowFreq,
  midFreq,
  highFreq,
  isSpeaking,
  primaryColor = "#22d3ee",
  accentColor = "#f59e0b",
  rimStrength = 0.52,
}) {
  const img = getCharacterImage(character);
  if (!img) return false;

  // Smooth voice energy to avoid jittery motion
  rigState.energySmooth += (voiceEnergy - rigState.energySmooth) * 0.22;
  const smoothE = rigState.energySmooth;

  // Determine target viseme parameters and smoothly interpolate at 60fps
  const viseme = isSpeaking ? pickViseme(lowFreq, midFreq, highFreq, voiceEnergy) : "closed";
  let tOpen = 0;
  let tWidth = 1.0;
  let tRound = 0;
  let tTeeth = 0;

  if (viseme === "aa") {
    tOpen = 0.62 + Math.min(0.38, voiceEnergy * 0.48);
    tWidth = 0.96;
    tRound = 0.35;
    tTeeth = 0.72;
  } else if (viseme === "ee") {
    tOpen = 0.34 + voiceEnergy * 0.22;
    tWidth = 1.12;
    tRound = 0.0;
    tTeeth = 0.92;
  } else if (viseme === "oh") {
    tOpen = 0.58 + voiceEnergy * 0.28;
    tWidth = 0.68;
    tRound = 0.95;
    tTeeth = 0.22;
  } else if (viseme === "fv") {
    tOpen = 0.24 + voiceEnergy * 0.16;
    tWidth = 0.98;
    tRound = 0.05;
    tTeeth = 0.85;
  } else if (viseme === "mbp") {
    tOpen = 0.12 + voiceEnergy * 0.12;
    tWidth = 0.92;
    tRound = 0.1;
    tTeeth = 0.18;
  }

  const lerpRate = isSpeaking ? 0.34 : 0.24;
  rigState.mouthOpen += (tOpen - rigState.mouthOpen) * lerpRate;
  rigState.mouthWidth += (tWidth - rigState.mouthWidth) * lerpRate;
  rigState.mouthRound += (tRound - rigState.mouthRound) * lerpRate;
  rigState.teethAlpha += (tTeeth - rigState.teethAlpha) * lerpRate;

  // Compute portrait draw rectangle preserving aspect ratio
  const aspect = img.naturalWidth / img.naturalHeight;
  const drawH = targetH;
  const drawW = drawH * aspect;

  // 1. Modern Studio Hologram Halo behind head/shoulders
  drawStudioHalo(ctx, {
    cx,
    cy: baseY - drawH * 0.64,
    radius: drawW * 0.44,
    timeSec,
    energy: smoothE,
    primaryColor,
    accentColor,
    isSpeaking,
  });

  // 2. Run broadcast-grade YCbCr WebGL Chroma-Key + VFX Rim-Light
  const keyedCanvas = chromaKey.process(img, {
    enableChromaKey: true,
    keyColor: character.keyColor || "#00ee00",
    similarity: 0.36,
    smoothness: 0.15,
    spill: 0.92,
    rimColor: primaryColor,
    rimStrength: Math.min(0.95, rimStrength + smoothE * 0.32),
  });
  if (!keyedCanvas) return false;

  // 3. Natural lifelike breathing & speaking cadence motion (anchored at bottom waist)
  // Breathing deepens slightly while speaking, driven by smoothed voice energy
  const breathAmp = 0.0065 + smoothE * 0.0045;
  const breathScaleY = 1 + Math.sin(timeSec * 1.85) * breathAmp;
  const breathScaleX = 1 - Math.sin(timeSec * 1.85) * breathAmp * 0.4;
  const speakBobY = isSpeaking ? -Math.abs(Math.sin(timeSec * 4.8)) * (2.5 + smoothE * 5.5) : 0;
  const gentleSwayX = Math.sin(timeSec * 0.85) * 2.2 + (isSpeaking ? Math.sin(timeSec * 2.3) * smoothE * 4.0 : 0);
  const microTilt = isSpeaking
    ? Math.sin(timeSec * 2.05) * (0.008 + smoothE * 0.012)
    : Math.sin(timeSec * 0.65) * 0.004;

  // Natural asymmetric eye blink cycle (~4.1s with smooth 170ms blink)
  const blinkCycle = timeSec % 4.15;
  let blinkAmt = 0;
  if (blinkCycle > 3.96) {
    blinkAmt = Math.sin(((blinkCycle - 3.96) / 0.19) * Math.PI);
  }

  ctx.save();
  ctx.translate(cx + gentleSwayX, baseY + speakBobY);
  ctx.rotate(microTilt);
  ctx.scale(breathScaleX, breathScaleY);

  const drawX = -drawW / 2;
  const drawY = -drawH;

  // Subtle studio rim-glow drop shadow
  ctx.save();
  ctx.shadowColor = primaryColor;
  ctx.shadowBlur = 16 + smoothE * 18;
  ctx.drawImage(keyedCanvas, drawX, drawY, drawW, drawH);
  ctx.restore();

  // 4. Calibrated Facial Animation Overlays (Eyes + 6-Viseme Mouth)
  const lm = character.landmarks;
  if (lm) {
    drawRealisticBlink(ctx, lm.leftEye, drawX, drawY, drawW, drawH, blinkAmt, lm.skinTone);
    drawRealisticBlink(ctx, lm.rightEye, drawX, drawY, drawW, drawH, blinkAmt, lm.skinTone);
    drawRealisticMouth(
      ctx,
      lm.mouth,
      drawX,
      drawY,
      drawW,
      drawH,
      {
        open: rigState.mouthOpen,
        widthScale: rigState.mouthWidth,
        roundness: rigState.mouthRound,
        teethAlpha: rigState.teethAlpha,
      },
      lm.lipColor,
      lm.skinTone
    );
  }

  // 5. Subtle modern waist fade so presenter integrates cleanly into 3D VFX floor
  const fadeH = drawH * 0.08;
  const fadeGrad = ctx.createLinearGradient(0, -fadeH, 0, 2);
  fadeGrad.addColorStop(0, "rgba(4, 10, 24, 0)");
  fadeGrad.addColorStop(1, "rgba(4, 10, 24, 0.55)");
  ctx.fillStyle = fadeGrad;
  ctx.fillRect(drawX, -fadeH, drawW, fadeH + 2);

  ctx.restore();
  return true;
}
