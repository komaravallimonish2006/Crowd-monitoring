"""CRUD routes for custom polygon monitoring zones."""

from __future__ import annotations

import json
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.db.models import Zone
from app.schemas import ZoneCreate, ZoneOut, ZoneUpdate

router = APIRouter(prefix="/api/zones", tags=["zones"])


def _to_zone_out(zone: Zone) -> ZoneOut:
    return ZoneOut(
        id=zone.id,
        name=zone.name,
        points=[tuple(pt) for pt in json.loads(zone.points_json)],
        color=zone.color,
        warning_threshold=zone.warning_threshold,
        critical_threshold=zone.critical_threshold,
        enabled=zone.enabled,
        created_at=zone.created_at,
    )


@router.get("", response_model=list[ZoneOut])
def list_zones(db: Session = Depends(get_db)) -> list[ZoneOut]:
    zones = db.query(Zone).order_by(Zone.id.asc()).all()
    return [_to_zone_out(z) for z in zones]


@router.post("", response_model=ZoneOut, status_code=status.HTTP_201_CREATED)
def create_zone(payload: ZoneCreate, db: Session = Depends(get_db)) -> ZoneOut:
    zone = Zone(
        name=payload.name.strip(),
        points_json=json.dumps([[round(x, 4), round(y, 4)] for x, y in payload.points]),
        color=payload.color,
        warning_threshold=payload.warning_threshold,
        critical_threshold=payload.critical_threshold,
        enabled=payload.enabled,
    )
    db.add(zone)
    db.commit()
    db.refresh(zone)
    return _to_zone_out(zone)


@router.put("/{zone_id}", response_model=ZoneOut)
def update_zone(zone_id: int, payload: ZoneUpdate, db: Session = Depends(get_db)) -> ZoneOut:
    zone = db.query(Zone).filter(Zone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found.")

    if payload.name is not None:
        zone.name = payload.name.strip()
    if payload.points is not None:
        for x, y in payload.points:
            if not (0.0 <= x <= 1.0 and 0.0 <= y <= 1.0):
                raise HTTPException(status_code=422, detail="Polygon points must be normalized [0.0, 1.0].")
        zone.points_json = json.dumps([[round(x, 4), round(y, 4)] for x, y in payload.points])
    if payload.color is not None:
        zone.color = payload.color
    if payload.warning_threshold is not None:
        zone.warning_threshold = payload.warning_threshold
    if payload.critical_threshold is not None:
        zone.critical_threshold = payload.critical_threshold
    if zone.critical_threshold < zone.warning_threshold:
        raise HTTPException(status_code=422, detail="critical_threshold must be >= warning_threshold.")
    if payload.enabled is not None:
        zone.enabled = payload.enabled

    db.commit()
    db.refresh(zone)
    return _to_zone_out(zone)


@router.delete("/{zone_id}")
def delete_zone(zone_id: int, db: Session = Depends(get_db)) -> dict:
    zone = db.query(Zone).filter(Zone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found.")
    db.delete(zone)
    db.commit()
    return {"deleted": True, "id": zone_id}
