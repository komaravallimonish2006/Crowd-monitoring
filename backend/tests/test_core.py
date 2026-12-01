"""Unit tests for zone geometry, density heatmap, motion surge, and alert state machine."""

from __future__ import annotations

import numpy as np

from app.core.alert_engine import AlertEngine
from app.core.detector import PersonDetection, apply_privacy_blur
from app.core.heatmap import DensityHeatmap
from app.core.surge_detector import SurgeDetector, SurgeMetrics
from app.core.zones import ZoneDefinition, ZoneMetric, evaluate_zones


def _make_det(track_id: int, cx: float, cy: float) -> PersonDetection:
    w, h = 1000, 500
    bw, bh = 40, 80
    x1 = int(cx * w - bw / 2)
    y2 = int(cy * h)
    y1 = max(0, y2 - bh)
    x2 = min(w, x1 + bw)
    return PersonDetection(
        track_id=track_id,
        bbox=(x1, y1, x2, y2),
        confidence=0.9,
        center_norm=(cx, (y1 + y2) / (2 * h)),
        foot_norm=(cx, cy),
    )


def test_zone_containment_and_thresholds():
    zones = [
        ZoneDefinition(
            id=1,
            name="Gate A",
            points=[(0.1, 0.1), (0.4, 0.1), (0.4, 0.9), (0.1, 0.9)],
            color="#38bdf8",
            warning_threshold=2,
            critical_threshold=3,
            enabled=True,
        ),
        ZoneDefinition(
            id=2,
            name="Disabled Zone",
            points=[(0.5, 0.1), (0.9, 0.1), (0.9, 0.9), (0.5, 0.9)],
            color="#a855f7",
            warning_threshold=1,
            critical_threshold=2,
            enabled=False,
        ),
    ]
    detections = [
        _make_det(1, 0.20, 0.50),
        _make_det(2, 0.25, 0.60),
        _make_det(3, 0.30, 0.70),
        _make_det(4, 0.80, 0.50),  # outside Gate A, inside disabled Zone 2
    ]

    metrics = evaluate_zones(detections, zones, frame_width=1000, frame_height=500)
    assert len(metrics) == 1
    m = metrics[0]
    assert m.zone_id == 1
    assert m.count == 3
    assert m.status == "critical"
    assert m.track_ids == [1, 2, 3]


def test_density_heatmap_decays_and_renders():
    heatmap = DensityHeatmap(grid_width=160, grid_height=90)
    dets = [_make_det(1, 0.5, 0.5), _make_det(2, 0.52, 0.52)]
    heatmap.update(dets, decay=0.9, radius=24)
    peak_after_add = float(heatmap._grid.max())
    assert peak_after_add > 0.5

    frame = np.zeros((360, 640, 3), dtype=np.uint8)
    rendered = heatmap.render_overlay(frame)
    assert rendered.shape == frame.shape
    assert int(rendered.sum()) > 0

    heatmap.update([], decay=0.5, radius=24)
    assert float(heatmap._grid.max()) < peak_after_add


def test_surge_detector_spikes_on_sudden_motion():
    surge = SurgeDetector()
    zone_metrics = [
        ZoneMetric(
            zone_id=1,
            zone_name="Gate A",
            color="#38bdf8",
            count=3,
            warning_threshold=5,
            critical_threshold=10,
            occupancy_pct=30.0,
            status="normal",
            track_ids=[1, 2, 3],
        )
    ]

    # Calm baseline movement
    t = 0.0
    for step in range(12):
        t += 0.1
        frame = np.full((180, 320, 3), 30, dtype=np.uint8)
        dets = [_make_det(i + 1, 0.2 + step * 0.002, 0.3 + i * 0.1) for i in range(3)]
        calm_metrics = surge.update(frame, dets, zone_metrics, timestamp=t)

    # Sudden chaotic burst
    for step in range(6):
        t += 0.1
        frame = np.full((180, 320, 3), 30, dtype=np.uint8)
        dets = [
            _make_det(1, 0.25 + step * 0.06, 0.3),
            _make_det(2, 0.25 - step * 0.05, 0.5 + step * 0.04),
            _make_det(3, 0.25 + step * 0.04, 0.7 - step * 0.05),
        ]
        burst_metrics = surge.update(frame, dets, zone_metrics, timestamp=t)

    assert burst_metrics.surge_index > calm_metrics.surge_index
    assert burst_metrics.surge_index > 25.0


def test_alert_engine_sustain_cooldown_and_escalation():
    engine = AlertEngine()
    surge_calm = SurgeMetrics(surge_index=10.0, avg_speed=0.05, p90_speed=0.08, directional_chaos=0.1, flow_energy=0.2, zone_speeds={1: 0.05})
    warn_zone = [
        ZoneMetric(
            zone_id=1,
            zone_name="Entry Gate",
            color="#38bdf8",
            count=8,
            warning_threshold=8,
            critical_threshold=14,
            occupancy_pct=57.1,
            status="warning",
            track_ids=[1, 2],
        )
    ]

    # Before sustain duration (2.0s), nothing fires
    assert engine.evaluate(
        zone_metrics=warn_zone,
        surge_metrics=surge_calm,
        surge_threshold=65.0,
        bottleneck_speed_threshold=0.015,
        sustain_seconds=2.0,
        cooldown_seconds=20.0,
        now=10.0,
    ) == []

    # After 2.5s sustained, warning fires once
    fired = engine.evaluate(
        zone_metrics=warn_zone,
        surge_metrics=surge_calm,
        surge_threshold=65.0,
        bottleneck_speed_threshold=0.015,
        sustain_seconds=2.0,
        cooldown_seconds=20.0,
        now=12.5,
    )
    assert len(fired) == 1
    assert fired[0].alert_type == "ZONE_WARNING"

    # Cooldown prevents duplicate warning at t=15s
    assert engine.evaluate(
        zone_metrics=warn_zone,
        surge_metrics=surge_calm,
        surge_threshold=65.0,
        bottleneck_speed_threshold=0.015,
        sustain_seconds=2.0,
        cooldown_seconds=20.0,
        now=15.0,
    ) == []

    # Severity escalation from warning -> critical bypasses cooldown
    crit_zone = [
        ZoneMetric(
            zone_id=1,
            zone_name="Entry Gate",
            color="#38bdf8",
            count=15,
            warning_threshold=8,
            critical_threshold=14,
            occupancy_pct=107.1,
            status="critical",
            track_ids=[1, 2],
        )
    ]
    escalated = engine.evaluate(
        zone_metrics=crit_zone,
        surge_metrics=surge_calm,
        surge_threshold=65.0,
        bottleneck_speed_threshold=0.015,
        sustain_seconds=2.0,
        cooldown_seconds=20.0,
        now=16.0,
    )
    assert len(escalated) == 1
    assert escalated[0].alert_type == "ZONE_CRITICAL"


def test_privacy_blur_modifies_head_region():
    frame = np.zeros((200, 200, 3), dtype=np.uint8)
    frame[20:140, 80:120] = 200
    frame[25:45, 90:110] = 40  # distinct dark feature in head box
    det = PersonDetection(
        track_id=1,
        bbox=(80, 20, 120, 140),
        confidence=0.95,
        center_norm=(0.5, 0.4),
        foot_norm=(0.5, 0.7),
    )
    before = frame.copy()
    apply_privacy_blur(frame, [det])
    assert not np.array_equal(frame[20:60, 80:120], before[20:60, 80:120])
