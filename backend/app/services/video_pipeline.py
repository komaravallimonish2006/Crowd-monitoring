"""Threaded video/webcam ingestion, CV inference loop, and telemetry broadcast state."""

from __future__ import annotations

import json
import logging
import time
from datetime import datetime, timezone
from threading import Event, Lock, Thread
import cv2
import numpy as np

from app.config import SNAPSHOTS_DIR, ensure_data_dirs, settings_store
from app.core.alert_engine import AlertCandidate, AlertEngine
from app.core.detector import CrowdDetector, PersonDetection, apply_privacy_blur
from app.core.heatmap import DensityHeatmap
from app.core.surge_detector import SurgeDetector, SurgeMetrics
from app.core.zones import ZoneDefinition, ZoneMetric, draw_zones, evaluate_zones
from app.db.database import session_scope
from app.db.models import AlertRecord, MonitorSession, TelemetryPoint, Zone
from app.services.demo_simulator import DemoCrowdSimulator

logger = logging.getLogger(__name__)


class VideoPipeline:
    """Manages active video/webcam/demo capture and real-time CV inference."""

    def __init__(self) -> None:
        self._detector = CrowdDetector()
        self._heatmap = DensityHeatmap()
        self._surge = SurgeDetector()
        self._alert_engine = AlertEngine()
        self._demo_sim = DemoCrowdSimulator()

        self._lock = Lock()
        self._stop_event = Event()
        self._worker: Thread | None = None

        self._source_type: str = "idle"
        self._source_name: str = "No active source"
        self._video_path: str | None = None
        self._camera_index: int = 0
        self._session_id: int | None = None
        self._last_error: str | None = None

        self._latest_annotated_jpeg: bytes | None = None
        self._latest_clean_jpeg: bytes | None = None
        self._frame_seq: int = 0
        self._latest_telemetry: dict = self._idle_telemetry()

        # Browser webcam frame staging
        self._browser_lock = Lock()
        self._browser_frame: np.ndarray | None = None
        self._browser_seq: int = 0

    def warmup_model_async(self) -> None:
        """Pre-load the configured YOLO checkpoint in a background thread."""
        def _load() -> None:
            try:
                cfg = settings_store.get()
                self._detector.ensure_model(cfg.model_name)
            except Exception as exc:
                logger.warning("Background YOLO warmup skipped/failed: %s", exc)

        Thread(target=_load, daemon=True, name="crowdguard-model-warmup").start()

    def _idle_telemetry(self) -> dict:
        return {
            "active": False,
            "source_type": "idle",
            "source_name": "No active source",
            "session_id": None,
            "model_ready": self._detector.is_loaded,
            "fps": 0.0,
            "total_count": 0,
            "surge_index": 0.0,
            "avg_speed": 0.0,
            "directional_chaos": 0.0,
            "risk_level": "normal",
            "frame_width": 0,
            "frame_height": 0,
            "zones": [],
            "new_alerts": [],
            "error": self._last_error,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

    def get_status(self) -> dict:
        with self._lock:
            return dict(self._latest_telemetry)

    def get_latest_packet(self, last_seq: int) -> tuple[int, dict, bytes | None]:
        with self._lock:
            if self._frame_seq == last_seq:
                return self._frame_seq, dict(self._latest_telemetry), None
            return self._frame_seq, dict(self._latest_telemetry), self._latest_annotated_jpeg

    def get_clean_snapshot(self) -> bytes | None:
        with self._lock:
            if self._latest_clean_jpeg is not None:
                return self._latest_clean_jpeg
        # Return a crisp placeholder frame so Zone Studio always has a canvas
        placeholder = np.zeros((540, 960, 3), dtype=np.uint8)
        placeholder[:] = (15, 23, 42)
        for gx in range(0, 960, 60):
            cv2.line(placeholder, (gx, 0), (gx, 540), (30, 41, 59), 1)
        for gy in range(0, 540, 60):
            cv2.line(placeholder, (0, gy), (960, gy), (30, 41, 59), 1)
        cv2.putText(
            placeholder,
            "Start a Video, Webcam, or Demo stream to capture a live reference frame",
            (95, 270),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.68,
            (148, 163, 184),
            2,
            cv2.LINE_AA,
        )
        ok, buf = cv2.imencode(".jpg", placeholder)
        return buf.tobytes() if ok else None

    def push_browser_frame(self, jpeg_bytes: bytes) -> None:
        arr = np.frombuffer(jpeg_bytes, dtype=np.uint8)
        frame = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if frame is None:
            return
        with self._browser_lock:
            self._browser_frame = frame
            self._browser_seq += 1

    def start_video(self, video_path: str, display_name: str) -> dict:
        cap = cv2.VideoCapture(video_path)
        if not cap.isOpened():
            cap.release()
            raise ValueError("Unable to open uploaded video file with OpenCV.")
        cap.release()
        return self._start_session(
            source_type="video",
            source_name=display_name,
            video_path=video_path,
        )

    def start_local_camera(self, camera_index: int = 0) -> dict:
        cap = cv2.VideoCapture(camera_index)
        if not cap.isOpened():
            cap.release()
            raise ValueError(f"Local camera index {camera_index} is unavailable on this machine.")
        cap.release()
        return self._start_session(
            source_type="local_webcam",
            source_name=f"Local Camera #{camera_index}",
            camera_index=camera_index,
        )

    def start_browser_webcam(self) -> dict:
        with self._browser_lock:
            self._browser_frame = None
            self._browser_seq = 0
        return self._start_session(
            source_type="browser_webcam",
            source_name="Browser Webcam",
        )

    def start_demo(self) -> dict:
        self._demo_sim.reset()
        return self._start_session(
            source_type="demo",
            source_name="Simulated Concourse Demo",
        )

    def stop(self) -> dict:
        worker = None
        session_id = None
        with self._lock:
            self._stop_event.set()
            worker = self._worker
            session_id = self._session_id

        if worker is not None and worker.is_alive():
            worker.join(timeout=3.0)

        if session_id is not None:
            self._close_session_in_db(session_id)

        with self._lock:
            self._worker = None
            self._source_type = "idle"
            self._source_name = "No active source"
            self._session_id = None
            self._latest_annotated_jpeg = None
            self._latest_telemetry = self._idle_telemetry()
            self._frame_seq += 1
            return dict(self._latest_telemetry)

    def _start_session(
        self,
        *,
        source_type: str,
        source_name: str,
        video_path: str | None = None,
        camera_index: int = 0,
    ) -> dict:
        self.stop()

        ensure_data_dirs()
        with session_scope() as db:
            # Close any stale unclosed sessions from previous crashes
            open_sessions = db.query(MonitorSession).filter(MonitorSession.ended_at.is_(None)).all()
            now = datetime.now(timezone.utc)
            for stale in open_sessions:
                stale.ended_at = now
            new_sess = MonitorSession(
                source_type=source_type,
                source_name=source_name,
            )
            db.add(new_sess)
            db.flush()
            session_id = new_sess.id

        self._detector.reset_tracker()
        self._heatmap.reset()
        self._surge.reset()
        self._alert_engine.reset()

        with self._lock:
            self._stop_event.clear()
            self._last_error = None
            self._source_type = source_type
            self._source_name = source_name
            self._video_path = video_path
            self._camera_index = camera_index
            self._session_id = session_id
            self._latest_telemetry = {
                **self._idle_telemetry(),
                "active": True,
                "source_type": source_type,
                "source_name": source_name,
                "session_id": session_id,
            }
            self._worker = Thread(
                target=self._run_loop,
                args=(session_id, source_type, video_path, camera_index),
                daemon=True,
                name=f"crowdguard-{source_type}-{session_id}",
            )
            self._worker.start()
            return dict(self._latest_telemetry)

    def _close_session_in_db(self, session_id: int) -> None:
        try:
            with session_scope() as db:
                sess = db.query(MonitorSession).filter(MonitorSession.id == session_id).first()
                if sess and sess.ended_at is None:
                    sess.ended_at = datetime.now(timezone.utc)
        except Exception as exc:
            logger.error("Failed to close session %s: %s", session_id, exc)

    def _load_zones(self) -> list[ZoneDefinition]:
        with session_scope() as db:
            rows = db.query(Zone).order_by(Zone.id.asc()).all()
            return [
                ZoneDefinition(
                    id=r.id,
                    name=r.name,
                    points=[tuple(pt) for pt in json.loads(r.points_json)],
                    color=r.color,
                    warning_threshold=r.warning_threshold,
                    critical_threshold=r.critical_threshold,
                    enabled=r.enabled,
                )
                for r in rows
            ]

    def _persist_telemetry_and_alerts(
        self,
        *,
        session_id: int,
        total_count: int,
        surge_index: float,
        avg_speed: float,
        zone_metrics: list[ZoneMetric],
        candidates: list[AlertCandidate],
        annotated_frame: np.ndarray,
        record_telemetry: bool,
        frame_count_delta: int,
    ) -> list[dict]:
        emitted_alerts: list[dict] = []
        with session_scope() as db:
            sess = db.query(MonitorSession).filter(MonitorSession.id == session_id).first()
            if sess:
                prev_frames = sess.total_frames
                new_frames = prev_frames + frame_count_delta
                sess.total_frames = new_frames
                sess.peak_count = max(sess.peak_count, total_count)
                sess.peak_surge = max(sess.peak_surge, surge_index)
                if new_frames > 0:
                    sess.avg_count = ((sess.avg_count * prev_frames) + (total_count * frame_count_delta)) / new_frames

            if record_telemetry:
                zone_counts = {zm.zone_name: zm.count for zm in zone_metrics}
                db.add(
                    TelemetryPoint(
                        session_id=session_id,
                        total_count=total_count,
                        surge_index=surge_index,
                        avg_speed=avg_speed,
                        zone_counts_json=json.dumps(zone_counts),
                    )
                )

            for cand in candidates:
                snap_name = None
                try:
                    SNAPSHOTS_DIR.mkdir(parents=True, exist_ok=True)
                    snap_name = f"alert_{session_id}_{int(time.time() * 1000)}.jpg"
                    cv2.imwrite(str(SNAPSHOTS_DIR / snap_name), annotated_frame, [int(cv2.IMWRITE_JPEG_QUALITY), 80])
                except Exception as exc:
                    logger.warning("Failed to save alert snapshot: %s", exc)
                    snap_name = None

                record = AlertRecord(
                    session_id=session_id,
                    zone_id=cand.zone_id,
                    zone_name=cand.zone_name,
                    alert_type=cand.alert_type,
                    severity=cand.severity,
                    message=cand.message,
                    metric_value=cand.metric_value,
                    threshold_value=cand.threshold_value,
                    status="active",
                    snapshot_path=snap_name,
                )
                db.add(record)
                db.flush()
                emitted_alerts.append(
                    {
                        "id": record.id,
                        "session_id": record.session_id,
                        "zone_id": record.zone_id,
                        "zone_name": record.zone_name,
                        "alert_type": record.alert_type,
                        "severity": record.severity,
                        "message": record.message,
                        "metric_value": record.metric_value,
                        "threshold_value": record.threshold_value,
                        "status": record.status,
                        "snapshot_url": f"/api/alerts/snapshots/{snap_name}" if snap_name else None,
                        "created_at": record.created_at.isoformat(),
                    }
                )
        return emitted_alerts

    def _run_loop(
        self,
        session_id: int,
        source_type: str,
        video_path: str | None,
        camera_index: int,
    ) -> None:
        cap: cv2.VideoCapture | None = None
        last_detections: list[PersonDetection] = []
        last_browser_seq = -1
        frame_idx = 0
        last_telemetry_save = 0.0
        last_zones_load = 0.0
        cached_zones: list[ZoneDefinition] = []
        fps_ema = 0.0
        last_loop_ts = time.monotonic()

        try:
            if source_type == "video" and video_path:
                cap = cv2.VideoCapture(video_path)
            elif source_type == "local_webcam":
                cap = cv2.VideoCapture(camera_index)

            while not self._stop_event.is_set():
                loop_start = time.monotonic()
                settings = settings_store.get()
                target_interval = 1.0 / max(1, settings.target_fps)

                frame: np.ndarray | None = None
                sim_detections: list[PersonDetection] | None = None

                if source_type == "demo":
                    frame, sim_detections = self._demo_sim.next_frame(dt=target_interval)
                elif source_type == "browser_webcam":
                    with self._browser_lock:
                        if self._browser_frame is not None and self._browser_seq != last_browser_seq:
                            frame = self._browser_frame.copy()
                            last_browser_seq = self._browser_seq
                    if frame is None:
                        time.sleep(0.03)
                        continue
                elif cap is not None:
                    ok, read_frame = cap.read()
                    if not ok:
                        if source_type == "video":
                            cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                            self._detector.reset_tracker()
                            self._surge.reset()
                            continue
                        time.sleep(0.05)
                        continue
                    frame = read_frame

                if frame is None:
                    time.sleep(0.03)
                    continue

                # Resize large videos cleanly to cap bandwidth and CPU load
                fh, fw = frame.shape[:2]
                if fw > 1280:
                    scale = 1280.0 / fw
                    frame = cv2.resize(frame, (1280, int(fh * scale)))
                    fh, fw = frame.shape[:2]

                frame_idx += 1

                if (loop_start - last_zones_load) >= 1.0:
                    cached_zones = self._load_zones()
                    last_zones_load = loop_start

                if sim_detections is not None:
                    detections = sim_detections
                elif frame_idx % max(1, settings.frame_skip) == 1 or settings.frame_skip == 1 or not last_detections:
                    detections = self._detector.detect_and_track(
                        frame,
                        model_name=settings.model_name,
                        confidence=settings.confidence_threshold,
                        inference_width=settings.inference_width,
                    )
                    last_detections = detections
                else:
                    detections = last_detections

                clean_frame = frame.copy()
                if settings.privacy_blur:
                    apply_privacy_blur(clean_frame, detections)

                zone_metrics = evaluate_zones(detections, cached_zones, fw, fh)
                surge_metrics: SurgeMetrics = self._surge.update(clean_frame, detections, zone_metrics, loop_start)
                self._heatmap.update(detections, decay=settings.heatmap_decay, radius=settings.heatmap_radius)

                annotated = clean_frame.copy()
                if settings.show_heatmap:
                    annotated = self._heatmap.render_overlay(annotated)

                metrics_by_id = {zm.zone_id: zm for zm in zone_metrics}
                if settings.show_zones and cached_zones:
                    annotated = draw_zones(annotated, cached_zones, metrics_by_id)

                if settings.show_boxes:
                    for det in detections:
                        x1, y1, x2, y2 = det.bbox
                        box_color = (56, 189, 248)
                        cv2.rectangle(annotated, (x1, y1), (x2, y2), box_color, 2)
                        if settings.show_ids and det.track_id >= 0:
                            tag = f"ID {det.track_id}"
                            cv2.putText(
                                annotated,
                                tag,
                                (x1, max(16, y1 - 6)),
                                cv2.FONT_HERSHEY_SIMPLEX,
                                0.48,
                                box_color,
                                1,
                                cv2.LINE_AA,
                            )

                candidates = self._alert_engine.evaluate(
                    zone_metrics=zone_metrics,
                    surge_metrics=surge_metrics,
                    surge_threshold=settings.surge_threshold,
                    bottleneck_speed_threshold=settings.bottleneck_speed_threshold,
                    sustain_seconds=settings.sustain_seconds,
                    cooldown_seconds=settings.cooldown_seconds,
                    now=loop_start,
                )

                record_telemetry = (loop_start - last_telemetry_save) >= 1.0
                if record_telemetry:
                    last_telemetry_save = loop_start

                new_alerts: list[dict] = []
                if record_telemetry or candidates:
                    new_alerts = self._persist_telemetry_and_alerts(
                        session_id=session_id,
                        total_count=len(detections),
                        surge_index=surge_metrics.surge_index,
                        avg_speed=surge_metrics.avg_speed,
                        zone_metrics=zone_metrics,
                        candidates=candidates,
                        annotated_frame=annotated,
                        record_telemetry=record_telemetry,
                        frame_count_delta=1,
                    )

                # Determine overall risk state
                risk_level = "normal"
                if any(zm.status == "critical" for zm in zone_metrics) or surge_metrics.surge_index >= min(98.0, settings.surge_threshold + 15.0):
                    risk_level = "critical"
                elif any(zm.status == "warning" for zm in zone_metrics) or surge_metrics.surge_index >= settings.surge_threshold:
                    risk_level = "warning"

                now_ts = time.monotonic()
                dt_loop = max(0.001, now_ts - last_loop_ts)
                last_loop_ts = now_ts
                inst_fps = 1.0 / dt_loop
                fps_ema = inst_fps if fps_ema == 0.0 else (0.85 * fps_ema + 0.15 * inst_fps)

                ok_ann, buf_ann = cv2.imencode(".jpg", annotated, [int(cv2.IMWRITE_JPEG_QUALITY), 80])
                ok_clean, buf_clean = cv2.imencode(".jpg", clean_frame, [int(cv2.IMWRITE_JPEG_QUALITY), 80])

                telemetry_payload = {
                    "active": True,
                    "source_type": source_type,
                    "source_name": self._source_name,
                    "session_id": session_id,
                    "model_ready": self._detector.is_loaded,
                    "fps": round(fps_ema, 1),
                    "total_count": len(detections),
                    "surge_index": surge_metrics.surge_index,
                    "avg_speed": surge_metrics.avg_speed,
                    "directional_chaos": surge_metrics.directional_chaos,
                    "risk_level": risk_level,
                    "frame_width": fw,
                    "frame_height": fh,
                    "zones": [
                        {
                            "zone_id": zm.zone_id,
                            "zone_name": zm.zone_name,
                            "color": zm.color,
                            "count": zm.count,
                            "warning_threshold": zm.warning_threshold,
                            "critical_threshold": zm.critical_threshold,
                            "occupancy_pct": zm.occupancy_pct,
                            "status": zm.status,
                        }
                        for zm in zone_metrics
                    ],
                    "new_alerts": new_alerts,
                    "error": None,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }

                with self._lock:
                    if ok_ann:
                        self._latest_annotated_jpeg = buf_ann.tobytes()
                    if ok_clean:
                        self._latest_clean_jpeg = buf_clean.tobytes()
                    self._latest_telemetry = telemetry_payload
                    self._frame_seq += 1

                elapsed = time.monotonic() - loop_start
                sleep_time = target_interval - elapsed
                if sleep_time > 0.002:
                    self._stop_event.wait(timeout=sleep_time)

        except Exception as exc:
            logger.exception("VideoPipeline loop crashed: %s", exc)
            with self._lock:
                self._last_error = str(exc)
                self._latest_telemetry = {**self._idle_telemetry(), "error": str(exc)}
                self._frame_seq += 1
        finally:
            if cap is not None:
                cap.release()
            self._close_session_in_db(session_id)


video_pipeline = VideoPipeline()
