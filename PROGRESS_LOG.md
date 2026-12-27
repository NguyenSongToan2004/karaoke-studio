# PROGRESS_LOG.md

## [2026-12-27] — Phase 0: Khởi tạo dự án
- **Đã làm:**
  - Khởi tạo khung Monorepo `karaoke-studio` với FastAPI backend và React + Vite + TypeScript frontend.
  - Tạo hệ thống tài liệu quản lý dự án (`README.md`, `GEMINI.md`, `PLAN.md`, `PROGRESS_LOG.md`) và 5 bộ skills trong `.agent/skills/`.
  - Viết sẵn `backend/app/schemas.py`, `backend/app/services/ass_builder.py` (hỗ trợ `\kf`, 2 dòng luân phiên, đếm ngược) và `frontend/src/components/PreviewCanvas.tsx`.
- **Bước tiếp theo:**
  - Cài đặt môi trường Python/Node, thêm 1 font tiếng Việt (ví dụ `Montserrat-Bold.ttf`) vào `backend/fonts/`.
  - Bắt đầu Phase 1: kiểm thử upload project và chạy thử pipeline Demucs + FFmpeg trên 1 bài hát mẫu.

## [2026-12-27] — Phase 1: Core Backend Pipeline
- **Đã làm:**
  - Kiểm tra môi trường máy: Python `3.14.10`, Node.js `v26.14.0` (`npm 11.21.3`), GPU `NVIDIA GeForce RTX 3050 Laptop GPU` (4096 MiB VRAM, driver `576.80`), chưa cài `ffmpeg` trong PATH và chưa cài các gói AI nặng.
  - Hoàn thiện `POST /api/projects` trong `backend/app/api/projects.py` hỗ trợ upload nhạc gốc, lời bài hát (`lyrics_text` hoặc file `.txt` qua `lyrics_file`) và ảnh/video nền (`background`), đồng thời kiểm tra định dạng hợp lệ.
  - Xây dựng `backend/app/services/job_manager.py` (quản lý tác vụ bất đồng bộ với pub/sub queue) và `backend/app/api/jobs.py` (`GET /api/jobs`, `GET /api/jobs/{job_id}`, `GET /api/jobs/{job_id}/events` qua SSE).
  - Hoàn thiện pipeline services & API triggers:
    - `POST /api/projects/{project_id}/separate` -> `separator.py` (Demucs `htdemucs` 2-stems qua `asyncio.create_subprocess_exec`, đọc `%` tiến độ theo thời gian thực).
    - `POST /api/projects/{project_id}/align` -> `aligner.py` (`stable-ts` forced alignment trên `vocals.wav`, giữ nguyên xuống dòng gốc, đảm bảo mỗi từ >= `0.05s`, chạy trong worker thread).
    - `POST /api/projects/{project_id}/render` -> `renderer.py` (FFmpeg + `libass` với `fontsdir` trỏ tới `backend/fonts/`, scale/pad `1920x1080`, đọc tiến độ từ `ffprobe` + `-progress pipe:1`).
  - Sửa cảnh báo escape sequence (`\k`, `\kf`) trong `ass_builder.py` và bổ sung `frontend/src/types/lucide-react.d.ts` để `npm run build` vượt qua kiểm tra TypeScript.
  - Xác nhận kiểm tra cú pháp backend (`python -W error -m compileall -q backend\app`) và build frontend (`npm run build`) đều thành công.
- **Bước tiếp theo:**
  - Xác nhận với người dùng về việc cài đặt FFmpeg (`libass`) và môi trường Python AI (PyTorch CUDA hay CPU, Demucs, stable-ts — lưu ý cân nhắc Python 3.11/3.12 nếu PyTorch/Demucs chưa hỗ trợ wheel cho Python 3.14).
  - Thêm font tiếng Việt (ví dụ `Montserrat-Bold.ttf`) vào `backend/fonts/` và kiểm thử end-to-end trên 1 bài hát mẫu.

