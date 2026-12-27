"""ICTC Film — Upgraded SYSTRAN/faster-whisper Auto-Subtitle & ASS Karaoke Engine.

Implements SYSTRAN/faster-whisper 1.2+ best practices:
- BatchedInferencePipeline (3-4x faster batched transcription with Silero VAD)
- Full model catalog including `large-v3-turbo` (`turbo`), `medium`, `small`, `base`, `tiny`
- Auto CUDA/CPU device & int8/float16 compute_type selection
- Anti-hallucination (`hallucination_silence_threshold`, `repetition_penalty`, Silero VAD)
- Vietnamese/domain accuracy via `initial_prompt` + `hotwords`
- Word-level cue regrouping (TikTok/Shorts 4-5 words vs YouTube 8-10 words)
- Styled Advanced SubStation Alpha (.ass) Karaoke & SRT generators for FFmpeg hardsub burn-in
"""

from __future__ import annotations

import os
import subprocess
from typing import Any, Dict, List, Optional, Tuple

from ffmpeg_engine import FFMPEG_BIN

SUPPORTED_MODELS: Dict[str, str] = {
    "tiny": "tiny",
    "base": "base",
    "small": "small",
    "medium": "medium",
    "turbo": "large-v3-turbo",
    "large-v3-turbo": "large-v3-turbo",
    "large-v3": "large-v3",
}

_WHISPER_MODELS: Dict[str, Any] = {}
_BATCHED_PIPELINES: Dict[str, Any] = {}


def _detect_device_and_compute() -> Tuple[str, str, int]:
    """Auto-detect CUDA GPU via CTranslate2, falling back to multi-threaded CPU int8."""
    cpu_threads = max(2, min(8, os.cpu_count() or 4))
    try:
        import ctranslate2

        if ctranslate2.get_cuda_device_count() > 0:
            return "cuda", "float16", cpu_threads
    except Exception:
        pass
    return "cpu", "int8", cpu_threads


def get_whisper_engine(model_size: str = "base", use_batched: bool = True):
    """Load and cache WhisperModel (and optional BatchedInferencePipeline)."""
    from faster_whisper import BatchedInferencePipeline, WhisperModel

    resolved = SUPPORTED_MODELS.get((model_size or "base").strip().lower(), "base")
    device, compute_type, cpu_threads = _detect_device_and_compute()

    if resolved not in _WHISPER_MODELS:
        _WHISPER_MODELS[resolved] = WhisperModel(
            resolved,
            device=device,
            compute_type=compute_type,
            cpu_threads=cpu_threads,
            num_workers=2,
        )

    model = _WHISPER_MODELS[resolved]
    if use_batched:
        if resolved not in _BATCHED_PIPELINES:
            _BATCHED_PIPELINES[resolved] = BatchedInferencePipeline(model=model)
        return _BATCHED_PIPELINES[resolved], resolved, device, compute_type
    return model, resolved, device, compute_type


def extract_16k_mono_wav(input_path: str, wav_path: str) -> None:
    """Extract clean 16kHz mono PCM WAV via FFmpeg for optimal Whisper & Silero VAD accuracy."""
    cmd = [
        FFMPEG_BIN,
        "-y",
        "-i",
        input_path,
        "-vn",
        "-af",
        "highpass=f=70,lowpass=f=7800",
        "-acodec",
        "pcm_s16le",
        "-ar",
        "16000",
        "-ac",
        "1",
        wav_path,
    ]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=120)
    if proc.returncode != 0 or not os.path.exists(wav_path):
        err_tail = proc.stderr.decode("utf-8", errors="ignore")[-260:]
        raise RuntimeError(f"Không tách được âm thanh từ clip (clip có thể không có tiếng): {err_tail}")


def regroup_words_into_cues(words: List[Dict[str, Any]], max_words: int = 8) -> List[Dict[str, Any]]:
    """Group word-level timestamps into balanced subtitle cues respecting pauses & punctuation."""
    if not words:
        return []
    limit = max(2, min(16, int(max_words)))
    cues: List[Dict[str, Any]] = []
    bucket: List[Dict[str, Any]] = []

    def flush() -> None:
        if not bucket:
            return
        cues.append({
            "id": f"cue-{len(cues) + 1}",
            "start_ms": bucket[0]["start_ms"],
            "end_ms": max(bucket[0]["start_ms"] + 250.0, bucket[-1]["end_ms"]),
            "text": " ".join(w["text"] for w in bucket),
            "words": list(bucket),
        })
        bucket.clear()

    for w in words:
        if bucket:
            prev = bucket[-1]
            gap_ms = w["start_ms"] - prev["end_ms"]
            prev_text = prev["text"]
            ends_sentence = prev_text.endswith((".", "!", "?", "…", ";"))
            comma_break = prev_text.endswith((",", ":")) and len(bucket) >= max(3, limit - 3)
            if gap_ms > 420 or ends_sentence or comma_break or len(bucket) >= limit:
                flush()
        bucket.append(w)
    flush()
    return cues


