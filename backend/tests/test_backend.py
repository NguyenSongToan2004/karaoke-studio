import asyncio
import io
import json
import shutil
import sys
import tempfile
import unittest
import wave
from pathlib import Path
from unittest.mock import AsyncMock, patch

BACKEND_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = BACKEND_ROOT.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.schemas import KaraokeStyle, LyricLine, ProjectData, WordTiming
from app.services.aligner import _map_words_to_original_lines
from app.services.ass_builder import build_ass_content, format_ass_time, hex_to_ass_color
from app.services.diagnostics import inspect_system_capabilities
from app.services.job_manager import JobManager
from app.services.renderer import (
    _escape_ffmpeg_path,
    _to_ffmpeg_hex_color,
    render_karaoke_video,
)
from app.services.separator import separate_vocals


def _make_dummy_wav_bytes(duration_sec: float = 0.5, sample_rate: int = 8000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        frames = b"\x00\x00" * int(duration_sec * sample_rate)
        wf.writeframes(frames)
    return buf.getvalue()


def _make_dummy_png_bytes() -> bytes:
    # Minimal valid 1x1 transparent PNG
    return (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
        b"\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\nIDATx\x9cc\x00\x01"
        b"\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
    )


def _build_multipart(fields: dict, files: list) -> tuple[bytes, str]:
    boundary = "----KaraokeStudioTestBoundary987654"
    body = bytearray()
    for name, value in fields.items():
        body.extend(f"--{boundary}\r\n".encode())
        body.extend(f'Content-Disposition: form-data; name="{name}"\r\n\r\n'.encode())
        body.extend(value.encode("utf-8"))
        body.extend(b"\r\n")
    for field_name, filename, content_type, data in files:
        body.extend(f"--{boundary}\r\n".encode())
        body.extend(
            f'Content-Disposition: form-data; name="{field_name}"; filename="{filename}"\r\n'.encode()
        )
        body.extend(f"Content-Type: {content_type}\r\n\r\n".encode())
        body.extend(data)
        body.extend(b"\r\n")
    body.extend(f"--{boundary}--\r\n".encode())
    return bytes(body), f"multipart/form-data; boundary={boundary}"


class TestAssBuilder(unittest.TestCase):
    def test_hex_to_ass_color_bgr_swap(self):
        # #RRGGBB -> &H00BBGGRR
        self.assertEqual(hex_to_ass_color("#00E5FF"), "&H00FFE500")
        self.assertEqual(hex_to_ass_color("#FF4FD8"), "&H00D84FFF")
        self.assertEqual(hex_to_ass_color("#FFD700"), "&H0000D7FF")
        self.assertEqual(hex_to_ass_color("invalid"), "&H00FFFFFF")

    def test_format_ass_time(self):
        self.assertEqual(format_ass_time(0.0), "0:00:00.00")
        self.assertEqual(format_ass_time(65.43), "0:01:05.43")
        self.assertEqual(format_ass_time(-2.0), "0:00:00.00")

    def test_duet_styles_countdown_and_kf_tags(self):
        proj = ProjectData(
            id="t_ass",
            title="Bài Hát Tiếng Việt",
            style=KaraokeStyle(
                fontFamily="Montserrat",
                fontSize=60,
                marginV=110,
                malePrimaryColor="#00E5FF",
                femalePrimaryColor="#FF4FD8",
                duetPrimaryColor="#FFD700",
            ),
            lines=[
                LyricLine(
                    id="line_001",
                    singer="male",
                    words=[
                        WordTiming(text="Tiếng", start=4.0, end=4.5),
                        WordTiming(text="Việt", start=4.6, end=5.1),
                    ],
                ),
                LyricLine(
                    id="line_002",
                    singer="female",
                    words=[WordTiming(text="Hát", start=5.5, end=6.0)],
                ),
                LyricLine(
                    id="line_003",
                    singer="duet",
                    words=[WordTiming(text="Song", start=12.0, end=12.5)],
                ),
            ],
        )

        ass = build_ass_content(proj, lead_in=1.2)
        self.assertIn("Style: TopMale,Montserrat,60,&H00FFE500", ass)
        self.assertIn("Style: BottomFemale,Montserrat,60,&H00D84FFF", ass)
        self.assertIn("Style: TopDuet,Montserrat,60,&H0000D7FF", ass)
        # 3-2-1 countdown before intro (>= 3.5s) AND before line_003 (gap 12.0 - 6.0 = 6.0s > 5s)
        self.assertEqual(ass.count("● 3 ●"), 2)
        self.assertEqual(ass.count("● 2 ●"), 2)
        self.assertEqual(ass.count("● 1 ●"), 2)
        # Lead-in \k120 + word \kf50 + gap \k10 + word \kf50
        self.assertIn(r"{\k120}{\kf50}Tiếng {\k10}{\kf50}Việt", ass)
        self.assertIn(",TopMale,,0,0,0,,", ass)
        self.assertIn(",BottomFemale,,0,0,0,,", ass)
        self.assertIn(",TopDuet,,0,0,0,,", ass)


class TestAlignerMapping(unittest.TestCase):
    def test_preserves_vietnamese_line_breaks_and_min_duration(self):
        lyrics = "Em là ai\nTừ đâu bước đến"
        aligned = [
            ("Em", 1.0, 1.3),
            ("là", 1.3, 1.3),  # edge case: end <= start -> must become >= 1.35
            ("ai", 1.5, 1.9),
            ("Từ", 2.5, 2.8),
            ("đâu", 2.8, 3.1),
            ("bước", 3.1, 3.4),
            ("đến", 3.4, 3.9),
        ]
        lines = _map_words_to_original_lines(lyrics, aligned)
        self.assertEqual(len(lines), 2)
        self.assertEqual([w.text for w in lines[0].words], ["Em", "là", "ai"])
        self.assertEqual([w.text for w in lines[1].words], ["Từ", "đâu", "bước", "đến"])
        # Min duration >= 0.05s enforced
        self.assertGreaterEqual(lines[0].words[1].end - lines[0].words[1].start, 0.05)


class TestRendererAndSeparatorMocked(unittest.IsolatedAsyncioTestCase):
    def test_windows_path_escaping_and_hex_color(self):
        escaped = _escape_ffmpeg_path(Path("C:/Users/Test/subtitles.ass"))
        self.assertIn("C\\:/", escaped)
        self.assertNotIn("\\U", escaped)
        self.assertEqual(_to_ffmpeg_hex_color("#00e5ff"), "0x00E5FF")
        self.assertEqual(_to_ffmpeg_hex_color("bad"), "0x00E5FF")

    async def test_renderer_visualizer_filter_and_progress(self):
        with tempfile.TemporaryDirectory() as tmp:
            tdir = Path(tmp)
            bg = tdir / "background.png"
            audio = tdir / "instrumental.wav"
            ass = tdir / "subtitles.ass"
            fonts = tdir / "fonts"
            out = tdir / "output.mp4"
            bg.write_bytes(_make_dummy_png_bytes())
            audio.write_bytes(_make_dummy_wav_bytes())
            ass.write_text("[Script Info]\n", encoding="utf-8")

            progress_events: list[tuple[float, str]] = []
            captured_cmd: list[str] = []

            class FakePopen:
                def __init__(self, cmd, **kwargs):
                    captured_cmd.extend(cmd)
                    self.stdout = iter(
                        [b"out_time_us=5000000\n", b"out_time_us=9000000\n", b"progress=end\n"]
                    )
                    self.stderr = iter([])
                    self.returncode = 0

                def wait(self):
                    return 0

            with patch("app.services.renderer.shutil.which", return_value="ffmpeg"), \
                 patch("app.services.renderer._probe_audio_duration", new=AsyncMock(return_value=10.0)), \
                 patch("app.services.renderer.subprocess.Popen", side_effect=FakePopen):
                result = await render_karaoke_video(
                    background_path=bg,
                    audio_path=audio,
                    ass_path=ass,
                    fonts_dir=fonts,
                    output_path=out,
                    progress_cb=lambda p, m: progress_events.append((p, m)),
                    enable_visualizer=True,
                    visualizer_color="#FF4FD8",
                )
            await asyncio.sleep(0.02)

            self.assertEqual(result, out)
            self.assertIn("-filter_complex", captured_cmd)
            fc = captured_cmd[captured_cmd.index("-filter_complex") + 1]
            self.assertIn("showwaves=", fc)
            self.assertIn("0xFF4FD8", fc)
            self.assertIn("fontsdir=", fc)
            self.assertTrue(any(p >= 50.0 for p, _ in progress_events))

    async def test_separator_progress_and_stem_move(self):
        with tempfile.TemporaryDirectory() as tmp:
            pdir = Path(tmp)
            orig = pdir / "original.mp3"
            orig.write_bytes(b"fake-mp3")
            progress_events: list[tuple[float, str]] = []

            class FakeChunkStream:
                def __init__(self, chunks: list[bytes]):
                    self._chunks = list(chunks)

                def read(self, _n: int = -1) -> bytes:
                    return self._chunks.pop(0) if self._chunks else b""

            class FakeDemucsPopen:
                def __init__(self, cmd, **kwargs):
                    self.stdout = None
                    self.stderr = FakeChunkStream([b" 25%|###|\r 80%|########|\r100%|##########|\n"])
                    self.returncode = 0

                def wait(self):
                    stem_dir = pdir / "_demucs_tmp" / "htdemucs" / "original"
                    stem_dir.mkdir(parents=True, exist_ok=True)
                    (stem_dir / "vocals.wav").write_bytes(b"VOCALS")
                    (stem_dir / "no_vocals.wav").write_bytes(b"INST")
                    return 0

            with patch("app.services.separator.subprocess.Popen", side_effect=FakeDemucsPopen):
                res = await separate_vocals(
                    orig, pdir, progress_cb=lambda p, m: progress_events.append((p, m))
                )
            await asyncio.sleep(0.02)

            self.assertEqual(res, {"vocals": "vocals.wav", "instrumental": "instrumental.wav"})
            self.assertTrue((pdir / "vocals.wav").exists())
            self.assertTrue((pdir / "instrumental.wav").exists())
            self.assertFalse((pdir / "_demucs_tmp").exists())
            self.assertTrue(any(p > 50.0 for p, _ in progress_events))


class TestJobManagerAsync(unittest.IsolatedAsyncioTestCase):
    async def test_job_lifecycle_and_sse_subscribers(self):
        jm = JobManager()

        async def ok_worker(cb):
            cb(25.0, "Quarter")
            await asyncio.sleep(0.02)
            cb(75.0, "Three quarters")
            await asyncio.sleep(0.02)
            return {"ok": True}

        job = jm.start_job("proj_1", "separate", ok_worker, "Init")
        received = []
        async for ev in jm.subscribe(job.id):
            received.append(ev)

        self.assertGreaterEqual(len(received), 2)
        self.assertEqual(received[-1]["status"], "completed")
        self.assertEqual(received[-1]["progress"], 100.0)
        self.assertEqual(received[-1]["result"], {"ok": True})

        async def fail_worker(_cb):
            await asyncio.sleep(0.01)
            raise RuntimeError("boom")

        bad_job = jm.start_job("proj_1", "render", fail_worker, "Init")
        bad_events = [ev async for ev in jm.subscribe(bad_job.id)]
        self.assertEqual(bad_events[-1]["status"], "failed")
        self.assertIn("boom", bad_events[-1]["error"])


class TestDiagnostics(unittest.TestCase):
    def test_inspect_system_capabilities(self):
        caps = inspect_system_capabilities(BACKEND_ROOT / "fonts")
        for key in (
            "ffmpegInstalled",
            "ffprobeInstalled",
            "libassSupported",
            "demucsInstalled",
            "stableTsInstalled",
            "gpu",
            "fontsCount",
            "warnings",
        ):
            self.assertIn(key, caps)
        self.assertIsInstance(caps["warnings"], list)


class AsgiTestClient:
    """Zero-dependency async ASGI test client exercising full FastAPI + Starlette + Lifespan + SSE."""

    def __init__(self, asgi_app):
        self.app = asgi_app
        self._lifespan_task = None
        self._startup_done = asyncio.Event()
        self._shutdown_trigger = asyncio.Event()

    async def __aenter__(self):
        async def receive():
            if not self._startup_done.is_set():
                return {"type": "lifespan.startup"}
            await self._shutdown_trigger.wait()
            return {"type": "lifespan.shutdown"}

        async def send(message):
            if message["type"] == "lifespan.startup.complete":
                self._startup_done.set()

        self._lifespan_task = asyncio.create_task(
            self.app({"type": "lifespan", "asgi": {"version": "3.0"}}, receive, send)
        )
        await asyncio.wait_for(self._startup_done.wait(), timeout=5.0)
        return self

    async def __aexit__(self, exc_type, exc, tb):
        self._shutdown_trigger.set()
        if self._lifespan_task:
            await asyncio.wait_for(self._lifespan_task, timeout=5.0)

    async def request(
        self,
        method: str,
        path: str,
        body: bytes = b"",
        headers: dict[str, str] | None = None,
    ) -> tuple[int, dict[str, str], bytes]:
        path_only, _, query_str = path.partition("?")
        raw_headers = [
            (k.lower().encode("latin-1"), v.encode("latin-1"))
            for k, v in (headers or {}).items()
        ]
        if body and not any(k == b"content-length" for k, _ in raw_headers):
            raw_headers.append((b"content-length", str(len(body)).encode("latin-1")))

        scope = {
            "type": "http",
            "asgi": {"version": "3.0"},
            "http_version": "1.1",
            "method": method.upper(),
            "scheme": "http",
            "path": path_only,
            "raw_path": path_only.encode("ascii"),
            "query_string": query_str.encode("ascii"),
            "headers": raw_headers,
            "client": ("127.0.0.1", 12345),
            "server": ("127.0.0.1", 8000),
        }

        sent_body = False
        response_done = asyncio.Event()
        status_code = 500
        resp_headers: dict[str, str] = {}
        chunks: list[bytes] = []

        async def receive():
            nonlocal sent_body
            if not sent_body:
                sent_body = True
                return {"type": "http.request", "body": body, "more_body": False}
            await response_done.wait()
            return {"type": "http.disconnect"}

        async def send(message):
            nonlocal status_code
            if message["type"] == "http.response.start":
                status_code = message["status"]
                for k, v in message.get("headers", []):
                    resp_headers[k.decode("latin-1").lower()] = v.decode("latin-1")
            elif message["type"] == "http.response.body":
                chunks.append(message.get("body", b""))
                if not message.get("more_body", False):
                    response_done.set()

        await self.app(scope, receive, send)
        return status_code, resp_headers, b"".join(chunks)


class TestFastApiAsgiAndSse(unittest.IsolatedAsyncioTestCase):
    async def test_full_api_and_sse_flow(self):
        from app.main import app

        created_project_ids: list[str] = []
        try:
            async with AsgiTestClient(app) as client:
                # 1. Health & startup diagnostics
                status, _, raw = await client.request("GET", "/api/health")
                self.assertEqual(status, 200)
                health = json.loads(raw.decode("utf-8"))
                self.assertEqual(health["status"], "ok")
                self.assertIn("capabilities", health)
                self.assertIn("gpu", health["capabilities"])

                # 2. Reject invalid audio extension
                bad_body, bad_ct = _build_multipart(
                    {"title": "Bad"},
                    [("audio", "virus.exe", "application/octet-stream", b"MZ")],
                )
                status, _, _ = await client.request(
                    "POST", "/api/projects", bad_body, {"content-type": bad_ct}
                )
                self.assertEqual(status, 400)

                # 3. Create project with WAV audio, Vietnamese .txt lyrics, and PNG background
                body, content_type = _build_multipart(
                    {"title": "Kiểm Thử Song Ca"},
                    [
                        ("audio", "song.wav", "audio/wav", _make_dummy_wav_bytes(1.0)),
                        (
                            "lyrics_file",
                            "lyrics.txt",
                            "text/plain",
                            "Xin chào Việt Nam\nHát karaoke thật vui".encode("utf-8"),
                        ),
                        ("background", "bg.png", "image/png", _make_dummy_png_bytes()),
                    ],
                )
                status, _, raw = await client.request(
                    "POST", "/api/projects", body, {"content-type": content_type}
                )
                self.assertEqual(status, 200)
                proj = json.loads(raw.decode("utf-8"))

                pid = proj["id"]
                created_project_ids.append(pid)
                self.assertEqual(proj["audioOriginal"], "original.wav")
                self.assertEqual(proj["backgroundMedia"], "background.png")

                # 4. List & Get project + 404 check
                status, _, raw = await client.request("GET", "/api/projects")
                self.assertEqual(status, 200)
                self.assertTrue(any(p["id"] == pid for p in json.loads(raw.decode("utf-8"))))

                status, _, _ = await client.request("GET", "/api/projects/nonexistent_id")
                self.assertEqual(status, 404)

                # 5. Verify /media static file serving
                status, _, wav_bytes = await client.request(
                    "GET", f"/media/{pid}/original.wav"
                )
                self.assertEqual(status, 200)
                self.assertGreater(len(wav_bytes), 100)

                # 6. Update project with Duet lines + Visualizer style
                proj["style"]["enableVisualizer"] = True
                proj["style"]["marginV"] = 120
                proj["lines"] = [
                    {
                        "id": "line_001",
                        "singer": "male",
                        "words": [
                            {"text": "Xin", "start": 0.5, "end": 1.0},
                            {"text": "chào", "start": 1.0, "end": 1.6},
                        ],
                    },
                    {
                        "id": "line_002",
                        "singer": "female",
                        "words": [
                            {"text": "Việt", "start": 2.0, "end": 2.5},
                            {"text": "Nam", "start": 2.5, "end": 3.1},
                        ],
                    },
                ]
                status, _, raw = await client.request(
                    "PUT",
                    f"/api/projects/{pid}",
                    json.dumps(proj).encode("utf-8"),
                    {"content-type": "application/json"},
                )
                self.assertEqual(status, 200)
                updated = json.loads(raw.decode("utf-8"))
                self.assertEqual(len(updated["lines"]), 2)
                self.assertTrue(updated["style"]["enableVisualizer"])

                # 7. Export ASS and download it via /media
                status, _, raw = await client.request(
                    "POST", f"/api/projects/{pid}/export-ass"
                )
                self.assertEqual(status, 200)
                ass_res = json.loads(raw.decode("utf-8"))
                self.assertEqual(ass_res["file"], "subtitles.ass")

                status, _, ass_raw = await client.request("GET", ass_res["url"])
                self.assertEqual(status, 200)
                ass_text = ass_raw.decode("utf-8")
                self.assertIn("Xin", ass_text)
                self.assertIn("TopMale", ass_text)
                self.assertIn("BottomFemale", ass_text)

                # 8. Align before separate -> expects 400
                status, _, _ = await client.request(
                    "POST",
                    f"/api/projects/{pid}/align",
                    b"{}",
                    {"content-type": "application/json"},
                )
                self.assertEqual(status, 400)

                # 9. Trigger render & read real SSE stream (/api/jobs/{job_id}/events)
                status, _, raw = await client.request(
                    "POST",
                    f"/api/projects/{pid}/render",
                    json.dumps({"use_instrumental": False}).encode("utf-8"),
                    {"content-type": "application/json"},
                )
                self.assertEqual(status, 202)
                job_id = json.loads(raw.decode("utf-8"))["id"]

                status, sse_headers, sse_bytes = await client.request(
                    "GET", f"/api/jobs/{job_id}/events"
                )
                self.assertEqual(status, 200)
                self.assertIn("text/event-stream", sse_headers.get("content-type", ""))
                sse_raw = sse_bytes.decode("utf-8")
                self.assertIn("event:", sse_raw)
                self.assertIn("data:", sse_raw)

                # 10. Check job status endpoint & list jobs
                status, _, raw = await client.request("GET", f"/api/jobs/{job_id}")
                self.assertEqual(status, 200)
                final_job = json.loads(raw.decode("utf-8"))
                self.assertIn(final_job["status"], {"completed", "failed"})
                if final_job["status"] == "failed":
                    self.assertIn("FFmpeg", final_job["error"] or "")

                status, _, raw = await client.request(
                    "GET", f"/api/jobs?project_id={pid}"
                )
                self.assertEqual(status, 200)
                self.assertGreaterEqual(len(json.loads(raw.decode("utf-8"))), 1)
        finally:
            for pid in created_project_ids:
                shutil.rmtree(REPO_ROOT / "workspace" / pid, ignore_errors=True)


if __name__ == "__main__":
    unittest.main(verbosity=2)
