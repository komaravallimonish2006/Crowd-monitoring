"""Resolution-independent polygon zone geometry and occupancy evaluation."""

from __future__ import annotations

from dataclasses import dataclass, field
import cv2
import numpy as np

from app.core.detector import PersonDetection


@dataclass(slots=True)
class ZoneDefinition:
    """Active zone configuration loaded from DB."""

    id: int
    name: str
    points: list[tuple[float, float]]
    color: str
    warning_threshold: int
    critical_threshold: int
    enabled: bool = True


@dataclass(slots=True)
class ZoneMetric:
    """Real-time occupancy calculation for one zone."""

    zone_id: int
    zone_name: str
    color: str
    count: int
    warning_threshold: int
    critical_threshold: int
    occupancy_pct: float
    status: str  # normal | warning | critical
    track_ids: list[int] = field(default_factory=list)


def hex_to_bgr(hex_color: str) -> tuple[int, int, int]:
    """Convert #RRGGBB hex string to OpenCV BGR tuple."""
    cleaned = hex_color.lstrip("#")
    if len(cleaned) != 6:
        return (248, 189, 56)
    try:
        r = int(cleaned[0:2], 16)
        g = int(cleaned[2:4], 16)
        b = int(cleaned[4:6], 16)
        return (b, g, r)
    except ValueError:
        return (248, 189, 56)


def scaled_polygon(points: list[tuple[float, float]], width: int, height: int) -> np.ndarray:
    """Scale normalized [0..1] vertices to integer pixel polygon array."""
    pts = [
        [
            int(max(0, min(width - 1, round(x * width)))),
            int(max(0, min(height - 1, round(y * height)))),
        ]
        for x, y in points
    ]
    return np.array(pts, dtype=np.int32)


def evaluate_zones(
    detections: list[PersonDetection],
    zones: list[ZoneDefinition],
    frame_width: int,
    frame_height: int,
) -> list[ZoneMetric]:
    """Count detections whose foot anchors fall inside each enabled polygon zone."""
    metrics: list[ZoneMetric] = []
    if frame_width <= 0 or frame_height <= 0:
        return metrics

    for zone in zones:
        if not zone.enabled or len(zone.points) < 3:
            continue

        poly = scaled_polygon(zone.points, frame_width, frame_height)
        inside_ids: list[int] = []

        for det in detections:
            fx = float(det.foot_norm[0] * frame_width)
            fy = float(det.foot_norm[1] * frame_height)
            if cv2.pointPolygonTest(poly, (fx, fy), False) >= 0:
                inside_ids.append(det.track_id)

        count = len(inside_ids)
        crit = max(1, zone.critical_threshold)
        warn = max(1, min(zone.warning_threshold, crit))
        occupancy_pct = round(min(999.0, (count / crit) * 100.0), 1)

        if count >= crit:
            status = "critical"
        elif count >= warn:
            status = "warning"
        else:
            status = "normal"

        metrics.append(
            ZoneMetric(
                zone_id=zone.id,
                zone_name=zone.name,
                color=zone.color,
                count=count,
                warning_threshold=warn,
                critical_threshold=crit,
                occupancy_pct=occupancy_pct,
                status=status,
                track_ids=inside_ids,
            )
        )

    return metrics


def draw_zones(
    frame: np.ndarray,
    zones: list[ZoneDefinition],
    metrics_by_id: dict[int, ZoneMetric],
) -> np.ndarray:
    """Render semi-transparent zone polygons and labels on a BGR frame."""
    h, w = frame.shape[:2]
    overlay = frame.copy()

    for zone in zones:
        if not zone.enabled or len(zone.points) < 3:
            continue
        poly = scaled_polygon(zone.points, w, h)
        metric = metrics_by_id.get(zone.id)
        if metric and metric.status == "critical":
            color_bgr = (68, 68, 239)
        elif metric and metric.status == "warning":
            color_bgr = (11, 158, 245)
        else:
            color_bgr = hex_to_bgr(zone.color)

        cv2.fillPoly(overlay, [poly], color_bgr)
        cv2.polylines(frame, [poly], isClosed=True, color=color_bgr, thickness=2, lineType=cv2.LINE_AA)

        anchor = tuple(poly[0])
        label = f"{zone.name}: {metric.count if metric else 0}/{zone.critical_threshold}"
        (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.55, 2)
        lx = max(4, min(w - tw - 12, anchor[0]))
        ly = max(th + 10, min(h - 6, anchor[1] - 6))
        cv2.rectangle(frame, (lx - 4, ly - th - 6), (lx + tw + 6, ly + 4), (15, 23, 42), -1)
        cv2.putText(frame, label, (lx, ly), cv2.FONT_HERSHEY_SIMPLEX, 0.55, color_bgr, 2, cv2.LINE_AA)

    return cv2.addWeighted(overlay, 0.16, frame, 0.84, 0)
