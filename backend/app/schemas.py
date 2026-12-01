"""Pydantic request and response schemas for REST and WebSocket payloads."""

from __future__ import annotations

from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field, field_validator


Point = tuple[float, float]


class ZoneBase(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    points: list[Point] = Field(min_length=3)
    color: str = Field(default="#38bdf8", max_length=24)
    warning_threshold: int = Field(default=10, ge=1, le=5000)
    critical_threshold: int = Field(default=18, ge=1, le=5000)
    enabled: bool = True

    @field_validator("points")
    @classmethod
    def validate_points(cls, pts: list[Point]) -> list[Point]:
        validated: list[Point] = []
        for x, y in pts:
            if not (0.0 <= x <= 1.0 and 0.0 <= y <= 1.0):
                raise ValueError("Zone polygon coordinates must be normalized between 0.0 and 1.0.")
            validated.append((float(x), float(y)))
        return validated

    @field_validator("critical_threshold")
    @classmethod
    def validate_thresholds(cls, critical: int, info) -> int:
        warning = info.data.get("warning_threshold", 1)
        if critical < warning:
            raise ValueError("critical_threshold must be >= warning_threshold.")
        return critical


class ZoneCreate(ZoneBase):
    pass


class ZoneUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    points: list[Point] | None = Field(default=None, min_length=3)
    color: str | None = Field(default=None, max_length=24)
    warning_threshold: int | None = Field(default=None, ge=1, le=5000)
    critical_threshold: int | None = Field(default=None, ge=1, le=5000)
    enabled: bool | None = None


class ZoneOut(ZoneBase):
    id: int
    created_at: datetime


class AlertOut(BaseModel):
    id: int
    session_id: int | None
    zone_id: int | None
    zone_name: str | None
    alert_type: str
    severity: Literal["warning", "critical"]
    message: str
    metric_value: float
    threshold_value: float
    status: Literal["active", "acknowledged", "resolved"]
    snapshot_url: str | None = None
    created_at: datetime
    acknowledged_at: datetime | None = None


class AlertStatusUpdate(BaseModel):
    status: Literal["acknowledged", "resolved"] = "acknowledged"


class SettingsUpdate(BaseModel):
    model_name: str | None = None
    confidence_threshold: float | None = Field(default=None, ge=0.1, le=0.95)
    inference_width: int | None = Field(default=None, ge=320, le=1280)
    frame_skip: int | None = Field(default=None, ge=1, le=10)
    target_fps: int | None = Field(default=None, ge=1, le=30)
    heatmap_decay: float | None = Field(default=None, ge=0.5, le=0.99)
    heatmap_radius: int | None = Field(default=None, ge=10, le=80)
    surge_threshold: float | None = Field(default=None, ge=15.0, le=99.0)
    bottleneck_speed_threshold: float | None = Field(default=None, ge=0.001, le=0.2)
    sustain_seconds: float | None = Field(default=None, ge=0.5, le=15.0)
    cooldown_seconds: float | None = Field(default=None, ge=2.0, le=300.0)
    show_boxes: bool | None = None
    show_ids: bool | None = None
    show_zones: bool | None = None
    show_heatmap: bool | None = None
    privacy_blur: bool | None = None
    sound_alerts: bool | None = None


class StreamStartCameraRequest(BaseModel):
    camera_index: int = Field(default=0, ge=0, le=10)


class SessionOut(BaseModel):
    id: int
    source_type: str
    source_name: str
    started_at: datetime
    ended_at: datetime | None
    peak_count: int
    avg_count: float
    peak_surge: float
    total_frames: int


class TelemetryPointOut(BaseModel):
    timestamp: datetime
    total_count: int
    surge_index: float
    avg_speed: float
    zone_counts: dict[str, int]


class AnalyticsSummaryOut(BaseModel):
    active_session: SessionOut | None
    recent_sessions: list[SessionOut]
    total_alerts: int
    active_alerts: int
    critical_alerts: int
    telemetry: list[TelemetryPointOut]
