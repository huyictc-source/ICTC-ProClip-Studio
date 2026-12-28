"""ICTC Film — Voice Studio Pro Engine (inspired by Apache-2.0 CIT Voice Studio / VieNeu-TTS).

Features:
- Vietnamese Pronunciation Dictionary (20+ built-in defaults, persistent JSON, CSV import/export)
- Pause & Emotion Tag Synthesizer ([nghỉ 0.5s/1s/2s], [cười], [hắng giọng], [thở dài])
- AI SRT Video Dubbing with automatic FFmpeg `atempo` time-stretching to match exact cue timestamps
- Multi-Speaker Conversation / Podcast Synthesizer with automatic speaker-labeled subtitles
- Document Text Extractor (.docx, .pdf, .txt, .md) with reading-time estimation
- Offline TTS Model Registry (Edge-TTS, VieNeu-TTS ONNX, Kokoro ONNX) & Local Voice Cloning sample manager
"""

from __future__ import annotations

import asyncio
import base64
import csv
import io
import json
import os
import re
import subprocess
import tempfile
import uuid
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import edge_tts

from ffmpeg_engine import FFMPEG_BIN, probe_media

DEFAULT_PRONUNCIATION_DICT: List[Dict[str, str]] = [
    {"word": "ICTC", "speak": "Ai Xi Ti Xi"},
    {"word": "AI", "speak": "Ây Ai"},
    {"word": "CapCut", "speak": "Cáp Cắt"},
    {"word": "Filmora", "speak": "Phin Mô Ra"},
    {"word": "YouTube", "speak": "Du Túp"},
    {"word": "TikTok", "speak": "Tích Tốc"},
    {"word": "Facebook", "speak": "Phây Búc"},
    {"word": "Wi-Fi", "speak": "Oai Phai"},
    {"word": "CEO", "speak": "Xi I Ô"},
    {"word": "KPI", "speak": "Kây Pi Ai"},
    {"word": "PDF", "speak": "Pê Đê Ép"},
    {"word": "QR", "speak": "Qui Rờ"},
    {"word": "4K", "speak": "bốn Ca"},
    {"word": "5G", "speak": "năm Gờ"},
    {"word": "60fps", "speak": "sáu mươi khung hình trên giây"},
    {"word": "UBND", "speak": "Ủy ban nhân dân"},
    {"word": "BHXH", "speak": "Bảo hiểm xã hội"},
    {"word": "CCCD", "speak": "Căn cước công dân"},
    {"word": "NĐ 30", "speak": "Nghị định ba mươi"},
    {"word": "HD 05", "speak": "Hướng dẫn không năm"},
]

VOICE_CATALOG: List[Dict[str, str]] = [
    {"id": "vi-VN-NamMinhNeural", "name": "Nam Minh (Nam - Miền Bắc Chuẩn)", "lang": "vi", "engine": "edge-tts"},
    {"id": "vi-VN-HoaiMyNeural", "name": "Hoài My (Nữ - Miền Nam Dịu dàng)", "lang": "vi", "engine": "edge-tts"},
    {"id": "en-US-AndrewNeural", "name": "Andrew (English US - Male)", "lang": "en", "engine": "edge-tts"},
    {"id": "en-US-AvaNeural", "name": "Ava (English US - Female)", "lang": "en", "engine": "edge-tts"},
    {"id": "zh-CN-XiaoxiaoNeural", "name": "Xiaoxiao (Tiếng Trung - Nữ)", "lang": "zh", "engine": "edge-tts"},
    {"id": "ja-JP-NanamiNeural", "name": "Nanami (Tiếng Nhật - Nữ)", "lang": "ja", "engine": "edge-tts"},
    {"id": "ko-KR-SunHiNeural", "name": "SunHi (Tiếng Hàn - Nữ)", "lang": "ko", "engine": "edge-tts"},
]


def _data_root() -> Path:
    base = Path(os.environ.get("LOCALAPPDATA", str(Path.home()))) / "ICTC_Film"
    base.mkdir(parents=True, exist_ok=True)
    return base


def _dict_file() -> Path:
    return _data_root() / "pronunciation_dict.json"


def _clones_dir() -> Path:
    d = _data_root() / "cloned_voices"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _clones_index_file() -> Path:
    return _clones_dir() / "index.json"


