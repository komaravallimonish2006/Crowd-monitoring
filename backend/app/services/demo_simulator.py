"""Built-in simulated crowd scenario generator for instant zero-setup demos."""

from __future__ import annotations

import math
import random
import time
from dataclasses import dataclass
import cv2
import numpy as np

from app.core.detector import PersonDetection


@dataclass
class _SimAgent:
    track_id: int
    x: float
    y: float
    vx: float
    vy: float
    color: tuple[int, int, int]
    role: str  # flow | loiter | surge


class DemoCrowdSimulator:
    """Generates an animated multi-zone crowd feed with periodic overcrowding & surge events."""

    def __init__(self, width: int = 960, height: int = 540) -> None:
        self.width = width
        self.height = height
        self._rng = random.Random(42)
        self._start_time = time.monotonic()
        self._agents: list[_SimAgent] = []
        self._init_agents()

    def _init_agents(self) -> None:
        self._agents.clear()
        palette = [
            (226, 232, 240),
            (186, 230, 253),
            (253, 230, 138),
            (196, 181, 253),
            (167, 243, 208),
        ]
        # Left zone (Entry Gate A): denser loitering / gathering crowd
        for idx in range(1, 13):
            self._agents.append(
                _SimAgent(
                    track_id=idx,
                    x=self._rng.uniform(0.10, 0.42),
                    y=self._rng.uniform(0.32, 0.82),
                    vx=self._rng.uniform(-0.025, 0.025),
                    vy=self._rng.uniform(-0.02, 0.02),
                    color=palette[idx % len(palette)],
                    role="loiter" if idx <= 8 else "flow",
                )
            )
        # Right zone (Main Corridor): steady directional traffic + periodic surge
        for idx in range(13, 23):
            self._agents.append(
                _SimAgent(
                    track_id=idx,
                    x=self._rng.uniform(0.55, 0.90),
                    y=self._rng.uniform(0.28, 0.82),
                    vx=self._rng.uniform(0.03, 0.06) * (1 if idx % 2 == 0 else -1),
                    vy=self._rng.uniform(-0.02, 0.02),
                    color=palette[idx % len(palette)],
                    role="surge" if idx >= 17 else "flow",
                )
            )

    def reset(self) -> None:
        self._start_time = time.monotonic()
        self._init_agents()

    def next_frame(self, dt: float = 0.067) -> tuple[np.ndarray, list[PersonDetection]]:
        """Advance crowd simulation by dt seconds and return BGR frame + detections."""
        elapsed = time.monotonic() - self._start_time
        # Every 24s cycle: 0-12s normal/crowding, 12-18s high-velocity surge wave, 18-24s recovery
        cycle_pos = elapsed % 24.0
        surge_active = 12.0 <= cycle_pos <= 18.0
        crowding_wave = 5.0 <= cycle_pos <= 15.0

        frame = np.zeros((self.height, self.width, 3), dtype=np.uint8)
        frame[:] = (22, 27, 38)

        # Draw stylized architectural floor grid & walkways
        for gx in range(0, self.width, 48):
            cv2.line(frame, (gx, 0), (gx, self.height), (30, 38, 54), 1)
        for gy in range(0, self.height, 48):
            cv2.line(frame, (0, gy), (self.width, gy), (30, 38, 54), 1)

        # Simulated structural barriers
        cv2.rectangle(frame, (0, 0), (self.width, 74), (15, 20, 30), -1)
        cv2.putText(
            frame,
            "SIMULATED CROWD FEED  |  CONCOURSE CAM-01",
            (20, 44),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.7,
            (148, 163, 184),
            2,
            cv2.LINE_AA,
        )
        phase_text = "PHASE: MOTION SURGE WAVE" if surge_active else ("PHASE: PEAK INFLOW" if crowding_wave else "PHASE: NORMAL FLOW")
        phase_color = (68, 68, 239) if surge_active else ((11, 158, 245) if crowding_wave else (129, 211, 52))
        cv2.putText(frame, phase_text, (self.width - 330, 44), cv2.FONT_HERSHEY_SIMPLEX, 0.58, phase_color, 2, cv2.LINE_AA)

        detections: list[PersonDetection] = []
        active_limit = len(self._agents) if crowding_wave else len(self._agents) - 5

        for idx, agent in enumerate(self._agents[:active_limit]):
            speed_mult = 4.2 if (surge_active and agent.role == "surge") else (2.4 if surge_active else 1.0)
            if agent.role == "loiter" and crowding_wave and not surge_active:
                # Slow down inside Entry Gate A to simulate bottleneck congestion
                speed_mult = 0.25

            agent.x += agent.vx * speed_mult * dt
            agent.y += agent.vy * speed_mult * dt

            if surge_active and self._rng.random() < 0.15:
                angle = self._rng.uniform(0, math.tau)
                agent.vx = math.cos(angle) * 0.08
                agent.vy = math.sin(angle) * 0.07

            # Keep Entry Gate agents mostly on left half and Corridor agents on right half
            min_x, max_x = (0.07, 0.44) if agent.track_id <= 12 else (0.54, 0.93)
            if agent.x < min_x or agent.x > max_x:
                agent.vx *= -1
                agent.x = max(min_x, min(max_x, agent.x))
            if agent.y < 0.24 or agent.y > 0.87:
                agent.vy *= -1
                agent.y = max(0.24, min(0.87, agent.y))

            px = int(agent.x * self.width)
            py = int(agent.y * self.height)
            person_w = 34
            person_h = 72
            x1 = max(0, px - person_w // 2)
            y1 = max(75, py - person_h)
            x2 = min(self.width - 1, px + person_w // 2)
            y2 = min(self.height - 1, py)

            # Draw floor shadow + stylized silhouette
            cv2.ellipse(frame, (px, y2), (14, 6), 0, 0, 360, (12, 16, 24), -1)
            cv2.rectangle(frame, (x1 + 5, y1 + 22), (x2 - 5, y2 - 14), agent.color, -1)
            cv2.line(frame, (px - 5, y2 - 14), (px - 6, y2), (100, 116, 139), 4)
            cv2.line(frame, (px + 5, y2 - 14), (px + 6, y2), (100, 116, 139), 4)
            cv2.circle(frame, (px, y1 + 12), 9, (226, 200, 175), -1)

            cx = ((x1 + x2) * 0.5) / self.width
            cy = ((y1 + y2) * 0.5) / self.height
            detections.append(
                PersonDetection(
                    track_id=agent.track_id,
                    bbox=(x1, y1, x2, y2),
                    confidence=0.94,
                    center_norm=(cx, cy),
                    foot_norm=(cx, y2 / self.height),
                )
            )

        return frame, detections
