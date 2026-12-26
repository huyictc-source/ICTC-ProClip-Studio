# ProClip Studio (Nâng cấp AI_MC_VFX_Studio) — Design Specification

## 1. Mục tiêu & Tầm nhìn
Chuyển đổi `AI_MC_VFX_Studio` thành một **phần mềm dựng phim phi tuyến tính (NLE) chuyên nghiệp chuẩn CapCut / Filmora / CapCap** chạy trên nền Web Studio Pro + Backend **FFmpeg Native Engine**, tích hợp sẵn **Thư viện tạo Intro động**, **Timeline đa track kéo-thả**, **Chỉnh màu & Chuyển cảnh**, **AI Whisper Auto-Subtitle + Edge-TTS** và **Xuất MP4 1080p/4K tăng tốc phần cứng (`h264_amf` / `libx264`)**.

### Goals
- **Timeline đa track chuẩn NLE (5 Track cố định trực quan):**
  1. `T1 • Intro / Video chính` (chứa các mẫu Intro từ thư viện + nhiều clip video/ảnh nối tiếp, hỗ trợ **Cắt `Split`**, **Co giãn `Trim`**, **Chuyển cảnh Fade/Zoom/Wipe**, **Sắp xếp kéo-thả**, **Cắt nhanh LosslessCut**).
  2. `T2 • Overlay / MC / Logo` (chứa MC mới người dùng nạp — `.mp4`/`.webm` phông xanh hoặc ảnh/logo, kéo-thả vị trí & thu phóng trực tiếp trên Preview, tách phông xanh WebGL).
  3. `T3 • Chữ động & Nhãn (Text / HUD)` (tiêu đề, lower-third, callout có hiệu ứng vào/ra).
  4. `T4 • Phụ đề tự động (Subtitles)` (tách từ tiếng gốc bằng **Faster-Whisper offline**, sinh từ **Edge-TTS**, hoặc nạp/xuất `.SRT`, tự chạy karaoke theo tiếng).
  5. `T5 • Âm thanh & Nhạc nền (Audio / Voice / BGM)` (giọng đọc Edge-TTS, nhạc nền, chỉnh âm lượng từng clip).
- **Thư viện tạo Intro chuyên nghiệp (8 mẫu dựng sẵn kiểu HyperFrames):**
  - *Bản tin Thời sự 4K*, *Công nghệ AI Cyber*, *Gala Vàng Sang Trọng*, *Khởi đầu Tối giản (Minimal Logo)*, *Kinetic Typography Năng động*, *Sự kiện / Hội nghị*, *Review Công nghệ / App*, *Cinematic Glitch*.
  - Tùy chỉnh trực tiếp: **Tiêu đề chính**, **Phụ đề/Slogan**, **Tải Logo PNG**, **Màu chủ đạo**, **Thời lượng (3s–8s)** → xem trước tức thì → bấm **"Chèn vào Timeline"**.
- **Chỉnh màu (Color Grading) & Bộ lọc trực tiếp:** Độ sáng, Tương phản, Bão hòa, Nhiệt độ màu + 5 preset màu (*Điện ảnh Teal & Orange*, *Thời sự Sắc nét*, *Ấm áp Gala*, *Cyber Neon*, *Đen trắng*).
- **Xuất Video chuẩn FFmpeg Native (Backend):**
  - **Cắt ghép nhanh không render lại (LosslessCut mode)** cho clip đơn lẻ.
  - **Render MP4 1080p / 60fps bằng FFmpeg** (tự chọn `h264_amf` trên AMD Radeon 860M hoặc `libx264`, kèm phụ đề `.ass` burn-in chính xác, nhạc nền, chỉnh màu, chuyển cảnh) + vẫn giữ tùy chọn **Xuất nhanh trên trình duyệt (MediaRecorder)** cho Intro/Canvas động.

### Non-Goals / Anti-Goals
- Không cài lại các nhân vật MC 3D nặng có sẵn (giữ đúng yêu cầu người dùng sẽ tự nạp MC mới khi cần).
- Không để trình duyệt bị tụt xuống 5 FPS khi xem trước clip 4K: tự động tạo **proxy preview nhẹ** hoặc tách render nặng sang FFmpeg khi xuất.

## 2. Kiến trúc hệ thống

### Approaches Considered
1. **Web Studio Pro + FFmpeg Native Engine (Đã chọn):** React + Tailwind + Canvas/WebGL + GSAP cho UI đa track & Thư viện Intro động; Python FastAPI + FFmpeg + Faster-Whisper + Edge-TTS lo tác vụ nặng (tách tiếng, cắt nhanh Lossless, xuất MP4 chuẩn phần cứng).
2. **Desktop App PySide6 + libmpv (CapCap-style):** Mạnh về giải mã 4K native nhưng hạn chế lớn trong việc xây dựng Thư viện Intro động 2D/3D/GSAP đẹp và linh hoạt.