def load_pronunciation_dict() -> List[Dict[str, str]]:
    p = _dict_file()
    if p.exists():
        try:
            data = json.loads(p.read_text(encoding="utf-8"))
            if isinstance(data, list):
                return data
        except Exception:
            pass
    save_pronunciation_dict(DEFAULT_PRONUNCIATION_DICT)
    return list(DEFAULT_PRONUNCIATION_DICT)


def save_pronunciation_dict(entries: List[Dict[str, str]]) -> List[Dict[str, str]]:
    cleaned = []
    seen = set()
    for e in entries or []:
        w = str(e.get("word") or "").strip()
        s = str(e.get("speak") or "").strip()
        if not w or not s or w.lower() in seen:
            continue
        seen.add(w.lower())
        cleaned.append({"word": w, "speak": s})
    _dict_file().write_text(json.dumps(cleaned, ensure_ascii=False, indent=2), encoding="utf-8")
    return cleaned


def apply_pronunciation_dict(text: str, entries: Optional[List[Dict[str, str]]] = None) -> str:
    """Replace domain acronyms/foreign words with phonetic Vietnamese pronunciation."""
    out = str(text or "")
    items = entries if entries is not None else load_pronunciation_dict()
    # Sort longest words first to prevent partial overlap replacements
    for item in sorted(items, key=lambda x: len(x.get("word", "")), reverse=True):
        w = item.get("word", "").strip()
        s = item.get("speak", "").strip()
        if not w or not s:
            continue
        pattern = re.compile(rf"(?<!\w){re.escape(w)}(?!\w)", flags=re.IGNORECASE)
        out = pattern.sub(s, out)
    return out


def clean_markdown_and_estimate(raw_text: str) -> Dict[str, Any]:
    """Strip Markdown noise and estimate Vietnamese/English reading duration."""
    txt = str(raw_text or "")
    txt = re.sub(r"```[\s\S]*?```", " ", txt)
    txt = re.sub(r"`([^`]+)`", r"\1", txt)
    txt = re.sub(r"^[#>*\-•]+\s*", "", txt, flags=re.MULTILINE)
    txt = re.sub(r"\*\*([^*]+)\*\*", r"\1", txt)
    txt = re.sub(r"\*([^*]+)\*", r"\1", txt)
    txt = re.sub(r"\n{3,}", "\n\n", txt).strip()

    words = [w for w in re.split(r"\s+", txt) if w]
    sentences = [s.strip() for s in re.split(r"(?<=[.!?…])\s+|\n+", txt) if s.strip()]
    est_sec = round(len(words) / 2.6, 1)  # ~155 WPM Vietnamese standard
    return {
        "text": txt,
        "word_count": len(words),
        "char_count": len(txt),
        "sentences": sentences,
        "estimated_sec": est_sec,
    }


def extract_text_from_document(file_bytes: bytes, filename: str) -> Dict[str, Any]:
    """Extract clean script text from .docx, .pdf, .txt, or .md without heavy dependencies."""
    ext = os.path.splitext(filename or "script.txt")[1].lower()
    raw = ""
    if ext == ".docx":
        with zipfile.ZipFile(io.BytesIO(file_bytes)) as zf:
            xml_bytes = zf.read("word/document.xml")
            root = ET.fromstring(xml_bytes)
            paras = []
            for p in root.iter():
                if p.tag.endswith("}p"):
                    texts = [t.text for t in p.iter() if t.tag.endswith("}t") and t.text]
                    line = "".join(texts).strip()
                    if line:
                        paras.append(line)
            raw = "\n".join(paras)
    elif ext == ".pdf":
        try:
            from pypdf import PdfReader

            reader = PdfReader(io.BytesIO(file_bytes))
            raw = "\n".join((page.extract_text() or "").strip() for page in reader.pages)
        except Exception as exc:
            raise RuntimeError(f"Không đọc được PDF (cần gói pypdf hoặc PDF dạng chữ): {exc}") from exc
    else:
        raw = file_bytes.decode("utf-8", errors="ignore")

    return clean_markdown_and_estimate(raw)


