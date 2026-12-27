# GEMINI.md — Project Instructions for Coding Agent

## 1. Project Overview
**Karaoke Studio** là ứng dụng Local Web App (Monorepo: `frontend/` + `backend/`) giúp tạo video Karaoke MP4 từ file nhạc gốc, lời bài hát và ảnh/video nền.

## 2. Architecture & Single Source of Truth
- **Single Source of Truth:** File `workspace/<project_id>/project.json` lưu toàn bộ metadata, cấu hình style và mảng `lines` chứa timestamp từng từ (`start`, `end`).
- **Backend (`backend/app/`):** FastAPI + Pydantic v2. Mọi tác vụ nặng (Demucs, stable-ts, FFmpeg) PHẢI chạy bất đồng bộ (background task / subprocess) và báo tiến độ qua SSE.
- **Frontend (`frontend/src/`):** React 18 + TypeScript + Vite + Tailwind CSS + Zustand + `wavesurfer.js` + HTML5 Canvas.

## 3. Coding Conventions
- **Python:** Type hints đầy đủ, dùng `pathlib.Path`, async/await cho subprocess (`asyncio.create_subprocess_exec`). Không hardcode đường dẫn tuyệt đối.
- **TypeScript/React:** Strict TypeScript, functional components, state toàn cục để trong Zustand (`src/store/`).
- **Vietnamese Font Safety:** Mọi thao tác render `.ass` bằng FFmpeg phải truyền `fontsdir` trỏ tới `backend/fonts/` để không bị lỗi dấu tiếng Việt.

## 4. Agent Workflow
1. Trước khi code tính năng mới, đọc `PLAN.md` và `PROGRESS_LOG.md` để nắm trạng thái hiện tại.
2. Tham khảo skill tương ứng trong `.agent/skills/` trước khi sửa code ở mảng đó.
3. Sau khi hoàn thành task, cập nhật checkbox trong `PLAN.md` và ghi tóm tắt ngắn gọn vào `PROGRESS_LOG.md`.
