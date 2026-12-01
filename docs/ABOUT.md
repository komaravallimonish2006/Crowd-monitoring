# About CrowdGuard AI

## 1. Problem Statement

Public venues—railway platforms, stadiums, university corridors, event gates, shopping centers, and places of worship—routinely experience rapid fluctuations in crowd density. Traditional CCTV monitoring relies on human operators watching multiple screens passively, which leads to:

- **Delayed reaction times** when bottlenecks silently build up at exits or staircases.
- **Missed sudden anomalies** such as panic dispersion, counter-flow surges, or sudden rushes.
- **No structured telemetry** for post-event safety planning or capacity auditing.

**CrowdGuard AI** transforms standard video feeds and webcams into an active, real-time safety and situational-awareness system.

---

## 2. Target Use Cases

| Domain | How CrowdGuard AI Helps |
| :--- | :--- |
| **Event & Venue Safety** | Monitors entry gates and stage corridors; triggers early warnings before zones reach dangerous saturation. |
| **Transit Hubs & Stations** | Tracks platform occupancy and detects sudden rush spikes during train/bus arrivals. |
| **Campuses & Buildings** | Identifies hallway bottlenecks between class changes and exports occupancy trends. |
| **Retail & Queue Operations** | Measures dwell congestion at checkout zones so staff can open extra lanes proactively. |

---

## 3. Core Functional Pillars

1. **Situational Visibility:** Live annotated video stream combining bounding boxes, tracking IDs, and spatial heatmaps.
2. **Zone-Level Precision:** Operators draw custom polygons matching real physical boundaries (entrances, stairs, bottlenecks) rather than relying only on whole-frame counts.
3. **Behavioral Alertness:** Goes beyond static headcounts by analyzing **crowd velocity, directional chaos (entropy), and optical flow surges** to detect panic or sudden rushes.
4. **Actionable Incident Management:** Alerts are stabilized via sustain windows and cooldowns, logged to SQLite with context, and managed through an interactive incident workflow (`Active` → `Acknowledged` → `Resolved`).

---

## 4. Privacy & Ethical Safeguards

Crowd safety analytics should not require invasive identity surveillance:

- **No Facial Recognition:** The system runs generic `person` class detection and anonymous transient track IDs only—no biometric embeddings or identity databases exist.
- **Optional Privacy Blur Mode:** When enabled, upper-head regions inside detected bounding boxes are blurred in real time before frames are transmitted to the UI or saved as alert snapshots.
- **Local-First Processing:** Video frames and telemetry remain locally on the host machine without external cloud uploads.
