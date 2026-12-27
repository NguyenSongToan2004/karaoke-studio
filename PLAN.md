# PLAN.md — Lộ trình phát triển Karaoke Studio

## Phase 0: Khởi tạo dự án (Project Scaffolding)
- [x] Khởi tạo cấu trúc Monorepo (`backend/`, `frontend/`, `workspace/`).
- [x] Thiết lập tài liệu Agent (`GEMINI.md`, `PLAN.md`, `PROGRESS_LOG.md`, `.agent/skills/`).
- [x] Định nghĩa schema chuẩn `project.json` (Pydantic & TypeScript).
- [x] Dựng khung `ass_builder.py` (chuyển JSON -> `.ass` với `\kf` và đếm ngược 3-2-1).
- [x] Dựng khung `PreviewCanvas.tsx` (xem trước quét chữ 60fps).

## Phase 1: Core Backend Pipeline (CLI & API)
- [x] Hoàn thiện API upload (`POST /api/projects`) lưu nhạc gốc, lời và ảnh/video nền.
- [x] Tích hợp `separator.py` (Demucs `htdemucs`) tách `vocals.wav` và `instrumental.wav`.
- [x] Tích hợp `aligner.py` (`stable-ts` forced alignment tiếng Việt) xuất `project.json`.
- [x] Hoàn thiện `renderer.py` (FFmpeg + `libass`) ghép nền + beat + `.ass` thành `output.mp4`.
- [x] Xây dựng Job Manager + SSE (`/api/jobs/{job_id}/events`) trả tiến độ thực tế.

## Phase 2: Frontend Editor & Sync Tools
- [x] Dựng trang quản lý Project & Form upload bài hát mới.
- [x] Tích hợp `WaveformEditor.tsx` dùng `wavesurfer.js` + Regions plugin (kéo chỉnh `start`/`end` từng từ).
- [x] Xây dựng `TapSyncMode.tsx` (nhấn giữ/nhả `Space` để gõ nhịp thủ công).
- [x] Đồng bộ 2 chiều giữa Audio Player, `PreviewCanvas` và `WaveformEditor`.
- [x] Thêm thanh trộn âm lượng (Original vs Instrumental) để kiểm tra khớp nhịp.

## Phase 3: Styling & Pro Features
- [x] Dựng `StyleSidebar.tsx` tùy chỉnh font, cỡ chữ, màu quét, màu viền, vị trí.
- [x] Hỗ trợ chế độ Song ca (Nam / Nữ / Song ca với 3 bộ màu riêng biệt).
- [x] Thêm hiệu ứng sóng nhạc (Audio Visualizer) tùy chọn khi render FFmpeg.
- [x] Tối ưu hóa xử lý lỗi, kiểm tra FFmpeg/GPU khi khởi động server.
