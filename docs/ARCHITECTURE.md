# System Architecture

## 1. High-Level Topology

CrowdGuard AI follows a decoupled **client–server real-time architecture**:

- **Frontend Web App (`frontend/`):** React + TypeScript + Tailwind CSS Single-Page Application providing an app-like workspace (sidebar shell, live monitor, interactive HTML5 canvas polygon studio, alert center, analytics charts, and runtime settings).
- **Backend API & Inference Engine (`backend/`):** Python FastAPI server managing REST endpoints, WebSocket streaming, SQLite persistence, and a dedicated background CV/ML processing thread.

```mermaid
flowchart LR
    subgraph Client["Frontend Web App (React + Vite + Tailwind)"]
        Home["Overview Page"]
        Monitor["Live Monitor + Heatmap"]
        Zones["Canvas Polygon Zone Studio"]
        Alerts["Alert Log & Incident Center"]
        Analytics["Analytics & CSV Export"]
        Settings["Runtime Settings"]
    end

    subgraph Backend["FastAPI Server (Python)"]
        REST["REST API (/api/*)"]
        WSHub["WebSocket Endpoint (/ws/live)"]
        Pipeline["Background VideoPipeline Worker"]
    end

    subgraph CV["CV & ML Modules (backend/app/core/)"]
        Det["YOLO + ByteTrack Detector"]
        ZoneCalc["Polygon Zone Counter"]
        Heat["Decaying Gaussian Heatmap"]
        Surge["Motion-Surge & Optical Flow Engine"]
        AlertEng["Hysteresis & Cooldown Alert Engine"]
    end

    DB[("SQLite (crowdguard.db)")]

    Monitor -->|"Upload / Camera Control"| REST
    Zones -->|"Save Polygon JSON"| REST
    Settings -->|"Update Thresholds"| REST
    REST <--> DB
    REST --> Pipeline

    Pipeline --> Det
    Det --> ZoneCalc
    Det --> Heat
    Det --> Surge
    ZoneCalc --> AlertEng
    Surge --> AlertEng
    AlertEng -->|"Persist Incidents"| DB

    Pipeline -->|"Frames + JSON Telemetry"| WSHub
    WSHub -->|"Real-Time Stream"| Monitor
    REST -->|"History & Exports"| Alerts
    REST -->|"Time-Series Metrics"| Analytics
```

---

## 2. Runtime Execution & Concurrency Model

Video inference is CPU/GPU-bound, whereas FastAPI and WebSockets are asyncio event-loop driven. To keep the web UI responsive:

1. **Dedicated Pipeline Thread:** Frame reading (`cv2.VideoCapture` or incoming browser webcam frame buffer), YOLO inference, heatmap updates, and surge scoring run inside a controlled background worker loop.
2. **Thread-Safe Shared State:** Latest annotated JPEG frame and telemetry payload (`total_count`, `zone_stats`, `surge_index`, `fps`, `active_alerts`) are protected by lightweight locks.
3. **Async WebSocket Broadcaster:** An asyncio task polls/awaits new telemetry packets and pushes JSON metrics + base64/binary JPEG frames to connected browser clients without blocking inference or REST requests.
4. **Adaptive Frame Stepping:** Configurable `frame_skip` and `inference_width` allow smooth playback even on CPU-only laptops.

---

## 3. Data Flow Lifecycle

```mermaid
sequenceDiagram
    participant User as Browser UI
    participant API as FastAPI REST
    participant Pipe as VideoPipeline
    participant CV as YOLO + Surge + Zones
    participant DB as SQLite DB
    participant WS as WebSocket

    User->>API: POST /api/streams/upload (crowd.mp4)
    API->>Pipe: Start video session
    User->>WS: Connect /ws/live
    loop Every Active Frame
        Pipe->>CV: Run detection + tracking
        CV->>CV: Check polygon zones & update heatmap
        CV->>CV: Compute velocity variance + optical flow surge
        CV->>CV: Evaluate alert rules (sustain + cooldown)
        alt New Alert Triggered
            CV->>DB: Insert Alert record
        end
        Pipe-->>WS: Emit telemetry JSON + annotated JPEG
        WS-->>User: Update counts, heatmap view & toast banner
    end
```

---

## 4. Storage Layout

All runtime data is stored cleanly inside `backend/data/`:

- `backend/data/crowdguard.db` — SQLite database (`zones`, `sessions`, `telemetry_points`, `alerts`, `app_settings`).
- `backend/data/uploads/` — Uploaded crowd video files.
- `backend/data/snapshots/` — Optional anonymized incident thumbnails captured when alerts trigger.
