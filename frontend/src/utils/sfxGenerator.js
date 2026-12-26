// Built-in Royalty-Free SFX & Broadcast Stinger Synthesizer (Web Audio -> WAV Blob URL)
// Gives the Filmora 14 Audio Library instant working Sound Effects with zero external copyright issues.

export const BUILTIN_SFX = [
  { id: "sfx-whoosh", name: "Whoosh Chuyển cảnh", category: "Chuyển cảnh", duration: 0.7 },
  { id: "sfx-pop", name: "Pop Hiện chữ / Sticker", category: "UI / Pop", duration: 0.35 },
  { id: "sfx-ding", name: "Ding Điểm nhấn", category: "Điểm nhấn", duration: 0.9 },
  { id: "sfx-news", name: "Nhạc hiệu Thời sự (Stinger)", category: "Intro", duration: 2.2 },
  { id: "sfx-riser", name: "Cinematic Riser (Tăng kịch tính)", category: "Điện ảnh", duration: 2.0 },
  { id: "sfx-ambient", name: "Nhạc nền Công nghệ nhẹ (8s)", category: "Nhạc nền", duration: 8.0 },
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
      const noise = (Math.random() * 2 - 1) * 0.45;
      const sweep = Math.sin(2 * Math.PI * (140 + p * 680) * t) * 0.35;
      v = (noise + sweep) * env * 0.7;
    } else if (sfxId === "sfx-pop") {
      const env = Math.exp(-t * 18);
      v = Math.sin(2 * Math.PI * (520 + (1 - p) * 420) * t) * env * 0.8;
    } else if (sfxId === "sfx-ding") {
      const env = Math.exp(-t * 4.5);
      v = (Math.sin(2 * Math.PI * 1046.5 * t) * 0.6 + Math.sin(2 * Math.PI * 1568 * t) * 0.3) * env * 0.75;
    } else if (sfxId === "sfx-news") {
      const env = Math.min(1, t * 8) * Math.exp(-Math.max(0, t - 0.6) * 1.8);
      const notes = [523.25, 659.25, 783.99, 1046.5];
      const f = notes[Math.min(notes.length - 1, Math.floor(p * notes.length))];
      v = (Math.sin(2 * Math.PI * f * t) * 0.5 + Math.sin(2 * Math.PI * (f * 0.5) * t) * 0.35) * env * 0.7;
    } else if (sfxId === "sfx-riser") {
      const env = p * p * (p > 0.92 ? (1 - p) / 0.08 : 1);
      v = (Math.sin(2 * Math.PI * (110 + p * p * 880) * t) * 0.55 + (Math.random() * 2 - 1) * 0.2) * env * 0.75;
    } else {
      // Soft ambient tech pad (C minor 9 chord progression)
      const env = Math.min(1, t * 1.5) * Math.min(1, (meta.duration - t) * 1.5);
      const root = t < 4 ? 130.81 : 116.54;
      const pulse = 0.7 + 0.3 * Math.sin(2 * Math.PI * 2 * t);
      v =
        (Math.sin(2 * Math.PI * root * t) * 0.35 +
          Math.sin(2 * Math.PI * root * 1.5 * t) * 0.25 +
          Math.sin(2 * Math.PI * root * 2.25 * t) * 0.15) *
        pulse *
        env *
        0.55;
    }
    out[i] = v;
  }

  return { blob: encodeWav(out, sr), meta };
}