## [2026-12-27] — Phase 2: Frontend Editor & Sync Tools
- **Đã làm:**
  - Mở rộng `frontend/src/types/project.ts`, `frontend/src/services/api.ts` (CRUD project, upload multipart, gọi `/separate`, `/align`, `/render`, `/export-ass`, lắng nghe SSE `/api/jobs/{job_id}/events`) và Zustand store `frontend/src/store/useProjectStore.ts`.
  - Xây dựng `frontend/src/components/ProjectManager.tsx` (danh sách project trong `workspace/` + form upload bài hát mới gồm nhạc gốc, lời text/file `.txt` và ảnh/video nền).
  - Xây dựng `frontend/src/hooks/useDualAudioPlayer.ts` và `frontend/src/components/AudioMixerBar.tsx` hỗ trợ phát đồng bộ 2 track Original + Instrumental (tự động bù lệch thời gian), thanh trộn âm lượng Original vs Instrumental, tốc độ phát (`0.75x`/`1x`/`1.25x`) và đồng bộ không gây re-render 60fps.
  - Xây dựng `frontend/src/components/WaveformEditor.tsx` tích hợp `wavesurfer.js` + `RegionsPlugin` (ưu tiên `vocals.wav`, kéo/co giãn chỉnh `start`/`end` từng từ, zoom sóng âm, đồng bộ 2 chiều với Audio Player & `PreviewCanvas`).
  - Xây dựng `frontend/src/components/TapSyncMode.tsx` (nhấn giữ/nhả `Space` không bị lặp `e.repeat` để gõ `start`/`end` từng từ, tự chuyển từ kế tiếp, `Backspace` lùi từ và hỗ trợ dán lời nhanh).
  - Nâng cấp `PreviewCanvas.tsx` (hiển thị ảnh nền nếu có + đếm ngược `3 - 2 - 1`) và kết nối toàn bộ trong `frontend/src/App.tsx` kèm thanh tiến độ SSE trực tiếp.
  - Xác nhận `npm run build` (`tsc && vite build`) thành công không có lỗi.
- **Bước tiếp theo:**
  - Chuyển sang Phase 3 (Styling & Pro Features: `StyleSidebar.tsx`, chế độ Song ca Nam/Nữ/Song ca, Audio Visualizer) hoặc cài đặt môi trường Python/FFmpeg để chạy kiểm thử end-to-end.

## [2026-12-27] — Phase 3: Styling & Pro Features
- **Đã làm:**
  - Mở rộng `KaraokeStyle` trong `backend/app/schemas.py` và `frontend/src/types/project.ts` (thêm `marginV`, 3 màu Song ca `malePrimaryColor`/`femalePrimaryColor`/`duetPrimaryColor`, `enableVisualizer`, `visualizerColor`).
  - Dựng `frontend/src/components/StyleSidebar.tsx` tùy chỉnh font, cỡ chữ, độ dày viền, vị trí lề dưới (`MarginV`), bộ màu gợi ý, 3 màu Song ca (Nam/Nữ/Song ca) và bật/tắt sóng nhạc Visualizer.
  - Hỗ trợ chế độ Song ca đồng bộ 2 đầu:
    - `WaveformEditor.tsx`: thêm nút chuyển nhanh vai trò `Nam` / `Nữ` / `Song ca` cho từng dòng lời.
    - `PreviewCanvas.tsx`: quét màu theo vai trò ca sĩ, căn lề theo `marginV` và hiển thị preview sóng nhạc Visualizer.
    - `backend/app/services/ass_builder.py`: sinh 6 style ASS (`TopMale`/`BottomMale`/`TopFemale`/`BottomFemale`/`TopDuet`/`BottomDuet`) theo đúng màu và `MarginV`.
  - Bổ sung hiệu ứng sóng nhạc FFmpeg (`showwaves` + `overlay`) tùy chọn trong `backend/app/services/renderer.py` và truyền qua `POST /api/projects/{project_id}/render`.
  - Xây dựng `backend/app/services/diagnostics.py` và tích hợp `lifespan` + exception handlers trong `backend/app/main.py` để tự động kiểm tra FFmpeg (`libass`), GPU CUDA, Demucs, `stable-ts` và fonts khi khởi động server, trả về qua `GET /api/health` và hiển thị trên thanh trạng thái của `App.tsx`.
  - Xác nhận `python -W error -m compileall -q backend\app` và `npm run build` đều pass (exit 0).
