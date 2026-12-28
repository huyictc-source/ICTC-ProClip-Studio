// ICTC Film — Real-time Offline AI Portrait Cutout (No Green Screen) & .CUBE 3D LUT Engine

const _cutoutCanvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
const _cutoutCtx = _cutoutCanvas ? _cutoutCanvas.getContext("2d", { willReadFrequently: true }) : null;

const _lutCanvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
const _lutCtx = _lutCanvas ? _lutCanvas.getContext("2d", { willReadFrequently: true }) : null;

/**
 * Offline real-time Portrait Cutout (no green screen required):
 * Samples background colors along the outer frame border, computes perceptual color distance
 * weighted with a centered portrait foreground prior, and produces a smooth feathered alpha matte.
 */
export function processAIPortraitCutout(mediaEl, opts = {}) {
  if (!_cutoutCanvas || !_cutoutCtx) return mediaEl;
  const srcW = mediaEl.videoWidth || mediaEl.naturalWidth || 640;
  const srcH = mediaEl.videoHeight || mediaEl.naturalHeight || 360;
  if (!srcW || !srcH) return mediaEl;

  // Process at up to 360px height for silky 60fps CPU performance
  const scale = Math.min(1, 360 / srcH);
  const w = Math.max(64, Math.round(srcW * scale));
  const h = Math.max(64, Math.round(srcH * scale));
  if (_cutoutCanvas.width !== w || _cutoutCanvas.height !== h) {
    _cutoutCanvas.width = w;
    _cutoutCanvas.height = h;
  }

  _cutoutCtx.clearRect(0, 0, w, h);
  _cutoutCtx.drawImage(mediaEl, 0, 0, w, h);
  const img = _cutoutCtx.getImageData(0, 0, w, h);
  const data = img.data;

  // Sample 12 border reference patches (top, left, right edges) to estimate background palette
  const bgSamples = [];
  const sampleAt = (px, py) => {
    const i = (Math.min(h - 1, Math.max(0, py)) * w + Math.min(w - 1, Math.max(0, px))) * 4;
    bgSamples.push([data[i], data[i + 1], data[i + 2]]);
  };
  for (let k = 0; k < 4; k++) {
    const x = Math.round(((k + 0.5) / 4) * w);
    const y = Math.round(((k + 0.25) / 4) * h * 0.7);
    sampleAt(x, 4);
    sampleAt(4, y);
    sampleAt(w - 5, y);
  }

  const sensitivity = Math.max(12, Math.min(115, Number(opts.threshold ?? 48)));
  const feather = Math.max(6, Math.min(60, Number(opts.feather ?? 24)));
  const cx = w * 0.5;
  const cy = h * 0.56;
  const rx = w * 0.36;
  const ry = h * 0.46;

  for (let y = 0; y < h; y++) {
    const dy = (y - cy) / ry;
    const dy2 = dy * dy;
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      let minDist = 999;
      for (let s = 0; s < bgSamples.length; s++) {
        const dr = r - bgSamples[s][0];
        const dg = g - bgSamples[s][1];
        const db = b - bgSamples[s][2];
        const d = Math.sqrt(dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11);
        if (d < minDist) minDist = d;
      }

      // Portrait foreground prior: pixels inside central head/torso ellipse are protected
      const dx = (x - cx) / rx;
      const ellip = dx * dx + dy2;
      const priorBoost = ellip < 0.72 ? (0.72 - ellip) * 32 : ellip > 1.35 ? -(ellip - 1.35) * 14 : 0;
      const effDist = minDist + priorBoost;

      if (effDist <= sensitivity) {
        data[idx + 3] = 0;
      } else if (effDist < sensitivity + feather) {
        const a = (effDist - sensitivity) / feather;
        data[idx + 3] = Math.round(data[idx + 3] * a * a * (3 - 2 * a));
      }
    }
  }

  _cutoutCtx.putImageData(img, 0, 0);
  return _cutoutCanvas;
}

/**
 * Parse an industry-standard Adobe/DaVinci `.cube` 3D LUT file into a compact Float32Array table.
 */
export function parseCubeLut(cubeText, name = "Custom LUT") {
  const lines = String(cubeText || "").split(/\r?\n/);
  let size = 0;
  const values = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.toUpperCase().startsWith("LUT_3D_SIZE")) {
      size = parseInt(line.split(/\s+/)[1], 10) || 0;
      continue;
    }
    if (/^[A-Z_]+/.test(line)) continue;
    const parts = line.split(/\s+/);
    if (parts.length >= 3) {
      const r = parseFloat(parts[0]);
      const g = parseFloat(parts[1]);
      const b = parseFloat(parts[2]);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        values.push(r, g, b);
      }
    }
  }
  if (size < 2 || values.length < size * size * size * 3) {
    throw new Error("File .cube không hợp lệ hoặc thiếu dữ liệu LUT_3D_SIZE.");
  }
  return { name, size, data: new Float32Array(values) };
}

