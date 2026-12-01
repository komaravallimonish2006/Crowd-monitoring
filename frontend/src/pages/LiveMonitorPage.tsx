import React, { useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  Camera,
  Check,
  Download,
  EyeOff,
  Flame,
  Layers,
  Pentagon,
  Play,
  Square,
  Upload,
  Users,
  Video,
} from "lucide-react";
import { api } from "../api/client";
import { useLiveStream } from "../context/LiveStreamContext";

export function LiveMonitorPage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const {
    telemetry,
    frameDataUrl,
    settings,
    recentAlerts,
    updateSettingsPatch,
    startBrowserWebcamFlow,
    stopCurrentStream,
    acknowledgeAlert,
  } = useLiveStream();

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hoveredZoneId, setHoveredZoneId] = useState<number | null>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      await api.uploadVideo(file);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to upload video.");
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  };

  const runAction = async (fn: () => Promise<unknown>) => {
    setErrorMsg(null);
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Stream action failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleCaptureFrame = () => {
    if (!frameDataUrl) return;
    const link = document.createElement("a");
    link.href = frameDataUrl;
    link.download = `crowdguard_frame_${Date.now()}.jpg`;
    link.click();
  };

  const surgeThreshold = settings?.surge_threshold ?? 65;
  const surgePct = Math.min(100, Math.max(0, telemetry.surge_index));
  const surgeStroke =
    surgePct >= surgeThreshold ? "#ef4444" : surgePct >= surgeThreshold * 0.7 ? "#f59e0b" : "#38bdf8";

  const viewportRiskBorder = !telemetry.active
    ? "border-slate-800"
    : telemetry.risk_level === "critical"
      ? "border-red-500/60 shadow-[0_0_36px_-14px_rgba(239,68,68,0.55)]"
      : telemetry.risk_level === "warning"
        ? "border-amber-500/50 shadow-[0_0_32px_-14px_rgba(245,158,11,0.4)]"
        : "border-emerald-500/35 shadow-[0_0_32px_-16px_rgba(16,185,129,0.35)]";

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={handleUpload}
      />

      {/* Top Controls & Overlay Toggles */}
      <div className="surface-card rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs shadow-lg shadow-sky-500/20 disabled:opacity-50 btn-tactile"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload Video
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void runAction(startBrowserWebcamFlow)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 hover:border-sky-400/40 text-slate-100 font-medium text-xs disabled:opacity-50 btn-tactile"
          >
            <Camera className="w-3.5 h-3.5 text-sky-400" />
            Browser Webcam
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void runAction(() => api.startLocalCamera(0))}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 hover:border-indigo-400/40 text-slate-100 font-medium text-xs disabled:opacity-50 btn-tactile"
          >
            <Video className="w-3.5 h-3.5 text-indigo-400" />
            Local Cam
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void runAction(() => api.startDemo())}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-medium text-xs disabled:opacity-50 btn-tactile"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Demo Stream
          </button>

          {telemetry.active && (
            <button
              type="button"
              onClick={() => void stopCurrentStream()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-300 font-medium text-xs btn-tactile"
            >
              <Square className="w-3 h-3 fill-current" />
              Stop
            </button>
          )}
        </div>

        {/* Visual Layer Toggle Pills */}
        {settings && (
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: "show_boxes", label: "Boxes", icon: Layers },
                { key: "show_ids", label: "IDs", icon: Users },
                { key: "show_zones", label: "Zones", icon: Pentagon },
                { key: "show_heatmap", label: "Heatmap", icon: Flame },
                { key: "privacy_blur", label: "Privacy Blur", icon: EyeOff },
              ] as const
            ).map(({ key, label, icon: Icon }) => {
              const active = settings[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => void updateSettingsPatch({ [key]: !active })}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border btn-tactile ${
                    active
                      ? "bg-sky-500/15 border-sky-500/45 text-sky-200 shadow-[0_0_14px_-6px_rgba(56,189,248,0.6)]"
                      : "bg-slate-900/80 border-slate-700/70 text-slate-400 hover:text-slate-200 hover:border-slate-500"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      active ? "bg-sky-400 shadow-[0_0_6px_#38bdf8]" : "bg-slate-600"
                    }`}
                  />
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {(errorMsg || telemetry.error) && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs">
          {errorMsg || telemetry.error}
        </div>
      )}

      {/* Main Split: Video Canvas + Telemetry HUD */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Video Viewport */}
        <div className={`xl:col-span-8 surface-card rounded-2xl overflow-hidden flex flex-col border transition-all ${viewportRiskBorder}`}>
          <div className="px-4 py-2.5 border-b border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
            <span className="font-medium text-slate-200 truncate flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  telemetry.active ? "bg-emerald-400 animate-pulse" : "bg-slate-600"
                }`}
              />
              {telemetry.active ? telemetry.source_name : "Video Stream Viewport"}
            </span>
            <div className="flex items-center gap-3 font-mono tabular-nums">
              {telemetry.frame_width > 0 && (
                <span>
                  {telemetry.frame_width}×{telemetry.frame_height}
                </span>
              )}
              <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-sky-300">
                {telemetry.fps.toFixed(1)} FPS
              </span>
            </div>
          </div>

          <div className="group relative aspect-video bg-slate-950 flex items-center justify-center">
            {telemetry.active && frameDataUrl ? (
              <>
                <img
                  src={frameDataUrl}
                  alt="Live crowd analysis stream"
                  className="w-full h-full object-contain"
                />

                {/* Hover overlay action bar */}
                <div className="absolute bottom-3 right-3 opacity-0 group-hover:opacity-100 translate-y-1 group-hover:translate-y-0 transition-all duration-200 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCaptureFrame}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/85 hover:bg-slate-900 border border-slate-700/80 hover:border-sky-400/50 text-xs font-medium text-slate-100 backdrop-blur-md btn-tactile"
                  >
                    <Download className="w-3.5 h-3.5 text-sky-400" />
                    Save Frame
                  </button>
                </div>

                {telemetry.risk_level === "critical" && (
                  <div className="absolute top-3 left-3 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-red-600/90 backdrop-blur-sm text-white text-xs font-bold uppercase tracking-wider shadow-lg animate-pulse">
                    <AlertTriangle className="w-4 h-4" />
                    Critical Alert Active
                  </div>
                )}
              </>
            ) : telemetry.active ? (
              <div className="text-center p-8 max-w-md space-y-3">
                <div className="w-12 h-12 mx-auto rounded-full border-2 border-sky-500/30 border-t-sky-400 animate-spin" />
                <h3 className="text-sm font-semibold text-white">Initializing Video &amp; YOLO Pipeline...</h3>
                <p className="text-xs text-slate-400">
                  Loading detection weights and preparing the first analyzed frame.
                </p>
              </div>
            ) : (
              <div className="text-center p-8 max-w-md space-y-4">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-sky-400">
                  <Video className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-semibold text-white">No Active Crowd Stream</h3>
                  <p className="text-xs text-slate-400">
                    Upload an MP4/AVI/MOV crowd video, connect your webcam, or launch the built-in simulation demo.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold btn-tactile"
                  >
                    Upload Video
                  </button>
                  <button
                    type="button"
                    onClick={() => void runAction(() => api.startDemo())}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-medium btn-tactile"
                  >
                    Run Crowd Demo
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right HUD */}
        <div className="xl:col-span-4 space-y-4">
          {/* Primary Readouts */}
          <div className="grid grid-cols-2 gap-3">
            <div className="surface-card surface-card-hover rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>People Count</span>
                <Users className="w-4 h-4 text-sky-400" />
              </div>
              <div className="text-3xl font-extrabold font-mono tabular-nums text-white mt-2">
                {telemetry.total_count}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-1.5">
                Speed: {telemetry.avg_speed.toFixed(3)}/s
              </div>
            </div>

            {/* Interactive Arc Gauge for Motion Surge */}
            <div className="surface-card surface-card-hover rounded-2xl p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Motion Surge</span>
                <Activity className="w-4 h-4 text-indigo-400" />
              </div>
              <div className="flex items-center gap-3 mt-1">
                <svg viewBox="0 0 64 40" className="w-16 h-10 shrink-0">
                  <path
                    d="M 6 34 A 26 26 0 0 1 58 34"
                    fill="none"
                    stroke="#1e293b"
                    strokeWidth="6"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 6 34 A 26 26 0 0 1 58 34"
                    fill="none"
                    stroke={surgeStroke}
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray="81.7"
                    strokeDashoffset={81.7 - (81.7 * surgePct) / 100}
                    style={{ transition: "stroke-dashoffset 220ms ease, stroke 220ms ease" }}
                  />
                </svg>
                <div>
                  <div className="text-2xl font-extrabold font-mono tabular-nums text-white leading-none">
                    {telemetry.surge_index.toFixed(0)}
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 mt-1">Gate: {surgeThreshold}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Zone Occupancy Bars */}
          <div className="surface-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Zone Occupancy</h3>
              <Link to="/zones" className="text-xs text-sky-400 hover:text-sky-300 transition-colors">
                Edit Zones →
              </Link>
            </div>

            {telemetry.zones.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                {telemetry.active
                  ? "No enabled zones. Draw polygons in Zone Studio."
                  : "Zone metrics will appear once a stream starts."}
              </p>
            ) : (
              <div className="space-y-2.5">
                {telemetry.zones.map((zm) => {
                  const pct = Math.min(100, (zm.count / Math.max(1, zm.critical_threshold)) * 100);
                  const isHovered = hoveredZoneId === zm.zone_id;
                  const barColor =
                    zm.status === "critical"
                      ? "bg-red-500"
                      : zm.status === "warning"
                        ? "bg-amber-400"
                        : "bg-emerald-400";
                  return (
                    <div
                      key={zm.zone_id}
                      onMouseEnter={() => setHoveredZoneId(zm.zone_id)}
                      onMouseLeave={() => setHoveredZoneId(null)}
                      className={`p-2.5 rounded-xl border transition-all duration-150 ${
                        isHovered
                          ? "bg-slate-800/80 border-sky-500/40"
                          : "bg-slate-950/50 border-slate-800/70"
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-medium text-slate-200 flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: zm.color }} />
                          {zm.zone_name}
                        </span>
                        <span className="font-mono tabular-nums text-slate-300">
                          {zm.count} / {zm.critical_threshold}
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                        <div className={`h-full transition-all duration-200 ${barColor}`} style={{ width: `${pct}%` }} />
                      </div>
                      {isHovered && (
                        <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mt-1.5">
                          <span>Warn at {zm.warning_threshold}</span>
                          <span>{zm.occupancy_pct.toFixed(0)}% capacity</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Live Recent Alerts */}
          <div className="surface-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Recent Alerts</h3>
              <Link to="/alerts" className="text-xs text-sky-400 hover:text-sky-300 transition-colors">
                View All →
              </Link>
            </div>

            {recentAlerts.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">No incidents recorded yet.</p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {recentAlerts.slice(0, 5).map((alert) => (
                  <div
                    key={alert.id}
                    className={`p-2.5 rounded-xl border text-xs space-y-1 transition-all hover:translate-x-0.5 ${
                      alert.severity === "critical"
                        ? "bg-red-500/10 border-red-500/30 hover:border-red-400/50"
                        : "bg-amber-500/10 border-amber-500/30 hover:border-amber-400/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{alert.alert_type.replace(/_/g, " ")}</span>
                      {alert.status === "active" ? (
                        <button
                          type="button"
                          onClick={() => void acknowledgeAlert(alert.id)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/10 hover:bg-white/20 text-[11px] btn-tactile"
                        >
                          <Check className="w-3 h-3" />
                          Ack
                        </button>
                      ) : (
                        <span className="text-[10px] uppercase text-slate-400">{alert.status}</span>
                      )}
                    </div>
                    <p className="text-slate-300 leading-snug">{alert.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
