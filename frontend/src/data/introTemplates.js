// ICTC ProClip Studio — 8 Broadcast-Grade Procedural Intro Templates (HyperFrames-style Canvas Motion)
// Supports custom Title, Subtitle/Slogan, Logo PNG, Primary/Accent colors, and 16:9 / 9:16 aspect ratios.

export const INTRO_TEMPLATES = [
  {
    id: "ai-cyber",
    name: "Công nghệ AI Cyber",
    category: "Công nghệ",
    primary: "#22d3ee",
    accent: "#38bdf8",
    bg1: "#040a18",
    bg2: "#0a1c3a",
    defaultTitle: "ICTC PROCLIP STUDIO",
    defaultSubtitle: "NỀN TẢNG DỰNG PHIM & CÔNG NGHỆ AI 2026",
    duration: 4.5,
  },
  {
    id: "news-broadcast",
    name: "Bản tin Thời sự 4K",
    category: "Thời sự",
    primary: "#ef4444",
    accent: "#fbbf24",
    bg1: "#090f24",
    bg2: "#1e1b4b",
    defaultTitle: "BẢN TIN TỔNG HỢP",
    defaultSubtitle: "CẬP NHẬT NHANH • CHÍNH XÁC • TRỰC QUAN",
    duration: 4.5,
  },
  {
    id: "golden-gala",
    name: "Gala Vàng Sang Trọng",
    category: "Sự kiện",
    primary: "#fbbf24",
    accent: "#fde047",
    bg1: "#0d0904",
    bg2: "#261a08",
    defaultTitle: "LỄ VINH DANH & GALA",
    defaultSubtitle: "TỎA SÁNG DẤU ẤN TIÊN PHONG",
    duration: 5.0,
  },
  {
    id: "minimal-logo",
    name: "Minimal Logo Reveal",
    category: "Thương hiệu",
    primary: "#e2e8f0",
    accent: "#22d3ee",
    bg1: "#060912",
    bg2: "#111827",
    defaultTitle: "ICTC TECHNOLOGY",
    defaultSubtitle: "SÁNG TẠO KHÔNG GIỚI HẠN",
    duration: 4.0,
  },
  {
    id: "kinetic-typo",
    name: "Kinetic Typography",
    category: "Short / Reels",
    primary: "#f97316",
    accent: "#fbbf24",
    bg1: "#09070d",
    bg2: "#1f1224",
    defaultTitle: "BỨT PHÁ NỘI DUNG",
    defaultSubtitle: "CHUYÊN NGHIỆP TRONG TỪNG KHUNG HÌNH",
    duration: 3.5,
  },
  {
    id: "conference-event",
    name: "Hội nghị / Cơ quan",
    category: "Hội nghị",
    primary: "#3b82f6",
    accent: "#f59e0b",
    bg1: "#040d21",
    bg2: "#0f2557",
    defaultTitle: "HỘI NGHỊ CHUYỂN ĐỔI SỐ",
    defaultSubtitle: "ĐỔI MỚI • SÁNG TẠO • PHÁT TRIỂN",
    duration: 5.0,
  },
  {
    id: "app-review",
    name: "Review App & Demo",
    category: "Hướng dẫn",
    primary: "#10b981",
    accent: "#22d3ee",
    bg1: "#031116",
    bg2: "#082936",
    defaultTitle: "HƯỚNG DẪN CHI TIẾT",
    defaultSubtitle: "THAO TÁC THỰC TẾ TỪNG BƯỚC",
    duration: 4.0,
  },
  {
    id: "cinematic-glitch",
    name: "Cinematic Glitch",
    category: "Sáng tạo",
    primary: "#ec4899",
    accent: "#22d3ee",
    bg1: "#07040f",
    bg2: "#180b29",
    defaultTitle: "NEXT-GEN VISUALS",
    defaultSubtitle: "HIỆU ỨNG ĐIỆN ẢNH & KỸ XẢO SỐ",
    duration: 4.0,
  },
];

