# Karaoke Studio (Local Web App)

Ứng dụng Web Local tạo video Karaoke chuyên nghiệp: tự động tách beat/giọng hát bằng **Demucs**, đồng bộ lời từng từ bằng **stable-ts**, tinh chỉnh nhịp trên sóng âm và xuất video MP4 bằng **FFmpeg (`libass`)**.

## Yêu cầu hệ thống
- **Python 3.10+** (khuyên dùng 3.10 hoặc 3.11 cho PyTorch/Demucs)
- **Node.js 18+**
- **FFmpeg** đã cài đặt và thêm vào `PATH` (hỗ trợ `libass`)
- *(Tùy chọn)* GPU NVIDIA (CUDA) để tăng tốc Demucs và Whisper.

## Cài đặt & Chạy nhanh

### 1. Backend (FastAPI)
```bash
cd backend
python -m venv venv
# Windows:
venv\Scripts\activate
# Linux/macOS:
source venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:5173`.

## Tài liệu cho AI Agent
- `GEMINI.md`: Quy tắc kiến trúc, conventions và hướng dẫn vận hành cho Coding Agent.
- `PLAN.md`: Lộ trình phát triển 4 giai đoạn.
- `PROGRESS_LOG.md`: Nhật ký tiến độ từng phiên làm việc.
- `.agent/skills/`: Các skill chuyên biệt cho từng mảng (Audio Pipeline, ASS Generator, FFmpeg, Canvas UI).
