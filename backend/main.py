"""AI Digital Presenter & VFX Studio — FastAPI TTS + Word-Timing Backend."""

from __future__ import annotations

import asyncio
import base64
import io
import logging
import os
import re
import subprocess
import tempfile
import uuid
import sys
from pathlib import Path
from typing import Any, Dict, List

import edge_tts
import httpx
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from ffmpeg_engine import (
    FFMPEG_BIN,
    burn_subtitles_to_video,
    cleanup_old_cache,
    create_preview_proxy,
    denoise_audio_track,
    detect_audio_beats,
    detect_speech_segments,
    extract_waveform_peaks,
    list_windows_system_fonts,
    lossless_cut,
    probe_media,
    reverse_video_clip,
    separate_audio_stem,
    transcode_to_mp4,
    trim_and_clean_voice_sample,
)
from license_engine import activate_license, deactivate_license, get_license_status
from render_engine import render_timeline_fast
from updater_engine import apply_git_update, check_for_updates, read_version_info
from voice_studio_engine import (
    DEFAULT_PRONUNCIATION_DICT,
    VOICE_CATALOG,
    _clones_dir,
    delete_cloned_voice_entry,
    dub_srt_cues,
    extract_text_from_document,
    list_cloned_voices,
    list_offline_tts_models,
    load_pronunciation_dict,
    save_cloned_voice_entry,
    save_pronunciation_dict,
    synthesize_conversation,
    synthesize_pro_voice,
)
from whisper_engine import SUPPORTED_MODELS, build_ass_subtitles, transcribe_media_file

logger = logging.getLogger("ictc_film")

app = FastAPI(title="ICTC Film API")

if getattr(sys, "frozen", False):
    ROOT_DIR = Path(sys.executable).resolve().parent
    WORKSPACE_MEDIA_DIR = Path(os.environ.get("LOCALAPPDATA", str(Path.home()))) / "ICTC_Film" / "workspace_media"
else:
    ROOT_DIR = Path(__file__).resolve().parent.parent
    WORKSPACE_MEDIA_DIR = Path(__file__).resolve().parent / "workspace_media"

WORKSPACE_MEDIA_DIR.mkdir(parents=True, exist_ok=True)
FRONTEND_DIST_DIR = ROOT_DIR / "frontend" / "dist"

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

SUPPORTED_VOICES = [
    {"id": "vi-VN-NamMinhNeural", "name": "Nam Minh (Nam - Miền Bắc/Chuẩn)", "gender": "Male"},
    {"id": "vi-VN-HoaiMyNeural", "name": "Hoài My (Nữ - Miền Nam/Dịu dàng)", "gender": "Female"},
]


class TTSRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2500)
    voice: str = Field(default="vi-VN-NamMinhNeural")
    rate: str = Field(default="+0%")
    scene_id: str = Field(default="")


class CloudLipSyncRequest(BaseModel):
    provider: str = Field(default="fal")  # "fal" | "did"
    api_key: str = Field(..., min_length=6)
    image_base64: str = Field(..., min_length=32)
    audio_base64: str = Field(..., min_length=32)
    image_mime: str = Field(default="image/jpeg")
    audio_mime: str = Field(default="audio/mpeg")


def _estimate_word_timings(text: str, total_ms: float) -> List[Dict[str, Any]]:
    words = [w for w in re.split(r"\s+", text.strip()) if w]
    if not words:
        return []
    weights = [max(2, len(w)) for w in words]
    total_weight = sum(weights)
    cursor = 0.0
    timings: List[Dict[str, Any]] = []
    for word, w in zip(words, weights):
        dur = (w / total_weight) * total_ms
        timings.append({
            "text": word,
            "start_ms": round(cursor, 1),
            "end_ms": round(cursor + dur, 1),
        })
        cursor += dur
    return timings


async def _run_edge_tts(text: str, voice: str, rate: str) -> tuple[bytes, List[Dict[str, Any]]]:
    kwargs: Dict[str, Any] = {"boundary": "WordBoundary"}
    if rate and rate != "+0%":
        kwargs["rate"] = rate

    communicate = edge_tts.Communicate(text=text, voice=voice, **kwargs)
    audio_buf = io.BytesIO()
    words: List[Dict[str, Any]] = []

    async for chunk in communicate.stream():
        ctype = chunk.get("type")
        if ctype == "audio":
            audio_buf.write(chunk["data"])
        elif ctype in ("WordBoundary", "SentenceBoundary"):
            offset_ms = float(chunk.get("offset", 0)) / 10000.0
            dur_ms = float(chunk.get("duration", 0)) / 10000.0
            wtext = str(chunk.get("text", "")).strip()
            if wtext:
                words.append({
                    "text": wtext,
                    "start_ms": round(offset_ms, 1),
                    "end_ms": round(offset_ms + dur_ms, 1),
                })

    return audio_buf.getvalue(), words


