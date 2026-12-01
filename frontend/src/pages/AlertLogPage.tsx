import { useCallback, useEffect, useState } from "react";
import { Check, CheckCheck, Download, Image as ImageIcon, RefreshCw, ShieldAlert, Trash2, X } from "lucide-react";
import { api } from "../api/client";
import { useLiveStream } from "../context/LiveStreamContext";
import type { AlertItem } from "../types";

export function AlertLogPage() {
  const { refreshAlerts: syncGlobalAlerts } = useLiveStream();
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [severity, setSeverity] = useState("");
  const [status, setStatus] = useState("");
  const [alertType, setAlertType] = useState("");
  const [loading, setLoading] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await api.getAlerts({
        severity: severity || undefined,
        status: status || undefined,
        alert_type: alertType || undefined,
        limit: 200,
      });
      setAlerts(rows);
    } finally {
      setLoading(false);
    }
  }, [severity, status, alertType]);

  useEffect(() => {
    void loadAlerts();
  }, [loadAlerts]);

  const handleStatus = async (id: number, next: "acknowledged" | "resolved") => {
    await api.updateAlertStatus(id, next);
    await loadAlerts();
    await syncGlobalAlerts();
  };

  const handleAckAll = async () => {
    await api.acknowledgeAllAlerts();
    await loadAlerts();
    await syncGlobalAlerts();
  };

  const handleClear = async () => {
    await api.clearAlerts();
    await loadAlerts();
    await syncGlobalAlerts();
  };

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Alert Log &amp; Incident Center</h1>
          <p className="text-xs text-slate-400">
            Audit overcrowding, motion surge, and bottleneck stagnation alerts with snapshot evidence.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAlerts()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 btn-tactile"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void handleAckAll()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 text-xs font-medium btn-tactile"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            Acknowledge All
          </button>
          <a
            href="/api/analytics/export?dataset=alerts&fmt=csv"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 btn-tactile"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </a>
          <button
            type="button"
            onClick={() => void handleClear()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-300 text-xs font-medium btn-tactile"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Log
          </button>
        </div>
      </div>

      {/* Interactive Filter Pills */}
      <div className="surface-card rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-950/90 p-1 border border-slate-800">
            {[
              { value: "", label: "All" },
              { value: "critical", label: "Critical" },
              { value: "warning", label: "Warning" },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => setSeverity(opt.value)}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                  severity === opt.value
                    ? "bg-sky-500 text-slate-950 font-semibold shadow-sm"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-xl bg-slate-950/90 p-1 border border-slate-800">
            {[
              { value: "", label: "Any Status" },
              { value: "active", label: "Active" },
              { value: "acknowledged", label: "Acked" },
              { value: "resolved", label: "Resolved" },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => setStatus(opt.value)}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                  status === opt.value
                    ? "bg-indigo-500/25 text-indigo-200 border border-indigo-500/40"
                    : "text-slate-400 hover:text-white border border-transparent"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <select
          value={alertType}
          onChange={(e) => setAlertType(e.target.value)}
          className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 hover:border-slate-500 text-xs text-slate-200 transition-colors"
        >
          <option value="">All Incident Types</option>
          <option value="ZONE_CRITICAL">Zone Critical</option>
          <option value="ZONE_WARNING">Zone Warning</option>
          <option value="MOTION_SURGE">Motion Surge</option>
          <option value="BOTTLENECK_RISK">Bottleneck Risk</option>
        </select>
      </div>

      {/* Incident List */}
      <div className="surface-card rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading alert history...</div>
        ) : alerts.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <ShieldAlert className="w-8 h-8 mx-auto text-slate-600" />
            <p className="text-sm font-medium text-slate-300">No matching incidents found</p>
            <p className="text-xs text-slate-500">Alerts triggered during crowd monitoring will appear here automatically.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {alerts.map((a) => (
              <div
                key={a.id}
                className={`relative p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors hover:bg-slate-800/40 border-l-4 ${
                  a.severity === "critical" ? "border-l-red-500" : "border-l-amber-400"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${
                        a.severity === "critical"
                          ? "bg-red-500/15 text-red-300 border-red-500/40"
                          : "bg-amber-500/15 text-amber-300 border-amber-500/40"
                      }`}
                    >
                      {a.severity}
                    </span>
                    <span className="text-xs font-semibold text-white">{a.alert_type.replace(/_/g, " ")}</span>
                    {a.zone_name && <span className="text-xs text-sky-400">• {a.zone_name}</span>}
                    <span className="text-[11px] text-slate-500 font-mono">
                      {new Date(a.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">{a.message}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {a.snapshot_url && (
                    <button
                      type="button"
                      onClick={() => setPreviewUrl(a.snapshot_url)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 btn-tactile"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-sky-400" />
                      Snapshot
                    </button>
                  )}

                  {a.status === "active" && (
                    <button
                      type="button"
                      onClick={() => void handleStatus(a.id, "acknowledged")}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 text-xs font-medium btn-tactile"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Acknowledge
                    </button>
                  )}

                  {a.status !== "resolved" && (
                    <button
                      type="button"
                      onClick={() => void handleStatus(a.id, "resolved")}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-medium btn-tactile"
                    >
                      Resolve
                    </button>
                  )}

                  {a.status === "resolved" && (
                    <span className="px-2.5 py-1 rounded-lg bg-slate-800/80 border border-slate-700 text-slate-400 text-[11px] uppercase">
                      Resolved
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Snapshot Lightbox Modal */}
      {previewUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewUrl(null)}
        >
          <div
            className="surface-card rounded-2xl max-w-3xl w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <span className="text-sm font-semibold text-white">Incident Snapshot Evidence</span>
              <button type="button" onClick={() => setPreviewUrl(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <img src={previewUrl} alt="Incident snapshot" className="w-full max-h-[75vh] object-contain bg-black" />
          </div>
        </div>
      )}
    </div>
  );
}
