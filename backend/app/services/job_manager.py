import asyncio
import uuid
from datetime import datetime, timezone
from typing import Any, AsyncGenerator, Awaitable, Callable, Dict, List, Optional

from app.schemas import JobInfo, JobStatus, JobType

ProgressCallback = Callable[[float, str], None]
JobCoroutineFactory = Callable[[ProgressCallback], Awaitable[Dict[str, Any]]]


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class JobManager:
    """In-memory async job registry with pub/sub queues for SSE progress streaming."""

    def __init__(self) -> None:
        self._jobs: Dict[str, JobInfo] = {}
        self._tasks: Dict[str, asyncio.Task[Any]] = {}
        self._subscribers: Dict[str, List[asyncio.Queue[Dict[str, Any]]]] = {}

    def create_job(
        self,
        project_id: str,
        job_type: JobType,
        message: str = "Job queued",
    ) -> JobInfo:
        now = _utc_now_iso()
        job = JobInfo(
            id=f"job_{uuid.uuid4().hex[:10]}",
            projectId=project_id,
            type=job_type,
            status="queued",
            progress=0.0,
            message=message,
            createdAt=now,
            updatedAt=now,
        )
        self._jobs[job.id] = job
        self._subscribers.setdefault(job.id, [])
        return job

    def get_job(self, job_id: str) -> Optional[JobInfo]:
        return self._jobs.get(job_id)

    def list_jobs(self, project_id: Optional[str] = None) -> List[JobInfo]:
        jobs = list(self._jobs.values())
        if project_id:
            jobs = [j for j in jobs if j.projectId == project_id]
        return sorted(jobs, key=lambda j: j.createdAt, reverse=True)

    def _notify(self, job: JobInfo) -> None:
        payload = job.model_dump()
        for queue in list(self._subscribers.get(job.id, [])):
            try:
                queue.put_nowait(payload)
            except asyncio.QueueFull:
                pass

    def update_job(
        self,
        job_id: str,
        *,
        status: Optional[JobStatus] = None,
        progress: Optional[float] = None,
        message: Optional[str] = None,
        result: Optional[Dict[str, Any]] = None,
        error: Optional[str] = None,
    ) -> Optional[JobInfo]:
        job = self._jobs.get(job_id)
        if not job:
            return None

        if status is not None:
            job.status = status
        if progress is not None:
            job.progress = round(max(0.0, min(100.0, float(progress))), 2)
        if message is not None:
            job.message = message
        if result is not None:
            job.result = result
        if error is not None:
            job.error = error
        job.updatedAt = _utc_now_iso()

        self._notify(job)
        return job

    def start_job(
        self,
        project_id: str,
        job_type: JobType,
        coro_factory: JobCoroutineFactory,
        initial_message: str = "Starting...",
    ) -> JobInfo:
        job = self.create_job(project_id=project_id, job_type=job_type, message=initial_message)

        def progress_cb(progress: float, message: str = "") -> None:
            self.update_job(
                job.id,
                status="running",
                progress=progress,
                message=message or job.message,
            )

        async def _runner() -> None:
            self.update_job(job.id, status="running", progress=1.0, message=initial_message)
            try:
                result = await coro_factory(progress_cb)
                self.update_job(
                    job.id,
                    status="completed",
                    progress=100.0,
                    message="Completed successfully",
                    result=result,
                )
            except Exception as exc:
                err_detail = str(exc).strip() or exc.__class__.__name__
                self.update_job(
                    job.id,
                    status="failed",
                    message=f"Failed: {err_detail}",
                    error=err_detail,
                )
            finally:
                self._tasks.pop(job.id, None)

        self._tasks[job.id] = asyncio.create_task(_runner())
        return job

    async def subscribe(
        self,
        job_id: str,
        heartbeat_interval: float = 15.0,
    ) -> AsyncGenerator[Dict[str, Any], None]:
        job = self._jobs.get(job_id)
        if not job:
            return

        queue: asyncio.Queue[Dict[str, Any]] = asyncio.Queue(maxsize=100)
        subscribers = self._subscribers.setdefault(job_id, [])
        subscribers.append(queue)

        try:
            # Yield current snapshot immediately
            initial = job.model_dump()
            yield initial
            if initial["status"] in {"completed", "failed"}:
                return

            while True:
                try:
                    event = await asyncio.wait_for(queue.get(), timeout=heartbeat_interval)
                    yield event
                    if event["status"] in {"completed", "failed"}:
                        break
                except asyncio.TimeoutError:
                    # Emit current job snapshot as keepalive
                    current = self._jobs.get(job_id)
                    if not current:
                        break
                    snap = current.model_dump()
                    yield snap
                    if snap["status"] in {"completed", "failed"}:
                        break
        finally:
            if queue in subscribers:
                subscribers.remove(queue)


job_manager = JobManager()
