"""Application configuration and persisted runtime settings."""

from __future__ import annotations

import json
from pathlib import Path
from threading import Lock
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
UPLOADS_DIR = DATA_DIR / "uploads"
SNAPSHOTS_DIR = DATA_DIR / "snapshots"
MODELS_DIR = DATA_DIR / "models"
SETTINGS_FILE = DATA_DIR / "settings.json"
DB_PATH = DATA_DIR / "crowdguard.db"
FRONTEND_DIST_DIR = BASE_DIR.parent / "frontend" / "dist"


def ensure_data_dirs() -> None:
    """Create runtime data directories if they do not exist."""
    for folder in (DATA_DIR, UPLOADS_DIR, SNAPSHOTS_DIR, MODELS_DIR):
        folder.mkdir(parents=True, exist_ok=True)


class RuntimeSettings(BaseModel):
    """Live-tunable detection, heatmap, surge, and alert configuration."""

    model_name: str = Field(default="yolov8n.pt")
    confidence_threshold: float = Field(default=0.35, ge=0.1, le=0.95)
    inference_width: int = Field(default=640, ge=320, le=1280)
    frame_skip: int = Field(default=1, ge=1, le=10)
    target_fps: int = Field(default=15, ge=1, le=30)
    heatmap_decay: float = Field(default=0.90, ge=0.5, le=0.99)
    heatmap_radius: int = Field(default=28, ge=10, le=80)
    surge_threshold: float = Field(default=65.0, ge=15.0, le=99.0)
    bottleneck_speed_threshold: float = Field(default=0.015, ge=0.001, le=0.2)
    sustain_seconds: float = Field(default=2.0, ge=0.5, le=15.0)
    cooldown_seconds: float = Field(default=20.0, ge=2.0, le=300.0)
    show_boxes: bool = True
    show_ids: bool = True
    show_zones: bool = True
    show_heatmap: bool = True
    privacy_blur: bool = False
    sound_alerts: bool = True


class SettingsStore:
    """Thread-safe JSON-backed settings store."""

    def __init__(self, path: Path = SETTINGS_FILE) -> None:
        self._path = path
        self._lock = Lock()
        self._settings = self._load()

    def _load(self) -> RuntimeSettings:
        ensure_data_dirs()
        if self._path.exists():
            try:
                raw = json.loads(self._path.read_text(encoding="utf-8"))
                return RuntimeSettings.model_validate(raw)
            except Exception:
                pass
        default = RuntimeSettings()
        self._save_unlocked(default)
        return default

    def _save_unlocked(self, settings: RuntimeSettings) -> None:
        self._path.parent.mkdir(parents=True, exist_ok=True)
        self._path.write_text(settings.model_dump_json(indent=2), encoding="utf-8")

    def get(self) -> RuntimeSettings:
        with self._lock:
            return self._settings.model_copy()

    def update(self, patch: dict) -> RuntimeSettings:
        with self._lock:
            merged = self._settings.model_dump()
            for key, value in patch.items():
                if value is not None and key in merged:
                    merged[key] = value
            updated = RuntimeSettings.model_validate(merged)
            self._settings = updated
            self._save_unlocked(updated)
            return updated.model_copy()


settings_store = SettingsStore()