export const COLOR_PRESETS = [
  { id: "none", name: "Gốc (Original)", brightness: 100, contrast: 100, saturate: 100, hue: 0, sepia: 0 },
  { id: "cinematic", name: "Điện ảnh Teal & Orange", brightness: 102, contrast: 118, saturate: 115, hue: -6, sepia: 12 },
  { id: "broadcast", name: "Thời sự 4K Sắc nét", brightness: 106, contrast: 112, saturate: 112, hue: 0, sepia: 0 },
  { id: "golden", name: "Gala Vàng Ấm áp", brightness: 105, contrast: 110, saturate: 122, hue: -4, sepia: 22 },
  { id: "cyber", name: "Cyber Neon 2026", brightness: 98, contrast: 125, saturate: 138, hue: 12, sepia: 0 },
  { id: "mono", name: "Đen trắng Cổ điển", brightness: 104, contrast: 124, saturate: 0, hue: 0, sepia: 0 },
  { id: "kodak", name: "Phim Kodak Ấm", brightness: 104, contrast: 114, saturate: 118, hue: -8, sepia: 18 },
  { id: "fuji", name: "Phim Fuji Lạnh", brightness: 101, contrast: 112, saturate: 108, hue: 10, sepia: 4 },
  { id: "golden-hour", name: "Nắng Chiều (Golden)", brightness: 108, contrast: 108, saturate: 126, hue: -10, sepia: 28 },
  { id: "noir", name: "Đêm Đô Thị (Noir)", brightness: 90, contrast: 138, saturate: 65, hue: 14, sepia: 0 },
  { id: "pastel", name: "Pastel Dịu Nhẹ", brightness: 112, contrast: 92, saturate: 88, hue: -4, sepia: 8 },
  { id: "retro90", name: "Retro 1990s VHS", brightness: 98, contrast: 116, saturate: 90, hue: -12, sepia: 32 },
  { id: "vlog", name: "Vlog Sáng Trong", brightness: 110, contrast: 106, saturate: 116, hue: 0, sepia: 0 },
  { id: "hdr", name: "Tương phản Cao (HDR)", brightness: 102, contrast: 135, saturate: 130, hue: 0, sepia: 0 },
  { id: "forest", name: "Xanh Rừng (Forest)", brightness: 96, contrast: 115, saturate: 112, hue: 22, sepia: 8 },
  { id: "sunset", name: "Hoàng Hôn Đỏ", brightness: 102, contrast: 116, saturate: 132, hue: -18, sepia: 20 },
  { id: "matte", name: "Khói Mờ (Matte Fade)", brightness: 108, contrast: 88, saturate: 82, hue: 0, sepia: 10 },
  { id: "tech", name: "Sắc Nét Công Nghệ", brightness: 103, contrast: 120, saturate: 118, hue: 8, sepia: 0 },
];

