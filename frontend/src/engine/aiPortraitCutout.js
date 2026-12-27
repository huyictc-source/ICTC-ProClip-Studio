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
