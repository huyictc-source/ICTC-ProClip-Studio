# KẾ HOẠCH TỔNG THỂ NÂNG CẤP ICTC FILM (v2.7.0 → v3.0.0)
## KẾT HỢP TINH HOA UX/ĐỒ HỌA TỪ `CatCut v1.0.4` + PHÒNG THU GIỌNG NÓI TỪ `CIT Voice Studio`

> **Nguyên tắc pháp lý & kỹ thuật (Clean-Room 100%):**  
> - `CatCut-Setup-1.0.4.exe` (`datnvpnp/CatCut v1.0.4`, 129.53 MB) là phần mềm **Freeware mã nguồn đóng** — tuyệt đối **không dịch ngược hay lấy tài nguyên** từ file `.exe`; toàn bộ tính năng dưới đây được nghiên cứu từ tài liệu công khai và **thiết kế, lập trình mới 100%** cho **ICTC Film**.  
> - `Cuongyd196/cit-voice-studio` là mã nguồn mở **Apache-2.0** (lõi VieNeu-TTS ONNX torch-free) — tích hợp hợp pháp kèm ghi nhận bản quyền nguồn mở.

---

## 1. So sánh Nhanh: ICTC Film v2.6.0 ĐÃ HƠN vs. CẦN BỔ SUNG từ CatCut & CIT Voice Studio

| Hạng mục | ICTC Film v2.6.0 (Hiện có) | CatCut v1.0.4 | CIT Voice Studio | Hướng nâng cấp ICTC Film v2.7 → v3.0 |
| :--- | :---: | :---: | :---: | :--- |
| Tách nền AI + WebGL Chroma-Key | ✅ Đã có | ⏳ Coming Soon | ❌ | Giữ & bổ sung **Làm mịn da (Skin Smoothing)** |
| Dựng video bằng văn bản (Descript) & Song ngữ | ✅ Đã có | ❌ | ❌ | Giữ làm lợi thế độc tôn |
| Quay màn hình + Callout + Auto-Zoom | ✅ Đã có | ❌ | ❌ | Giữ & thêm **Thu âm Mic trực tiếp lên Timeline** |
| **Kéo chỉnh kích thước 4 khung (Resizable Layout) & Multi-Timeline Tabs** | ❌ | ✅ | ❌ | **Bổ sung ở Giai đoạn 1 (`v2.7.0`)** |
| **Phím tắt dựng nhanh (`Ctrl+Kéo` nhân bản, `[`/`]` chọn trái/phải, Hover Scrub, Reverse Clip)** | ⚠️ Cơ bản | ✅ | ❌ | **Bổ sung ở Giai đoạn 1 (`v2.7.0`)** |
| **Pro Color Grading: RGB Curves + 3-Way Color Wheels + HSL 8 dải + Eyedropper** | ⚠️ LUT + 8 slider | ✅ | ❌ | **Bổ sung ở Giai đoạn 2 (`v2.8.0`)** |
| **Hoạt ảnh Vào / Ra / Combo (Hover xem trước) + Font Windows tự động + `.webm` Alpha** | ⚠️ 7 motion | ✅ | ❌ | **Bổ sung ở Giai đoạn 2 (`v2.8.0`)** |
| **Voice Studio Pro: Thẻ `[nghỉ 1s]` / Cảm xúc + Từ điển Phát âm + SRT Video Dubbing + Hội thoại nhiều MC** | ⚠️ Edge-TTS đơn | ⚠️ Cơ bản | ✅ Rất mạnh | **Bổ sung ở Giai đoạn 1 (`v2.7.0`)** |
| **Offline Neural TTS (VieNeu 25 giọng 48kHz + Kokoro) & Voice Cloning 3–15s** | ❌ | ✅ | ✅ | **Bổ sung ở Giai đoạn 3 (`v2.9.0`)** |
| **Lưu Project Template + Tự dọn Cache thông minh** | ⚠️ Lưu `.ictcproj` | ✅ | ❌ | **Bổ sung ở Giai đoạn 1 (`v2.7.0`)** |

---

## 2. Lộ trình Triển khai 3 Giai đoạn (Theo quy trình Superpowers)

### Giai đoạn 1 (`v2.7.0`) — Voice Studio Pro + Thao tác Dựng Siêu Tốc & Bố cục Kéo thả
**Tác động ngay lập tức, 0 MB tăng dung lượng bộ cài `.exe`:**
1. **Voice Studio Pro (từ `cit-voice-studio`):**
   - `backend/voice_studio_engine.py`: Từ điển phát âm (nạp sẵn 18+ từ hay đọc sai + Import/Export CSV), phân tích thẻ `[nghỉ 0.5s / 1s / 2s]` & cảm xúc, **AI SRT Video Dubbing** (tự co giãn tốc độ `FFmpeg atempo` khớp mốc thời gian từng câu), **Hội thoại nhiều nhân vật (Podcast / 2–4 MC)**, đọc văn bản từ `.docx/.pdf/.txt`, **Sửa từng câu (`SentenceEditor`)**.
   - **Thu âm Mic trực tiếp lên Track 5 (Direct Voiceover Recording)** ngay trong lúc phát Timeline.