async def _run_google_fallback(text: str) -> bytes:
    sentences = [s.strip() for s in re.split(r"(?<=[.!?;,])\s+", text) if s.strip()]
    chunks: List[str] = []
    buf = ""
    for sent in sentences:
        if len(buf) + len(sent) + 1 > 180:
            if buf:
                chunks.append(buf)
            buf = sent[:180]
        else:
            buf = f"{buf} {sent}".strip()
    if buf:
        chunks.append(buf)

    out = io.BytesIO()
    async with httpx.AsyncClient(timeout=8.0) as client:
        for ch in chunks or [text[:180]]:
            r = await client.get(
                "https://translate.google.com/translate_tts",
                params={"ie": "UTF-8", "q": ch, "tl": "vi", "client": "tw-ob"},
                headers={"User-Agent": "Mozilla/5.0"},
            )
            if r.status_code == 200 and r.content:
                out.write(r.content)
    return out.getvalue()


class LicenseActivateRequest(BaseModel):
    key: str = Field(..., min_length=8)


class LosslessCutRequest(BaseModel):
    media_id: str = Field(..., min_length=4)
    start_sec: float = Field(default=0.0, ge=0.0)
    end_sec: float = Field(..., gt=0.0)


@app.get("/api/health")
async def health():
    ver = read_version_info()
    return {
        "ok": True,
        "service": ver.get("app_name", "ICTC ProClip Studio"),
        "version": ver.get("version", "1.0.0"),
        "voices": SUPPORTED_VOICES,
        "license": get_license_status(),
    }


@app.get("/api/app/info")
async def app_info():
    return {"ok": True, "app": read_version_info(), "license": get_license_status()}


@app.get("/api/app/update-check")
async def app_update_check():
    return await check_for_updates()


@app.post("/api/app/update-pull")
async def app_update_pull():
    res = await asyncio.to_thread(apply_git_update)
    if not res.get("ok"):
        raise HTTPException(status_code=400, detail=res.get("detail", "Cập nhật thất bại."))
    return res


@app.get("/api/license/status")
async def license_status():
    return {"ok": True, "license": get_license_status()}


@app.post("/api/license/activate")
async def license_activate(req: LicenseActivateRequest):
    res = activate_license(req.key)
    if not res.get("ok"):
        raise HTTPException(status_code=400, detail=res.get("detail", "Key bản quyền không hợp lệ."))
    return res


@app.post("/api/license/deactivate")
async def license_deactivate():
    return deactivate_license()


@app.post("/api/media/upload")
async def upload_media(file: UploadFile = File(...)):
    """Store uploaded media locally for LosslessCut & FFmpeg MP4 export, returning ffprobe metadata."""
    ext = os.path.splitext(file.filename or "clip.mp4")[1] or ".mp4"
    media_id = f"{uuid.uuid4().hex[:12]}{ext}"
    dest = WORKSPACE_MEDIA_DIR / media_id
    with open(dest, "wb") as f:
        while True:
            chunk = await file.read(1024 * 1024)
            if not chunk:
                break
            f.write(chunk)
    meta = await asyncio.to_thread(probe_media, str(dest))
    return {
        "ok": True,
        "media_id": media_id,
        "filename": file.filename or media_id,
        "url": f"/api/media/file/{media_id}",
        **meta,
    }


@app.get("/api/media/file/{media_id}")
async def serve_media_file(media_id: str):
    safe = os.path.basename(media_id)
    target = WORKSPACE_MEDIA_DIR / safe
    if not target.exists():
        raise HTTPException(status_code=404, detail="Không tìm thấy file media.")
    return FileResponse(str(target))


@app.get("/api/media/waveform/{media_id}")
async def get_media_waveform(media_id: str, bars: int = 96):
    """Return normalized audio waveform peaks for rendering inside Timeline clips."""
    safe = os.path.basename(media_id)
    src = WORKSPACE_MEDIA_DIR / safe
    if not src.exists():
        raise HTTPException(status_code=404, detail="Không tìm thấy file media.")
    peaks = await asyncio.to_thread(extract_waveform_peaks, str(src), max(24, min(200, bars)))
    return {"ok": True, "media_id": safe, "peaks": peaks}


@app.post("/api/audio/detect-silence/{media_id}")
async def detect_silence_endpoint(media_id: str, noise_db: float = -32.0, min_silence: float = 0.55):
    """Auto-Silence Cut (Cliprithm / Filmora Smart Cut): detect dead-air pauses and return speech segments."""
    safe = os.path.basename(media_id)
    src = WORKSPACE_MEDIA_DIR / safe
    if not src.exists():
        raise HTTPException(status_code=404, detail="Không tìm thấy file media trên server.")
    try:
        return await asyncio.to_thread(detect_speech_segments, str(src), noise_db, min_silence)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/media/proxy/{media_id}")
async def create_proxy_endpoint(media_id: str):
    """Generate a smooth 720p preview proxy for heavy 4K footage so timeline preview stays 60fps."""
    safe = os.path.basename(media_id)
    src = WORKSPACE_MEDIA_DIR / safe
    if not src.exists():
        raise HTTPException(status_code=404, detail="Không tìm thấy file media gốc.")
    proxy_id = f"proxy_{os.path.splitext(safe)[0]}.mp4"
    proxy_path = WORKSPACE_MEDIA_DIR / proxy_id
    try:
        if not proxy_path.exists():
            await asyncio.to_thread(create_preview_proxy, str(src), str(proxy_path))
        meta = await asyncio.to_thread(probe_media, str(proxy_path))
        return {"ok": True, "proxy_id": proxy_id, "url": f"/api/media/file/{proxy_id}", **meta}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/audio/denoise/{media_id}")