def transcribe_media_file(
    input_path: str,
    *,
    language: str = "vi",
    model_size: str = "base",
    task: str = "transcribe",
    use_batched: bool = True,
    beam_size: int = 5,
    max_words_per_cue: int = 8,
    hotwords: str = "",
    initial_prompt: str = "",
    vad_min_silence_ms: int = 380,
    hallucination_silence_threshold: float = 1.5,
) -> Dict[str, Any]:
    """Run SYSTRAN/faster-whisper transcription and return word-synced cues."""
    wav_path = f"{input_path}.16k.wav"
    try:
        extract_16k_mono_wav(input_path, wav_path)

        engine, resolved_model, device, compute_type = get_whisper_engine(model_size, use_batched=use_batched)
        lang_arg = None if not language or language == "auto" else language
        task_arg = "translate" if task == "translate" else "transcribe"

        # Default Vietnamese punctuation prompt when none provided
        prompt_text = (initial_prompt or "").strip()
        if not prompt_text and lang_arg == "vi":
            prompt_text = "Xin chào, đây là bản ghi tiếng Việt có dấu câu rõ ràng, chính xác."

        kwargs: Dict[str, Any] = {
            "language": lang_arg,
            "task": task_arg,
            "beam_size": max(1, min(8, int(beam_size))),
            "word_timestamps": True,
            "vad_filter": True,
            "vad_parameters": {
                "min_silence_duration_ms": max(150, min(2000, int(vad_min_silence_ms))),
                "speech_pad_ms": 200,
                "threshold": 0.45,
            },
            "repetition_penalty": 1.08,
            "no_repeat_ngram_size": 3,
            "hallucination_silence_threshold": float(hallucination_silence_threshold) if hallucination_silence_threshold > 0 else None,
        }
        if prompt_text:
            kwargs["initial_prompt"] = prompt_text
        if (hotwords or "").strip():
            kwargs["hotwords"] = hotwords.strip()

        if use_batched:
            kwargs["batch_size"] = 16 if device == "cuda" else 8
        else:
            kwargs["condition_on_previous_text"] = True

        segments, info = engine.transcribe(wav_path, **kwargs)

        raw_cues: List[Dict[str, Any]] = []
        all_words: List[Dict[str, Any]] = []
        for idx, seg in enumerate(segments):
            seg_text = (seg.text or "").strip()
            if not seg_text:
                continue
            seg_words: List[Dict[str, Any]] = []
            if seg.words:
                for w in seg.words:
                    wt = (w.word or "").strip()
                    if not wt:
                        continue
                    w_obj = {
                        "text": wt,
                        "start_ms": round(float(w.start) * 1000.0, 1),
                        "end_ms": round(float(w.end) * 1000.0, 1),
                        "prob": round(float(getattr(w, "probability", 1.0)), 3),
                    }
                    seg_words.append(w_obj)
                    all_words.append(w_obj)
            raw_cues.append({
                "id": f"cue-{idx + 1}",
                "start_ms": round(float(seg.start) * 1000.0, 1),
                "end_ms": round(float(seg.end) * 1000.0, 1),
                "text": seg_text,
                "words": seg_words,
            })

        cues = regroup_words_into_cues(all_words, max_words=max_words_per_cue) if all_words else raw_cues

        return {
            "ok": True,
            "engine": "SYSTRAN/faster-whisper",
            "model": resolved_model,
            "device": device,
            "compute_type": compute_type,
            "batched": bool(use_batched),
            "language": getattr(info, "language", language),
            "language_probability": round(float(getattr(info, "language_probability", 1.0)), 3),
            "duration_sec": round(float(getattr(info, "duration", 0.0)), 2),
            "cues": cues,
            "words": all_words,
        }
    finally:
        try:
            if os.path.exists(wav_path):
                os.remove(wav_path)
        except OSError:
            pass


def _ms_to_ass_time(ms: float) -> str:
    safe = max(0, int(round(ms)))
    h = safe // 3600000
    m = (safe % 3600000) // 60000
    s = (safe % 60000) // 1000
    cs = (safe % 1000) // 10
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"


def _escape_ass(text: str) -> str:
    return (text or "").replace("\\", "\\\\").replace("{", "\\{").replace("}", "\\}").replace("\n", "\\N")


