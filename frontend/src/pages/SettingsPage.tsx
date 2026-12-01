import React, { useEffect, useState } from "react";
import { Check, Cpu, Eye, Flame, Gauge, RotateCcw, Save, Shield, Sliders, Sparkles } from "lucide-react";
import { api } from "../api/client";
import { useLiveStream } from "../context/LiveStreamContext";
import type { RuntimeSettings } from "../types";

const DEFAULT_SETTINGS: RuntimeSettings = {
  model_name: "yolov8n.pt",
  confidence_threshold: 0.35,
  inference_width: 640,
  frame_skip: 1,
  target_fps: 15,
  heatmap_decay: 0.9,
  heatmap_radius: 28,
  surge_threshold: 65,
  bottleneck_speed_threshold: 0.015,
  sustain_seconds: 2.0,
  cooldown_seconds: 20.0,
  show_boxes: true,
  show_ids: true,
  show_zones: true,
  show_heatmap: true,
  privacy_blur: false,
  sound_alerts: true,
};

const PRESETS: Array<{
  id: string;
  name: string;
  desc: string;
  badge: string;
  patch: Partial<RuntimeSettings>;
}> = [
  {
    id: "cpu_balanced",
    name: "Balanced CPU",
    desc: "Smooth real-time tracking for standard laptops",
    badge: "yolov8n • 640px",
    patch: {
      model_name: "yolov8n.pt",
      confidence_threshold: 0.35,
      inference_width: 640,
      frame_skip: 1,
      target_fps: 15,
      surge_threshold: 65,
      sustain_seconds: 2.0,
    },
  },
  {
    id: "high_alertness",
    name: "High Alert Sensitivity",
    desc: "Fastest surge & bottleneck reaction for dense gates",
    badge: "Surge 50 • 1.0s sustain",
    patch: {
      model_name: "yolov8n.pt",
      confidence_threshold: 0.3,
      surge_threshold: 50,
      sustain_seconds: 1.0,
      cooldown_seconds: 12.0,
      heatmap_decay: 0.94,
    },
  },
  {
    id: "high_precision",
    name: "High Precision",
    desc: "Higher spatial resolution for small/distant crowds",
    badge: "yolov8s • 960px",
    patch: {
      model_name: "yolov8s.pt",
      confidence_threshold: 0.3,
      inference_width: 960,
      frame_skip: 2,
      target_fps: 12,
    },
  },
];

