"""ICTC ProClip Studio — Native FFmpeg Engine (Probe, LosslessCut, Hardware MP4 Export)."""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any, Dict, Optional


def _resolve_bin(name: str) -> str:
    """Prefer bundled bin/ffmpeg.exe & bin/ffprobe.exe in standalone PC installs, else system PATH."""
    exe_name = f"{name}.exe" if os.name == "nt" else name
    roots = [
        Path(sys.executable).resolve().parent,
        Path(sys.executable).resolve().parent.parent,
        Path(__file__).resolve().parent.parent,
        Path(__file__).resolve().parent,
    ]
    for r in roots:
        cand = r / "bin" / exe_name
        if cand.exists():
            return str(cand)
        cand2 = r / exe_name
        if cand2.exists():
            return str(cand2)
    return shutil.which(name) or name


FFMPEG_BIN = _resolve_bin("ffmpeg")
FFPROBE_BIN = _resolve_bin("ffprobe")


def probe_media(file_path: str) -> Dict[str, Any]:
    """Extract duration, resolution, fps, and audio presence via ffprobe."""
    cmd = [
        FFPROBE_BIN,
        "-v",
        "quiet",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        file_path,
    ]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=20)
    if proc.returncode != 0:
        return {"duration": 0.0, "width": 0, "height": 0, "fps": 30.0, "has_audio": False, "has_video": False}

    info = json.loads(proc.stdout.decode("utf-8", errors="ignore") or "{}")
    fmt = info.get("format") or {}
    streams = info.get("streams") or []

    duration = float(fmt.get("duration") or 0.0)
    width = 0
    height = 0
    fps = 30.0
    has_audio = False
    has_video = False

    for st in streams:
        ctype = st.get("codec_type")
        if ctype == "video" and not has_video:
            has_video = True
            width = int(st.get("width") or 0)
            height = int(st.get("height") or 0)
            rfr = str(st.get("r_frame_rate") or "30/1")
            if "/" in rfr:
                num, den = rfr.split("/", 1)
                try:
                    fps = round(float(num) / max(1.0, float(den)), 2)
                except ValueError:
                    fps = 30.0
        elif ctype == "audio":
            has_audio = True

    return {
        "duration": round(duration, 3),
        "width": width,
        "height": height,
        "fps": fps,
        "has_audio": has_audio,
        "has_video": has_video,
    }


def lossless_cut(input_path: str, start_sec: float, end_sec: float, output_path: str) -> str:
    """LosslessCut-style instant video trim using FFmpeg stream copy (-c copy, zero re-encoding)."""
    start = max(0.0, float(start_sec))
    end = max(start + 0.1, float(end_sec))
    cmd = [
        FFMPEG_BIN,
        "-y",
        "-ss",
        f"{start:.3f}",
        "-to",
        f"{end:.3f}",
        "-i",
        input_path,
        "-c",
        "copy",
        "-avoid_negative_ts",
        "make_zero",
        output_path,
    ]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=90)
    if proc.returncode != 0 or not os.path.exists(output_path):
        err = proc.stderr.decode("utf-8", errors="ignore")[-300:]
        raise RuntimeError(f"FFmpeg Lossless Cut lỗi: {err}")
    return output_path


def transcode_to_mp4(
    input_path: str,
    output_path: str,
    fps: int = 60,
    srt_path: Optional[str] = None,
    prefer_hw: bool = True,
) -> Dict[str, Any]:
    """Transcode captured/source video to broadcast MP4 H.264 (tries AMD AMF hardware first, then libx264)."""
    vf_filters = []
    if srt_path and os.path.exists(srt_path):
        escaped = srt_path.replace("\\", "/").replace(":", "\\:")
        vf_filters.append(f"subtitles='{escaped}'")

    encoders = (
        [
            ("h264_amf", ["-c:v", "h264_amf", "-quality", "quality", "-b:v", "12M"]),
            ("libx264", ["-c:v", "libx264", "-preset", "fast", "-crf", "18"]),
        ]
        if prefer_hw
        else [("libx264", ["-c:v", "libx264", "-preset", "fast", "-crf", "18"])]
    )

    last_err = ""
    for enc_name, enc_args in encoders:
        cmd = [FFMPEG_BIN, "-y", "-i", input_path]
        if vf_filters:
            cmd += ["-vf", ",".join(vf_filters)]
        cmd += [
            "-r",
            str(max(24, min(60, int(fps)))),
            *enc_args,
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-movflags",
            "+faststart",
            output_path,
        ]
        proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=300)
        if proc.returncode == 0 and os.path.exists(output_path) and os.path.getsize(output_path) > 1024:
            return {"encoder": enc_name, "size_bytes": os.path.getsize(output_path)}
        last_err = proc.stderr.decode("utf-8", errors="ignore")[-320:]

    raise RuntimeError(f"FFmpeg MP4 render thất bại: {last_err}")