async def audio_denoise_endpoint(media_id: str):
    """Run FFmpeg FFT Denoise + Loudness Normalization on an uploaded media clip."""
    safe = os.path.basename(media_id)
    src = WORKSPACE_MEDIA_DIR / safe
    if not src.exists():
        raise HTTPException(status_code=404, detail="Không tìm thấy file media trên server.")
    out_id = f"clean_{uuid.uuid4().hex[:10]}.m4a"
    out_path = WORKSPACE_MEDIA_DIR / out_id
    try:
        await asyncio.to_thread(denoise_audio_track, str(src), str(out_path))
        meta = await asyncio.to_thread(probe_media, str(out_path))
        return {"ok": True, "media_id": out_id, "url": f"/api/media/file/{out_id}", **meta}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/export/lossless-cut")
async def export_lossless_cut(req: LosslessCutRequest):
    """LosslessCut-style instant video cut via FFmpeg -c copy (zero quality loss)."""
    lic = get_license_status()
    if not lic.get("can_export_hd"):
        raise HTTPException(status_code=403, detail="Bản dùng thử đã hết hạn. Vui lòng nhập Key bản quyền ICTC để xuất video.")

    safe = os.path.basename(req.media_id)
    src = WORKSPACE_MEDIA_DIR / safe
    if not src.exists():
        raise HTTPException(status_code=404, detail="Không tìm thấy file nguồn trên server.")

    ext = src.suffix or ".mp4"
    out_path = WORKSPACE_MEDIA_DIR / f"cut_{uuid.uuid4().hex[:8]}{ext}"
    try:
        await asyncio.to_thread(lossless_cut, str(src), req.start_sec, req.end_sec, str(out_path))
        data = out_path.read_bytes()
        return Response(
            content=data,
            media_type="video/mp4",
            headers={"Content-Disposition": f'attachment; filename="ICTC_LosslessCut_{safe}"'},
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    finally:
        try:
            if out_path.exists():
                out_path.unlink()
        except OSError:
            pass


@app.post("/api/export/mp4")
async def export_mp4_ffmpeg(
    file: UploadFile = File(...),
    fps: int = Form(default=60),
    srt_content: str = Form(default=""),
):
    """Convert recorded WebM/canvas stream to broadcast MP4 H.264 (h264_amf / libx264) with optional SRT burn-in."""
    lic = get_license_status()
    if not lic.get("can_export_hd"):
        raise HTTPException(status_code=403, detail="Bản dùng thử đã hết hạn. Vui lòng kích hoạt Key bản quyền ICTC.")

    ext = os.path.splitext(file.filename or "capture.webm")[1] or ".webm"
    in_path = WORKSPACE_MEDIA_DIR / f"in_{uuid.uuid4().hex[:10]}{ext}"
    out_path = WORKSPACE_MEDIA_DIR / f"out_{uuid.uuid4().hex[:10]}.mp4"
    srt_path = WORKSPACE_MEDIA_DIR / f"sub_{uuid.uuid4().hex[:10]}.srt" if srt_content.strip() else None

    with open(in_path, "wb") as f:
        while True:
            chunk = await file.read(1024 * 1024)
            if not chunk:
                break
            f.write(chunk)

    if srt_path:
        srt_path.write_text(srt_content, encoding="utf-8")

    try:
        info = await asyncio.to_thread(
            transcode_to_mp4,
            str(in_path),
            str(out_path),
            fps,
            str(srt_path) if srt_path else None,
            True,
        )
        data = out_path.read_bytes()
        return Response(
            content=data,
            media_type="video/mp4",
            headers={
                "Content-Disposition": 'attachment; filename="ICTC_ProClip_Studio_HD.mp4"',
                "X-FFmpeg-Encoder": info.get("encoder", "libx264"),
            },
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    finally:
        for p in (in_path, out_path, srt_path):
            try:
                if p and p.exists():
                    p.unlink()
            except OSError:
                pass


@app.post("/api/tts")
async def synthesize_tts(req: TTSRequest):
    cleaned = req.text.strip()
    if not cleaned:
        raise HTTPException(status_code=422, detail="Nội dung lời dẫn không được để trống.")

    voice = req.voice if req.voice in {v["id"] for v in SUPPORTED_VOICES} else "vi-VN-NamMinhNeural"
    rate = req.rate if re.match(r"^[+-]\d{1,2}%$", req.rate or "") else "+0%"

    audio_bytes = b""
    words: List[Dict[str, Any]] = []
    provider = f"edge-tts:{voice}"

    # 1. Try requested Microsoft Edge-TTS voice with WordBoundary timestamps
    try:
        audio_bytes, words = await asyncio.wait_for(_run_edge_tts(cleaned, voice, rate), timeout=8.0)
    except Exception as exc:
        logger.warning("Primary Edge-TTS '%s' failed (%s), trying secondary voice.", voice, exc)
        alt_voice = "vi-VN-HoaiMyNeural" if voice == "vi-VN-NamMinhNeural" else "vi-VN-NamMinhNeural"
        try:
            audio_bytes, words = await asyncio.wait_for(_run_edge_tts(cleaned, alt_voice, "+0%"), timeout=6.0)
            provider = f"edge-tts:{alt_voice}"
        except Exception as exc2:
            logger.warning("Secondary Edge-TTS failed (%s), falling back to Google TTS.", exc2)

    # 2. Fallback to Google Vietnamese TTS if Edge-TTS is temporarily rate-limited
    if not audio_bytes:
        try:
            audio_bytes = await _run_google_fallback(cleaned)
            provider = "google-tts:vi"
        except Exception as exc:
            raise HTTPException(status_code=503, detail=f"Không thể tạo giọng nói: {exc}") from exc

    if not audio_bytes:
        raise HTTPException(status_code=503, detail="Dịch vụ TTS không trả về dữ liệu âm thanh.")

    # Estimate duration (~48kbps MP3 = ~6000 bytes/sec) if WordBoundary wasn't returned
    est_duration_ms = round(max(1200.0, (len(audio_bytes) / 6000.0) * 1000.0), 1)
    if words:
        duration_ms = max(est_duration_ms, words[-1]["end_ms"] + 250.0)
    else:
        duration_ms = est_duration_ms
        words = _estimate_word_timings(cleaned, duration_ms)

    return {
        "ok": True,
        "scene_id": req.scene_id,
        "provider": provider,
        "mime_type": "audio/mpeg",
        "audio_base64": base64.b64encode(audio_bytes).decode("utf-8"),
        "duration_ms": round(duration_ms, 1),
        "words": words,
    }


@app.post("/api/lipsync")
async def generate_cloud_lipsync(req: CloudLipSyncRequest):
    """Generate real talking-head video via Cloud AI Lip-Sync API (fal.ai SadTalker or D-ID)."""
    provider = (req.provider or "fal").lower().strip()
    api_key = req.api_key.strip()
    img_data_uri = f"data:{req.image_mime};base64,{req.image_base64}"
    aud_data_uri = f"data:{req.audio_mime};base64,{req.audio_base64}"

    if provider == "fal":
        headers = {"Authorization": f"Key {api_key}", "Content-Type": "application/json"}
        payload = {
            "source_image_url": img_data_uri,
            "driven_audio_url": aud_data_uri,
            "still_mode": False,
            "preprocess": "full",
            "expression_scale": 1.15,
            "face_enhancer": "gfpgan",
        }
        async with httpx.AsyncClient(timeout=180.0) as client:
            submit = await client.post(
                "https://queue.fal.run/fal-ai/sadtalker",
                headers=headers,
                json=payload,
            )
            if submit.status_code >= 400:
                raise HTTPException(
                    status_code=submit.status_code,
                    detail=f"Lỗi fal.ai ({submit.status_code}): {submit.text[:300]}",
                )
            sub_json = submit.json()
            status_url = sub_json.get("status_url")
            response_url = sub_json.get("response_url")
            if not status_url or not response_url:
                vid = (sub_json.get("video") or {}).get("url")
                if vid:
                    return {"ok": True, "provider": "fal", "video_url": vid}
                raise HTTPException(status_code=502, detail="fal.ai không trả về URL tác vụ.")

            for _ in range(90):
                await asyncio.sleep(2.0)
                st = await client.get(status_url, headers=headers)
                if st.status_code >= 400:
                    continue
                st_json = st.json()
                state = st_json.get("status")
                if state == "COMPLETED":
                    res = await client.get(response_url, headers=headers)
                    res_json = res.json()
                    video_url = (res_json.get("video") or {}).get("url")
                    if not video_url:
                        raise HTTPException(status_code=502, detail="fal.ai hoàn tất nhưng không có video URL.")
                    return {"ok": True, "provider": "fal", "video_url": video_url}
                if state in ("FAILED", "CANCELLED"):
                    raise HTTPException(status_code=502, detail=f"fal.ai render thất bại: {st_json}")

            raise HTTPException(status_code=504, detail="Hết thời gian chờ render Cloud AI Lip-Sync (fal.ai).")

    if provider == "did":
        auth_val = api_key if api_key.lower().startswith("basic ") else f"Basic {api_key}"
        headers = {"Authorization": auth_val, "Content-Type": "application/json"}
        async with httpx.AsyncClient(timeout=120.0) as client:
            # 1. Upload image & audio to D-ID temporary storage
            img_bytes = base64.b64decode(req.image_base64)
            aud_bytes = base64.b64decode(req.audio_base64)
            up_img = await client.post(
                "https://api.d-id.com/images",
                headers={"Authorization": auth_val},
                files={"image": ("presenter.jpg", img_bytes, req.image_mime)},
            )
            if up_img.status_code >= 400:
                raise HTTPException(status_code=up_img.status_code, detail=f"Lỗi upload ảnh D-ID: {up_img.text[:250]}")
            up_aud = await client.post(
                "https://api.d-id.com/audios",
                headers={"Authorization": auth_val},
                files={"audio": ("speech.mp3", aud_bytes, req.audio_mime)},
            )
            if up_aud.status_code >= 400:
                raise HTTPException(status_code=up_aud.status_code, detail=f"Lỗi upload audio D-ID: {up_aud.text[:250]}")

            talk_res = await client.post(
                "https://api.d-id.com/talks",
                headers=headers,
                json={
                    "source_url": up_img.json().get("url"),
                    "script": {"type": "audio", "audio_url": up_aud.json().get("url")},
                    "config": {"fluent": True, "pad_audio": 0.0},
                },
            )
            if talk_res.status_code >= 400:
                raise HTTPException(status_code=talk_res.status_code, detail=f"Lỗi tạo talk D-ID: {talk_res.text[:250]}")
            talk_id = talk_res.json().get("id")

            for _ in range(75):
                await asyncio.sleep(2.0)
                poll = await client.get(f"https://api.d-id.com/talks/{talk_id}", headers={"Authorization": auth_val})
                pjson = poll.json()
                if pjson.get("status") == "done" and pjson.get("result_url"):
                    return {"ok": True, "provider": "did", "video_url": pjson["result_url"]}
                if pjson.get("status") == "error":
                    raise HTTPException(status_code=502, detail=f"D-ID lỗi render: {pjson}")

            raise HTTPException(status_code=504, detail="Hết thời gian chờ D-ID render video.")

    raise HTTPException(status_code=400, detail=f"Nhà cung cấp Cloud Lip-Sync không được hỗ trợ: {provider}")


@app.get("/api/proxy-video")
async def proxy_video(url: str):
    """CORS-safe proxy so WebGL Chroma-Key canvas can process Cloud AI MP4 streams cleanly."""
    if not url.startswith("https://"):
        raise HTTPException(status_code=400, detail="Chỉ hỗ trợ URL HTTPS.")
    async with httpx.AsyncClient(timeout=60.0, follow_redirects=True) as client:
        r = await client.get(url)
        if r.status_code >= 400:
            raise HTTPException(status_code=r.status_code, detail="Không thể tải video từ Cloud AI.")
        return Response(
            content=r.content,
            media_type=r.headers.get("content-type", "video/mp4"),
            headers={"Access-Control-Allow-Origin": "*"},
        )


class BurnSubtitlesRequest(BaseModel):
    media_id: str = Field(..., min_length=3)
    cues: List[Dict[str, Any]] = Field(..., min_length=1)
    style: str = Field(default="karaoke")
    position: str = Field(default="bottom")
    font_scale: float = Field(default=1.0)
    offset_ms: int = Field(default=0)
    dual_language: bool = Field(default=False)


class TranslateSubtitlesRequest(BaseModel):
    cues: List[Dict[str, Any]] = Field(..., min_length=1)
    source_lang: str = Field(default="auto")
    target_lang: str = Field(default="en")


class FastTimelineRenderRequest(BaseModel):
    clips: List[Dict[str, Any]] = Field(..., min_length=1)
    aspect_ratio: str = Field(default="16:9")
    resolution: str = Field(default="1080p")  # "720p" | "1080p" | "4k"
    fps: int = Field(default=60)
    subtitle_cues: List[Dict[str, Any]] = Field(default_factory=list)
    sub_config: Dict[str, Any] = Field(default_factory=dict)


@app.post("/api/audio/separate/{media_id}")
async def separate_stem_endpoint(media_id: str, mode: str = "vocals"):
    """Offline Vocal / Instrumental (BGM) Stem Separation via FFmpeg Mid/Side + Spectral filtering."""
    safe = os.path.basename(media_id)
    src = WORKSPACE_MEDIA_DIR / safe
    if not src.exists():
        raise HTTPException(status_code=404, detail="Không tìm thấy file media trên server.")
    stem_mode = "instrumental" if mode == "instrumental" else "vocals"
    out_id = f"{stem_mode}_{uuid.uuid4().hex[:8]}.m4a"
    out_path = WORKSPACE_MEDIA_DIR / out_id
    try:
        await asyncio.to_thread(separate_audio_stem, str(src), str(out_path), stem_mode)
        meta = await asyncio.to_thread(probe_media, str(out_path))
        return {"ok": True, "mode": stem_mode, "media_id": out_id, "url": f"/api/media/file/{out_id}", **meta}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/audio/detect-beats/{media_id}")
async def detect_beats_endpoint(media_id: str, sensitivity: float = 1.45):
    """Auto Beat-Sync: detect musical beat timestamps for snapping cuts & transitions."""
    safe = os.path.basename(media_id)
    src = WORKSPACE_MEDIA_DIR / safe
    if not src.exists():
        raise HTTPException(status_code=404, detail="Không tìm thấy file media trên server.")
    try:
        return await asyncio.to_thread(detect_audio_beats, str(src), sensitivity)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/subtitles/translate")
async def translate_subtitles_endpoint(req: TranslateSubtitlesRequest):
    """Translate subtitle cues into a secondary language for Dual-Language subtitles (no paid API key)."""
    texts = [str(c.get("text") or "").strip() for c in req.cues]
    translated: List[str] = []

    async with httpx.AsyncClient(timeout=20.0) as client:
        # Batch lines separated by newline marker to keep HTTP calls minimal and fast
        batch_size = 12
        for i in range(0, len(texts), batch_size):
            batch = texts[i : i + batch_size]
            joined = "\n".join(batch)
            if not joined.strip():
                translated.extend([""] * len(batch))
                continue
            try:
                r = await client.get(
                    "https://translate.googleapis.com/translate_a/single",
                    params={
                        "client": "gtx",
                        "sl": req.source_lang or "auto",
                        "tl": req.target_lang or "en",
                        "dt": "t",
                        "q": joined,
                    },
                )
                r.raise_for_status()
                payload = r.json()
                full_t = "".join(seg[0] for seg in (payload[0] or []) if seg and seg[0])
                lines = [ln.strip() for ln in full_t.split("\n")]
                for idx in range(len(batch)):
                    translated.append(lines[idx] if idx < len(lines) else batch[idx])
            except Exception:
                translated.extend(batch)

    updated_cues = []
    for cue, sec_txt in zip(req.cues, translated):
        updated_cues.append({**cue, "text_secondary": sec_txt})

    return {"ok": True, "target_lang": req.target_lang, "cues": updated_cues}


@app.post("/api/export/render-timeline")
async def export_fast_timeline(req: FastTimelineRenderRequest):
    """Offline Fast FFmpeg Multi-Track Render (720p / 1080p / 4K) — 3-10x faster than realtime!"""
    uid = uuid.uuid4().hex[:10]
    out_path = WORKSPACE_MEDIA_DIR / f"fastrender_{uid}.mp4"
    try:
        info = await asyncio.to_thread(
            render_timeline_fast,
            clips=req.clips,
            media_dir=WORKSPACE_MEDIA_DIR,
            output_path=str(out_path),
            aspect_ratio=req.aspect_ratio,
            resolution=req.resolution,
            fps=req.fps,
            subtitle_cues=req.subtitle_cues,
            sub_config=req.sub_config,
            prefer_hw=True,
        )
        data = out_path.read_bytes()
        return Response(
            content=data,
            media_type="video/mp4",
            headers={
                "Content-Disposition": f'attachment; filename="ICTC_FastRender_{req.resolution}_{uid}.mp4"',
                "X-FFmpeg-Encoder": info.get("encoder", "libx264"),
            },
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    finally:
        if out_path.exists():
            try:
                out_path.unlink()
            except OSError:
                pass


@app.get("/api/whisper/models")
async def list_whisper_models():
    """Return available SYSTRAN/faster-whisper model presets."""
    return {
        "ok": True,
        "engine": "SYSTRAN/faster-whisper",
        "models": [
            {"id": "tiny", "label": "Tiny (Siêu nhanh ~75MB)"},
            {"id": "base", "label": "Base (Chuẩn ~145MB)"},
            {"id": "small", "label": "Small (Chính xác ~480MB)"},
            {"id": "medium", "label": "Medium (Rất chính xác ~1.5GB)"},
            {"id": "turbo", "label": "Large-v3-Turbo (Studio 8x nhanh ~1.6GB)"},
        ],
        "supported": sorted(set(SUPPORTED_MODELS.keys())),
    }


@app.post("/api/transcribe")
async def transcribe_clip(
    file: UploadFile = File(...),
    language: str = Form(default="vi"),
    model_size: str = Form(default="base"),
    task: str = Form(default="transcribe"),
    use_batched: bool = Form(default=True),
    beam_size: int = Form(default=5),
    max_words_per_cue: int = Form(default=8),
    hotwords: str = Form(default=""),
    initial_prompt: str = Form(default=""),
    vad_min_silence_ms: int = Form(default=380),
    hallucination_silence_threshold: float = Form(default=1.5),
):
    """Upgraded SYSTRAN/faster-whisper STT: BatchedInferencePipeline + Silero VAD + word-level timestamps."""
    ext = os.path.splitext(file.filename or "clip.mp4")[1] or ".mp4"
    with tempfile.NamedTemporaryFile(delete=False, suffix=ext) as tmp:
        tmp_path = tmp.name
        while True:
            chunk = await file.read(1024 * 1024)
            if not chunk:
                break
            tmp.write(chunk)

    try:
        return await asyncio.to_thread(
            transcribe_media_file,
            tmp_path,
            language=language,
            model_size=model_size,
            task=task,
            use_batched=use_batched,
            beam_size=beam_size,
            max_words_per_cue=max_words_per_cue,
            hotwords=hotwords,
            initial_prompt=initial_prompt,
            vad_min_silence_ms=vad_min_silence_ms,
            hallucination_silence_threshold=hallucination_silence_threshold,
        )
    except ImportError as exc:
        raise HTTPException(
            status_code=503,
            detail="Chưa cài đặt faster-whisper trên Backend. Hãy chạy: pip install faster-whisper",
        ) from exc
    except Exception as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    finally:
        try:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)
        except OSError:
            pass


@app.post("/api/transcribe/media/{media_id}")
async def transcribe_server_media(
    media_id: str,
    language: str = Form(default="vi"),
    model_size: str = Form(default="base"),
    task: str = Form(default="transcribe"),
    use_batched: bool = Form(default=True),
    beam_size: int = Form(default=5),
    max_words_per_cue: int = Form(default=8),
    hotwords: str = Form(default=""),
    initial_prompt: str = Form(default=""),
    vad_min_silence_ms: int = Form(default=380),
    hallucination_silence_threshold: float = Form(default=1.5),
):
    """Zero-reupload SYSTRAN/faster-whisper STT directly on an uploaded workspace media clip."""
    safe = os.path.basename(media_id)
    src = WORKSPACE_MEDIA_DIR / safe
    if not src.exists():
        raise HTTPException(status_code=404, detail="Không tìm thấy clip trên server.")
    try:
        return await asyncio.to_thread(
            transcribe_media_file,
            str(src),
            language=language,
            model_size=model_size,
            task=task,
            use_batched=use_batched,
            beam_size=beam_size,
            max_words_per_cue=max_words_per_cue,
            hotwords=hotwords,
            initial_prompt=initial_prompt,
            vad_min_silence_ms=vad_min_silence_ms,
            hallucination_silence_threshold=hallucination_silence_threshold,
        )
    except Exception as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.post("/api/export/burn-subtitles")
async def export_burn_subtitles(req: BurnSubtitlesRequest):
    """Burn styled Karaoke/TikTok/Glass/Cinema .ASS subtitles directly into the original clip via FFmpeg."""
    safe = os.path.basename(req.media_id)
    src = WORKSPACE_MEDIA_DIR / safe
    if not src.exists():
        raise HTTPException(status_code=404, detail="Không tìm thấy clip gốc trên server.")

    meta = await asyncio.to_thread(probe_media, str(src))
    width = int(meta.get("width") or 1280)
    height = int(meta.get("height") or 720)

    ass_content = build_ass_subtitles(
        req.cues,
        width=width,
        height=height,
        style=req.style,
        position=req.position,
        font_scale=req.font_scale,
        offset_ms=req.offset_ms,
        dual_language=req.dual_language,
    )

    uid = uuid.uuid4().hex[:10]
    ass_path = WORKSPACE_MEDIA_DIR / f"sub_{uid}.ass"
    out_path = WORKSPACE_MEDIA_DIR / f"hardsub_{uid}.mp4"
    try:
        ass_path.write_text(ass_content, encoding="utf-8-sig")
        info = await asyncio.to_thread(burn_subtitles_to_video, str(src), str(ass_path), str(out_path), True)
        data = out_path.read_bytes()
        return Response(
            content=data,
            media_type="video/mp4",
            headers={
                "Content-Disposition": f'attachment; filename="ICTC_Hardsub_{uid}.mp4"',
                "X-FFmpeg-Encoder": info.get("encoder", "libx264"),
            },
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    finally:
        for p in (ass_path, out_path):
            try:
                if p.exists():
                    p.unlink()
            except OSError:
                pass


# ==================== VOICE STUDIO PRO (CIT VOICE STUDIO) + CATCUT PRO UTILITIES ====================

class ProVoiceRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=12000)
    voice: str = Field(default="vi-VN-NamMinhNeural")
    rate: str = Field(default="+0%")
    use_dict: bool = Field(default=True)


class ConversationRequest(BaseModel):
    turns: List[Dict[str, Any]] = Field(..., min_length=1)
    gap_sec: float = Field(default=0.35)
    use_dict: bool = Field(default=True)


class SrtDubbingRequest(BaseModel):
    cues: List[Dict[str, Any]] = Field(..., min_length=1)
    voice: str = Field(default="vi-VN-NamMinhNeural")
    use_secondary: bool = Field(default=False)
    use_dict: bool = Field(default=True)


class PronunciationDictPayload(BaseModel):
    entries: List[Dict[str, str]] = Field(default_factory=list)


@app.get("/api/voice/catalog")
async def get_voice_catalog():
    return {
        "ok": True,
        "voices": VOICE_CATALOG,
        "clones": list_cloned_voices(),
        "models": list_offline_tts_models(),
    }


@app.get("/api/voice/dictionary")
async def get_pronunciation_dict():
    return {"ok": True, "entries": load_pronunciation_dict()}


@app.post("/api/voice/dictionary")
async def update_pronunciation_dict(req: PronunciationDictPayload):
    return {"ok": True, "entries": save_pronunciation_dict(req.entries)}


@app.post("/api/voice/dictionary/reset")
async def reset_pronunciation_dict():
    return {"ok": True, "entries": save_pronunciation_dict(DEFAULT_PRONUNCIATION_DICT)}


@app.post("/api/voice/synthesize-pro")
async def voice_synthesize_pro(req: ProVoiceRequest):
    try:
        return await synthesize_pro_voice(
            text=req.text,
            voice=req.voice,
            rate=req.rate,
            use_dict=req.use_dict,
            out_dir=WORKSPACE_MEDIA_DIR,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/voice/conversation")
async def voice_conversation(req: ConversationRequest):
    try:
        return await synthesize_conversation(
            turns=req.turns,
            gap_sec=req.gap_sec,
            use_dict=req.use_dict,
            out_dir=WORKSPACE_MEDIA_DIR,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/voice/dub-srt")
async def voice_dub_srt(req: SrtDubbingRequest):
    try:
        return await dub_srt_cues(
            cues=req.cues,
            voice=req.voice,
            use_secondary=req.use_secondary,
            use_dict=req.use_dict,
            out_dir=WORKSPACE_MEDIA_DIR,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/voice/extract-text")
async def voice_extract_text(file: UploadFile = File(...)):
    raw = await file.read()
    try:
        res = await asyncio.to_thread(extract_text_from_document, raw, file.filename or "script.txt")
        return {"ok": True, "filename": file.filename, **res}
    except Exception as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.post("/api/voice/clones")
async def create_cloned_voice(
    file: UploadFile = File(...),
    name: str = Form(default="Giọng MC Riêng"),
    start_sec: float = Form(default=0.0),
    end_sec: float = Form(default=10.0),
    fallback_voice: str = Form(default="vi-VN-NamMinhNeural"),
):
    """Trim 3-15s voice sample, apply FFT noise cleanup, auto-transcribe, and register cloned voice profile."""
    ext = os.path.splitext(file.filename or "sample.webm")[1] or ".webm"
    uid = uuid.uuid4().hex[:8]
    raw_tmp = WORKSPACE_MEDIA_DIR / f"_rawclone_{uid}{ext}"
    clean_name = f"clone_{uid}.wav"
    clean_path = _clones_dir() / clean_name
    try:
        raw_tmp.write_bytes(await file.read())
        await asyncio.to_thread(trim_and_clean_voice_sample, str(raw_tmp), start_sec, end_sec, str(clean_path))
        meta = await asyncio.to_thread(probe_media, str(clean_path))
        transcript = ""
        try:
            tr = await asyncio.to_thread(transcribe_media_file, str(clean_path), language="vi", model_size="tiny", use_batched=False)
            transcript = " ".join(c.get("text", "") for c in tr.get("cues", [])).strip()
        except Exception:
            transcript = ""
        entry = {
            "id": f"clone-{uid}",
            "name": name.strip() or f"Giọng mẫu {uid}",
            "file": clean_name,
            "duration_sec": meta.get("duration", 0),
            "transcript": transcript,
            "fallback_voice": fallback_voice,
        }
        all_clones = save_cloned_voice_entry(entry)
        return {"ok": True, "clone": entry, "clones": all_clones}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    finally:
        if raw_tmp.exists():
            try:
                raw_tmp.unlink()
            except OSError:
                pass


@app.delete("/api/voice/clones/{clone_id}")
async def remove_cloned_voice(clone_id: str):
    return {"ok": True, "clones": delete_cloned_voice_entry(clone_id)}


@app.post("/api/media/reverse/{media_id}")
async def reverse_media_endpoint(media_id: str):
    """Reverse video + audio playback via FFmpeg."""
    safe = os.path.basename(media_id)
    src = WORKSPACE_MEDIA_DIR / safe
    if not src.exists():
        raise HTTPException(status_code=404, detail="Không tìm thấy file media trên server.")
    out_id = f"rev_{uuid.uuid4().hex[:8]}.mp4"
    out_path = WORKSPACE_MEDIA_DIR / out_id
    try:
        await asyncio.to_thread(reverse_video_clip, str(src), str(out_path))
        meta = await asyncio.to_thread(probe_media, str(out_path))
        return {"ok": True, "media_id": out_id, "url": f"/api/media/file/{out_id}", **meta}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/system/fonts")
async def get_system_fonts():
    return {"ok": True, "fonts": await asyncio.to_thread(list_windows_system_fonts)}


@app.post("/api/system/cache-cleanup")
async def run_cache_cleanup(max_age_days: int = 1):
    return await asyncio.to_thread(cleanup_old_cache, WORKSPACE_MEDIA_DIR, max_age_days)


# Serve compiled React frontend when running as PC Desktop App (single-port mode on http://127.0.0.1:8001)
if FRONTEND_DIST_DIR.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST_DIR), html=True), name="frontend_dist")


if __name__ == "__main__":
    import sys
    import uvicorn

    if getattr(sys, "frozen", False):
        log_dir = Path(os.environ.get("LOCALAPPDATA", str(Path.home()))) / "ICTC_Film"
        log_dir.mkdir(parents=True, exist_ok=True)
        log_file = open(log_dir / "server.log", "a", encoding="utf-8", buffering=1)
        if sys.stdout is None:
            sys.stdout = log_file
        if sys.stderr is None:
            sys.stderr = log_file
        uvicorn.run(app, host="127.0.0.1", port=8001, log_level="warning", log_config=None)
    else:
        uvicorn.run(app, host="127.0.0.1", port=8001, log_level="warning")
