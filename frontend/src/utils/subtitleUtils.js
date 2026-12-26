// Smart Subtitle Utilities: Auto-Alignment, Word-Level Segmentation, SRT Import & Export

function pad2(n) {
  return String(Math.floor(n)).padStart(2, "0");
}

function pad3(n) {
  return String(Math.floor(n)).padStart(3, "0");
}

export function msToSrtTime(ms) {
  const safe = Math.max(0, Math.round(ms || 0));
  const h = Math.floor(safe / 3600000);
  const m = Math.floor((safe % 3600000) / 60000);
  const s = Math.floor((safe % 60000) / 1000);
  const rem = safe % 1000;
  return `${pad2(h)}:${pad2(m)}:${pad2(s)},${pad3(rem)}`;
}

export function srtTimeToMs(str) {
  const m = String(str || "").trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
  if (!m) return 0;
  return (
    parseInt(m[1], 10) * 3600000 +
    parseInt(m[2], 10) * 60000 +
    parseInt(m[3], 10) * 1000 +
    parseInt(m[4].padEnd(3, "0").slice(0, 3), 10)
  );
}

// Build evenly-spaced word timings inside a cue when only start/end timestamps exist (e.g. manual edit or SRT)
export function estimateCueWords(text, startMs, endMs) {
  const tokens = String(text || "").trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const totalDur = Math.max(200, (endMs || startMs + 1500) - startMs);
  const weights = tokens.map((w) => Math.max(2, w.length));
  const sum = weights.reduce((a, b) => a + b, 0);
  let cursor = startMs;
  return tokens.map((word, idx) => {
    const dur = (weights[idx] / sum) * totalDur;
    const item = { text: word, start_ms: Math.round(cursor), end_ms: Math.round(cursor + dur) };
    cursor += dur;
    return item;
  });
}

// Group word-level timestamps into natural 1-2 line subtitle cues respecting punctuation & silence pauses
export function buildCuesFromWords(words, maxWordsPerCue = 9) {
  if (!words || !words.length) return [];
  const cues = [];
  let bucket = [];

  const flush = () => {
    if (!bucket.length) return;
    cues.push({
      id: `cue-${cues.length + 1}-${Date.now()}`,
      start_ms: bucket[0].start_ms,
      end_ms: bucket[bucket.length - 1].end_ms,
      text: bucket.map((w) => w.text).join(" "),
      words: bucket,
    });
    bucket = [];
  };

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (bucket.length > 0) {
      const prev = bucket[bucket.length - 1];
      const gap = w.start_ms - prev.end_ms;
      const prevEndsSentence = /[.!?…;]$/.test(prev.text);
      const prevCommaBreak = /[,:]$/.test(prev.text) && bucket.length >= Math.max(4, maxWordsPerCue - 3);
      if (gap > 420 || prevEndsSentence || prevCommaBreak || bucket.length >= maxWordsPerCue) {
        flush();
      }
    }
    bucket.push(w);
  }
  flush();
  return cues;
}

// Auto-distribute plain Vietnamese script lines across a target clip duration (weighted by reading length)
export function autoAlignScriptToDuration(scriptText, durationSec = 30) {
  const rawLines = String(scriptText || "")
    .split(/\n+|(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (!rawLines.length) return [];

  // Split overly long sentences into balanced chunks (~11 words max)
  const chunks = [];
  for (const line of rawLines) {
    const words = line.split(/\s+/).filter(Boolean);
    if (words.length <= 12) {
      chunks.push(line);
    } else {
      for (let i = 0; i < words.length; i += 10) {
        chunks.push(words.slice(i, i + 10).join(" "));
      }
    }
  }

  const totalMs = Math.max(3000, Math.round((durationSec || 20) * 1000));
  const weights = chunks.map((c) => Math.max(6, c.length));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  let cursor = 150;
  const usableMs = Math.max(2000, totalMs - 300);

  return chunks.map((text, idx) => {
    const dur = (weights[idx] / totalWeight) * usableMs;
    const start_ms = Math.round(cursor);
    const end_ms = Math.round(cursor + Math.max(600, dur - 80));
    cursor += dur;
    return {
      id: `cue-${idx + 1}-${Date.now()}`,
      start_ms,
      end_ms,
      text,
      words: estimateCueWords(text, start_ms, end_ms),
    };
  });
}

export function parseSrt(srtContent) {
  const blocks = String(srtContent || "")
    .replace(/\r/g, "")
    .trim()
    .split(/\n\n+/);
  const cues = [];
  for (const b of blocks) {
    const lines = b.split("\n").map((l) => l.trim()).filter(Boolean);
    const timeIdx = lines.findIndex((l) => l.includes("-->"));
    if (timeIdx === -1) continue;
    const [sPart, ePart] = lines[timeIdx].split("-->");
    const start_ms = srtTimeToMs(sPart);
    const end_ms = srtTimeToMs(ePart);
    const text = lines.slice(timeIdx + 1).join(" ").trim();
    if (!text) continue;
    cues.push({
      id: `srt-${cues.length + 1}-${Date.now()}`,
      start_ms,
      end_ms: Math.max(start_ms + 300, end_ms),
      text,
      words: estimateCueWords(text, start_ms, Math.max(start_ms + 300, end_ms)),
    });
  }
  return cues;
}

export function exportCuesToSrt(cues) {
  return (cues || [])
    .map((c, idx) => `${idx + 1}\n${msToSrtTime(c.start_ms)} --> ${msToSrtTime(c.end_ms)}\n${c.text}\n`)
    .join("\n");
}

// Find active cue & word list for a given playback time (ms) with optional user offset (ms)
export function findActiveSubtitleAt(cues, currentMs, offsetMs = 0) {
  if (!cues || !cues.length) return null;
  const t = currentMs + (offsetMs || 0);
  const cue = cues.find((c) => t >= c.start_ms - 60 && t <= c.end_ms + 120);
  if (!cue) return null;
  const words = cue.words && cue.words.length ? cue.words : estimateCueWords(cue.text, cue.start_ms, cue.end_ms);
  let activeIdx = words.findIndex((w) => t >= w.start_ms && t <= w.end_ms + 90);
  if (activeIdx === -1) {
    activeIdx = words.reduce((best, w, i) => (w.start_ms <= t ? i : best), 0);
  }
  return {
    cue,
    words: words.map((w, idx) => ({ text: w.text, active: idx === activeIdx })),
  };
}
