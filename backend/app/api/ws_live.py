"""Bidirectional WebSocket hub for live telemetry, frames, and browser webcam upload."""

from __future__ import annotations

import asyncio
import base64
import json
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.services.video_pipeline import video_pipeline

router = APIRouter(tags=["websocket"])


@router.websocket("/ws/live")
async def live_stream_ws(websocket: WebSocket) -> None:
    await websocket.accept()
    stop_signal = asyncio.Event()

    async def sender_loop() -> None:
        last_seq = -1
        last_heartbeat = 0.0
        while not stop_signal.is_set():
            seq, telemetry, jpeg_bytes = video_pipeline.get_latest_packet(last_seq)
            now = asyncio.get_running_loop().time()

            if seq != last_seq:
                last_seq = seq
                last_heartbeat = now
                payload: dict = {"type": "telemetry", "data": telemetry}
                if jpeg_bytes:
                    payload["frame_b64"] = base64.b64encode(jpeg_bytes).decode("ascii")
                await websocket.send_json(payload)
            elif (now - last_heartbeat) >= 1.0:
                last_heartbeat = now
                await websocket.send_json({"type": "telemetry", "data": telemetry})

            await asyncio.sleep(0.04)

    async def receiver_loop() -> None:
        try:
            while not stop_signal.is_set():
                message = await websocket.receive()
                if message["type"] == "websocket.disconnect":
                    break
                if "bytes" in message and message["bytes"] is not None:
                    video_pipeline.push_browser_frame(message["bytes"])
                elif "text" in message and message["text"]:
                    data = json.loads(message["text"])
                    if data.get("type") == "webcam_frame" and data.get("image_b64"):
                        raw = data["image_b64"].split(",")[-1]
                        video_pipeline.push_browser_frame(base64.b64decode(raw))
        except WebSocketDisconnect:
            pass
        finally:
            stop_signal.set()

    sender = asyncio.create_task(sender_loop())
    receiver = asyncio.create_task(receiver_loop())
    try:
        done, pending = await asyncio.wait(
            [sender, receiver],
            return_when=asyncio.FIRST_COMPLETED,
        )
        stop_signal.set()
        for task in pending:
            task.cancel()
        for task in done:
            _ = task.exception()
    except Exception:
        stop_signal.set()
        sender.cancel()
        receiver.cancel()
