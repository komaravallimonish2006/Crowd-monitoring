"""FastAPI application entrypoint for CrowdGuard AI."""

from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api.routes_alerts import router as alerts_router
from app.api.routes_analytics import router as analytics_router
from app.api.routes_settings import router as settings_router
from app.api.routes_streams import router as streams_router
from app.api.routes_zones import router as zones_router
from app.api.ws_live import router as ws_router
from app.config import FRONTEND_DIST_DIR, SNAPSHOTS_DIR, ensure_data_dirs, settings_store
from app.db.database import init_db
from app.services.video_pipeline import video_pipeline


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_data_dirs()
    init_db()
    video_pipeline.warmup_model_async()
    yield
    video_pipeline.stop()


app = FastAPI(
    title="CrowdGuard AI API",
    version="1.0.0",
    description="Real-time crowd counting, zone monitoring, density heatmaps, and motion-surge alertness.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(streams_router)
app.include_router(zones_router)
app.include_router(alerts_router)
app.include_router(analytics_router)
app.include_router(settings_router)
app.include_router(ws_router)


@app.get("/api/health")
def health_check() -> dict:
    status = video_pipeline.get_status()
    settings = settings_store.get()
    return {
        "status": "ok",
        "model": settings.model_name,
        "stream_active": status.get("active", False),
        "source_type": status.get("source_type", "idle"),
    }


@app.get("/api/alerts/snapshots/{filename}")
def get_alert_snapshot(filename: str) -> FileResponse:
    safe_name = Path(filename).name
    target = SNAPSHOTS_DIR / safe_name
    if not target.is_file():
        raise HTTPException(status_code=404, detail="Snapshot not found.")
    return FileResponse(target, media_type="image/jpeg")


if FRONTEND_DIST_DIR.is_dir():
    assets_dir = FRONTEND_DIST_DIR / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="frontend-assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str) -> FileResponse:
        if full_path.startswith("api/") or full_path.startswith("ws/"):
            raise HTTPException(status_code=404, detail="Endpoint not found.")
        candidate = (FRONTEND_DIST_DIR / full_path).resolve()
        if full_path and candidate.is_file() and str(candidate).startswith(str(FRONTEND_DIST_DIR.resolve())):
            return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST_DIR / "index.html")