def _split_pause_and_emotion_tokens(text: str) -> List[Dict[str, Any]]:
    """Split script by [nghỉ Xs] / [pause Xs] tags while capturing inline emotion hints."""
    tag_rx = re.compile(r"\[(nghỉ|pause)\s+([0-9]+(?:\.[0-9]+)?)\s*s?\]", flags=re.IGNORECASE)
    parts: List[Dict[str, Any]] = []
    pos = 0
    for m in tag_rx.finditer(text):
        before = text[pos : m.start()].strip()
        if before:
            parts.append({"kind": "speech", "text": before})
        sec = max(0.15, min(6.0, float(m.group(2))))
        parts.append({"kind": "pause", "sec": sec})
        pos = m.end()
    tail = text[pos:].strip()
    if tail:
        parts.append({"kind": "speech", "text": tail})
    return parts


def _parse_emotion_modifiers(text: str, base_rate: str = "+0%") -> Tuple[str, str, str]:
    """Translate inline emotion tags ([cười], [thở dài], [hắng giọng]) into prosody shifts for Edge-TTS."""
    pitch = "+0Hz"
    rate = base_rate
    clean = text
    if re.search(r"\[(cười|laugh)\]|<laugh>", clean, flags=re.IGNORECASE):
        pitch = "+6Hz"
        rate = "+8%" if base_rate == "+0%" else base_rate
        clean = re.sub(r"\[(cười|laugh)\]|<laugh>", "", clean, flags=re.IGNORECASE)
    if re.search(r"\[(thở dài|sigh)\]|<sigh>", clean, flags=re.IGNORECASE):
        pitch = "-6Hz"
        rate = "-10%" if base_rate == "+0%" else base_rate
        clean = re.sub(r"\[(thở dài|sigh)\]|<sigh>", "", clean, flags=re.IGNORECASE)
    if re.search(r"\[(hắng giọng|lấy hơi|breath)\]|<breath>", clean, flags=re.IGNORECASE):
        clean = re.sub(r"\[(hắng giọng|lấy hơi|breath)\]|<breath>", "", clean, flags=re.IGNORECASE)
    return re.sub(r"\s+", " ", clean).strip(), rate, pitch


async def _edge_tts_to_file(text: str, voice: str, rate: str, pitch: str, out_mp3: str) -> List[Dict[str, Any]]:
    comm = edge_tts.Communicate(text=text, voice=voice, rate=rate, pitch=pitch)
    audio_buf = bytearray()
    words: List[Dict[str, Any]] = []
    async for chunk in comm.stream():
        ctype = chunk.get("type")
        if ctype == "audio":
            audio_buf.extend(chunk["data"])
        elif ctype == "WordBoundary":
            s_ms = chunk["offset"] / 10000.0
            d_ms = chunk["duration"] / 10000.0
            words.append({"text": chunk["text"], "start_ms": round(s_ms, 1), "end_ms": round(s_ms + d_ms, 1)})
    Path(out_mp3).write_bytes(bytes(audio_buf))
    return words


def _make_silence_wav(duration_sec: float, out_wav: str) -> None:
    subprocess.run(
        [
            FFMPEG_BIN,
            "-y",
            "-f",
            "lavfi",
            "-i",
            f"anullsrc=r=24000:cl=mono:d={duration_sec:.3f}",
            "-c:a",
            "pcm_s16le",
            out_wav,
        ],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        timeout=30,
        check=True,
    )


def _concat_audio_files_to_m4a(paths: List[str], out_m4a: str) -> None:
    if len(paths) == 1:
        subprocess.run(
            [FFMPEG_BIN, "-y", "-i", paths[0], "-ar", "44100", "-ac", "2", "-c:a", "aac", "-b:a", "192k", out_m4a],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            timeout=60,
            check=True,
        )
        return
    cmd = [FFMPEG_BIN, "-y"]
    filters = []
    labels = []
    for i, p in enumerate(paths):
        cmd += ["-i", p]
        filters.append(f"[{i}:a]aresample=44100,aformat=channel_layouts=stereo[a{i}]")
        labels.append(f"[a{i}]")
    filters.append(f"{''.join(labels)}concat=n={len(paths)}:v=0:a=1[outa]")
    cmd += ["-filter_complex", ";".join(filters), "-map", "[outa]", "-c:a", "aac", "-b:a", "192k", out_m4a]
    subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=120, check=True)


