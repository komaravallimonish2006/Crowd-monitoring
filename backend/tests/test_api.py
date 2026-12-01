"""FastAPI REST and WebSocket integration tests."""

from __future__ import annotations

import time
import cv2
import numpy as np
from fastapi.testclient import TestClient

from app.main import app


def test_health_and_default_zones():
    with TestClient(app) as client:
        health = client.get("/api/health")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"

        zones = client.get("/api/zones")
        assert zones.status_code == 200
        data = zones.json()
        assert len(data) >= 2


def test_zone_crud_and_settings():
    with TestClient(app) as client:
        create_res = client.post(
            "/api/zones",
            json={
                "name": "South Exit",
                "points": [[0.1, 0.2], [0.4, 0.2], [0.4, 0.8], [0.1, 0.8]],
                "color": "#22c55e",
                "warning_threshold": 5,
                "critical_threshold": 10,
                "enabled": True,
            },
        )
        assert create_res.status_code == 201
        zone_id = create_res.json()["id"]

        upd_res = client.put(f"/api/zones/{zone_id}", json={"warning_threshold": 6})
        assert upd_res.status_code == 200
        assert upd_res.json()["warning_threshold"] == 6

        del_res = client.delete(f"/api/zones/{zone_id}")
        assert del_res.status_code == 200
        assert del_res.json()["deleted"] is True

        settings_res = client.put("/api/settings", json={"privacy_blur": True, "surge_threshold": 70})
        assert settings_res.status_code == 200
        assert settings_res.json()["privacy_blur"] is True
        assert settings_res.json()["surge_threshold"] == 70


def test_demo_stream_and_websocket_telemetry():
    with TestClient(app) as client:
        start_res = client.post("/api/streams/start-demo")
        assert start_res.status_code == 200
        assert start_res.json()["active"] is True

        time.sleep(1.3)

        snap = client.get("/api/streams/snapshot")
        assert snap.status_code == 200
        assert snap.headers["content-type"].startswith("image/jpeg")

        with client.websocket_connect("/ws/live") as ws:
            msg = ws.receive_json()
            assert msg["type"] == "telemetry"
            assert msg["data"]["active"] is True
            assert msg["data"]["total_count"] > 0

        summary = client.get("/api/analytics/summary")
        assert summary.status_code == 200
        assert len(summary.json()["telemetry"]) >= 1

        export_csv = client.get("/api/analytics/export?dataset=telemetry&fmt=csv")
        assert export_csv.status_code == 200
        assert "total_count" in export_csv.text

        stop_res = client.post("/api/streams/stop")
        assert stop_res.status_code == 200
        assert stop_res.json()["active"] is False


def test_video_upload_runs_yolo_pipeline(tmp_path):
    video_path = tmp_path / "sample.mp4"
    writer = cv2.VideoWriter(str(video_path), cv2.VideoWriter_fourcc(*"mp4v"), 10.0, (320, 240))
    assert writer.isOpened()
    for _ in range(10):
        frame = np.full((240, 320, 3), 40, dtype=np.uint8)
        writer.write(frame)
    writer.release()

    with TestClient(app) as client:
        with video_path.open("rb") as fh:
            res = client.post(
                "/api/streams/upload",
                files={"file": ("sample.mp4", fh, "video/mp4")},
            )
        assert res.status_code == 200
        assert res.json()["source_type"] == "video"

        # Allow ample time for cold PyTorch/Ultralytics warmup on CPU
        deadline = time.monotonic() + 45.0
        status = {}
        while time.monotonic() < deadline:
            status = client.get("/api/streams/status").json()
            if status.get("frame_width", 0) > 0:
                break
            time.sleep(0.4)

        assert status.get("error") is None
        assert status.get("active") is True
        assert status.get("frame_width") == 320

        stop_res = client.post("/api/streams/stop")
        assert stop_res.status_code == 200

