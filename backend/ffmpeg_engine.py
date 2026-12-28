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


def burn_subtitles_to_video(
    input_path: str,
    subtitle_path: str,
    output_path: str,
    prefer_hw: bool = True,
) -> Dict[str, Any]:
    """Burn styled ASS/SRT subtitles directly into a video clip at original resolution via FFmpeg."""
    if not os.path.exists(input_path):
        raise RuntimeError("Không tìm thấy video nguồn để chèn phụ đề.")
    if not os.path.exists(subtitle_path):
        raise RuntimeError("Không tìm thấy file phụ đề ASS/SRT.")

    # Escape Windows drive colon and backslashes for FFmpeg libass filter syntax
    escaped = subtitle_path.replace("\\", "/").replace(":", "\\:").replace("'", "\\'")
    is_ass = subtitle_path.lower().endswith(".ass")
    vf = f"ass='{escaped}'" if is_ass else f"subtitles='{escaped}'"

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
        cmd = [
            FFMPEG_BIN,
            "-y",
            "-i",
            input_path,
            "-vf",
            vf,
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
        proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=360)
        if proc.returncode == 0 and os.path.exists(output_path) and os.path.getsize(output_path) > 1024:
            return {"encoder": enc_name, "size_bytes": os.path.getsize(output_path)}
        last_err = proc.stderr.decode("utf-8", errors="ignore")[-320:]

    raise RuntimeError(f"FFmpeg chèn phụ đề cứng thất bại: {last_err}")


def separate_audio_stem(input_path: str, output_path: str, mode: str = "vocals") -> str:
    """Offline FFmpeg Mid/Side + Spectral Stem Separation: isolate 'vocals' or 'instrumental' (BGM)."""
    if mode == "instrumental":
        # Center-channel phase cancellation removes lead vocals while preserving stereo BGM
        af = "stereotools=mlev=0.015625:slev=1.0,equalizer=f=120:width_type=o:width=2:g=3,loudnorm=I=-16:TP=-1.5:LRA=11"
    else:
        # Center-channel speech isolation + bandpass + spectral denoise + vocal compressor
        af = (
            "pan=mono|c0=0.5*c0+0.5*c1,"
            "highpass=f=150,lowpass=f=4800,"
            "afftdn=nf=-22,"
            "acompressor=threshold=-20dB:ratio=3:attack=5:release=60,"
            "loudnorm=I=-16:TP=-1.5:LRA=11"
        )
    cmd = [
        FFMPEG_BIN,
        "-y",
        "-i",
        input_path,
        "-vn",
        "-af",
        af,
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        output_path,
    ]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=120)
    if proc.returncode != 0 or not os.path.exists(output_path):
        err = proc.stderr.decode("utf-8", errors="ignore")[-260:]
        raise RuntimeError(f"FFmpeg tách {mode} thất bại: {err}")
    return output_path


def detect_audio_beats(input_path: str, sensitivity: float = 1.45, min_gap_sec: float = 0.35) -> Dict[str, Any]:
    """Fast onset-energy beat detector (Auto Beat-Sync) via FFmpeg 8kHz mono low-pass PCM stream."""
    import struct

    cmd = [
        FFMPEG_BIN,
        "-v",
        "quiet",
        "-i",
        input_path,
        "-vn",
        "-af",
        "lowpass=f=220",
        "-ac",
        "1",
        "-ar",
        "8000",
        "-f",
        "s16le",
        "pipe:1",
    ]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=45)
    raw = proc.stdout
    if not raw or len(raw) < 1600:
        return {"ok": True, "beats": [], "bpm": 0}

    sample_count = len(raw) // 2
    samples = struct.unpack(f"<{sample_count}h", raw[: sample_count * 2])

    # 50ms energy windows (400 samples @ 8kHz)
    win = 400
    energies = []
    for i in range(0, sample_count - win, win):
        seg = samples[i : i + win]
        e = sum(x * x for x in seg) / float(win)
        energies.append(e)

    if len(energies) < 12:
        return {"ok": True, "beats": [], "bpm": 0}

    beats: list[float] = []
    last_beat = -10.0
    hist_len = 20  # 1.0 second moving average
    for idx in range(hist_len, len(energies)):
        local_avg = sum(energies[idx - hist_len : idx]) / float(hist_len)
        if local_avg < 2000.0:
            continue
        if energies[idx] > local_avg * sensitivity and energies[idx] >= energies[idx - 1]:
            t_sec = round(idx * 0.05, 2)
            if t_sec - last_beat >= min_gap_sec:
                beats.append(t_sec)
                last_beat = t_sec

    bpm = 0
    if len(beats) >= 3:
        gaps = [beats[i] - beats[i - 1] for i in range(1, len(beats)) if 0.25 <= beats[i] - beats[i - 1] <= 1.5]
        if gaps:
            avg_gap = sum(gaps) / len(gaps)
            bpm = int(round(60.0 / avg_gap))

    return {"ok": True, "beats": beats[:200], "count": len(beats[:200]), "bpm": bpm}


