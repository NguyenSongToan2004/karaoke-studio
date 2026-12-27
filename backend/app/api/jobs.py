import json
from typing import AsyncGenerator, List, Optional

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import StreamingResponse

from app.schemas import JobInfo
from app.services.job_manager import job_manager

try:
    from sse_starlette.sse import EventSourceResponse  # type: ignore[import-not-found]
except ImportError:
    EventSourceResponse = None

router = APIRouter()


@router.get("", response_model=List[JobInfo])
def list_jobs(project_id: Optional[str] = Query(default=None)):
    return job_manager.list_jobs(project_id=project_id)


@router.get("/{job_id}", response_model=JobInfo)
def get_job(job_id: str):
    job = job_manager.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


@router.get("/{job_id}/events")
async def stream_job_events(job_id: str, request: Request):
    job = job_manager.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    if EventSourceResponse is not None:
        async def sse_starlette_generator() -> AsyncGenerator[dict, None]:
            async for payload in job_manager.subscribe(job_id):
                if await request.is_disconnected():
                    break
                event_name = (
                    payload["status"]
                    if payload["status"] in {"completed", "failed"}
                    else "progress"
                )
                yield {
                    "event": event_name,
                    "data": json.dumps(payload, ensure_ascii=False),
                }

        return EventSourceResponse(sse_starlette_generator())

    async def raw_sse_generator() -> AsyncGenerator[str, None]:
        async for payload in job_manager.subscribe(job_id):
            if await request.is_disconnected():
                break
            event_name = (
                payload["status"]
                if payload["status"] in {"completed", "failed"}
                else "progress"
            )
            data_json = json.dumps(payload, ensure_ascii=False)
            yield f"event: {event_name}\ndata: {data_json}\n\n"

    return StreamingResponse(
        raw_sse_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
