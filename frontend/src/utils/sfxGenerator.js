// Built-in 100% Royalty-Free SFX & BGM Synthesizer (12 Original Effects via Web Audio -> WAV Blob)

export const BUILTIN_SFX = [
  { id: "sfx-whoosh", name: "Whoosh Chuyển cảnh", category: "Chuyển cảnh", duration: 0.7 },
  { id: "sfx-pop", name: "Pop Hiện chữ / Sticker", category: "UI / Pop", duration: 0.35 },
  { id: "sfx-click", name: "Click Chuột Hướng dẫn", category: "UI / Demo", duration: 0.18 },
  { id: "sfx-ding", name: "Ding Điểm nhấn", category: "Điểm nhấn", duration: 0.9 },
  { id: "sfx-chime", name: "Success Chime Hoàn thành", category: "Điểm nhấn", duration: 1.2 },
  { id: "sfx-bell", name: "Chuông Thông báo", category: "Thông báo", duration: 1.0 },
  { id: "sfx-news", name: "Nhạc hiệu Thời sự (Stinger)", category: "Intro", duration: 2.2 },
  { id: "sfx-riser", name: "Cinematic Riser (Kịch tính)", category: "Điện ảnh", duration: 2.0 },
  { id: "sfx-bass", name: "Sub Bass Drop (Mạnh)", category: "Điện ảnh", duration: 1.4 },
  { id: "sfx-zap", name: "Cyber Glitch Zap", category: "Công nghệ", duration: 0.5 },
  { id: "sfx-ambient", name: "Nhạc nền Công nghệ (8s)", category: "Nhạc nền", duration: 8.0 },
  { id: "sfx-chill", name: "Nhạc nền Vlog Dịu nhẹ (8s)", category: "Nhạc nền", duration: 8.0 },
];

function encodeWav(samples, sampleRate = 44100) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeStr = (off, s) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

export function synthesizeSfxBlob(sfxId) {
  const sr = 44100;
  const meta = BUILTIN_SFX.find((s) => s.id === sfxId) || BUILTIN_SFX[0];
  const len = Math.floor(sr * meta.duration);
  const out = new Float32Array(len);

  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const p = t / meta.duration;
    let v = 0;
    if (sfxId === "sfx-whoosh") {
      const env = Math.sin(p * Math.PI);
      v = ((Math.random() * 2 - 1) * 0.45 + Math.sin(2 * Math.PI * (140 + p * 680) * t) * 0.35) * env * 0.7;
    } else if (sfxId === "sfx-pop") {
      v = Math.sin(2 * Math.PI * (520 + (1 - p) * 420) * t) * Math.exp(-t * 18) * 0.8;
    } else if (sfxId === "sfx-click") {
      v = (Math.sin(2 * Math.PI * 1600 * t) * 0.6 + (Math.random() * 2 - 1) * 0.4) * Math.exp(-t * 48) * 0.85;
    } else if (sfxId === "sfx-ding") {
      v = (Math.sin(2 * Math.PI * 1046.5 * t) * 0.6 + Math.sin(2 * Math.PI * 1568 * t) * 0.3) * Math.exp(-t * 4.5) * 0.75;
    } else if (sfxId === "sfx-chime") {
      const freqs = [523.25, 659.25, 783.99, 1046.5];
      const idx = Math.min(3, Math.floor(p * 4));
      v = Math.sin(2 * Math.PI * freqs[idx] * t) * Math.exp(-((t % 0.3) * 7)) * 0.75;
    } else if (sfxId === "sfx-bell") {
      v = (Math.sin(2 * Math.PI * 880 * t) * 0.55 + Math.sin(2 * Math.PI * 1760 * t) * 0.25) * Math.exp(-t * 3.8) * 0.75;
    } else if (sfxId === "sfx-news") {
      const env = Math.min(1, t * 8) * Math.exp(-Math.max(0, t - 0.6) * 1.8);
      const notes = [523.25, 659.25, 783.99, 1046.5];
      const f = notes[Math.min(notes.length - 1, Math.floor(p * notes.length))];
      v = (Math.sin(2 * Math.PI * f * t) * 0.5 + Math.sin(2 * Math.PI * (f * 0.5) * t) * 0.35) * env * 0.7;
    } else if (sfxId === "sfx-riser") {
      const env = p * p * (p > 0.92 ? (1 - p) / 0.08 : 1);
      v = (Math.sin(2 * Math.PI * (110 + p * p * 880) * t) * 0.55 + (Math.random() * 2 - 1) * 0.2) * env * 0.75;
    } else if (sfxId === "sfx-bass") {
      const freq = 140 * Math.exp(-t * 2.8) + 36;
      v = Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * 2.1) * 0.9;
    } else if (sfxId === "sfx-zap") {
      const env = Math.exp(-t * 9);
      const fm = Math.sin(2 * Math.PI * 65 * t) * 420;
      v = (Math.sin(2 * Math.PI * (780 + fm) * t) * 0.6 + (Math.random() * 2 - 1) * 0.25) * env * 0.75;
    } else if (sfxId === "sfx-chill") {
      const env = Math.min(1, t * 1.5) * Math.min(1, (meta.duration - t) * 1.5);
      const chord = t < 4 ? [261.63, 329.63, 392.0] : [220.0, 261.63, 329.63];
      v = (Math.sin(2 * Math.PI * chord[0] * t) + Math.sin(2 * Math.PI * chord[1] * t) * 0.7 + Math.sin(2 * Math.PI * chord[2] * t) * 0.5) * 0.22 * env;
    } else {
      const env = Math.min(1, t * 1.5) * Math.min(1, (meta.duration - t) * 1.5);
      const root = t < 4 ? 130.81 : 116.54;
      const pulse = 0.7 + 0.3 * Math.sin(2 * Math.PI * 2 * t);
      v = (Math.sin(2 * Math.PI * root * t) * 0.35 + Math.sin(2 * Math.PI * root * 1.5 * t) * 0.25 + Math.sin(2 * Math.PI * root * 2.25 * t) * 0.15) * pulse * env * 0.55;
    }
    out[i] = v;
  }

  return { blob: encodeWav(out, sr), meta };
}