2. **Giao diện Kéo chỉnh Bố cục & Timeline Pro (từ `CatCut v1.0.4`):**
   - **Drag-Resizable Split Panes:** Kéo thanh ngăn giữa Thư viện trái / Player giữa / Inspector phải / Timeline dưới; tự lưu `localStorage` + nút **Đặt lại bố cục**.
   - **Timeline Pro Controls:** `Ctrl + Kéo` nhân bản clip tức thì; nút/phím **`[` / `]`** chọn toàn bộ clip bên trái / bên phải Playhead; **Trục xem trước theo trỏ chuột (Hover Scrub Axis)**; **Phát ngược clip (`Reverse` qua FFmpeg `-vf reverse -af areverse`)**; **Multi-Timeline Tabs** (`Chính`, `Intro`, `Shorts 9:16`).
   - **Smart Cache Cleanup & Project Templates:** Tự động dọn file rác trong `workspace_media` quá X ngày + Lưu/Mở **Project Template** tái sử dụng.

### Giai đoạn 2 (`v2.8.0`) — Pro Color Grading, Skin Smoothing, In/Out/Combo Animations & Live Windows Fonts
1. **Pro Color Grading Suite (trong `InspectorPanel.jsx` → tab Màu sắc):**
   - **RGB / R / G / B Curves:** Đồ thị đường cong kéo điểm trực tiếp bằng chuột (áp dụng LUT 256 điểm theo thời gian thực trên Canvas).
   - **3-Way Color Wheels (Shadows / Midtones / Highlights):** 3 bánh xe màu trực quan chỉnh tông tối – trung – sáng.
   - **HSL 8 dải màu + Eyedropper:** Hút màu trực tiếp trên khung Preview để chỉnh riêng Hue/Saturation/Lightness của đúng dải màu đó (ví dụ: chỉnh màu da hoặc màu trời).
2. **Video Retouch & Hiệu ứng (trong tab Video & Thư viện Hiệu ứng):**
   - **Real-Time Skin Smoothing (Làm mịn da tự nhiên):** Thanh trượt làm mịn da cho clip MC/nhân vật.
   - **In / Out / Combo Animations (30+ hiệu ứng):** Chia 3 tab *Vào (In) · Ra (Out) · Kết hợp (Combo)* với **Hover-to-Preview** (di chuột vào thẻ là thấy minh họa chuyển động ngay).
   - **Transparent `.webm` Overlays:** Chèn thẳng video hiệu ứng nền trong suốt `.webm` (pháo hoa, ánh sáng, chuyển cảnh alpha) lên Track 2 Overlay.
   - **Live Windows System Fonts (`GET /api/system/fonts`):** Quét toàn bộ font chữ đã cài trong Windows (`C:\Windows\Fonts` & `%LOCALAPPDATA%\Microsoft\Windows\Fonts`) để chọn cho Tiêu đề & Phụ đề không cần khởi động lại app.

### Giai đoạn 3 (`v2.9.0` → `v3.0.0`) — Offline Neural TTS (VieNeu ONNX) + Voice Cloning 3–15s + Script-to-Timeline Auto Builder
1. **Offline Neural TTS & Model Manager:**
   - Tích hợp `VieNeu-TTS` (ONNX Runtime torch-free, 25 giọng tiếng Việt 3 miền 48kHz có thẻ cảm xúc `[cười]`, `[hắng giọng]`, `[thở dài]`) + `Kokoro` (40+ giọng ngoại ngữ), tải model theo nhu cầu (On-Demand) hoặc nạp gói `.zip` offline.
2. **Local Voice Cloning (`ReferenceTrimmer`):**
   - Ghi âm Mic (kèm lọc ồn) hoặc nạp file audio → kéo 2 mép dạng sóng chọn 3–15 giây giọng rõ nhất → lưu thành giọng MC riêng.
3. **Script-to-Timeline Auto Builder:**
   - Nhập kịch bản + chọn bộ ảnh → tự chia cảnh theo từng câu đọc, gắn sẵn Zoom In/Out + Chuyển cảnh + Giọng đọc + Phụ đề Karaoke và đẩy thẳng lên Timeline để biên tập tiếp.

---

## 3. Đề xuất Triển khai Ngay
Mọi nâng cấp đều bám sát **ICTC Film (`D:\AI_MC_VFX_Studio`)**, giữ giao diện tối giản, tốc độ 60fps và 100% sạch bản quyền.  
Bạn duyệt bắt đầu triển khai **Giai đoạn 1 (`v2.7.0`: Voice Studio Pro + Resizable Layout + Timeline Pro Shortcuts + Reverse + Direct Mic Recording)** trước nhé?
