"""SQLAlchemy ORM models for zones, monitoring sessions, telemetry, and alerts."""

from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.database import Base


def utcnow() -> datetime:
    """Return timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


class Zone(Base):
    """Custom polygon monitoring zone with capacity thresholds."""

    __tablename__ = "zones"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    points_json: Mapped[str] = mapped_column(Text, nullable=False)
    color: Mapped[str] = mapped_column(String(24), default="#38bdf8", nullable=False)
    warning_threshold: Mapped[int] = mapped_column(Integer, default=10, nullable=False)
    critical_threshold: Mapped[int] = mapped_column(Integer, default=18, nullable=False)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class MonitorSession(Base):
    """A video, webcam, or demo monitoring run."""

    __tablename__ = "sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    source_type: Mapped[str] = mapped_column(String(32), nullable=False)
    source_name: Mapped[str] = mapped_column(String(255), nullable=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    peak_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    avg_count: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    peak_surge: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    total_frames: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    telemetry_points: Mapped[list["TelemetryPoint"]] = relationship(
        back_populates="session",
        cascade="all, delete-orphan",
    )
    alerts: Mapped[list["AlertRecord"]] = relationship(
        back_populates="session",
        cascade="all, delete-orphan",
    )


class TelemetryPoint(Base):
    """Downsampled time-series telemetry snapshot for analytics charts."""

    __tablename__ = "telemetry_points"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    session_id: Mapped[int] = mapped_column(ForeignKey("sessions.id", ondelete="CASCADE"), index=True)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    total_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    surge_index: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    avg_speed: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    zone_counts_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)

    session: Mapped[MonitorSession] = relationship(back_populates="telemetry_points")


class AlertRecord(Base):
    """Triggered crowd alertness incident."""

    __tablename__ = "alerts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    session_id: Mapped[int | None] = mapped_column(
        ForeignKey("sessions.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    zone_id: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    zone_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    alert_type: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    severity: Mapped[str] = mapped_column(String(24), nullable=False, index=True)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    metric_value: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    threshold_value: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="active", nullable=False, index=True)
    snapshot_path: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    acknowledged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    session: Mapped[MonitorSession | None] = relationship(back_populates="alerts")
