"""ICTC ProClip Studio — Native FFmpeg Engine (Probe, LosslessCut, Hardware MP4 Export)."""

from __future__ import annotations

import json
import os
import subprocess
from typing import Any, Dict, Optional


def probe_media(file_path: str) -> Dict[str, Any]:
    """Extract duration, resolution, fps, and audio presence via ffprobe."""
    cmd = [
        "ffprobe",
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
        "ffmpeg",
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
        cmd = ["ffmpeg", "-y", "-i", input_path]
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
        "ffmpeg",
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
