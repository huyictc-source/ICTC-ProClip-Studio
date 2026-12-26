# ICTC ProClip Studio (`v1.0.0`)

**Phần mềm dựng phim phi tuyến tính (NLE) đa track chuyên nghiệp cho Windows PC** phát triển bởi **ICTC Technology** — kết hợp sức mạnh của **FFmpeg Native Engine**, **Thư viện 8 Mẫu Intro động**, **Faster-Whisper tách phụ đề offline**, **Edge-TTS lồng tiếng tiếng Việt**, hệ thống **Bản quyền Key & Dùng thử 7 ngày** và **Tự động cập nhật qua GitHub Releases**.

---

## Tính năng nổi bật
- **Giao diện dựng phim 3 vùng chuẩn CapCut / Filmora:** Kho Media & Intro bên trái • Sân khấu Preview tương tác kéo-thả ở giữa (`16:9` / `9:16`) • Bảng Inspector chỉnh màu & thuộc tính bên phải • **Multi-Track Timeline 5 Track** phía dưới (`T1 Video & Intro`, `T2 MC/Overlay`, `T3 Chữ & HUD`, `T4 Phụ đề AI`, `T5 Âm thanh`).
- **Thư viện tạo Intro chuyên nghiệp (8 mẫu dựng sẵn):** *Công nghệ AI Cyber*, *Bản tin Thời sự 4K*, *Gala Vàng Sang Trọng*, *Minimal Logo Reveal*, *Kinetic Typography*, *Hội nghị / Cơ quan*, *Review App & Demo*, *Cinematic Glitch* — tùy biến trực tiếp Tiêu đề, Slogan, Logo PNG, Màu sắc, Thời lượng và chèn ngay vào Timeline.
- **Biên tập NLE đầy đủ:** Cắt đôi (`Split`), kéo 2 đầu (`Trim`), nhân bản, kéo-thả bố cục trực tiếp trên màn hình Preview, **Chỉnh màu (Color Grading + 6 Preset)**, **Chuyển cảnh (`Fade / Zoom / Slide`)**, **Tách phông xanh WebGL (Chroma-Key)**, `Undo / Redo`.
- **AI Tự động hóa (Offline & Miễn phí):**
  - **Faster-Whisper Offline:** Tự tách tiếng gốc từ clip quay màn hình/video → tạo phụ đề tiếng Việt chuẩn từng từ (Karaoke Highlight / Broadcast Glass / TikTok Bold) + Nạp/Xuất `.SRT`.
  - **Edge-TTS tiếng Việt:** Lồng tiếng Nam Minh / Hoài My tự đồng bộ phụ đề vào Timeline.
- **FFmpeg Native Export:**
  - **⚡ LosslessCut (`ffmpeg -c copy`):** Cắt xuất đoạn video siêu tốc không render lại, giữ 100% chất lượng gốc.
  - **Xuất MP4 H.264 60fps:** Tự động dùng tăng tốc phần cứng (`h264_amf` / `libx264`), không watermark.
- **Quản lý Phiên bản, Tự động Cập nhật & Bản quyền ICTC:**
  - Hiển thị phiên bản `v1.0.0`, tự kiểm tra bản mới qua **GitHub Releases** (`huyictc-source/ICTC-ProClip-Studio`) và hỗ trợ cập nhật 1 chạm.
  - **Dùng thử 7 ngày đầy đủ tính năng** + Kích hoạt **Key bản quyền HMAC-SHA256** (`ICTC-PRO-LIFE-XXXX-XXXX-XXXX`).

---

## Khởi chạy ứng dụng PC (1 chạm)
1. Yêu cầu: Windows 10/11, Python 3.11+, Node.js 18+, `ffmpeg` trong PATH.
2. Nháy đúp **`Launch_ICTC_ProClip_Studio.bat`** để mở cửa sổ ứng dụng PC độc lập (`ICTC ProClip Studio`).
3. *(Chế độ lập trình / dev)*: Nháy đúp **`start_studio.bat`** để chạy song song Vite (`5173`) và FastAPI (`8001`).

## Tạo Key Bản Quyền (Dành cho Quản trị viên ICTC)
```bash
# Tạo Key PRO vĩnh viễn dùng cho mọi máy
python tools/generate_ictc_key.py

# Tạo Key khóa theo Machine ID cụ thể của khách hàng
python tools/generate_ictc_key.py --machine ICTC-XXXX-XXXX --expiry LIFE
```
