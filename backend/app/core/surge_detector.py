"""Dual-signal crowd motion-surge, velocity chaos, and optical flow analyzer."""

from __future__ import annotations

from collections import deque
from dataclasses import dataclass, field
import math
import cv2
import numpy as np

from app.core.detector import PersonDetection
from app.core.zones import ZoneMetric


@dataclass(slots=True)
class SurgeMetrics:
    """Motion and anomaly telemetry computed for one frame."""

    surge_index: float
    avg_speed: float
    p90_speed: float
    directional_chaos: float
    flow_energy: float
    zone_speeds: dict[int, float] = field(default_factory=dict)


class SurgeDetector:
    """Combines tracked person velocity vectors and Farneback optical flow."""

    def __init__(self) -> None:
        self._prev_positions: dict[int, tuple[float, float, float]] = {}
        self._prev_gray: np.ndarray | None = None
        self._baseline_speeds: deque[float] = deque(maxlen=45)
        self._smoothed_surge: float = 0.0

    def reset(self) -> None:
        self._prev_positions.clear()
        self._prev_gray = None
        self._baseline_speeds.clear()
        self._smoothed_surge = 0.0

    def update(
        self,
        frame: np.ndarray,
        detections: list[PersonDetection],
        zone_metrics: list[ZoneMetric],
        timestamp: float,
    ) -> SurgeMetrics:
        """Compute normalized motion speed, directional dispersion, and Surge Index (0-100)."""
        per_track_speed: dict[int, float] = {}
        vectors: list[tuple[float, float]] = []

        for det in detections:
            tid = det.track_id
            if tid < 0:
                continue
            cx, cy = det.center_norm
            prev = self._prev_positions.get(tid)
            if prev is not None:
                px, py, pt = prev
                dt = max(0.02, timestamp - pt)
                dx = cx - px
                dy = cy - py
                dist = math.hypot(dx, dy)
                speed = dist / dt
                # Ignore impossible single-frame ID jumps (> 0.9 frame diagonal/sec)
                if speed <= 0.9:
                    per_track_speed[tid] = speed
                    if dist > 0.002:
                        vectors.append((dx / dist, dy / dist))
            self._prev_positions[tid] = (cx, cy, timestamp)

        # Prune stale track entries older than 3 seconds
        stale = [tid for tid, (_, _, pt) in self._prev_positions.items() if (timestamp - pt) > 3.0]
        for tid in stale:
            del self._prev_positions[tid]

        speeds = list(per_track_speed.values())
        avg_speed = float(np.mean(speeds)) if speeds else 0.0
        p90_speed = float(np.percentile(speeds, 90)) if speeds else 0.0

        # Directional chaos: 0 = aligned parallel flow, 1 = scattered/chaotic vectors
        if len(vectors) >= 3:
            mean_vx = float(np.mean([v[0] for v in vectors]))
            mean_vy = float(np.mean([v[1] for v in vectors]))
            alignment = math.hypot(mean_vx, mean_vy)
            directional_chaos = float(np.clip(1.0 - alignment, 0.0, 1.0))
        else:
            directional_chaos = 0.0

        # Dense Optical Flow fallback on downscaled grayscale frame
        flow_energy = 0.0
        if frame is not None and frame.size > 0:
            small_gray = cv2.resize(cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY), (160, 90))
            if self._prev_gray is not None and self._prev_gray.shape == small_gray.shape:
                flow = cv2.calcOpticalFlowFarneback(
                    self._prev_gray,
                    small_gray,
                    None,
                    pyr_scale=0.5,
                    levels=2,
                    winsize=13,
                    iterations=2,
                    poly_n=5,
                    poly_sigma=1.1,
                    flags=0,
                )
                mag, _ = cv2.cartToPolar(flow[..., 0], flow[..., 1])
                flow_energy = float(np.percentile(mag, 95))
            self._prev_gray = small_gray

        # Combine baseline spike + absolute energy + directional chaos into Surge Index (0-100)
        combined_motion = max(p90_speed * 180.0, flow_energy * 8.5)
        baseline = float(np.median(self._baseline_speeds)) if len(self._baseline_speeds) >= 8 else max(8.0, combined_motion * 0.7)
        spike_ratio = max(0.0, (combined_motion - baseline) / max(baseline, 6.0))

        raw_surge = (
            min(55.0, combined_motion * 0.72)
            + min(30.0, spike_ratio * 24.0)
            + (directional_chaos * 15.0 if combined_motion > 12.0 else 0.0)
        )
        raw_surge = float(np.clip(raw_surge, 0.0, 100.0))
        self._smoothed_surge = float(np.clip(0.65 * self._smoothed_surge + 0.35 * raw_surge, 0.0, 100.0))

        # Only adapt baseline during calmer periods so sudden surges remain anomalous
        if self._smoothed_surge < 70.0:
            self._baseline_speeds.append(combined_motion)

        # Compute per-zone mean track speed for bottleneck stagnation detection
        zone_speeds: dict[int, float] = {}
        for zm in zone_metrics:
            z_vals = [per_track_speed[tid] for tid in zm.track_ids if tid in per_track_speed]
            zone_speeds[zm.zone_id] = float(np.mean(z_vals)) if z_vals else 0.0

        return SurgeMetrics(
            surge_index=round(self._smoothed_surge, 1),
            avg_speed=round(avg_speed, 4),
            p90_speed=round(p90_speed, 4),
            directional_chaos=round(directional_chaos, 3),
            flow_energy=round(flow_energy, 3),
            zone_speeds=zone_speeds,
        )