/**
 * Apply a parsed 3D `.cube` LUT onto a canvas region with adjustable intensity (0..1).
 */
export function applyCubeLutToCanvas(sourceEl, lut, intensity = 1.0) {
  if (!lut || !lut.data || !_lutCanvas || !_lutCtx) return sourceEl;
  const srcW = sourceEl.videoWidth || sourceEl.naturalWidth || sourceEl.width || 640;
  const srcH = sourceEl.videoHeight || sourceEl.naturalHeight || sourceEl.height || 360;
  const scale = Math.min(1, 480 / srcH);
  const w = Math.max(64, Math.round(srcW * scale));
  const h = Math.max(64, Math.round(srcH * scale));
  if (_lutCanvas.width !== w || _lutCanvas.height !== h) {
    _lutCanvas.width = w;
    _lutCanvas.height = h;
  }

  _lutCtx.drawImage(sourceEl, 0, 0, w, h);
  const img = _lutCtx.getImageData(0, 0, w, h);
  const d = img.data;
  const size = lut.size;
  const maxIdx = size - 1;
  const tbl = lut.data;
  const mix = Math.max(0, Math.min(1, intensity));

  for (let i = 0; i < d.length; i += 4) {
    const r = Math.round((d[i] / 255) * maxIdx);
    const g = Math.round((d[i + 1] / 255) * maxIdx);
    const b = Math.round((d[i + 2] / 255) * maxIdx);
    const offset = (r + g * size + b * size * size) * 3;
    const nr = Math.max(0, Math.min(255, tbl[offset] * 255));
    const ng = Math.max(0, Math.min(255, tbl[offset + 1] * 255));
    const nb = Math.max(0, Math.min(255, tbl[offset + 2] * 255));
    d[i] = d[i] + (nr - d[i]) * mix;
    d[i + 1] = d[i + 1] + (ng - d[i + 1]) * mix;
    d[i + 2] = d[i + 2] + (nb - d[i + 2]) * mix;
  }
  _lutCtx.putImageData(img, 0, 0);
  return _lutCanvas;
}

// ==================== PRO COLOR GRADING (RGB CURVES, 3-WAY WHEELS, HSL 8-BAND, SKIN SMOOTHING) ====================
const _gradeCanvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
const _gradeCtx = _gradeCanvas ? _gradeCanvas.getContext("2d", { willReadFrequently: true }) : null;

function buildCurveLut(pts) {
  const lut = new Uint8ClampedArray(256);
  const sorted = (pts && pts.length >= 2 ? pts : [[0, 0], [0.5, 0.5], [1, 1]]).slice().sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < 256; i++) {
    const x = i / 255;
    let y = x;
    if (x <= sorted[0][0]) y = sorted[0][1];
    else if (x >= sorted[sorted.length - 1][0]) y = sorted[sorted.length - 1][1];
    else {
      for (let k = 0; k < sorted.length - 1; k++) {
        if (x >= sorted[k][0] && x <= sorted[k + 1][0]) {
          const span = Math.max(0.0001, sorted[k + 1][0] - sorted[k][0]);
          const t = (x - sorted[k][0]) / span;
          const s = t * t * (3 - 2 * t);
          y = sorted[k][1] + (sorted[k + 1][1] - sorted[k][1]) * s;
          break;
        }
      }
    }
    lut[i] = Math.max(0, Math.min(255, Math.round(y * 255)));
  }
  return lut;
}

const HSL_BAND_CENTERS = { red: 0, orange: 30, yellow: 60, green: 120, cyan: 180, blue: 225, purple: 275, magenta: 320 };

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  return [h, s, l];
}

function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

export function hasActiveProColor(clip) {
  if (!clip) return false;
  if ((clip.skinSmooth || 0) > 0) return true;
  if (clip.colorCurves?.enabled) return true;
  if (clip.colorWheels?.enabled) return true;
  if (clip.hsl && Object.values(clip.hsl).some((b) => b && (b.h || b.s || b.l))) return true;
  return false;
}