async def synthesize_pro_voice(
    *,
    text: str,
    voice: str = "vi-VN-NamMinhNeural",
    rate: str = "+0%",
    use_dict: bool = True,
    out_dir: Path,
) -> Dict[str, Any]:
    """Synthesize Vietnamese/Multilingual speech with Pause Tags, Emotion Prosody & Pronunciation Dict."""
    tokens = _split_pause_and_emotion_tokens(text)
    if not tokens:
        raise RuntimeError("Nội dung kịch bản trống.")

    dict_entries = load_pronunciation_dict() if use_dict else []
    tmp_files: List[str] = []
    all_words: List[Dict[str, Any]] = []
    cursor_ms = 0.0
    uid = uuid.uuid4().hex[:10]

    try:
        for idx, tok in enumerate(tokens):
            if tok["kind"] == "pause":
                sil_path = str(out_dir / f"_sil_{uid}_{idx}.wav")
                await asyncio.to_thread(_make_silence_wav, tok["sec"], sil_path)
                tmp_files.append(sil_path)
                cursor_ms += tok["sec"] * 1000.0
            else:
                spoken, seg_rate, seg_pitch = _parse_emotion_modifiers(tok["text"], rate)
                if not spoken:
                    continue
                if use_dict:
                    spoken = apply_pronunciation_dict(spoken, dict_entries)
                seg_mp3 = str(out_dir / f"_seg_{uid}_{idx}.mp3")
                seg_words = await _edge_tts_to_file(spoken, voice, seg_rate, seg_pitch, seg_mp3)
                meta = await asyncio.to_thread(probe_media, seg_mp3)
                dur_ms = float(meta.get("duration") or 0.0) * 1000.0
                if not seg_words:
                    raw_ws = [w for w in re.split(r"\s+", spoken) if w]
                    step = dur_ms / max(1, len(raw_ws))
                    for wi, rw in enumerate(raw_ws):
                        all_words.append({
                            "text": rw,
                            "start_ms": round(cursor_ms + wi * step, 1),
                            "end_ms": round(cursor_ms + (wi + 1) * step, 1),
                        })
                else:
                    for w in seg_words:
                        all_words.append({
                            "text": w["text"],
                            "start_ms": round(cursor_ms + w["start_ms"], 1),
                            "end_ms": round(cursor_ms + w["end_ms"], 1),
                        })
                tmp_files.append(seg_mp3)
                cursor_ms += dur_ms

        if not tmp_files:
            raise RuntimeError("Không có đoạn văn bản hợp lệ để tạo giọng nói.")

        out_id = f"voicepro_{uid}.m4a"
        out_path = str(out_dir / out_id)
        await asyncio.to_thread(_concat_audio_files_to_m4a, tmp_files, out_path)
        meta = await asyncio.to_thread(probe_media, out_path)
        return {
            "ok": True,
            "media_id": out_id,
            "url": f"/api/media/file/{out_id}",
            "duration_sec": round(float(meta.get("duration") or cursor_ms / 1000.0), 2),
            "words": all_words,
        }
    finally:
        for p in tmp_files:
            try:
                if os.path.exists(p):
                    os.remove(p)
            except OSError:
                pass


