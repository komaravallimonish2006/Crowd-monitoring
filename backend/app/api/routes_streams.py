"""Stream ingestion and control endpoints (video upload, webcam, demo, snapshot)."""

from __future__ import annotations

import shutil
import time
from pathlib import Path
from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import Response

from app.config import UPLOADS_DIR, ensure_data_dirs
from app.schemas import StreamStartCameraRequest
from app.services.video_pipeline import video_pipeline

router = APIRouter(prefix="/api/streams", tags=["streams"])

ALLOWED_VIDEO_EXTS = {".mp4", ".avi", ".mov", ".mkv", ".webm", ".m4v"}


@router.get("/status")
def get_stream_status() -> dict:
    return video_pipeline.get_status()


@router.post("/upload")
async def upload_and_start_video(file: UploadFile = File(...)) -> dict:
    ensure_data_dirs()
    original_name = Path(file.filename or "crowd_video.mp4").name
    ext = Path(original_name).suffix.lower()
    if ext not in ALLOWED_VIDEO_EXTS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported video format '{ext}'. Allowed: {', '.join(sorted(ALLOWED_VIDEO_EXTS))}",
        )

    safe_stem = "".join(ch if ch.isalnum() or ch in ("-", "_") else "_" for ch in Path(original_name).stem)[:60]
    target_path = UPLOADS_DIR / f"{safe_stem}_{int(time.time())}{ext}"
    with target_path.open("wb") as out:
        shutil.copyfileobj(file.file, out)

    try:
        return video_pipeline.start_video(str(target_path), original_name)
    except ValueError as exc:
        target_path.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/start-local-camera")
def start_local_camera(payload: StreamStartCameraRequest) -> dict:
    try:
        return video_pipeline.start_local_camera(payload.camera_index)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/start-browser-webcam")
def start_browser_webcam() -> dict:
    return video_pipeline.start_browser_webcam()


@router.post("/start-demo")
def start_demo() -> dict:
    return video_pipeline.start_demo()


@router.post("/stop")
def stop_stream() -> dict:
    return video_pipeline.stop()


@router.get("/snapshot")
def get_snapshot() -> Response:
    jpeg_bytes = video_pipeline.get_clean_snapshot()
    if not jpeg_bytes:
        raise HTTPException(status_code=404, detail="No snapshot available.")
    return Response(content=jpeg_bytes, media_type="image/jpeg")
