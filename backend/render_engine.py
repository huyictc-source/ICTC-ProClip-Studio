"""ICTC Film — Offline Fast Multi-Track FFmpeg Timeline Render Engine (3-10x faster than realtime).

Compiles timeline clips, trims, speeds, color grades, blur overlays, audio mixes,
and styled ASS (single or dual-language) subtitles into a single FFmpeg filter_complex graph
and encodes directly at 720p / 1080p / 4K using AMD AMF hardware (h264_amf) or libx264.
"""

from __future__ import annotations

import os
import subprocess
from pathlib import Path
from typing import Any, Dict, List, Optional

from ffmpeg_engine import FFMPEG_BIN
from whisper_engine import build_ass_subtitles


RESOLUTION_PRESETS: Dict[str, Dict[str, tuple[int, int]]] = {
    "720p": {"16:9": (1280, 720), "9:16": (720, 1280), "1:1": (720, 720)},
    "1080p": {"16:9": (1920, 1080), "9:16": (1080, 1920), "1:1": (1080, 1080)},
    "4k": {"16:9": (3840, 2160), "9:16": (2160, 3840), "1:1": (2160, 2160)},
}


def render_timeline_fast(
    *,
    clips: List[Dict[str, Any]],
    media_dir: Path,
    output_path: str,
    aspect_ratio: str = "16:9",
    resolution: str = "1080p",
    fps: int = 60,
    subtitle_cues: Optional[List[Dict[str, Any]]] = None,
    sub_config: Optional[Dict[str, Any]] = None,
    prefer_hw: bool = True,
) -> Dict[str, Any]:
    """Render server-side timeline video+audio clips + ASS subtitles directly via FFmpeg."""
    res_map = RESOLUTION_PRESETS.get(resolution.lower(), RESOLUTION_PRESETS["1080p"])
    width, height = res_map.get(aspect_ratio, (1920, 1080))
    fps = max(24, min(60, int(fps)))

    video_clips = sorted(
        [
            c
            for c in clips
            if c.get("serverMediaId")
            and c.get("kind") in ("video", "image")
            and str(c.get("track", "video")).startswith("video")
        ],
        key=lambda x: float(x.get("start", 0.0)),
    )
    audio_clips = sorted(
        [
            c
            for c in clips
            if c.get("serverMediaId")
            and c.get("kind") == "audio"
            and str(c.get("track", "audio")).startswith("audio")
        ],
        key=lambda x: float(x.get("start", 0.0)),
    )

    if not video_clips:
        raise RuntimeError(
            "Không có clip video/ảnh nào đã lưu trên server để Fast Render. Hãy nạp clip từ tab Media hoặc dùng Xuất Canvas 60fps."
        )

    cmd: List[str] = [FFMPEG_BIN, "-y"]
    filter_parts: List[str] = []
    v_labels: List[str] = []
    a_labels: List[str] = []
    input_idx = 0

    for c in video_clips:
        src = media_dir / os.path.basename(str(c["serverMediaId"]))
        if not src.exists():
            continue
        start_trim = max(0.0, float(c.get("mediaOffset", 0.0)))
        dur = max(0.2, float(c.get("duration", 5.0)))
        speed = max(0.25, min(4.0, float(c.get("speed", 1.0))))
        is_image = c.get("kind") == "image"

        if is_image:
            cmd += ["-loop", "1", "-t", f"{dur:.3f}", "-i", str(src)]
        else:
            cmd += ["-ss", f"{start_trim:.3f}", "-t", f"{dur * speed:.3f}", "-i", str(src)]

        # Video filter chain: scale + pad/blur-fill + fps + color eq + speed
        bright = max(-0.5, min(0.5, (float(c.get("brightness", 100)) - 100.0) / 150.0))
        contrast = max(0.5, min(2.0, float(c.get("contrast", 100)) / 100.0))
        sat = max(0.0, min(2.5, float(c.get("saturate", 100)) / 100.0))

        vf = (
            f"[{input_idx}:v]"
            f"scale={width}:{height}:force_original_aspect_ratio=decrease,"
            f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2:color=#050914,"
            f"setsar=1,fps={fps},"
            f"eq=brightness={bright:.3f}:contrast={contrast:.3f}:saturation={sat:.3f},"
            f"setpts=(PTS-STARTPTS)/{speed:.3f}[v{input_idx}]"
        )
        filter_parts.append(vf)
        v_labels.append(f"[v{input_idx}]")

        # Audio stream (if video clip has volume > 0)
        vol = float(c.get("volume", 1.0))
        if not is_image and vol > 0.01:
            atempo = max(0.5, min(2.0, speed))
            af = (
                f"[{input_idx}:a]"
                f"aresample=48000,aformat=channel_layouts=stereo,"
                f"volume={vol:.2f},atempo={atempo:.3f},"
                f"asetpts=PTS-STARTPTS[a{input_idx}]"
            )
            filter_parts.append(af)
            a_labels.append(f"[a{input_idx}]")
        else:
            filter_parts.append(f"anullsrc=r=48000:cl=stereo:d={dur:.3f}[a{input_idx}]")
            a_labels.append(f"[a{input_idx}]")

        input_idx += 1

    if not v_labels:
        raise RuntimeError("Không tìm thấy file nguồn hợp lệ trên server cho các clip Timeline.")

    # Concatenate main video & audio track segments
    if len(v_labels) == 1:
        filter_parts.append(f"{v_labels[0]}copy[vcat]")
        filter_parts.append(f"{a_labels[0]}acopy[acat]")
    else:
        pairs = "".join(f"{v}{a}" for v, a in zip(v_labels, a_labels))
        filter_parts.append(f"{pairs}concat=n={len(v_labels)}:v=1:a=1[vcat][acat]")

    v_curr = "[vcat]"
    a_curr = "[acat]"

    # Mix extra audio track clips with timeline start delay
    extra_audio_labels: List[str] = []
    for ac in audio_clips:
        src = media_dir / os.path.basename(str(ac["serverMediaId"]))
        if not src.exists():
            continue
        start_ms = max(0, int(round(float(ac.get("start", 0.0)) * 1000)))
        dur = max(0.2, float(ac.get("duration", 5.0)))
        vol = max(0.0, min(2.0, float(ac.get("volume", 1.0))))
        cmd += ["-ss", f"{max(0.0, float(ac.get('mediaOffset', 0.0))):.3f}", "-t", f"{dur:.3f}", "-i", str(src)]
        filter_parts.append(
            f"[{input_idx}:a]aresample=48000,aformat=channel_layouts=stereo,"
            f"volume={vol:.2f},adelay={start_ms}|{start_ms}[ea{input_idx}]"
        )
        extra_audio_labels.append(f"[ea{input_idx}]")
        input_idx += 1

    if extra_audio_labels:
        mix_in = a_curr + "".join(extra_audio_labels)
        filter_parts.append(f"{mix_in}amix=inputs={1 + len(extra_audio_labels)}:duration=first:dropout_transition=2[amixed]")
        a_curr = "[amixed]"

    # Apply Mosaic/Blur privacy boxes if present on timeline
    blur_clips = [c for c in clips if c.get("kind") == "blur"]
    for bi, bc in enumerate(blur_clips):
        bx = int(max(0, min(width - 40, (float(bc.get("x", 0.5)) - 0.12 * float(bc.get("scale", 1.0))) * width)))
        by = int(max(0, min(height - 40, (float(bc.get("y", 0.5)) - 0.08 * float(bc.get("scale", 1.0))) * height)))
        bw = int(max(32, min(width - bx, 0.24 * float(bc.get("scale", 1.0)) * width)))
        bh = int(max(32, min(height - by, 0.16 * float(bc.get("scale", 1.0)) * height)))
        b_start = max(0.0, float(bc.get("start", 0.0)))
        b_end = b_start + max(0.2, float(bc.get("duration", 3.0)))
        rad = max(6, min(35, int(bc.get("blurStrength", 18))))
        filter_parts.append(
            f"{v_curr}split[base{bi}][crop{bi}];"
            f"[crop{bi}]crop={bw}:{bh}:{bx}:{by},boxblur={rad}:1[blurred{bi}];"
            f"[base{bi}][blurred{bi}]overlay={bx}:{by}:enable='between(t,{b_start:.2f},{b_end:.2f})'[vblur{bi}]"
        )
        v_curr = f"[vblur{bi}]"

    # Burn styled ASS subtitles (supports single & dual-language!)
    ass_path: Optional[Path] = None
    if subtitle_cues:
        cfg = sub_config or {}
        ass_text = build_ass_subtitles(
            subtitle_cues,
            width=width,
            height=height,
            style=str(cfg.get("style", "karaoke")),
            position=str(cfg.get("position", "bottom")),
            font_scale=float(cfg.get("fontScale", 1.0)),
            offset_ms=int(cfg.get("offsetMs", 0)),
            dual_language=bool(cfg.get("dualLanguage", False)),
        )
        ass_path = Path(output_path).with_suffix(".ass")
        ass_path.write_text(ass_text, encoding="utf-8-sig")
        escaped = str(ass_path).replace("\\", "/").replace(":", "\\:").replace("'", "\\'")
        filter_parts.append(f"{v_curr}ass='{escaped}'[vsub]")
        v_curr = "[vsub]"

    filter_complex = ";".join(filter_parts)
    encoders = (
        [
            ("h264_amf", ["-c:v", "h264_amf", "-quality", "quality", "-b:v", "18M" if resolution == "4k" else "12M"]),
            ("libx264", ["-c:v", "libx264", "-preset", "fast", "-crf", "18"]),
        ]
        if prefer_hw
        else [("libx264", ["-c:v", "libx264", "-preset", "fast", "-crf", "18"])]
    )

    last_err = ""
    try:
        for enc_name, enc_args in encoders:
            full_cmd = [
                *cmd,
                "-filter_complex",
                filter_complex,
                "-map",
                v_curr,
                "-map",
                a_curr,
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
            proc = subprocess.run(full_cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=600)
            if proc.returncode == 0 and os.path.exists(output_path) and os.path.getsize(output_path) > 1024:
                return {
                    "encoder": enc_name,
                    "width": width,
                    "height": height,
                    "fps": fps,
                    "size_bytes": os.path.getsize(output_path),
                }
            last_err = proc.stderr.decode("utf-8", errors="ignore")[-360:]
        raise RuntimeError(f"FFmpeg Fast Render thất bại: {last_err}")
    finally:
        if ass_path and ass_path.exists():
            try:
                ass_path.unlink()
            except OSError:
                pass