async def synthesize_conversation(
    *,
    turns: List[Dict[str, Any]],
    gap_sec: float = 0.35,
    use_dict: bool = True,
    out_dir: Path,
) -> Dict[str, Any]:
    """Multi-Speaker Dialogue / Podcast synthesizer with speaker-labeled subtitle cues."""
    dict_entries = load_pronunciation_dict() if use_dict else []
    tmp_files: List[str] = []
    cues: List[Dict[str, Any]] = []
    cursor_ms = 0.0
    uid = uuid.uuid4().hex[:10]

    try:
        for idx, turn in enumerate(turns or []):
            raw_txt = str(turn.get("text") or "").strip()
            if not raw_txt:
                continue
            speaker = str(turn.get("speaker") or f"MC {idx + 1}").strip()
            voice = str(turn.get("voice") or "vi-VN-NamMinhNeural")
            rate = str(turn.get("rate") or "+0%")
            spoken, seg_rate, seg_pitch = _parse_emotion_modifiers(raw_txt, rate)
            if use_dict:
                spoken = apply_pronunciation_dict(spoken, dict_entries)

            seg_mp3 = str(out_dir / f"_conv_{uid}_{idx}.mp3")
            seg_words = await _edge_tts_to_file(spoken, voice, seg_rate, seg_pitch, seg_mp3)
            meta = await asyncio.to_thread(probe_media, seg_mp3)
            dur_ms = max(300.0, float(meta.get("duration") or 1.0) * 1000.0)

            shifted_words = [
                {
                    "text": w["text"],
                    "start_ms": round(cursor_ms + w["start_ms"], 1),
                    "end_ms": round(cursor_ms + w["end_ms"], 1),
                }
                for w in seg_words
            ]
            cues.append({
                "id": f"conv-{idx + 1}-{uid}",
                "start_ms": round(cursor_ms, 1),
                "end_ms": round(cursor_ms + dur_ms, 1),
                "text": f"{speaker}: {raw_txt}",
                "words": shifted_words,
            })
            tmp_files.append(seg_mp3)
            cursor_ms += dur_ms

            if gap_sec > 0.05 and idx < len(turns) - 1:
                sil = str(out_dir / f"_conv_sil_{uid}_{idx}.wav")
                await asyncio.to_thread(_make_silence_wav, gap_sec, sil)
                tmp_files.append(sil)
                cursor_ms += gap_sec * 1000.0

        if not tmp_files:
            raise RuntimeError("Danh sách hội thoại trống.")

        out_id = f"podcast_{uid}.m4a"
        out_path = str(out_dir / out_id)
        await asyncio.to_thread(_concat_audio_files_to_m4a, tmp_files, out_path)
        meta = await asyncio.to_thread(probe_media, out_path)
        return {
            "ok": True,
            "media_id": out_id,
            "url": f"/api/media/file/{out_id}",
            "duration_sec": round(float(meta.get("duration") or cursor_ms / 1000.0), 2),
            "cues": cues,
        }
    finally:
        for p in tmp_files:
            try:
                if os.path.exists(p):
                    os.remove(p)
            except OSError:
                pass


async def dub_srt_cues(
    *,
    cues: List[Dict[str, Any]],
    voice: str = "vi-VN-NamMinhNeural",
    use_secondary: bool = False,
    use_dict: bool = True,
    out_dir: Path,
) -> Dict[str, Any]:
    """AI Video Dubbing: synthesize every SRT cue and time-stretch via FFmpeg `atempo` to match exact timestamps."""
    dict_entries = load_pronunciation_dict() if use_dict else []
    tmp_files: List[str] = []
    placed: List[Tuple[str, int, float]] = []  # (path, delay_ms, atempo)
    uid = uuid.uuid4().hex[:10]

    try:
        for idx, cue in enumerate(cues or []):
            raw_txt = str((cue.get("text_secondary") if use_secondary else cue.get("text")) or cue.get("text") or "").strip()
            if not raw_txt:
                continue
            start_ms = max(0, int(round(float(cue.get("start_ms", 0)))))
            end_ms = max(start_ms + 300, int(round(float(cue.get("end_ms", start_ms + 1500)))))
            slot_sec = max(0.35, (end_ms - start_ms) / 1000.0)

            spoken = apply_pronunciation_dict(raw_txt, dict_entries) if use_dict else raw_txt
            seg_mp3 = str(out_dir / f"_dub_{uid}_{idx}.mp3")
            await _edge_tts_to_file(spoken, voice, "+0%", "+0Hz", seg_mp3)
            meta = await asyncio.to_thread(probe_media, seg_mp3)
            actual_sec = max(0.25, float(meta.get("duration") or slot_sec))

            # Time-stretch only when speech overflows the cue window (up to 1.55x natural speed)
            tempo = 1.0
            if actual_sec > slot_sec * 1.04:
                tempo = min(1.55, max(1.0, actual_sec / slot_sec))

            tmp_files.append(seg_mp3)
            placed.append((seg_mp3, start_ms, tempo))

        if not placed:
            raise RuntimeError("Không có câu phụ đề hợp lệ để lồng tiếng.")

        out_id = f"dubbed_{uid}.m4a"
        out_path = str(out_dir / out_id)

        def _mix_dub() -> None:
            cmd = [FFMPEG_BIN, "-y"]
            filters = []
            labels = []
            for i, (fp, delay_ms, tempo) in enumerate(placed):
                cmd += ["-i", fp]
                tempo_part = f"atempo={tempo:.3f}," if abs(tempo - 1.0) > 0.02 else ""
                filters.append(
                    f"[{i}:a]aresample=44100,aformat=channel_layouts=stereo,{tempo_part}adelay={delay_ms}|{delay_ms}[d{i}]"
                )
                labels.append(f"[d{i}]")
            if len(labels) == 1:
                filters.append(f"{labels[0]}acopy[outa]")
            else:
                filters.append(f"{''.join(labels)}amix=inputs={len(labels)}:duration=longest:normalize=0[outa]")
            cmd += ["-filter_complex", ";".join(filters), "-map", "[outa]", "-c:a", "aac", "-b:a", "192k", out_path]
            subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=180, check=True)

        await asyncio.to_thread(_mix_dub)
        meta = await asyncio.to_thread(probe_media, out_path)
        return {
            "ok": True,
            "media_id": out_id,
            "url": f"/api/media/file/{out_id}",
            "dubbed_cues": len(placed),
            "duration_sec": round(float(meta.get("duration") or 0.0), 2),
        }
    finally:
        for p in tmp_files:
            try:
                if os.path.exists(p):
                    os.remove(p)
            except OSError:
                pass


