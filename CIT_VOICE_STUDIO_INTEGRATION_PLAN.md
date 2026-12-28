# KẾ HOẠCH NGHIÊN CỨU & TÍCH HỢP `CIT Voice Studio` VÀO `ICTC Film` (v2.7.0 → v3.0.0)

> **Nguồn nghiên cứu:** `https://github.com/Cuongyd196/cit-voice-studio` (Mã nguồn mở **Apache-2.0**, lõi **VieNeu-TTS v3.3.0** chạy **ONNX Runtime không cần PyTorch/CUDA**, tích hợp FastAPI + React/Vite — tương thích 100% kiến trúc với **ICTC Film**).

---

## 1. Bảng Đối chiếu Tính năng: `cit-voice-studio` → `ICTC Film`

| # | Nhóm tính năng của `cit-voice-studio` | Giá trị khi ghép vào **ICTC Film** | Mức độ ưu tiên |
| :-: | :--- | :--- | :---: |
| 1 | **Thẻ Cảm xúc & Ngắt nhịp (`EmotionBar` + `pause_tags.py`)**: `[cười]`, `[hắng giọng]`, `[thở dài]`, `[nghỉ 0.5s / 1s / 2s]` | Làm giọng lồng tiếng tự nhiên có nhịp thở; thẻ `[nghỉ Xs]` hoạt động ngay trên **cả Edge-TTS lẫn VieNeu-TTS** bằng cách chèn khoảng lặng PCM chính xác. | **P0 (Làm ngay)** |
| 2 | **Từ điển Phát âm Chuẩn (`PronunciationDictionary` + `pronunciation.py`)**: nạp sẵn 18+ từ hay đọc sai + nhập/xuất CSV | Sửa triệt để lỗi đọc sai thuật ngữ/viết tắt tiếng Việt & tiếng Anh (`ICTC`, `AI`, `CapCut`, `UBND`, `NĐ 30`, `5G`...) trước khi đưa vào TTS. | **P0 (Làm ngay)** |
| 3 | **Lồng tiếng Video theo `.SRT` (`SrtDubbing` + `dubbing.py` + `time_stretch.py`)**: tự co giãn tốc độ khớp mốc thời gian | **Tính năng sát thủ cho NLE:** Dùng phụ đề Faster-Whisper (hoặc bản dịch Song ngữ) → lồng tiếng lại toàn bộ video sang giọng Việt/Anh mới tự khớp từng giây trên Track 5! | **P0 (Làm ngay)** |
| 4 | **Hội thoại Nhiều nhân vật (`ConversationTab`)**: phân vai nhiều giọng nói trong 1 kịch bản | Tạo video Podcast, phỏng vấn, đối thoại 2–4 MC tự động kèm phụ đề gắn tên từng nhân vật trên Timeline. | **P0 (Làm ngay)** |
| 5 | **Sửa từng câu (`SentenceEditor`) + Nạp `.DOCX` / `.PDF` / `.TXT` + Ước lượng thời lượng** | Kịch bản dài không phải render lại từ đầu khi sai 1 câu; nạp thẳng văn bản báo cáo/kịch bản Word/PDF vào làm video trong 1 chạm. | **P1 (Giai đoạn 2)** |
| 6 | **Lõi TTS Offline ONNX (`VieNeu-TTS v3 Nano/Turbo` 25 giọng Bắc-Trung-Nam 48kHz + `Kokoro` / `Supertonic` 40+ giọng ngoại ngữ)** | Tạo giọng đọc **100% Offline không cần Internet**, hỗ trợ tải model theo nhu cầu (`ModelManager`) để không làm phình bộ cài `.exe` ban đầu. | **P1 (Giai đoạn 2)** |
| 7 | **Nhân bản Giọng nói Tức thì (`VoiceCloningTab` + `ReferenceTrimmer`)**: mẫu 3–15s + kéo mép dạng sóng | Cho phép người dùng tự thu hoặc cắt 5–10 giây giọng thật của mình/MC → nhân bản giọng riêng đọc toàn bộ video (chạy ONNX không cần PyTorch). | **P2 (Giai đoạn 3)** |
| 8 | **Kịch bản → Chuỗi Cảnh Ảnh Tự động (`VideoTab` + `layouts.ts` + `effects.ts`) + Tạo Hàng loạt (`BatchTab`)** | Biến 1 bài viết/kịch bản + bộ ảnh thành chuỗi clip có sẵn Zoom In/Out + Chuyển cảnh + Giọng đọc + Phụ đề đẩy thẳng lên **5-Track Timeline của ICTC Film**. | **P2 (Giai đoạn 3)** |

---

## 2. Kiến trúc Tích hợp (Không làm rối giao diện ICTC Film)

Giữ nguyên bố cục 4 vùng chuẩn Filmora/CapCut của **ICTC Film**, mở rộng có tổ chức trong **Tab `Âm thanh` (Voice Studio Pro)** với 4 tab con gọn gàng:
1. **`Đọc & Cảm xúc`**: Kịch bản + Thanh chèn thẻ `[nghỉ 1s]`, `[cười]`, `[thở dài]` + Chọn Engine (`Edge-TTS` / `VieNeu Offline` / `Kokoro`) + Sửa từng câu + Nạp `.docx/.pdf/.txt`.
2. **`Hội thoại & SRT Dub`**: Chế độ đối thoại nhiều nhân vật (`MC 1` / `MC 2`) + Chế độ **Lồng tiếng Video theo `.SRT`** tự co giãn khớp thời lượng (`atempo`).
3. **`Nhân bản & Từ điển`**: Cắt mẫu giọng 3–15s (`ReferenceTrimmer` trên dạng sóng) + Quản lý **Từ điển phát âm** (có nút nạp sẵn 18 từ chuẩn + Import/Export CSV).
4. **`Kho SFX & BGM`**: Giữ nguyên bộ 12 hiệu ứng âm thanh miễn phí hiện có.

