"""YOLO person detector, ByteTrack tracking wrapper, and privacy blur helper."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from pathlib import Path
from threading import Lock
import cv2
import numpy as np

from app.config import MODELS_DIR

logger = logging.getLogger(__name__)


@dataclass(slots=True)
class PersonDetection:
    """Single tracked person detection in pixel and normalized coordinates."""

    track_id: int
    bbox: tuple[int, int, int, int]
    confidence: float
    center_norm: tuple[float, float]
    foot_norm: tuple[float, float]


class CrowdDetector:
    """Lazy-loading Ultralytics YOLO + ByteTrack detector with thread-safe model switching."""

    def __init__(self, model_name: str = "yolov8n.pt") -> None:
        self._model_name = model_name
        self._model = None
        self._lock = Lock()
        self._tracking_supported = True

    def _resolve_model_source(self, model_name: str) -> str:
        MODELS_DIR.mkdir(parents=True, exist_ok=True)
        if Path(model_name).name == model_name:
            return str(MODELS_DIR / model_name)
        return model_name

    def _load_model_unlocked(self, model_name: str) -> None:
        from ultralytics import YOLO  # noqa: WPS433

        source = self._resolve_model_source(model_name)
        logger.info("Loading YOLO model: %s", source)
        self._model = YOLO(source)
        self._model_name = model_name
        self._tracking_supported = True

    @property
    def is_loaded(self) -> bool:
        return self._model is not None

    def ensure_model(self, model_name: str) -> None:
        with self._lock:
            if self._model is None or self._model_name != model_name:
                self._load_model_unlocked(model_name)

    def reset_tracker(self) -> None:
        with self._lock:
            if self._model is not None and hasattr(self._model, "predictor") and self._model.predictor is not None:
                try:
                    self._model.predictor.trackers = None
                except Exception:
                    pass

    def detect_and_track(
        self,
        frame: np.ndarray,
        *,
        model_name: str = "yolov8n.pt",
        confidence: float = 0.35,
        inference_width: int = 640,
    ) -> list[PersonDetection]:
        """Run person detection + ByteTrack tracking on a BGR OpenCV frame."""
        if frame is None or frame.size == 0:
            return []

        height, width = frame.shape[:2]
        if height == 0 or width == 0:
            return []

        with self._lock:
            if self._model is None or self._model_name != model_name:
                self._load_model_unlocked(model_name)

            assert self._model is not None
            if self._tracking_supported:
                try:
                    results = self._model.track(
                        frame,
                        classes=[0],
                        conf=confidence,
                        imgsz=inference_width,
                        tracker="bytetrack.yaml",
                        persist=True,
                        verbose=False,
                    )
                except Exception as exc:
                    logger.warning("ByteTrack unavailable (%s); falling back to detection-only mode.", exc)
                    self._tracking_supported = False
                    results = self._model.predict(
                        frame,
                        classes=[0],
                        conf=confidence,
                        imgsz=inference_width,
                        verbose=False,
                    )
            else:
                results = self._model.predict(
                    frame,
                    classes=[0],
                    conf=confidence,
                    imgsz=inference_width,
                    verbose=False,
                )

        if not results or results[0].boxes is None or len(results[0].boxes) == 0:
            return []

        boxes = results[0].boxes
        xyxy_arr = boxes.xyxy.cpu().numpy()
        conf_arr = boxes.conf.cpu().numpy()
        ids_arr = boxes.id.int().cpu().numpy() if boxes.id is not None else None

        detections: list[PersonDetection] = []
        for idx, (coords, score) in enumerate(zip(xyxy_arr, conf_arr)):
            x1 = max(0, min(width - 1, int(coords[0])))
            y1 = max(0, min(height - 1, int(coords[1])))
            x2 = max(x1 + 1, min(width, int(coords[2])))
            y2 = max(y1 + 1, min(height, int(coords[3])))

            cx = ((x1 + x2) * 0.5) / width
            cy = ((y1 + y2) * 0.5) / height
            fx = cx
            fy = y2 / height
            track_id = int(ids_arr[idx]) if ids_arr is not None else -(idx + 1)

            detections.append(
                PersonDetection(
                    track_id=track_id,
                    bbox=(x1, y1, x2, y2),
                    confidence=float(score),
                    center_norm=(float(cx), float(cy)),
                    foot_norm=(float(fx), float(fy)),
                )
            )
        return detections


def apply_privacy_blur(frame: np.ndarray, detections: list[PersonDetection]) -> np.ndarray:
    """Blur upper-head portion of detected person boxes in place."""
    h, w = frame.shape[:2]
    for det in detections:
        x1, y1, x2, y2 = det.bbox
        box_h = y2 - y1
        box_w = x2 - x1
        if box_h < 12 or box_w < 12:
            continue
        head_y2 = min(h, y1 + max(10, int(box_h * 0.34)))
        rx1 = max(0, x1)
        ry1 = max(0, y1)
        rx2 = min(w, x2)
        if rx2 <= rx1 or head_y2 <= ry1:
            continue
        roi = frame[ry1:head_y2, rx1:rx2]
        k = max(15, (min(box_w, head_y2 - ry1) // 3) | 1)
        frame[ry1:head_y2, rx1:rx2] = cv2.GaussianBlur(roi, (k, k), 0)
    return frame
