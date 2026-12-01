# CrowdGuard AI — Crowd Management & Alertness System

An end-to-end **Computer Vision & AI Crowd Intelligence Web Application** built with **FastAPI, OpenCV, Ultralytics YOLO + ByteTrack**, and a modern **React + TypeScript + Tailwind CSS** app-like web interface.

Upload crowd footage or connect a webcam to get **live people counts**, **custom polygon zone monitoring**, **real-time spatial density heatmaps**, **motion-surge / panic detection**, **privacy-preserving face blurring**, and a **persistent incident alert log** with analytics.

---

## Key Capabilities

- **Multi-Source Ingestion:** Upload crowd videos (`.mp4`, `.avi`, `.mov`, `.mkv`), stream directly from your browser webcam, or connect a local OpenCV camera.
- **Live People Detection & Tracking:** Ultralytics YOLO person detection paired with ByteTrack multi-object tracking.
- **Interactive Polygon Zone Studio:** Draw custom monitoring zones directly over a video frame, assign Warning & Critical capacities, and track per-zone occupancy in real time.
- **Decaying Density Heatmap:** Temporal Gaussian heatmap highlighting crowd accumulation and bottlenecks.
- **Motion-Surge & Bottleneck Detection:** Combines tracked velocity variance / directional chaos with dense Farneback optical flow to spot sudden crowd surges or stagnant congestion.
- **Smart Alert Engine & Incident Log:** Hysteresis and cooldown logic prevent alert spam while recording searchable incidents (`Active`, `Acknowledged`, `Resolved`).
- **Privacy Mode:** Optional real-time head/upper-body blurring before frames leave the backend.
- **Analytics & Export:** Live charts for occupancy trends and surge index with one-click CSV/JSON report export.

---

## Project Structure

```text
crowd gaurd/
├── README.md                  # Project overview & quick start
├── docs/
│   ├── ABOUT.md               # Vision, problem statement, use cases & privacy ethics
│   ├── ARCHITECTURE.md        # System architecture, data flows & concurrency model
│   └── DESIGN.md              # UI/UX design, CV/ML algorithms, DB schema & API specs
├── backend/
│   ├── app/
│   │   ├── main.py            # FastAPI entrypoint & static app mounting
│   │   ├── config.py          # Runtime settings & environment config
│   │   ├── api/               # REST routes (streams, zones, alerts, analytics, settings) & WebSocket
│   │   ├── core/              # YOLO detector, zone counter, heatmap, surge & alert engine
│   │   ├── services/          # Threaded video/webcam processing pipeline
│   │   └── db/                # SQLite database engine & SQLAlchemy models
│   ├── tests/                 # Pytest unit & integration tests
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── api/               # Typed REST client
    │   ├── components/        # Layout shell, canvas zone editor, monitor HUD, charts
    │   ├── hooks/             # WebSocket & browser webcam hooks
    │   └── pages/             # Overview, Live Monitor, Zone Studio, Alert Log, Analytics, Settings
    ├── package.json
    └── vite.config.ts
```

---

## Documentation Index

- **[About & Use Cases](docs/ABOUT.md)** — Purpose, real-world scenarios, and privacy-first design.
- **[System Architecture](docs/ARCHITECTURE.md)** — Component topology, WebSocket pipeline, and processing loop.
- **[Detailed Design](docs/DESIGN.md)** — Algorithm details (YOLO, ByteTrack, Polygon math, Heatmap, Motion Surge), database schema, API contracts, and UI wireframes.

---

## Quick Start

### 1. Backend (FastAPI + OpenCV + YOLO)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Frontend (React + Vite)

```powershell
cd frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173` in your browser during development (or build the frontend with `npm run build` and serve everything cleanly from FastAPI on `http://127.0.0.1:8000`).