def build_ass_subtitles(
    cues: List[Dict[str, Any]],
    *,
    width: int = 1280,
    height: int = 720,
    style: str = "karaoke",
    position: str = "bottom",
    font_scale: float = 1.0,
    offset_ms: int = 0,
    dual_language: bool = False,
) -> str:
    """Generate a broadcast-grade Advanced SubStation Alpha (.ass) file with word-level Karaoke & Dual-Language tags."""
    is_portrait = height > width
    base_font = int(round((44 if is_portrait else 48) * max(0.65, min(1.6, float(font_scale or 1.0)))))
    sub_font = max(20, int(round(base_font * 0.72)))

    # Alignment: 2=bottom-center, 5=middle-center, 8=top-center
    align = 8 if position == "top" else 5 if position == "middle" else 2
    margin_v = int(height * (0.09 if position == "bottom" else 0.08))

    # ASS colors are &HAABBGGRR
    if style in ("tiktok", "pop"):
        primary = "&H0024BFFB"   # Golden yellow highlight (#fbbf24 in BGR)
        secondary = "&H00FFFFFF" # Crisp white before spoken
        outline_col = "&H000A0A0A"
        back_col = "&H90000000"
        border_style = 1
        outline = 4
        shadow = 2
        bold = -1
    elif style == "glass":
        primary = "&H00FFFFFF"
        secondary = "&H00FFFFFF"
        outline_col = "&H3024BFFB"
        back_col = "&H55180D06"
        border_style = 3
        outline = 10
        shadow = 0
        bold = -1
    elif style == "cinema":
        primary = "&H00D8F3FF"
        secondary = "&H00D8F3FF"
        outline_col = "&H00000000"
        back_col = "&H80000000"
        border_style = 1
        outline = 2
        shadow = 2
        bold = 0
    else:  # karaoke (default)
        primary = "&H0024BFFB"   # Active word turns Golden Yellow
        secondary = "&H00F8FAFC" # Unspoken word is Clean White
        outline_col = "&H00120804"
        back_col = "&H66140904"
        border_style = 3
        outline = 8
        shadow = 1
        bold = -1

    header = (
        "[Script Info]\n"
        "Title: ICTC Film Auto-Subtitles (SYSTRAN/faster-whisper)\n"
        "ScriptType: v4.00+\n"
        f"PlayResX: {width}\n"
        f"PlayResY: {height}\n"
        "WrapStyle: 0\n"
        "ScaledBorderAndShadow: yes\n\n"
        "[V4+ Styles]\n"
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, "
        "Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, "
        "Alignment, MarginL, MarginR, MarginV, Encoding\n"
        f"Style: Default,Segoe UI,{base_font},{primary},{secondary},{outline_col},{back_col},"
        f"{bold},0,0,0,100,100,0,0,{border_style},{outline},{shadow},{align},40,40,{margin_v},1\n"
        f"Style: Secondary,Segoe UI,{sub_font},&H00E8D200,&H00E8D200,&H000A0A0A,&H70000000,"
        f"-1,0,0,0,100,100,0,0,1,2,1,{align},40,40,{max(16, margin_v - int(sub_font * 1.15))},1\n\n"
        "[Events]\n"
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n"
    )

    lines: List[str] = [header]
    use_karaoke = style in ("karaoke", "tiktok", "pop")
    for cue in cues or []:
        s_ms = max(0.0, float(cue.get("start_ms", 0)) + offset_ms)
        e_ms = max(s_ms + 200.0, float(cue.get("end_ms", s_ms + 1500)) + offset_ms)
        words = cue.get("words") or []
        if use_karaoke and words:
            parts: List[str] = []
            for w in words:
                ws = float(w.get("start_ms", s_ms))
                we = float(w.get("end_ms", ws + 200))
                dur_cs = max(5, int(round((we - ws) / 10.0)))
                parts.append(f"{{\\kf{dur_cs}}}{_escape_ass(str(w.get('text', '')).strip())}")
            body = " ".join(parts)
        else:
            body = _escape_ass(str(cue.get("text", "")).strip())
        if not body:
            continue

        secondary_txt = str(cue.get("text_secondary") or "").strip()
        if dual_language and secondary_txt:
            body = f"{body}\\N{{\\fs{sub_font}\\c&H00E8D200&}}{_escape_ass(secondary_txt)}"

        if style == "pop":
            body = f"{{\\fscx85\\fscy85\\t(0,110,\\fscx108\\fscy108)\\t(110,200,\\fscx100\\fscy100)}}{body}"

        lines.append(f"Dialogue: 0,{_ms_to_ass_time(s_ms)},{_ms_to_ass_time(e_ms)},Default,,0,0,0,,{body}\n")

    return "".join(lines)