export function applyProColorPipeline(sourceEl, clip) {
  if (!_gradeCanvas || !_gradeCtx || !hasActiveProColor(clip)) return sourceEl;
  const srcW = sourceEl.videoWidth || sourceEl.naturalWidth || sourceEl.width || 640;
  const srcH = sourceEl.videoHeight || sourceEl.naturalHeight || sourceEl.height || 360;
  const scale = Math.min(1, 420 / srcH);
  const w = Math.max(64, Math.round(srcW * scale));
  const h = Math.max(64, Math.round(srcH * scale));
  if (_gradeCanvas.width !== w || _gradeCanvas.height !== h) {
    _gradeCanvas.width = w;
    _gradeCanvas.height = h;
  }

  // Real-time Skin Smoothing pre-blur blend
  const skinAmt = Math.max(0, Math.min(1, (clip.skinSmooth || 0) / 100));
  _gradeCtx.filter = "none";
  _gradeCtx.drawImage(sourceEl, 0, 0, w, h);

  let blurData = null;
  if (skinAmt > 0.02) {
    const origImg = _gradeCtx.getImageData(0, 0, w, h);
    _gradeCtx.filter = `blur(${(1.5 + skinAmt * 3.5).toFixed(1)}px)`;
    _gradeCtx.drawImage(sourceEl, 0, 0, w, h);
    _gradeCtx.filter = "none";
    blurData = _gradeCtx.getImageData(0, 0, w, h).data;
    _gradeCtx.putImageData(origImg, 0, 0);
  }

  const img = _gradeCtx.getImageData(0, 0, w, h);
  const d = img.data;

  const useCurves = Boolean(clip.colorCurves?.enabled);
  const lutMaster = useCurves ? buildCurveLut(clip.colorCurves.rgb) : null;
  const lutR = useCurves && clip.colorCurves.r ? buildCurveLut(clip.colorCurves.r) : null;
  const lutG = useCurves && clip.colorCurves.g ? buildCurveLut(clip.colorCurves.g) : null;
  const lutB = useCurves && clip.colorCurves.b ? buildCurveLut(clip.colorCurves.b) : null;

  const wheels = clip.colorWheels?.enabled ? clip.colorWheels : null;
  const activeHsl = clip.hsl
    ? Object.entries(clip.hsl).filter(([, v]) => v && (v.h || v.s || v.l))
    : [];

  for (let i = 0; i < d.length; i += 4) {
    let r = d[i], g = d[i + 1], b = d[i + 2];

    // 1. Skin Smoothing (blend blurred pixels only on natural skin-tone pixels)
    if (blurData && r > 85 && g > 40 && b > 20 && r > g && r > b && Math.abs(r - g) > 12) {
      const m = skinAmt * 0.65;
      r = r + (blurData[i] - r) * m;
      g = g + (blurData[i + 1] - g) * m;
      b = b + (blurData[i + 2] - b) * m;
    }

    // 2. RGB / R / G / B Curves
    if (useCurves) {
      r = lutMaster[r | 0];
      g = lutMaster[g | 0];
      b = lutMaster[b | 0];
      if (lutR) r = lutR[r];
      if (lutG) g = lutG[g];
      if (lutB) b = lutB[b];
    }

    // 3. 3-Way Color Wheels (Shadows / Midtones / Highlights)
    if (wheels) {
      const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const wSh = Math.max(0, 1 - luma * 2);
      const wHi = Math.max(0, luma * 2 - 1);
      const wMid = 1 - Math.abs(luma * 2 - 1);
      const sh = wheels.shadows || { x: 0, y: 0 };
      const mid = wheels.midtones || { x: 0, y: 0 };
      const hi = wheels.highlights || { x: 0, y: 0 };
      r += (sh.x * wSh + mid.x * wMid + hi.x * wHi) * 45;
      b -= (sh.x * wSh + mid.x * wMid + hi.x * wHi) * 45;
      g += (sh.y * wSh + mid.y * wMid + hi.y * wHi) * 38;
    }

    // 4. 8-Band HSL Adjustment
    if (activeHsl.length > 0) {
      let [hh, ss, ll] = rgbToHsl(Math.max(0, Math.min(255, r)), Math.max(0, Math.min(255, g)), Math.max(0, Math.min(255, b)));
      let modified = false;
      for (const [band, adj] of activeHsl) {
        const center = HSL_BAND_CENTERS[band] ?? 0;
        let diff = Math.abs(hh - center);
        if (diff > 180) diff = 360 - diff;
        if (diff < 38) {
          const wBand = 1 - diff / 38;
          hh += (adj.h || 0) * wBand;
          ss = Math.max(0, Math.min(1, ss + ((adj.s || 0) / 100) * wBand));
          ll = Math.max(0, Math.min(1, ll + ((adj.l || 0) / 100) * wBand));
          modified = true;
        }
      }
      if (modified) [r, g, b] = hslToRgb(hh, ss, ll);
    }

    d[i] = Math.max(0, Math.min(255, r));
    d[i + 1] = Math.max(0, Math.min(255, g));
    d[i + 2] = Math.max(0, Math.min(255, b));
  }

  _gradeCtx.putImageData(img, 0, 0);
  return _gradeCanvas;
}