function easeOutCubic(t) {
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const x = Math.max(0, Math.min(1, t));
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

export function renderIntroFrame(ctx, { width, height, clip, progress, logoImg }) {
  const tpl = INTRO_TEMPLATES.find((t) => t.id === clip.templateId) || INTRO_TEMPLATES[0];
  const primary = clip.primaryColor || tpl.primary;
  const accent = clip.accentColor || tpl.accent;
  const title = (clip.title || tpl.defaultTitle || "ICTC PROCLIP STUDIO").toUpperCase();
  const subtitle = clip.subtitle || tpl.defaultSubtitle || "";

  const p = Math.max(0, Math.min(1, progress));
  const enter = easeOutCubic(Math.min(1, p / 0.28));
  const pop = easeOutBack(Math.min(1, Math.max(0, (p - 0.08) / 0.3)));
  const exitAlpha = p > 0.86 ? 1 - easeOutCubic((p - 0.86) / 0.14) : 1;
  const isPortrait = height > width;
  const cx = width / 2;
  const cy = height / 2;

  ctx.save();

  // 1. Rich background gradient
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, tpl.bg1);
  bg.addColorStop(1, tpl.bg2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.globalAlpha = exitAlpha;

  // 2. Template-specific motion graphics backdrop
  if (tpl.id === "ai-cyber" || tpl.id === "app-review") {
    // Perspective grid + rotating radar rings
    ctx.strokeStyle = primary;
    ctx.globalAlpha = 0.14 * enter * exitAlpha;
    ctx.lineWidth = 1;
    const step = 48;
    const shift = (p * 120) % step;
    for (let x = shift; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = shift; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(p * Math.PI * 0.6);
    ctx.strokeStyle = primary;
    ctx.globalAlpha = 0.35 * enter * exitAlpha;
    ctx.lineWidth = 2;
    ctx.setLineDash([28, 16, 8, 16]);
    ctx.beginPath();
    ctx.arc(0, 0, Math.min(width, height) * (0.28 + enter * 0.06), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else if (tpl.id === "news-broadcast" || tpl.id === "conference-event") {
    // Dynamic broadcast diagonal ribbons & spotlights
    ctx.save();
    const ribbonW = width * 0.34;
    ctx.fillStyle = primary;
    ctx.globalAlpha = 0.18 * enter * exitAlpha;
    ctx.beginPath();
    ctx.moveTo(-width * 0.1 + enter * width * 0.15, 0);
    ctx.lineTo(ribbonW + enter * width * 0.15, 0);
    ctx.lineTo(ribbonW - width * 0.18 + enter * width * 0.15, height);
    ctx.lineTo(-width * 0.28 + enter * width * 0.15, height);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.24 * enter * exitAlpha;
    ctx.fillRect(0, cy + 72, width * enter, 4);
    ctx.restore();
  } else if (tpl.id === "golden-gala") {
    // Luxury floating golden bokeh particles + hairline gold frame
    for (let i = 0; i < 36; i++) {
      const seed = i * 97.3;
      const px = ((Math.sin(seed) * 0.5 + 0.5) * width + Math.cos(p * 4 + i) * 28 + width) % width;
      const py = ((Math.cos(seed * 1.3) * 0.5 + 0.5) * height - p * 110 + height) % height;
      const rad = 2 + (i % 5) * 2.2;
      ctx.fillStyle = i % 2 === 0 ? primary : accent;
      ctx.globalAlpha = (0.15 + (i % 4) * 0.12) * enter * exitAlpha;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    const pad = Math.round(Math.min(width, height) * 0.05);
    ctx.strokeStyle = primary;
    ctx.globalAlpha = 0.45 * enter * exitAlpha;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);
  } else if (tpl.id === "cinematic-glitch") {
    // Horizontal glitch slices
    for (let i = 0; i < 14; i++) {
      const y = ((i * 73 + Math.floor(p * 18) * 37) % height);
      ctx.fillStyle = i % 2 === 0 ? primary : accent;
      ctx.globalAlpha = 0.14 * enter * exitAlpha;
      ctx.fillRect(0, y, width, 2 + (i % 4));
    }
  } else {
    // Minimal / Kinetic soft radial spotlight
    const rad = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(width, height) * 0.6);
    rad.addColorStop(0, `${primary}33`);
    rad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = rad;
    ctx.globalAlpha = enter * exitAlpha;
    ctx.fillRect(0, 0, width, height);
  }

  // 3. Center Logo (if user uploaded PNG logo) or ICTC geometric emblem
  ctx.globalAlpha = exitAlpha;
  const logoY = cy - (isPortrait ? 120 : 95);
  if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
    const maxL = (isPortrait ? 130 : 120) * (0.7 + pop * 0.3);
    const ratio = logoImg.naturalWidth / logoImg.naturalHeight;
    const lw = ratio >= 1 ? maxL : maxL * ratio;
    const lh = ratio >= 1 ? maxL / ratio : maxL;
    ctx.save();
    ctx.shadowColor = primary;
    ctx.shadowBlur = 24;
    ctx.drawImage(logoImg, cx - lw / 2, logoY - lh / 2, lw, lh);
    ctx.restore();
  } else {
    // Sleek animated geometric emblem
    const r = (isPortrait ? 38 : 34) * (0.65 + pop * 0.35);
    ctx.save();
    ctx.translate(cx, logoY);
    ctx.rotate((1 - enter) * 0.8);
    ctx.strokeStyle = primary;
    ctx.lineWidth = 3;
    ctx.shadowColor = primary;
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.roundRect(-r, -r, r * 2, r * 2, 14);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.font = `900 ${Math.round(r * 0.72)}px 'Segoe UI', system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("ICTC", 0, 2);
    ctx.restore();
  }

  // 4. Main Intro Title (with glitch RGB echo on cinematic-glitch)
  const titleSize = Math.round((isPortrait ? 44 : 62) * (0.86 + enter * 0.14));
  const titleY = cy + 16 + (1 - enter) * 28;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `900 ${titleSize}px 'Segoe UI', system-ui, sans-serif`;

  if (tpl.id === "cinematic-glitch" && p < 0.75) {
    const off = Math.sin(p * 45) * 5;
    ctx.fillStyle = primary;
    ctx.globalAlpha = 0.65 * exitAlpha;
    ctx.fillText(title, cx - off, titleY, width * 0.88);
    ctx.fillStyle = accent;
    ctx.fillText(title, cx + off, titleY, width * 0.88);
    ctx.globalAlpha = exitAlpha;
  }

  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = primary;
  ctx.shadowBlur = 22;
  ctx.fillText(title, cx, titleY, width * 0.88);
  ctx.shadowBlur = 0;

  // Expanding accent divider bar
  const barW = Math.min(width * 0.46, 360) * enter;
  const barGrad = ctx.createLinearGradient(cx - barW / 2, 0, cx + barW / 2, 0);
  barGrad.addColorStop(0, "rgba(0,0,0,0)");
  barGrad.addColorStop(0.25, primary);
  barGrad.addColorStop(0.75, accent);
  barGrad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = barGrad;
  ctx.fillRect(cx - barW / 2, titleY + titleSize * 0.62, barW, 3.5);

  // 5. Subtitle / Slogan reveal
  if (subtitle) {
    const subEnter = easeOutCubic(Math.max(0, (p - 0.18) / 0.3));
    ctx.globalAlpha = subEnter * exitAlpha * 0.92;
    const subSize = isPortrait ? 19 : 22;
    ctx.font = `600 ${subSize}px 'Segoe UI', system-ui, sans-serif`;
    ctx.fillStyle = "#e2e8f0";
    ctx.fillText(subtitle, cx, titleY + titleSize * 0.62 + 34 + (1 - subEnter) * 14, width * 0.86);
  }

  ctx.restore();
}