### Bố cục giao diện chuẩn CapCut / Filmora (3 vùng chính)
```
┌──────────────────────────────────────────────────────────────────────────────┐
│ HEADER: ProClip Studio | 16:9 / 9:16 | Undo/Redo | ⚡ Xuất MP4 FFmpeg / WebM │
├─────────────────────┬──────────────────────────────────┬─────────────────────┤
│ PANEL TRÁI (Library)│  SÂN KHẤU PREVIEW (Interactive)  │ PANEL PHẢI (Inspect)│
│ [Media] [Intro]     │  • Kéo-thả, resize trực tiếp     │ • Thuộc tính clip   │
│ [Text]  [Phụ đề AI] │  • Play/Pause, Zoom, Fullscreen  │ • Chỉnh màu (Color) │
│ [Audio] [Hiệu ứng]  │  • Đồng hồ 00:00:00 / 00:01:20   │ • Tách phông xanh   │
├─────────────────────┴──────────────────────────────────┴─────────────────────┤
│ MULTI-TRACK TIMELINE (Zoom +/- | Split [S] | Delete | Snap | Lossless Cut)   │
│ T1 [Intro 4s][===== Clip Quay Màn Hình 1 =====][== Clip 2 ==]                │
│ T2           [  MC / Overlay  ]                                              │
│ T3 [Tiêu đề]        [Lower Third]                                            │
│ T4 [Sub 1][Sub 2][Sub 3][Sub 4]...                                           │
│ T5 [Nhạc nền / Giọng đọc Edge-TTS]                                           │
└──────────────────────────────────────────────────────────────────────────────┘
```

### Cấu trúc mã nguồn mới (trong `D:\AI_MC_VFX_Studio`)
- **Backend (`backend/main.py` + `backend/ffmpeg_engine.py`):**
  - `POST /api/media/upload`: Lưu media gốc vào `backend/workspace_media/` (trả về `media_id`, `url`, `duration`, `width`, `height`, `has_audio` qua `ffprobe`).
  - `POST /api/export/lossless-cut`: Cắt 1 đoạn video siêu tốc bằng `ffmpeg -ss ... -to ... -c copy` (LosslessCut).
  - `POST /api/export/render-mp4`: Render dự án timeline (hoặc file WebM/canvas từ frontend + audio/clip gốc) sang **MP4 H.264 (`h264_amf` / `libx264`)** chất lượng cao, có burn-in phụ đề `.srt`/`.ass`.
  - Giữ nguyên `/api/tts` (Edge-TTS) và `/api/transcribe` (Faster-Whisper offline).
- **Frontend (`frontend/src/`):**
  - `data/introTemplates.js`: 8 mẫu Intro chuyên nghiệp (mỗi mẫu có hàm render Canvas/GSAP theo `progress 0..1`, hỗ trợ Logo PNG, Tiêu đề, Slogan, Màu sắc).
  - `store/useEditorStore.js`: Quản lý state dự án NLE (tracks, clips, playhead, selection, zoom, undo/redo history, aspect ratio, color grading).
  - `engine/timelineCompositor.js`: Compositor 60fps hợp nhất theo thời gian thực `t` của Playhead: Intro Template + Video Clips (với Filter Chỉnh màu & Chuyển cảnh) + Overlay/Chroma-Key + Text/HUD + Subtitles Karaoke.
  - `components/IntroLibraryPanel.jsx`: Thư viện chọn & tùy biến 8 mẫu Intro → chèn thẳng vào Timeline.
  - `components/MediaLibraryPanel.jsx`: Kho Media (Video, Ảnh, Nhạc nền, MC mới) + nút tách phụ đề Whisper & tạo giọng Edge-TTS.
  - `components/InspectorPanel.jsx`: Bảng thuộc tính bên phải (Biến đổi vị trí/cỡ/độ mờ, Chỉnh màu, Chuyển cảnh, Chroma-Key, Tốc độ, Âm lượng).
  - `components/MultiTrackTimeline.jsx`: Thanh Timeline đa track chuyên nghiệp (Playhead kéo mượt, thước thời gian, kéo-thả di chuyển clip, kéo 2 đầu clip để Trim, nút **Split (Cắt)**, **Duplicate**, **Delete**, **Lossless Cut**, Zoom Timeline).
  - `components/ExportModal.jsx`: Hộp thoại xuất video (**Xuất MP4 chuẩn FFmpeg**, **Cắt nhanh LosslessCut**, **Xuất WebM 60fps**, **Xuất phụ đề `.SRT`**).

## 3. Lộ trình triển khai gọn gàng
1. **Giai đoạn 1 (Backend FFmpeg Engine):** Thêm `ffmpeg_engine.py` (`ffprobe`, upload media, LosslessCut, xuất MP4 H.264).
2. **Giai đoạn 2 (Intro Library + NLE Store + Compositor):** Tạo 8 mẫu Intro động (`introTemplates.js`), `timelineCompositor.js` hỗ trợ chỉnh màu, chuyển cảnh, chroma-key, phụ đề karaoke.
3. **Giai đoạn 3 (Giao diện 3 vùng + Multi-Track Timeline):** Xây dựng `MultiTrackTimeline`, `IntroLibraryPanel`, `MediaLibraryPanel`, `InspectorPanel`, `ExportModal` và lắp ráp vào `App.jsx`.
4. **Giai đoạn 4 (Kiểm thử & Khởi chạy):** Kiểm tra `py_compile`, `vite build`, kiểm thử trực tiếp API FFmpeg & giao diện sống tại `http://localhost:5173`.