---

## 3. Lộ trình Phát triển 3 Giai đoạn

### Giai đoạn 1 — Voice Studio Pro Core (Quick Wins, 0 MB phình bộ cài `.exe`) → `v2.7.0`
**Mục tiêu:** Đưa ngay các tính năng thực chiến nhất của `cit-voice-studio` vào hoạt động mượt mà với `Edge-TTS` + `FFmpeg` sẵn có:
- **Backend (`backend/voice_studio_engine.py` mới + `backend/main.py`):**
  - `apply_pronunciation_dict()`: Áp dụng từ điển phát âm (kèm 18+ mục mặc định + CRUD lưu cục bộ + Import/Export CSV).
  - `synthesize_with_pause_tags()`: Phân tích thẻ `[nghỉ Xs]` / `[pause Xs]`, tách câu thông minh, tổng hợp từng đoạn và nối bằng khoảng lặng FFmpeg chuẩn xác (kèm word-timings đồng bộ cho Track 4 Phụ đề!).
  - `POST /api/voice/conversation`: Tổng hợp kịch bản hội thoại nhiều nhân vật (mỗi dòng 1 giọng + khoảng nghỉ chuyển lượt) → xuất 1 track audio + phụ đề phân vai.
  - `POST /api/voice/dub-srt`: **AI SRT Video Dubbing** — nhận danh sách `cues` (từ Faster-Whisper hoặc file `.srt`), đọc từng câu, tự động căn chỉnh tốc độ (`FFmpeg atempo` 0.75x–1.45x) để khớp chính xác `[start_ms, end_ms]` rồi trộn thành 1 track lồng tiếng hoàn chỉnh đẩy lên Track 5!
  - `POST /api/voice/extract-text`: Trích xuất sạch văn bản từ file `.docx`, `.pdf`, `.txt` (loại bỏ Markdown thừa) + ước lượng thời lượng đọc.
- **Frontend (`frontend/src/components/VoiceStudioPanel.jsx` mới + `App.jsx`):**
  - Thanh **Emotion & Pause Bar** chèn thẻ ngay tại vị trí con trỏ.
  - **Sentence Editor** (sửa & tạo lại từng câu riêng lẻ).
  - **Conversation Builder** (thêm lượt thoại, đổi giọng Nam/Nữ/Ngoại ngữ từng dòng).
  - **1-Click SRT Video Dubbing** (lấy trực tiếp phụ đề hiện có hoặc nạp `.srt` → lồng tiếng đè lên clip & tự tắt tiếng gốc nếu muốn).
  - **Pronunciation Dictionary Modal/Tab** (nạp sẵn 18 từ hay đọc sai + Import/Export CSV).

### Giai đoạn 2 — Offline Neural TTS (`VieNeu-TTS ONNX` + `Kokoro`) & Model Manager → `v2.8.0`
**Mục tiêu:** Chạy TTS **100% Offline** với 25 giọng tiếng Việt 3 miền (48kHz) và 40+ giọng ngoại ngữ:
- **Backend (`backend/offline_tts_engine.py` mới):**
  - Tích hợp gói `vieneu` (ONNX Runtime torch-free) + `kokoro-onnx`.
  - Quản lý tải mô hình theo yêu cầu (`GET/POST /api/voice/models`) lưu vào `%LOCALAPPDATA%\ICTC_Film\tts_models\` (tránh làm nặng file cài đặt `.exe`, hỗ trợ nạp gói `.zip` offline khi mạng chậm).
  - Kích hoạt đầy đủ thẻ cảm xúc thật `[cười]`, `[hắng giọng]`, `[thở dài]` trên `VieNeu v3 Turbo`.
- **Frontend:** Thêm bộ chọn Engine (`Edge-TTS Online` / `VieNeu Offline 48kHz` / `Kokoro Đa ngôn ngữ`) + bảng tải/quản lý mô hình AI.

### Giai đoạn 3 — Instant Voice Cloning (3–15s) & Script-to-Timeline Video Builder → `v2.9.0`
**Mục tiêu:** Nhân bản giọng nói cá nhân & dựng video tự động từ kịch bản + ảnh:
- **Voice Cloning:** Thêm `ReferenceTrimmer` (thu âm Micro hoặc nạp WAV/MP3 → tự tìm đoạn rõ nhất → kéo 2 mép chọn 3–15s → lưu giọng nhân bản vào danh sách giọng đọc).
- **Script-to-Timeline Auto Builder (`VideoTab` style):** Nhập kịch bản + chọn thư mục ảnh → tự chia cảnh theo từng câu đọc, tự gắn Zoom In/Out + Chuyển cảnh mượt + Giọng đọc + Phụ đề Karaoke và đổ thẳng vào **5-Track Timeline** của ICTC Film.
- **Batch Audio/Video Queue:** Xử lý hàng loạt nhiều kịch bản/clip liên tiếp.

---

## 4. Lưu ý Pháp lý & Tối ưu Bộ cài
- `Cuongyd196/cit-voice-studio` phát hành theo giấy phép **Apache-2.0** (cho phép sử dụng, sửa đổi và tích hợp thương mại miễn giữ ghi nhận `THIRD-PARTY-NOTICES` cho VieNeu-TTS / CIT Voice Studio).
- Các mô hình AI nặng (VieNeu ~350MB, Kokoro ~300MB) sẽ được **tải theo nhu cầu (On-Demand Download)** trong lần dùng đầu tiên hoặc nạp gói offline `.zip`, giữ cho file `ICTC_Film_Full_Setup.exe` luôn gọn ~300 MB.