export function SettingsPage() {
  const { settings, refreshSettings } = useLiveStream();
  const [form, setForm] = useState<RuntimeSettings>(settings ?? DEFAULT_SETTINGS);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activePreset, setActivePreset] = useState<string | null>(null);

  useEffect(() => {
    if (settings) setForm(settings);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    setErrorMsg(null);
    try {
      await api.updateSettings(form);
      await refreshSettings();
      setSavedMsg("Configuration saved and applied live to the active pipeline.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save settings.");
    }
  };

  const handleReset = async () => {
    setActivePreset("cpu_balanced");
    setForm(DEFAULT_SETTINGS);
    await api.updateSettings(DEFAULT_SETTINGS);
    await refreshSettings();
    setSavedMsg("Restored default operational settings.");
  };

  const applyPreset = (id: string, patch: Partial<RuntimeSettings>) => {
    setActivePreset(id);
    setForm((prev) => ({ ...prev, ...patch }));
    setSavedMsg(null);
  };

  return (
    <form onSubmit={handleSave} className="max-w-5xl mx-auto space-y-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-sky-400">
            <Sliders className="w-3.5 h-3.5" />
            Engine Tuning
          </div>
          <h1 className="text-2xl font-bold text-white mt-0.5">Detection, Heatmap &amp; Alert Settings</h1>
          <p className="text-xs text-slate-400">
            Fine-tune YOLO inference speed, heatmap smoothing, and hysteresis gates without restarting the server.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleReset()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 btn-tactile"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold shadow-lg shadow-sky-500/25 btn-tactile"
          >
            <Save className="w-3.5 h-3.5" />
            Save Settings
          </button>
        </div>
      </div>

      {savedMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          {savedMsg}
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs">
          {errorMsg}
        </div>
      )}

      {/* Quick Profile Presets */}
      <section className="space-y-2.5">
        <div className="text-xs font-semibold uppercase tracking-widest text-slate-400 flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-sky-400" />
          Quick Operational Profiles
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {PRESETS.map((preset) => {
            const selected = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id, preset.patch)}
                className={`group text-left p-4 rounded-2xl border transition-all duration-200 hover:-translate-y-0.5 btn-tactile ${
                  selected
                    ? "bg-sky-500/12 border-sky-400/60 shadow-[0_10px_28px_-14px_rgba(56,189,248,0.45)]"
                    : "surface-card surface-card-hover"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white group-hover:text-sky-300 transition-colors">
                    {preset.name}
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-sky-300">
                    {preset.badge}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{preset.desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Two-Column Settings Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* YOLO Model & Throughput */}
        <div className="surface-card surface-card-hover rounded-2xl p-5 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
                <Cpu className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-white">YOLO Model &amp; Throughput</h3>
                <p className="text-[11px] text-slate-400">Balance detection accuracy vs CPU/GPU frame rate</p>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">YOLO Checkpoint</label>
            <select
              value={form.model_name}
              onChange={(e) => setForm({ ...form, model_name: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 hover:border-sky-500/50 text-sm text-white focus:outline-none focus:border-sky-400 transition-colors"
            >
              <option value="yolov8n.pt">yolov8n.pt — Fastest CPU Inference</option>
              <option value="yolo11n.pt">yolo11n.pt — YOLO11 Nano</option>
              <option value="yolov8s.pt">yolov8s.pt — Higher Accuracy</option>
              <option value="yolo11s.pt">yolo11s.pt — YOLO11 Small</option>
            </select>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80 hover:border-slate-700 transition-colors space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="font-medium text-slate-300">Confidence Threshold</span>
              <span className="font-mono font-semibold tabular-nums px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-300 border border-sky-500/30">
                {form.confidence_threshold.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0.15}
              max={0.85}
              step={0.05}
              value={form.confidence_threshold}
              onChange={(e) => setForm({ ...form, confidence_threshold: Number(e.target.value) })}
              className="w-full cg-slider"
            />
            <p className="text-[11px] text-slate-500">
              Lower values catch distant or partially occluded people; higher values reduce false positives.
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-300">Inference Resolution</label>
            <div className="grid grid-cols-3 gap-2">
              {[480, 640, 960].map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setForm({ ...form, inference_width: w })}
                  className={`py-2 rounded-xl text-xs font-mono border btn-tactile ${
                    form.inference_width === w
                      ? "bg-sky-500/15 border-sky-400/60 text-sky-200 font-semibold"
                      : "bg-slate-950/70 border-slate-800 text-slate-400 hover:border-slate-600 hover:text-white"
                  }`}
                >
                  {w} px
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 hover:border-slate-700 transition-colors">
              <label className="block text-xs text-slate-400 mb-1">Frame Skip</label>
              <input
                type="number"
                min={1}
                max={10}
                value={form.frame_skip}
                onChange={(e) => setForm({ ...form, frame_skip: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-sky-400"
              />
            </div>
            <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 hover:border-slate-700 transition-colors">
              <label className="block text-xs text-slate-400 mb-1">Target FPS</label>
              <input
                type="number"
                min={1}
                max={30}
                value={form.target_fps}
                onChange={(e) => setForm({ ...form, target_fps: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>
        </div>

        {/* Heatmap, Surge & Alert Gating */}
        <div className="surface-card surface-card-hover rounded-2xl p-5 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center text-purple-400">
                <Gauge className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-white">Heatmap, Surge &amp; Alert Gating</h3>
                <p className="text-[11px] text-slate-400">Configure anomaly sensitivity and anti-spam timers</p>
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80 hover:border-slate-700 transition-colors space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="font-medium text-slate-300">Motion-Surge Alert Threshold</span>
              <span className="font-mono font-semibold tabular-nums px-2 py-0.5 rounded-md bg-purple-500/15 text-purple-300 border border-purple-500/30">
                {form.surge_threshold.toFixed(0)} / 100
              </span>
            </div>
            <input
              type="range"
              min={20}
              max={95}
              step={1}
              value={form.surge_threshold}
              onChange={(e) => setForm({ ...form, surge_threshold: Number(e.target.value) })}
              className="w-full cg-slider"
            />
            <p className="text-[11px] text-slate-500">
              Triggers a Motion Surge alert when combined velocity chaos and optical flow exceed this score.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80 hover:border-slate-700 transition-colors space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="font-medium text-slate-300 flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-amber-400" />
                Heatmap Temporal Decay
              </span>
              <span className="font-mono font-semibold tabular-nums px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-300 border border-sky-500/30">
                {form.heatmap_decay.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0.6}
              max={0.98}
              step={0.02}
              value={form.heatmap_decay}
              onChange={(e) => setForm({ ...form, heatmap_decay: Number(e.target.value) })}
              className="w-full cg-slider"
            />
            <p className="text-[11px] text-slate-500">
              Higher values retain crowd heat trails longer; lower values fade vacated zones faster.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 hover:border-slate-700 transition-colors">
              <label className="block text-xs text-slate-400 mb-1">Sustain Window (s)</label>
              <input
                type="number"
                step={0.5}
                min={0.5}
                max={15}
                value={form.sustain_seconds}
                onChange={(e) => setForm({ ...form, sustain_seconds: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-sky-400"
              />
            </div>
            <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 hover:border-slate-700 transition-colors">
              <label className="block text-xs text-slate-400 mb-1">Alert Cooldown (s)</label>
              <input
                type="number"
                step={1}
                min={2}
                max={300}
                value={form.cooldown_seconds}
                onChange={(e) => setForm({ ...form, cooldown_seconds: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>

          {/* Interactive Overlay & Privacy Defaults */}
          <div className="pt-1 space-y-2">
            <div className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-emerald-400" />
              Default Overlays &amp; Privacy
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { key: "show_heatmap", label: "Density Heatmap" },
                  { key: "show_zones", label: "Zone Polygons" },
                  { key: "privacy_blur", label: "Privacy Face Blur" },
                  { key: "sound_alerts", label: "Alert Sound Chime" },
                ] as const
              ).map(({ key, label }) => {
                const on = form[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setForm({ ...form, [key]: !on })}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl border text-xs transition-all btn-tactile ${
                      on
                        ? "bg-sky-500/12 border-sky-500/40 text-slate-100"
                        : "bg-slate-950/70 border-slate-800 text-slate-400 hover:border-slate-600"
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <Eye className="w-3.5 h-3.5 text-sky-400" />
                      {label}
                    </span>
                    <span
                      className={`w-7 h-4 rounded-full p-0.5 transition-colors flex items-center ${
                        on ? "bg-sky-500 justify-end" : "bg-slate-700 justify-start"
                      }`}
                    >
                      <span className="w-3 h-3 rounded-full bg-white shadow-xs" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