- **Bước tiếp theo:**
  - Cài đặt môi trường runtime (FFmpeg có `libass`, gói backend Python, PyTorch CUDA/CPU + Demucs + `stable-ts`) và thêm font tiếng Việt vào `backend/fonts/` để chạy thử end-to-end trên bài hát thật.

## [2026-12-27] — Tự kiểm thử hệ thống (Backend + Frontend Automated Tests)
- **Phát hiện & đã sửa lỗi khi tự test:**
  - Phát hiện máy có sẵn **Python 3.11.9** (`C:\Users\ADMIN\AppData\Local\Programs\Python\Python311\python.exe`) đã cài sẵn `fastapi`, `uvicorn`, `pydantic`, `python-multipart` và `torch 2.5.1+cu121` (CUDA 12.1), trong khi `python` mặc định trên PATH là MSYS2 Python 3.14.10 không có `pip`.
  - Sửa `backend/app/api/jobs.py`: bổ sung cơ chế fallback sang `StreamingResponse(media_type="text/event-stream")` chuẩn SSE khi chưa cài `sse-starlette`, giúp chạy được ngay trên Python 3.11.9.
  - Sửa `backend/app/services/diagnostics.py`: thay `import torch` đồng bộ lúc khởi động server (gây treo ~10–15s) bằng kiểm tra `importlib.metadata.version("torch")` kết hợp `nvidia-smi`, rút ngắn thời gian khởi động xuống ~0.2s.
- **Kết quả kiểm thử tự động (23/23 PASS):**
  - Backend (`backend/tests/test_backend.py`): **10/10 PASS** (unit tests cho `ass_builder`, `aligner`, `renderer` + Visualizer, `separator`, `job_manager`, `diagnostics`, và integration test đầy đủ FastAPI ASGI + Lifespan + Upload Multipart + `/media` + Export `.ass` + SSE `/api/jobs/{job_id}/events`).
  - Frontend (`frontend/tests/run-frontend-tests.mjs`): **13/13 PASS** (unit tests cho Zustand store, `getMediaUrl`, duet roles, `StyleSidebar` state, `mixRatio` clamping + React SSR smoke tests cho toàn bộ 7 component chính).
  - Build: `python -W error -m compileall -q backend\app` và `npm run build` (`tsc && vite build`) đều PASS (exit 0).
  - Lưu ý môi trường: cổng `127.0.0.1:8000` đang bị một tiến trình khác chiếm dụng, và Chrome chưa bật remote debugging (`chrome://inspect/#remote-debugging`) nên chưa thể chạy thêm kịch bản bấm chuột trực tiếp trên Chrome.

## [2026-12-27] — Bổ sung Logo thương hiệu & Đổi hình nền cho Project đã tạo
- **Đã làm:**
  - Lưu logo BLACKPRO vào `backend/assets/default-logo.webp` và mount `/assets` trong `backend/app/main.py` (+ proxy `/assets` trong `frontend/vite.config.ts`).
  - Thêm 2 endpoint mới trong `backend/app/api/projects.py`: `POST /api/projects/{project_id}/background` (đổi ảnh/video nền ngay lập tức) và `POST /api/projects/{project_id}/logo` (tải logo riêng cho từng project).
  - Nâng cấp `backend/app/services/renderer.py` ghép Logo vào video FFmpeg (tự động giữ tỉ lệ, chỉnh vị trí 4 góc mặc định `top-right`, kích thước, lề góc và độ rõ `opacity`, kết hợp mượt với Visualizer + phụ đề `libass`).
  - Nâng cấp `frontend/src/components/StyleSidebar.tsx` và `PreviewCanvas.tsx` hiển thị live logo + nút **Đổi hình nền / video nền** + bảng điều chỉnh vị trí 4 góc, kích thước, lề và độ mờ logo.
  - Xác nhận toàn bộ 23/23 tests (Frontend 13/13, Backend 10/10) và `npm run build` đều PASS.
