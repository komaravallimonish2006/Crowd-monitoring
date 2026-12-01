"""Analytics summary and CSV/JSON export endpoints."""

from __future__ import annotations

import csv
import io
import json
from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response, StreamingResponse
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.db.models import AlertRecord, MonitorSession, TelemetryPoint
from app.schemas import AnalyticsSummaryOut, SessionOut, TelemetryPointOut

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


def _to_session_out(session: MonitorSession) -> SessionOut:
    return SessionOut(
        id=session.id,
        source_type=session.source_type,
        source_name=session.source_name,
        started_at=session.started_at,
        ended_at=session.ended_at,
        peak_count=session.peak_count,
        avg_count=round(session.avg_count, 2),
        peak_surge=round(session.peak_surge, 2),
        total_frames=session.total_frames,
    )


@router.get("/summary", response_model=AnalyticsSummaryOut)
def get_analytics_summary(
    session_id: int | None = Query(default=None),
    limit: int = Query(default=180, ge=10, le=1000),
    db: Session = Depends(get_db),
) -> AnalyticsSummaryOut:
    active_session = (
        db.query(MonitorSession)
        .filter(MonitorSession.ended_at.is_(None))
        .order_by(MonitorSession.id.desc())
        .first()
    )
    recent_sessions = (
        db.query(MonitorSession)
        .order_by(MonitorSession.id.desc())
        .limit(10)
        .all()
    )

    target_session_id = session_id
    if target_session_id is None:
        if active_session is not None:
            target_session_id = active_session.id
        elif recent_sessions:
            target_session_id = recent_sessions[0].id

    telemetry_rows: list[TelemetryPoint] = []
    if target_session_id is not None:
        telemetry_rows = (
            db.query(TelemetryPoint)
            .filter(TelemetryPoint.session_id == target_session_id)
            .order_by(TelemetryPoint.id.desc())
            .limit(limit)
            .all()
        )
        telemetry_rows.reverse()

    total_alerts = db.query(AlertRecord).count()
    active_alerts = db.query(AlertRecord).filter(AlertRecord.status == "active").count()
    critical_alerts = db.query(AlertRecord).filter(AlertRecord.severity == "critical").count()

    return AnalyticsSummaryOut(
        active_session=_to_session_out(active_session) if active_session else None,
        recent_sessions=[_to_session_out(s) for s in recent_sessions],
        total_alerts=total_alerts,
        active_alerts=active_alerts,
        critical_alerts=critical_alerts,
        telemetry=[
            TelemetryPointOut(
                timestamp=pt.timestamp,
                total_count=pt.total_count,
                surge_index=round(pt.surge_index, 2),
                avg_speed=round(pt.avg_speed, 4),
                zone_counts=json.loads(pt.zone_counts_json or "{}"),
            )
            for pt in telemetry_rows
        ],
    )


@router.get("/export")
def export_analytics(
    dataset: str = Query(default="telemetry", pattern="^(telemetry|alerts)$"),
    fmt: str = Query(default="csv", pattern="^(csv|json)$"),
    session_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
) -> Response:
    if dataset == "alerts":
        query = db.query(AlertRecord).order_by(AlertRecord.created_at.desc())
        if session_id is not None:
            query = query.filter(AlertRecord.session_id == session_id)
        rows = query.all()
        records = [
            {
                "id": r.id,
                "session_id": r.session_id,
                "created_at": r.created_at.isoformat(),
                "alert_type": r.alert_type,
                "severity": r.severity,
                "status": r.status,
                "zone_name": r.zone_name or "",
                "metric_value": r.metric_value,
                "threshold_value": r.threshold_value,
                "message": r.message,
            }
            for r in rows
        ]
    else:
        query = db.query(TelemetryPoint).order_by(TelemetryPoint.id.asc())
        if session_id is not None:
            query = query.filter(TelemetryPoint.session_id == session_id)
        rows = query.all()
        records = [
            {
                "id": r.id,
                "session_id": r.session_id,
                "timestamp": r.timestamp.isoformat(),
                "total_count": r.total_count,
                "surge_index": round(r.surge_index, 2),
                "avg_speed": round(r.avg_speed, 4),
                "zone_counts": r.zone_counts_json,
            }
            for r in rows
        ]

    if fmt == "json":
        return Response(
            content=json.dumps(records, indent=2),
            media_type="application/json",
            headers={"Content-Disposition": f'attachment; filename="crowdguard_{dataset}.json"'},
        )

    output = io.StringIO()
    if records:
        writer = csv.DictWriter(output, fieldnames=list(records[0].keys()))
        writer.writeheader()
        writer.writerows(records)
    else:
        output.write("empty\n")

    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="crowdguard_{dataset}.csv"'},
    )
