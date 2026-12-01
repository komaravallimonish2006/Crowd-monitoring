"""REST routes for querying and managing crowd alerts."""

from __future__ import annotations

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.db.models import AlertRecord
from app.schemas import AlertOut, AlertStatusUpdate

router = APIRouter(prefix="/api/alerts", tags=["alerts"])


def to_alert_out(record: AlertRecord) -> AlertOut:
    snapshot_url = f"/api/alerts/snapshots/{record.snapshot_path}" if record.snapshot_path else None
    return AlertOut(
        id=record.id,
        session_id=record.session_id,
        zone_id=record.zone_id,
        zone_name=record.zone_name,
        alert_type=record.alert_type,
        severity=record.severity,  # type: ignore[arg-type]
        message=record.message,
        metric_value=record.metric_value,
        threshold_value=record.threshold_value,
        status=record.status,  # type: ignore[arg-type]
        snapshot_url=snapshot_url,
        created_at=record.created_at,
        acknowledged_at=record.acknowledged_at,
    )


@router.get("", response_model=list[AlertOut])
def list_alerts(
    severity: str | None = Query(default=None),
    status: str | None = Query(default=None),
    zone_id: int | None = Query(default=None),
    alert_type: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
) -> list[AlertOut]:
    query = db.query(AlertRecord)
    if severity:
        query = query.filter(AlertRecord.severity == severity)
    if status:
        query = query.filter(AlertRecord.status == status)
    if zone_id is not None:
        query = query.filter(AlertRecord.zone_id == zone_id)
    if alert_type:
        query = query.filter(AlertRecord.alert_type == alert_type)

    rows = query.order_by(AlertRecord.created_at.desc(), AlertRecord.id.desc()).limit(limit).all()
    return [to_alert_out(r) for r in rows]


@router.patch("/{alert_id}/acknowledge", response_model=AlertOut)
@router.patch("/{alert_id}/status", response_model=AlertOut)
def update_alert_status(
    alert_id: int,
    payload: AlertStatusUpdate,
    db: Session = Depends(get_db),
) -> AlertOut:
    record = db.query(AlertRecord).filter(AlertRecord.id == alert_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Alert not found.")
    record.status = payload.status
    if payload.status in ("acknowledged", "resolved") and record.acknowledged_at is None:
        record.acknowledged_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(record)
    return to_alert_out(record)


@router.post("/acknowledge-all")
def acknowledge_all_alerts(db: Session = Depends(get_db)) -> dict:
    now = datetime.now(timezone.utc)
    active_rows = db.query(AlertRecord).filter(AlertRecord.status == "active").all()
    for row in active_rows:
        row.status = "acknowledged"
        if row.acknowledged_at is None:
            row.acknowledged_at = now
    db.commit()
    return {"updated": len(active_rows)}


@router.delete("")
def clear_alerts(db: Session = Depends(get_db)) -> dict:
    count = db.query(AlertRecord).delete()
    db.commit()
    return {"deleted": count}
