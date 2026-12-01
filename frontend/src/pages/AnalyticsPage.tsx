import { useCallback, useEffect, useState } from "react";
import { Activity, Bell, Download, RefreshCw, TrendingUp, Users } from "lucide-react";
import { api } from "../api/client";
import { TimeSeriesChart } from "../components/analytics/TimeSeriesChart";
import { useLiveStream } from "../context/LiveStreamContext";
import type { AnalyticsSummary } from "../types";

export function AnalyticsPage() {
  const { telemetry, settings } = useLiveStream();
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<number | undefined>(undefined);

  const loadSummary = useCallback(async () => {
    try {
      const data = await api.getAnalyticsSummary(selectedSessionId);
      setSummary(data);
    } catch {
      // ignore transient errors
    }
  }, [selectedSessionId]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    if (!telemetry.active) return;
    const timer = window.setInterval(() => {
      void loadSummary();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [telemetry.active, loadSummary]);

  const currentSession =
    summary?.recent_sessions.find((s) => s.id === selectedSessionId) ??
    summary?.active_session ??
    summary?.recent_sessions[0] ??
    null;

  const countSeries = (summary?.telemetry ?? []).map((pt) => ({
    label: new Date(pt.timestamp).toLocaleTimeString([], { minute: "2-digit", second: "2-digit" }),
    value: pt.total_count,
  }));

  const surgeSeries = (summary?.telemetry ?? []).map((pt) => ({
    label: new Date(pt.timestamp).toLocaleTimeString([], { minute: "2-digit", second: "2-digit" }),
    value: pt.surge_index,
  }));

  const sessionQuery = currentSession ? `&session_id=${currentSession.id}` : "";

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Analytics &amp; Telemetry Reports</h1>
          <p className="text-xs text-slate-400">
            Hover across charts to inspect exact timestamps, crowd peaks, and surge waves.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {summary && summary.recent_sessions.length > 0 && (
            <select
              value={selectedSessionId ?? currentSession?.id ?? ""}
              onChange={(e) => setSelectedSessionId(e.target.value ? Number(e.target.value) : undefined)}
              className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 hover:border-slate-500 text-xs text-slate-200 transition-colors"
            >
              {summary.recent_sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  #{s.id} — {s.source_name} ({new Date(s.started_at).toLocaleTimeString()})
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => void loadSummary()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 btn-tactile"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>

          <a
            href={`/api/analytics/export?dataset=telemetry&fmt=csv${sessionQuery}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold shadow-lg shadow-sky-500/20 btn-tactile"
          >
            <Download className="w-3.5 h-3.5" />
            Telemetry CSV
          </a>

          <a
            href={`/api/analytics/export?dataset=telemetry&fmt=json${sessionQuery}`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 btn-tactile"
          >
            <Download className="w-3.5 h-3.5" />
            JSON
          </a>
        </div>
      </div>

      {/* Session KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card surface-card-hover rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Peak Occupancy</p>
            <p className="text-2xl font-extrabold font-mono tabular-nums text-white mt-1">
              {currentSession?.peak_count ?? 0}
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-sky-500/12 border border-sky-500/25 flex items-center justify-center text-sky-400">
            <Users className="w-4 h-4" />
          </span>
        </div>

        <div className="surface-card surface-card-hover rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Average Occupancy</p>
            <p className="text-2xl font-extrabold font-mono tabular-nums text-white mt-1">
              {(currentSession?.avg_count ?? 0).toFixed(1)}
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-400">
            <TrendingUp className="w-4 h-4" />
          </span>
        </div>

        <div className="surface-card surface-card-hover rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Peak Surge Index</p>
            <p className="text-2xl font-extrabold font-mono tabular-nums text-white mt-1">
              {(currentSession?.peak_surge ?? 0).toFixed(0)}
              <span className="text-xs font-normal text-slate-500">/100</span>
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-purple-500/12 border border-purple-500/25 flex items-center justify-center text-purple-400">
            <Activity className="w-4 h-4" />
          </span>
        </div>

        <div className="surface-card surface-card-hover rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Total Logged Alerts</p>
            <p className="text-2xl font-extrabold font-mono tabular-nums text-white mt-1">
              {summary?.total_alerts ?? 0}
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-amber-500/12 border border-amber-500/25 flex items-center justify-center text-amber-400">
            <Bell className="w-4 h-4" />
          </span>
        </div>
      </div>

      {/* Interactive Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <TimeSeriesChart
          title="People Count Over Time"
          subtitle="Total tracked individuals across the active monitoring session"
          data={countSeries}
          strokeColor="#38bdf8"
          fillColor="#0284c7"
          maxHint={15}
        />

        <TimeSeriesChart
          title="Motion-Surge Index Over Time"
          subtitle="Combined track velocity variance & Farneback optical flow energy"
          data={surgeSeries}
          strokeColor="#a855f7"
          fillColor="#7e22ce"
          thresholdValue={settings?.surge_threshold ?? 65}
          thresholdLabel={`Surge Gate (${settings?.surge_threshold ?? 65})`}
          maxHint={100}
        />
      </div>
    </div>
  );
}
