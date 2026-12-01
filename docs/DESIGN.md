# System & Algorithmic Design

## 1. UI / UX App-Like Design

The frontend is designed as an operational command interface with a persistent app shell:

- **Theme & Visual Language:** High-contrast dark slate operational palette with clear semantic status indicators:
  - **Normal (`#10B981` Emerald):** Within safe occupancy and motion baselines.
  - **Warning (`#F59E0B` Amber):** Approaching zone capacity or elevated crowd movement.
  - **Critical (`#EF4444` Red):** Zone capacity breached, high-confidence motion surge, or stagnant bottleneck.
- **Navigation Routes:**
  - `/` — Command Overview & Quick Launch (Upload Video, Browser Webcam, Local Camera, Sample Demo)
  - `/monitor` — Live Video Stream, Layer Toggles (Boxes, IDs, Zones, Heatmap, Privacy Blur), Live HUD, and Mini Alert Feed
  - `/zones` — Interactive Polygon Zone Editor on a live snapshot canvas
  - `/alerts` — Searchable Incident Log with severity filters and operator status actions
  - `/analytics` — Session occupancy and surge time-series visualizations + CSV/JSON exports
  - `/settings` — Live inference, heatmap, surge, and alert threshold tuning

---

## 2. Computer Vision & ML Algorithms

### 2.1 Person Detection & Multi-Object Tracking (`detector.py`)
- Uses **Ultralytics YOLO** (default `yolov8n.pt` / `yolo11n.pt`) restricted to `classes=[0]` (`person`).
- Uses `model.track(..., tracker="bytetrack.yaml", persist=True)` to preserve track IDs across frames.
- For each detection, extracts:
  - Bounding box `(x1, y1, x2, y2)`
  - Confidence score
  - Track ID (`int`)
  - Foot anchor `(cx, y2)` normalized to `[0.0, 1.0]` for accurate floor/zone containment.

### 2.2 Resolution-Independent Polygon Zones (`zones.py`)
- Zones are stored as lists of normalized `[x, y]` vertices (`0.0 <= x, y <= 1.0`).
- At runtime, normalized vertices are scaled to the current frame `(width, height)`.
- Containment uses `cv2.pointPolygonTest(polygon_pts, foot_point, False) >= 0`.
- Each zone computes:
  - `count`: current people inside polygon
  - `warning_threshold` & `critical_threshold`
  - `occupancy_pct`: `(count / critical_threshold) * 100`
  - `status`: `normal` | `warning` | `critical`

### 2.3 Decaying Spatial Density Heatmap (`heatmap.py`)
- Maintains a floating-point 2D accumulator array `H` matching a downsampled spatial resolution (e.g., `180 x 320` for fast blurring).
- On each processed frame:
  1. Decay existing energy: `H *= decay_factor` (default `0.92`).
  2. Stamp Gaussian/radial impulses at each detected person's center/foot anchor.
  3. Normalize `H` dynamically with soft ceiling clipping so sparse areas stay legible and dense clusters glow intensely.
  4. Apply `cv2.GaussianBlur` and map to `cv2.COLORMAP_JET` / `INFERNO`, alpha-blended onto the frame only where density exceeds a small floor threshold (keeping empty background clear).

### 2.4 Dual-Signal Motion-Surge Detection (`surge_detector.py`)
Produces a smooth **Surge Index (`0–100`)** and **Average Motion Speed**:
1. **Track Velocity & Directional Chaos:**
   - Computes per-ID displacement per second normalized by frame diagonal.
   - Tracks 90th-percentile speed $v_{90}$ and directional spread (angular dispersion across active vectors).
2. **Dense Optical Flow Fallback (Farneback):**
   - Computes optical flow magnitude on resized grayscale frames (`160x90`) to capture rapid collective motion even if temporary occlusion drops track IDs.
3. **Adaptive Baseline Comparison:**
   - Maintains a rolling history of recent motion magnitudes; sudden positive deviations beyond normal baseline movement drive the Surge Index sharply upward and alert when exceeding the configured `surge_threshold`.

### 2.5 Bottleneck Detection & Alert State Machine (`alert_engine.py`)
To prevent noisy single-frame alert flickering:
- **Sustain Window:** An alert condition (`ZONE_WARNING`, `ZONE_CRITICAL`, `MOTION_SURGE`, or `BOTTLENECK_RISK`) must persist continuously for `sustain_seconds` (default `2.0s`) before an incident is created.
- **Cooldown Window:** Once fired for a given `(alert_type, zone_id)` key, identical-level alerts are suppressed for `cooldown_seconds` (default `20.0s`), though severity upgrades (`warning` → `critical`) trigger immediately.
- **Bottleneck Logic:** Triggers when a zone reaches `>= warning_threshold` **and** mean track speed inside that zone falls below a stagnation threshold for the sustain duration.

---

## 3. Database Schema (SQLite + SQLAlchemy)

- **`zones`**
  - `id` (PK), `name`, `points_json` (normalized polygon vertices), `color`, `warning_threshold`, `critical_threshold`, `enabled`, `created_at`
- **`sessions`**
  - `id` (PK), `source_type` (`video` | `browser_webcam` | `local_webcam` | `demo`), `source_name`, `started_at`, `ended_at`, `peak_count`, `avg_count`, `peak_surge`
- **`telemetry_points`**
  - `id` (PK), `session_id` (FK), `timestamp`, `total_count`, `surge_index`, `avg_speed`, `zone_counts_json`
- **`alerts`**
  - `id` (PK), `session_id` (FK), `zone_id` (nullable), `zone_name`, `alert_type`, `severity` (`warning` | `critical`), `message`, `metric_value`, `threshold_value`, `status` (`active` | `acknowledged` | `resolved`), `snapshot_path`, `created_at`, `acknowledged_at`

---

## 4. REST & WebSocket API Contract

| Endpoint | Method | Purpose |
| :--- | :--- | :--- |
| `/api/health` | `GET` | Service status, active model, and stream state |
| `/api/streams/upload` | `POST` | Upload video file and start analysis |
| `/api/streams/start-local-camera` | `POST` | Start local OpenCV camera index |
| `/api/streams/start-browser-webcam` | `POST` | Start browser-fed webcam session |
| `/api/streams/start-demo` | `POST` | Generate/launch built-in crowd demo simulation or sample clip |
| `/api/streams/stop` | `POST` | Stop active stream and close session |
| `/api/streams/snapshot` | `GET` | Latest clean frame JPEG for the Zone Studio canvas |
| `/api/zones` | `GET / POST` | List or create polygon zones |
| `/api/zones/{id}` | `PUT / DELETE` | Update thresholds/vertices or delete zone |
| `/api/alerts` | `GET` | Query alerts with severity/status/zone filters |
| `/api/alerts/{id}/acknowledge` | `PATCH` | Mark alert as acknowledged or resolved |
| `/api/analytics/summary` | `GET` | Session KPIs & time-series points |
| `/api/analytics/export` | `GET` | Export telemetry or alerts as CSV or JSON |
| `/api/settings` | `GET / PUT` | View or update runtime CV & alert parameters |
| `/ws/live` | `WebSocket` | Bidirectional live telemetry, annotated frames, and browser webcam frame upload |
