import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  Bell,
  Camera,
  Cpu,
  Flame,
  Pentagon,
  Play,
  Radar,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
  Video,
} from "lucide-react";
import { api } from "../api/client";
import { useLiveStream } from "../context/LiveStreamContext";

const PIPELINE_STAGES = [
  {
    step: "01",
    title: "Multi-Source Ingest",
    detail: "MP4/AVI upload, Browser WebSocket webcam, or local OpenCV camera",
    accent: "hover:border-sky-400/50",
  },
  {
    step: "02",
    title: "YOLO + ByteTrack",
    detail: "Real-time person detection with persistent anonymous track IDs",
    accent: "hover:border-indigo-400/50",
  },
  {
    step: "03",
    title: "Zones, Heatmap & Surge",
    detail: "Polygon capacity + decaying Gaussian density + optical flow chaos",
    accent: "hover:border-purple-400/50",
  },
  {
    step: "04",
    title: "Alertness Engine",
    detail: "Sustain & cooldown gated incidents with snapshot evidence",
    accent: "hover:border-emerald-400/50",
  },
];

export function OverviewPage() {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { telemetry, activeAlertCount, startBrowserWebcamFlow } = useLiveStream();
  const [zoneCount, setZoneCount] = useState(0);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    void api
      .getZones()
      .then((z) => setZoneCount(z.filter((item) => item.enabled).length))
      .catch(() => {});
  }, []);

  const uploadFile = async (file: File) => {
    setErrorMsg(null);
    setBusyAction("upload");
    try {
      await api.uploadVideo(file);
      navigate("/monitor");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to upload video.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadFile(file);
    e.target.value = "";
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) await uploadFile(file);
  };

  const handleStartDemo = async () => {
    setErrorMsg(null);
    setBusyAction("demo");
    try {
      await api.startDemo();
      navigate("/monitor");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to start demo.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleBrowserWebcam = async () => {
    setErrorMsg(null);
    setBusyAction("browser_webcam");
    try {
      await startBrowserWebcamFlow();
      navigate("/monitor");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not access browser webcam.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleLocalCamera = async () => {
    setErrorMsg(null);
    setBusyAction("local_webcam");
    try {
      await api.startLocalCamera(0);
      navigate("/monitor");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "No local camera detected.");
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={handleUpload}
      />

      {/* Executive Command Hero */}
      <section className="surface-card rounded-3xl p-6 lg:p-8 relative overflow-hidden">
        <div className="pointer-events-none absolute -top-28 -right-28 w-80 h-80 rounded-full bg-sky-500/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 w-72 h-72 rounded-full bg-indigo-500/10 blur-3xl" />

        <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/10 border border-sky-500/30 text-sky-300 text-xs font-medium">
              <ShieldCheck className="w-3.5 h-3.5" />
              CrowdGuard AI • Real-Time Safety Operations
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white leading-[1.15]">
              Detect Crowding, Bottlenecks &amp;{" "}
              <span className="bg-gradient-to-r from-sky-400 via-cyan-300 to-indigo-400 bg-clip-text text-transparent">
                Motion Surges
              </span>{" "}
              Before Incidents Escalate
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
              An operational computer-vision workspace combining Ultralytics YOLO + ByteTrack tracking, custom polygon
              ROIs, decaying Gaussian density heatmaps, and optical-flow panic detection.
            </p>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs">
                {errorMsg}
              </div>
            )}

            {/* Interactive Source Action Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleBrowserWebcam()}
                className="group text-left p-3.5 rounded-2xl bg-slate-900/90 hover:bg-slate-800/95 border border-slate-700/70 hover:border-sky-400/50 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-14px_rgba(56,189,248,0.4)] disabled:opacity-50 btn-tactile"
              >
                <div className="flex items-center justify-between">
                  <span className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Camera className="w-4 h-4" />
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-600 group-hover:text-sky-400 group-hover:translate-x-0.5 transition-all" />
                </div>
                <div className="mt-2.5 text-xs font-semibold text-white">
                  {busyAction === "browser_webcam" ? "Starting..." : "Browser Webcam"}
                </div>
                <div className="text-[11px] text-slate-400">Live camera via WebSocket</div>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleLocalCamera()}
                className="group text-left p-3.5 rounded-2xl bg-slate-900/90 hover:bg-slate-800/95 border border-slate-700/70 hover:border-indigo-400/50 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-14px_rgba(129,140,248,0.4)] disabled:opacity-50 btn-tactile"
              >
                <div className="flex items-center justify-between">
                  <span className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-400 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Video className="w-4 h-4" />
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-600 group-hover:text-indigo-400 group-hover:translate-x-0.5 transition-all" />
                </div>
                <div className="mt-2.5 text-xs font-semibold text-white">
                  {busyAction === "local_webcam" ? "Connecting..." : "Local Camera (0)"}
                </div>
                <div className="text-[11px] text-slate-400">Direct OpenCV device feed</div>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleStartDemo()}
                className="group text-left p-3.5 rounded-2xl bg-emerald-500/10 hover:bg-emerald-500/18 border border-emerald-500/35 hover:border-emerald-400/70 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-14px_rgba(52,211,153,0.4)] disabled:opacity-50 btn-tactile"
              >
                <div className="flex items-center justify-between">
                  <span className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Play className="w-4 h-4 fill-current" />
                  </span>
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400/70 group-hover:rotate-12 transition-transform" />
                </div>
                <div className="mt-2.5 text-xs font-semibold text-emerald-200">
                  {busyAction === "demo" ? "Launching..." : "Launch Simulated Demo"}
                </div>
                <div className="text-[11px] text-emerald-300/75">Instant crowd &amp; surge wave</div>
              </button>
            </div>
          </div>

          {/* Interactive Drag & Drop Upload Zone */}
          <div className="lg:col-span-5">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => void handleDrop(e)}
              onClick={() => fileInputRef.current?.click()}
              className={`group cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition-all duration-200 ${
                dragActive
                  ? "border-sky-400 bg-sky-500/15 scale-[1.01] shadow-[0_0_32px_-8px_rgba(56,189,248,0.5)]"
                  : "border-slate-700/80 hover:border-sky-400/60 bg-slate-950/60 hover:bg-slate-900/80"
              }`}
            >
              <div className="w-12 h-12 mx-auto rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 group-hover:scale-110 group-hover:bg-sky-500/25 transition-all duration-200">
                <Upload className="w-6 h-6" />
              </div>
              <h3 className="mt-3 text-sm font-semibold text-white">
                {busyAction === "upload" ? "Uploading & Starting Pipeline..." : "Drop Crowd Video Here"}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                or click to browse <span className="text-sky-400 font-medium">.mp4, .avi, .mov, .mkv</span>
              </p>
              <div className="mt-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-[11px] text-slate-400 group-hover:border-sky-500/40 group-hover:text-sky-300 transition-colors">
                <Cpu className="w-3 h-3" />
                Runs YOLO + ByteTrack automatically
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live KPI Telemetry Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div
          onClick={() => navigate("/monitor")}
          className="surface-card surface-card-hover cursor-pointer rounded-2xl p-5 flex items-center justify-between group"
        >
          <div>
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Live Headcount</p>
            <p className="text-3xl font-extrabold font-mono tabular-nums text-white mt-1 group-hover:text-sky-300 transition-colors">
              {telemetry.total_count}
            </p>
            <p className="text-xs text-slate-400 mt-1 truncate max-w-44">
              {telemetry.active ? `Active: ${telemetry.source_name}` : "Ready for stream"}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-sky-500/12 border border-sky-500/30 flex items-center justify-center text-sky-400 group-hover:scale-110 group-hover:bg-sky-500/20 transition-all">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div
          onClick={() => navigate("/analytics")}
          className="surface-card surface-card-hover cursor-pointer rounded-2xl p-5 flex items-center justify-between group"
        >
          <div>
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Motion Surge</p>
            <p className="text-3xl font-extrabold font-mono tabular-nums text-white mt-1 group-hover:text-indigo-300 transition-colors">
              {telemetry.surge_index.toFixed(0)}
              <span className="text-sm font-normal text-slate-500">/100</span>
            </p>
            <p className="text-xs text-slate-400 mt-1">Velocity + optical flow index</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-indigo-500/12 border border-indigo-500/30 flex items-center justify-center text-indigo-400 group-hover:scale-110 group-hover:bg-indigo-500/20 transition-all">
            <Activity className="w-5 h-5" />
          </div>
        </div>

        <div
          onClick={() => navigate("/zones")}
          className="surface-card surface-card-hover cursor-pointer rounded-2xl p-5 flex items-center justify-between group"
        >
          <div>
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Active Zones</p>
            <p className="text-3xl font-extrabold font-mono tabular-nums text-white mt-1 group-hover:text-purple-300 transition-colors">
              {zoneCount}
            </p>
            <p className="text-xs text-slate-400 mt-1">Custom polygon ROIs enabled</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-purple-500/12 border border-purple-500/30 flex items-center justify-center text-purple-400 group-hover:scale-110 group-hover:bg-purple-500/20 transition-all">
            <Pentagon className="w-5 h-5" />
          </div>
        </div>

        <div
          onClick={() => navigate("/alerts")}
          className="surface-card surface-card-hover cursor-pointer rounded-2xl p-5 flex items-center justify-between group"
        >
          <div>
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Open Alerts</p>
            <p className="text-3xl font-extrabold font-mono tabular-nums text-white mt-1 group-hover:text-amber-300 transition-colors">
              {activeAlertCount}
            </p>
            <p className="text-xs text-slate-400 mt-1">Unacknowledged incidents</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-amber-500/12 border border-amber-500/30 flex items-center justify-center text-amber-400 group-hover:scale-110 group-hover:bg-amber-500/20 transition-all">
            <Bell className="w-5 h-5" />
          </div>
        </div>
      </section>

      {/* AI Processing Pipeline Strip */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-slate-400 flex items-center gap-2">
            <Radar className="w-3.5 h-3.5 text-sky-400" />
            Intelligence Pipeline
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {PIPELINE_STAGES.map((stage) => (
            <div
              key={stage.step}
              className={`surface-card rounded-2xl p-4 transition-all duration-200 hover:-translate-y-1 ${stage.accent}`}
            >
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-sky-400">
                STAGE {stage.step}
              </span>
              <h3 className="text-sm font-semibold text-white mt-2.5">{stage.title}</h3>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">{stage.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Module Shortcuts */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          onClick={() => navigate("/monitor")}
          className="surface-card surface-card-hover cursor-pointer group rounded-2xl p-5"
        >
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/12 border border-sky-500/25 text-sky-400 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Flame className="w-5 h-5" />
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-sky-400 group-hover:translate-x-1 transition-all" />
          </div>
          <h3 className="font-semibold text-white">Live Monitor &amp; Heatmap</h3>
          <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
            Inspect bounding boxes, ByteTrack IDs, Gaussian spatial density overlays, and privacy blurring live.
          </p>
        </div>

        <div
          onClick={() => navigate("/zones")}
          className="surface-card surface-card-hover cursor-pointer group rounded-2xl p-5"
        >
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-purple-500/12 border border-purple-500/25 text-purple-400 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Pentagon className="w-5 h-5" />
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-purple-400 group-hover:translate-x-1 transition-all" />
          </div>
          <h3 className="font-semibold text-white">Polygon Zone Studio</h3>
          <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
            Draw custom zones directly on a live snapshot canvas and tune per-zone capacity limits.
          </p>
        </div>

        <div
          onClick={() => navigate("/alerts")}
          className="surface-card surface-card-hover cursor-pointer group rounded-2xl p-5"
        >
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/12 border border-amber-500/25 text-amber-400 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Bell className="w-5 h-5" />
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-amber-400 group-hover:translate-x-1 transition-all" />
          </div>
          <h3 className="font-semibold text-white">Alert Log &amp; Analytics</h3>
          <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
            Investigate crowd incidents with snapshot evidence and export telemetry trends as CSV or JSON.
          </p>
        </div>
      </section>
    </div>
  );
}
