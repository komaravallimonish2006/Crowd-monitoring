"""Runtime settings endpoints."""

from __future__ import annotations

from fastapi import APIRouter

from app.config import RuntimeSettings, settings_store
from app.schemas import SettingsUpdate

router = APIRouter(prefix="/api/settings", tags=["settings"])


@router.get("", response_model=RuntimeSettings)
def get_settings() -> RuntimeSettings:
    return settings_store.get()


@router.put("", response_model=RuntimeSettings)
def update_settings(payload: SettingsUpdate) -> RuntimeSettings:
    return settings_store.update(payload.model_dump(exclude_none=True))