def list_offline_tts_models() -> List[Dict[str, Any]]:
    """Report status of online/offline neural TTS engines (Edge-TTS, VieNeu-TTS ONNX, Kokoro ONNX)."""
    vieneu_installed = False
    kokoro_installed = False
    try:
        import importlib.util

        vieneu_installed = importlib.util.find_spec("vieneu") is not None
        kokoro_installed = importlib.util.find_spec("kokoro_onnx") is not None
    except Exception:
        pass
    return [
        {
            "id": "edge-tts",
            "name": "Edge-TTS Neural (Tích hợp sẵn)",
            "status": "ready",
            "voices": 7,
            "offline": False,
            "note": "Chạy ngay, hỗ trợ thẻ [nghỉ Xs], từ điển phát âm, SRT Dubbing & Hội thoại.",
        },
        {
            "id": "vieneu-onnx",
            "name": "VieNeu-TTS v3 ONNX (25 giọng Việt 48kHz)",
            "status": "ready" if vieneu_installed else "available",
            "voices": 25,
            "offline": True,
            "note": "Chạy 100% Offline không cần PyTorch/GPU (Apache-2.0 • pip install vieneu).",
        },
        {
            "id": "kokoro-onnx",
            "name": "Kokoro ONNX (40+ giọng Anh/Trung/Nhật/Pháp)",
            "status": "ready" if kokoro_installed else "available",
            "voices": 40,
            "offline": True,
            "note": "Đa ngôn ngữ bản xứ chạy Offline trên CPU (Apache-2.0 • pip install kokoro-onnx).",
        },
    ]


def list_cloned_voices() -> List[Dict[str, Any]]:
    idx = _clones_index_file()
    if not idx.exists():
        return []
    try:
        return json.loads(idx.read_text(encoding="utf-8"))
    except Exception:
        return []


def save_cloned_voice_entry(entry: Dict[str, Any]) -> List[Dict[str, Any]]:
    items = [c for c in list_cloned_voices() if c.get("id") != entry.get("id")]
    items.insert(0, entry)
    _clones_index_file().write_text(json.dumps(items, ensure_ascii=False, indent=2), encoding="utf-8")
    return items


def delete_cloned_voice_entry(clone_id: str) -> List[Dict[str, Any]]:
    items = list_cloned_voices()
    kept = []
    for c in items:
        if c.get("id") == clone_id:
            fp = _clones_dir() / os.path.basename(str(c.get("file", "")))
            if fp.exists():
                try:
                    fp.unlink()
                except OSError:
                    pass
        else:
            kept.append(c)
    _clones_index_file().write_text(json.dumps(kept, ensure_ascii=False, indent=2), encoding="utf-8")
    return kept