def denoise_audio_track(input_path: str, output_path: str) -> str:
    """AI-grade FFmpeg FFT speech denoiser + loudness normalization (clean fan/mic noise)."""
    cmd = [
        FFMPEG_BIN,
        "-y",
        "-i",
        input_path,
        "-vn",
        "-af",
        "highpass=f=80,lowpass=f=12000,afftdn=nf=-25,loudnorm=I=-16:TP=-1.5:LRA=11",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        output_path,
    ]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=120)
    if proc.returncode != 0 or not os.path.exists(output_path):
        err = proc.stderr.decode("utf-8", errors="ignore")[-300:]
        raise RuntimeError(f"FFmpeg Khử ồn thất bại: {err}")
    return output_path


def detect_speech_segments(
    input_path: str,
    noise_db: float = -32.0,
    min_silence: float = 0.55,
    pad_sec: float = 0.08,
) -> Dict[str, Any]:
    """Cliprithm / silencecut-ffmpeg style smart silence detector returning kept speech segments."""
    import re

    meta = probe_media(input_path)
    total_dur = float(meta.get("duration") or 0.0)
    cmd = [
        FFMPEG_BIN,
        "-i",
        input_path,
        "-af",
        f"silencedetect=noise={noise_db}dB:d={min_silence}",
        "-f",
        "null",
        "-",
    ]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=90)
    stderr = proc.stderr.decode("utf-8", errors="ignore")

    silences = []
    cur_start = None
    for line in stderr.splitlines():
        m_start = re.search(r"silence_start:\s*([0-9.]+)", line)
        m_end = re.search(r"silence_end:\s*([0-9.]+)", line)
        if m_start:
            cur_start = float(m_start.group(1))
        elif m_end and cur_start is not None:
            silences.append((cur_start, float(m_end.group(1))))
            cur_start = None
    if cur_start is not None and total_dur > cur_start:
        silences.append((cur_start, total_dur))

    # Invert silent spans into speech spans with subtle padding for natural jump-cuts
    kept = []
    cursor = 0.0
    for s_start, s_end in silences:
        seg_start = max(0.0, cursor - (pad_sec if cursor > 0 else 0.0))
        seg_end = min(total_dur, s_start + pad_sec)
        if seg_end - seg_start >= 0.25:
            kept.append({"start": round(seg_start, 2), "end": round(seg_end, 2)})
        cursor = s_end
    if total_dur - cursor >= 0.25:
        kept.append({"start": round(max(0.0, cursor - pad_sec), 2), "end": round(total_dur, 2)})

    if not kept and total_dur > 0:
        kept = [{"start": 0.0, "end": round(total_dur, 2)}]

    saved_sec = round(max(0.0, total_dur - sum(k["end"] - k["start"] for k in kept)), 2)
    return {
        "ok": True,
        "duration": round(total_dur, 2),
        "silences_removed": len(silences),
        "saved_sec": saved_sec,
        "segments": kept,
    }


def extract_waveform_peaks(input_path: str, num_bars: int = 96) -> list[float]:
    """OpenCut / Filmora style fast audio waveform peaks extraction via FFmpeg 8kHz mono s16le pipe."""
    import struct

    cmd = [
        FFMPEG_BIN,
        "-v",
        "quiet",
        "-i",
        input_path,
        "-vn",
        "-ac",
        "1",
        "-ar",
        "4000",
        "-f",
        "s16le",
        "pipe:1",
    ]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=45)
    raw = proc.stdout
    if not raw or len(raw) < 4:
        return []

    sample_count = len(raw) // 2
    samples = struct.unpack(f"<{sample_count}h", raw[: sample_count * 2])
    chunk = max(1, sample_count // num_bars)
    peaks = []
    max_p = 1
    for i in range(0, sample_count, chunk):
        seg = samples[i : i + chunk]
        if not seg:
            continue
        p = max(abs(x) for x in seg)
        peaks.append(p)
        if p > max_p:
            max_p = p
        if len(peaks) >= num_bars:
            break
    return [round(p / max_p, 3) for p in peaks]


def create_preview_proxy(input_path: str, output_path: str) -> str:
    """Create a fast, silky 60fps 720p preview proxy for heavy 4K screen recordings."""
    cmd = [
        FFMPEG_BIN,
        "-y",
        "-i",
        input_path,
        "-vf",
        "scale=-2:720",
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-crf",
        "26",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-movflags",
        "+faststart",
        output_path,
    ]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=180)
    if proc.returncode != 0 or not os.path.exists(output_path):
        err = proc.stderr.decode("utf-8", errors="ignore")[-260:]
        raise RuntimeError(f"Tạo Proxy 720p lỗi: {err}")
    return output_path