def reverse_video_clip(input_path: str, output_path: str) -> Dict[str, Any]:
    """Reverse both video & audio tracks of a clip (CatCut / Filmora Reverse Clip)."""
    meta = probe_media(input_path)
    has_audio = bool(meta.get("has_audio"))
    cmd = [FFMPEG_BIN, "-y", "-i", input_path, "-vf", "reverse"]
    if has_audio:
        cmd += ["-af", "areverse", "-c:a", "aac", "-b:a", "192k"]
    else:
        cmd += ["-an"]
    cmd += ["-c:v", "libx264", "-preset", "fast", "-crf", "19", "-pix_fmt", "yuv420p", "-movflags", "+faststart", output_path]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=240)
    if proc.returncode != 0 or not os.path.exists(output_path):
        err = proc.stderr.decode("utf-8", errors="ignore")[-260:]
        raise RuntimeError(f"FFmpeg Phát ngược (Reverse) thất bại: {err}")
    return {"ok": True, "size_bytes": os.path.getsize(output_path)}


def trim_and_clean_voice_sample(input_path: str, start_sec: float, end_sec: float, output_path: str) -> str:
    """ReferenceTrimmer: trim a 3-15s voice cloning sample with FFT noise cleanup & loudness normalization."""
    s = max(0.0, float(start_sec))
    e = max(s + 2.0, min(s + 15.0, float(end_sec)))
    cmd = [
        FFMPEG_BIN,
        "-y",
        "-ss",
        f"{s:.2f}",
        "-to",
        f"{e:.2f}",
        "-i",
        input_path,
        "-vn",
        "-af",
        "highpass=f=80,lowpass=f=11000,afftdn=nf=-24,loudnorm=I=-16:TP=-1.5:LRA=11",
        "-ar",
        "24000",
        "-ac",
        "1",
        "-c:a",
        "pcm_s16le",
        output_path,
    ]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=60)
    if proc.returncode != 0 or not os.path.exists(output_path):
        err = proc.stderr.decode("utf-8", errors="ignore")[-240:]
        raise RuntimeError(f"Cắt & lọc mẫu giọng thất bại: {err}")
    return output_path


def list_windows_system_fonts() -> list[str]:
    """Scan Windows System & User Font directories live (no restart needed when new fonts are installed)."""
    import re

    font_dirs = [
        Path(os.environ.get("WINDIR", r"C:\Windows")) / "Fonts",
        Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft" / "Windows" / "Fonts",
    ]
    builtin = [
        "Segoe UI",
        "Arial",
        "Roboto",
        "Tahoma",
        "Verdana",
        "Times New Roman",
        "Georgia",
        "Impact",
        "Trebuchet MS",
        "Calibri",
        "Cambria",
        "Consolas",
    ]
    found = set(builtin)
    for d in font_dirs:
        if not d.exists():
            continue
        try:
            for fp in d.iterdir():
                if fp.suffix.lower() in (".ttf", ".otf"):
                    stem = re.sub(r"[-_](Bold|Italic|Regular|Light|Medium|SemiBold|Black|Thin|bd|bi|i|z)$", "", fp.stem, flags=re.IGNORECASE)
                    stem = re.sub(r"([a-z])([A-Z])", r"\1 \2", stem).replace("_", " ").replace("-", " ").strip()
                    if 2 <= len(stem) <= 32 and stem[0].isalpha():
                        found.add(stem)
        except OSError:
            pass
    return sorted(found)[:140]


def cleanup_old_cache(cache_dir: Path, max_age_days: int = 3) -> Dict[str, Any]:
    """Smart Automatic Cache Cleanup: remove stale temporary renders/proxies older than max_age_days."""
    import time

    cutoff = time.time() - max(0, int(max_age_days)) * 86400
    removed = 0
    freed_bytes = 0
    if cache_dir.exists():
        for p in cache_dir.iterdir():
            if not p.is_file():
                continue
            try:
                st = p.stat()
                if max_age_days == 0 or st.st_mtime < cutoff:
                    freed_bytes += st.st_size
                    p.unlink()
                    removed += 1
            except OSError:
                pass
    return {"ok": True, "removed_files": removed, "freed_mb": round(freed_bytes / (1024 * 1024), 2)}
