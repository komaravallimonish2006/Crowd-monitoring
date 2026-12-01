"""Decaying spatial Gaussian density heatmap accumulator and renderer."""

from __future__ import annotations

import cv2
import numpy as np

from app.core.detector import PersonDetection


class DensityHeatmap:
    """Maintains a smooth temporal spatial density grid over crowd frames."""

    def __init__(self, grid_width: int = 320, grid_height: int = 180) -> None:
        self._grid_w = grid_width
        self._grid_h = grid_height
        self._grid = np.zeros((grid_height, grid_width), dtype=np.float32)
        self._ema_peak = 3.0

    def reset(self) -> None:
        self._grid.fill(0.0)
        self._ema_peak = 3.0

    def update(
        self,
        detections: list[PersonDetection],
        decay: float = 0.90,
        radius: int = 28,
    ) -> None:
        """Decay existing heatmap and add weighted blobs at current crowd positions."""
        self._grid *= float(np.clip(decay, 0.5, 0.99))

        if detections:
            impulse = np.zeros((self._grid_h, self._grid_w), dtype=np.float32)
            scaled_radius = max(4, int(radius * (self._grid_w / 640.0)))
            sigma = max(2.0, scaled_radius * 0.55)
            ksize = (scaled_radius * 2 + 1) | 1

            for det in detections:
                gx = int(np.clip(round(det.foot_norm[0] * (self._grid_w - 1)), 0, self._grid_w - 1))
                gy = int(np.clip(round(det.foot_norm[1] * (self._grid_h - 1)), 0, self._grid_h - 1))
                impulse[gy, gx] += 1.0

            blurred = cv2.GaussianBlur(impulse, (ksize, ksize), sigmaX=sigma, sigmaY=sigma)
            peak_val = float(blurred.max())
            if peak_val > 1e-6:
                blurred /= max(peak_val, 0.02)
            self._grid += blurred

        current_max = float(self._grid.max())
        self._ema_peak = max(1.5, 0.94 * self._ema_peak + 0.06 * current_max)

    def render_overlay(self, frame: np.ndarray, alpha: float = 0.48) -> np.ndarray:
        """Blend thermal heatmap onto the BGR frame only where crowd density exists."""
        if float(self._grid.max()) <= 0.02:
            return frame

        h, w = frame.shape[:2]
        norm = np.clip(self._grid / max(self._ema_peak, 1.0), 0.0, 1.0)
        norm_u8 = (norm * 255).astype(np.uint8)
        resized = cv2.resize(norm_u8, (w, h), interpolation=cv2.INTER_LINEAR)
        colored = cv2.applyColorMap(resized, cv2.COLORMAP_JET)

        mask = (resized.astype(np.float32) / 255.0)
        mask = np.clip((mask - 0.08) / 0.92, 0.0, 1.0) * alpha
        mask_3 = mask[:, :, np.newaxis]

        blended = frame.astype(np.float32) * (1.0 - mask_3) + colored.astype(np.float32) * mask_3
        return np.clip(blended, 0, 255).astype(np.uint8)
