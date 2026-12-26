// Mode 1: Procedural Cyber-MC (High-craft Futuristic Digital Presenter with 6 Lip-Sync Visemes,
// natural blinking, shoulder breathing, subtle head nod, hand gesture, and hologram sound ring)

export function pickViseme(lowFreq, midFreq, highFreq, energy) {
  if (energy < 0.05) return "closed";
  if (energy > 0.62 && lowFreq > midFreq) return "aa";
  if (highFreq > midFreq * 1.15 && energy > 0.18) return "ee";
  if (lowFreq > 0.45 && highFreq < 0.25) return "oh";
  if (midFreq > 0.35 && energy > 0.28) return "fv";
  return "mbp";
}

export function drawCyberMC(ctx, {
  cx,
  baseY,
  scale,
  timeSec,
  voiceEnergy,
  lowFreq,
  midFreq,
  highFreq,
  isSpeaking,
  primaryColor = "#22d3ee",
  accentColor = "#f59e0b",
}) {
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.scale(scale, scale);

  const breath = Math.sin(timeSec * 1.9) * 3.5;
  const headNod = isSpeaking ? Math.sin(timeSec * 5.2) * (3 + voiceEnergy * 6) : Math.sin(timeSec * 0.9) * 1.5;
  const headTilt = isSpeaking ? Math.sin(timeSec * 2.1) * 0.035 : Math.sin(timeSec * 0.6) * 0.015;

  // Periodic natural blink
  const blinkCycle = timeSec % 4.3;
  const blinkAmt = blinkCycle > 4.12 ? Math.sin(((blinkCycle - 4.12) / 0.18) * Math.PI) : 0;

  // 1. Hologram Audio-Reactive Ring behind MC
  ctx.save();
  ctx.translate(0, -255);
  const ringR = 165 + voiceEnergy * 24;
  ctx.strokeStyle = primaryColor;
  ctx.globalAlpha = 0.28 + voiceEnergy * 0.35;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, ringR, 0, Math.PI * 2);
  ctx.stroke();

  // Animated segmented audio arc
  const segs = 28;
  for (let i = 0; i < segs; i++) {
    const ang = (i / segs) * Math.PI * 2 + timeSec * 0.45;
    const wave = isSpeaking ? Math.abs(Math.sin(timeSec * 11 + i * 0.7)) * voiceEnergy * 22 : 4;
    const x1 = Math.cos(ang) * (ringR + 6);
    const y1 = Math.sin(ang) * (ringR + 6);
    const x2 = Math.cos(ang) * (ringR + 10 + wave);
    const y2 = Math.sin(ang) * (ringR + 10 + wave);
    ctx.strokeStyle = i % 4 === 0 ? accentColor : primaryColor;
    ctx.globalAlpha = 0.45 + voiceEnergy * 0.4;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.restore();

  // 2. Torso & Futuristic Tailored Cyber-Suit
  ctx.save();
  ctx.translate(0, breath);

  // Outer glow rim on shoulders
  ctx.shadowColor = primaryColor;
  ctx.shadowBlur = 18 + voiceEnergy * 14;

  const suitGrad = ctx.createLinearGradient(0, -220, 0, 20);
  suitGrad.addColorStop(0, "#14233e");
  suitGrad.addColorStop(1, "#091122");
  ctx.fillStyle = suitGrad;
  ctx.beginPath();
  ctx.moveTo(-155, 20);
  ctx.quadraticCurveTo(-150, -135, -92, -168);
  ctx.lineTo(-42, -196);
  ctx.lineTo(42, -196);
  ctx.lineTo(92, -168);
  ctx.quadraticCurveTo(150, -135, 155, 20);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;

  // Cyber glowing shoulder seams
  ctx.strokeStyle = primaryColor;
  ctx.lineWidth = 2.2;
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.moveTo(-132, -85);
  ctx.quadraticCurveTo(-95, -145, -45, -182);
  ctx.moveTo(132, -85);
  ctx.quadraticCurveTo(95, -145, 45, -182);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Crisp white shirt V-neck
  ctx.fillStyle = "#eef6ff";
  ctx.beginPath();
  ctx.moveTo(-36, -196);
  ctx.lineTo(0, -84);
  ctx.lineTo(36, -196);
  ctx.closePath();
  ctx.fill();

  // Suit lapels
  ctx.fillStyle = "#0e1a30";
  ctx.beginPath();
  ctx.moveTo(-42, -196);
  ctx.lineTo(-65, -135);
  ctx.lineTo(-34, -120);
  ctx.lineTo(0, -72);
  ctx.lineTo(-26, -196);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(42, -196);
  ctx.lineTo(65, -135);
  ctx.lineTo(34, -120);
  ctx.lineTo(0, -72);
  ctx.lineTo(26, -196);
  ctx.closePath();
  ctx.fill();

  // Glowing cyber tie
  const tieGrad = ctx.createLinearGradient(0, -182, 0, -55);
  tieGrad.addColorStop(0, primaryColor);
  tieGrad.addColorStop(1, "#1d4ed8");
  ctx.fillStyle = tieGrad;
  ctx.beginPath();
  ctx.moveTo(-10, -182);
  ctx.lineTo(10, -182);
  ctx.lineTo(6, -162);
  ctx.lineTo(14, -85);
  ctx.lineTo(0, -64);
  ctx.lineTo(-14, -85);
  ctx.lineTo(-6, -162);
  ctx.closePath();
  ctx.fill();

  // Subtle presenting hand gesture (right side)
  const handLift = isSpeaking ? -26 - Math.sin(timeSec * 4.2) * (10 + voiceEnergy * 18) : -12;
  ctx.save();
  ctx.translate(106, -54 + handLift);
  ctx.rotate(isSpeaking ? -0.18 + Math.sin(timeSec * 3.5) * 0.12 : -0.05);
  ctx.fillStyle = "#f2d2be";
  ctx.beginPath();
  ctx.ellipse(0, 0, 22, 16, -0.25, 0, Math.PI * 2);
  ctx.fill();
  // Hologram ring around presenting hand
  ctx.strokeStyle = accentColor;
  ctx.globalAlpha = isSpeaking ? 0.65 : 0.25;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, -4, 30 + voiceEnergy * 8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Neck
  const neckGrad = ctx.createLinearGradient(0, -242, 0, -184);
  neckGrad.addColorStop(0, "#e2baa2");
  neckGrad.addColorStop(1, "#f2d2be");
  ctx.fillStyle = neckGrad;
  ctx.beginPath();
  ctx.roundRect(-24, -242, 48, 62, 16);
  ctx.fill();

  // 3. Head + Face + 6-Viseme Mouth
  ctx.save();
  ctx.translate(0, -296 + headNod);
  ctx.rotate(headTilt);

  // Ears
  ctx.fillStyle = "#e8c0a8";
  ctx.beginPath();
  ctx.ellipse(-70, 8, 12, 22, -0.1, 0, Math.PI * 2);
  ctx.ellipse(70, 8, 12, 22, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Fair Vietnamese face contour with soft studio shading
  const faceGrad = ctx.createRadialGradient(-16, -24, 14, 0, 8, 96);
  faceGrad.addColorStop(0, "#fae3d4");
  faceGrad.addColorStop(0.75, "#f0ccb5");
  faceGrad.addColorStop(1, "#dfb198");
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.moveTo(-68, -22);
  ctx.quadraticCurveTo(-72, 58, -32, 82);
  ctx.quadraticCurveTo(0, 96, 32, 82);
  ctx.quadraticCurveTo(72, 58, 68, -22);
  ctx.quadraticCurveTo(66, -92, 0, -96);
  ctx.quadraticCurveTo(-66, -92, -68, -22);
  ctx.closePath();
  ctx.fill();

  // Stylish Vietnamese male dark hair
  ctx.fillStyle = "#121622";
  ctx.beginPath();
  ctx.moveTo(-72, -16);
  ctx.quadraticCurveTo(-78, -94, -14, -108);
  ctx.quadraticCurveTo(54, -112, 74, -52);
  ctx.quadraticCurveTo(76, -18, 66, -6);
  ctx.quadraticCurveTo(60, -52, 26, -64);
  ctx.quadraticCurveTo(-18, -76, -54, -44);
  ctx.quadraticCurveTo(-64, -30, -72, -16);
  ctx.closePath();
  ctx.fill();

  // Subtle cyan cyber highlight on hair edge
  ctx.strokeStyle = primaryColor;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-58, -72);
  ctx.quadraticCurveTo(0, -110, 62, -66);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Eyebrows
  const browLift = isSpeaking ? -voiceEnergy * 4 : 0;
  ctx.strokeStyle = "#181d2b";
  ctx.lineWidth = 4.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-46, -24 + browLift);
  ctx.quadraticCurveTo(-28, -30 + browLift, -12, -23 + browLift);
  ctx.moveTo(12, -23 + browLift);
  ctx.quadraticCurveTo(28, -30 + browLift, 46, -24 + browLift);
  ctx.stroke();

  // Eyes (with natural blink)
  const eyeH = Math.max(1.2, 10.5 * (1 - blinkAmt));
  [-29, 29].forEach((ex) => {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(ex, -4, 15, eyeH, 0, 0, Math.PI * 2);
    ctx.fill();

    if (eyeH > 3.5) {
      ctx.fillStyle = "#1e1612";
      ctx.beginPath();
      ctx.arc(ex, -4, Math.min(6.5, eyeH * 0.85), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(ex + 2.5, -6, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Upper lash line
    ctx.strokeStyle = "#181d2b";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(ex, -4, 15.5, eyeH, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
  });

  // Subtle nose bridge
  ctx.strokeStyle = "rgba(175, 118, 92, 0.55)";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.lineTo(-3, 24);
  ctx.quadraticCurveTo(0, 28, 7, 25);
  ctx.stroke();

  // 6-State Real-Time Lip-Sync Mouth
  const viseme = isSpeaking ? pickViseme(lowFreq, midFreq, highFreq, voiceEnergy) : "closed";
  ctx.save();
  ctx.translate(0, 48);
  if (viseme === "closed") {
    ctx.strokeStyle = "#c47568";
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.quadraticCurveTo(0, 8, 22, 0);
    ctx.stroke();
  } else if (viseme === "mbp") {
    ctx.fillStyle = "#c47568";
    ctx.beginPath();
    ctx.ellipse(0, 2, 18, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (viseme === "ee") {
    ctx.fillStyle = "#561a20";
    ctx.beginPath();
    ctx.ellipse(0, 2, 24, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(-16, -3, 32, 4);
    ctx.strokeStyle = "#c8786b";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  } else if (viseme === "oh") {
    ctx.fillStyle = "#561a20";
    ctx.beginPath();
    ctx.ellipse(0, 4, 13, 13.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#c8786b";
    ctx.lineWidth = 3;
    ctx.stroke();
  } else if (viseme === "fv") {
    ctx.fillStyle = "#561a20";
    ctx.beginPath();
    ctx.ellipse(0, 3, 19, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(-13, -2, 26, 4.5);
  } else {
    // "aa" wide open
    const openH = 11 + voiceEnergy * 7;
    ctx.fillStyle = "#561a20";
    ctx.beginPath();
    ctx.ellipse(0, 5, 21, openH, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(-15, -openH + 5, 30, 5);
    ctx.strokeStyle = "#c8786b";
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }
  ctx.restore();

  ctx.restore(); // end head
  ctx.restore(); // end torso
  ctx.restore(); // end root
}
