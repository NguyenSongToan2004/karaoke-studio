# PROGRESS_LOG.md

## [2026-12-27] — Phase 0: Khởi tạo dự án
- **Đã làm:**
  - Khởi tạo khung Monorepo `karaoke-studio` với FastAPI backend và React + Vite + TypeScript frontend.
  - Tạo hệ thống tài liệu quản lý dự án (`README.md`, `GEMINI.md`, `PLAN.md`, `PROGRESS_LOG.md`) và 5 bộ skills trong `.agent/skills/`.
  - Viết sẵn `backend/app/schemas.py`, `backend/app/services/ass_builder.py` (hỗ trợ `\kf`, 2 dòng luân phiên, đếm ngược) và `frontend/src/components/PreviewCanvas.tsx`.
- **Bước tiếp theo:**
  - Cài đặt môi trường Python/Node, thêm 1 font tiếng Việt (ví dụ `Montserrat-Bold.ttf`) vào `backend/fonts/`.
  - Bắt đầu Phase 1: kiểm thử upload project và chạy thử pipeline Demucs + FFmpeg trên 1 bài hát mẫu.
