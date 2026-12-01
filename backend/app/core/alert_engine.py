"""Hysteresis and cooldown state machine for crowd alertness incidents."""

from __future__ import annotations

from dataclasses import dataclass
from app.core.surge_detector import SurgeMetrics
from app.core.zones import ZoneMetric


@dataclass(slots=True)
class AlertCandidate:
    """Alert event emitted once sustain window & cooldown rules pass."""

    zone_id: int | None
    zone_name: str | None
    alert_type: str
    severity: str  # warning | critical
    message: str
    metric_value: float
    threshold_value: float


class AlertEngine:
    """Prevents alert flickering using sustain-duration and cooldown gating."""

    def __init__(self) -> None:
        self._condition_since: dict[tuple[str, int | None], float] = {}
        self._last_fired: dict[tuple[str, int | None], tuple[float, str]] = {}

    def reset(self) -> None:
        self._condition_since.clear()
        self._last_fired.clear()

    def evaluate(
        self,
        *,
        zone_metrics: list[ZoneMetric],
        surge_metrics: SurgeMetrics,
        surge_threshold: float,
        bottleneck_speed_threshold: float,
        sustain_seconds: float,
        cooldown_seconds: float,
        now: float,
    ) -> list[AlertCandidate]:
        """Evaluate current frame state and return any newly triggered alerts."""
        active_conditions: dict[tuple[str, int | None], AlertCandidate] = {}

        for zm in zone_metrics:
            if zm.status == "critical":
                active_conditions[("ZONE_CAPACITY", zm.zone_id)] = AlertCandidate(
                    zone_id=zm.zone_id,
                    zone_name=zm.zone_name,
                    alert_type="ZONE_CRITICAL",
                    severity="critical",
                    message=f"{zm.zone_name} exceeded critical capacity ({zm.count}/{zm.critical_threshold} people).",
                    metric_value=float(zm.count),
                    threshold_value=float(zm.critical_threshold),
                )
            elif zm.status == "warning":
                active_conditions[("ZONE_CAPACITY", zm.zone_id)] = AlertCandidate(
                    zone_id=zm.zone_id,
                    zone_name=zm.zone_name,
                    alert_type="ZONE_WARNING",
                    severity="warning",
                    message=f"{zm.zone_name} reached warning occupancy ({zm.count}/{zm.warning_threshold} people).",
                    metric_value=float(zm.count),
                    threshold_value=float(zm.warning_threshold),
                )

            # Bottleneck stagnation: crowded zone with near-zero movement speed
            zone_speed = surge_metrics.zone_speeds.get(zm.zone_id, 0.0)
            if zm.count >= zm.warning_threshold and len(zm.track_ids) >= 2 and zone_speed < bottleneck_speed_threshold:
                active_conditions[("BOTTLENECK_RISK", zm.zone_id)] = AlertCandidate(
                    zone_id=zm.zone_id,
                    zone_name=zm.zone_name,
                    alert_type="BOTTLENECK_RISK",
                    severity="critical" if zm.status == "critical" else "warning",
                    message=f"Stagnant crowd bottleneck in {zm.zone_name} ({zm.count} people, low flow speed).",
                    metric_value=round(zone_speed, 4),
                    threshold_value=round(bottleneck_speed_threshold, 4),
                )

        if surge_metrics.surge_index >= surge_threshold:
            crit_level = min(98.0, surge_threshold + 15.0)
            sev = "critical" if surge_metrics.surge_index >= crit_level else "warning"
            active_conditions[("MOTION_SURGE", None)] = AlertCandidate(
                zone_id=None,
                zone_name="Global Frame",
                alert_type="MOTION_SURGE",
                severity=sev,
                message=f"Sudden crowd motion surge detected (Surge Index {surge_metrics.surge_index:.0f}/100).",
                metric_value=float(surge_metrics.surge_index),
                threshold_value=float(surge_threshold),
            )

        # Clear sustain timers for conditions that dropped
        for key in list(self._condition_since.keys()):
            if key not in active_conditions:
                del self._condition_since[key]

        triggered: list[AlertCandidate] = []
        for key, candidate in active_conditions.items():
            started_at = self._condition_since.setdefault(key, now)
            if (now - started_at) < sustain_seconds:
                continue

            last = self._last_fired.get(key)
            if last is not None:
                last_time, last_sev = last
                escalated = last_sev == "warning" and candidate.severity == "critical"
                if not escalated and (now - last_time) < cooldown_seconds:
                    continue

            self._last_fired[key] = (now, candidate.severity)
            triggered.append(candidate)

        return triggered
