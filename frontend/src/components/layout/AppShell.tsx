import React, { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Check,
  ChevronRight,
  Cpu,
  Home,
  Menu,
  Pentagon,
  Radio,
  Settings,
  ShieldAlert,
  Square,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useLiveStream } from "../../context/LiveStreamContext";

const NAV_ITEMS = [
  { to: "/", label: "Overview", desc: "Command deck", icon: Home },
  { to: "/monitor", label: "Live Monitor", desc: "Video & heatmap", icon: Radio },
  { to: "/zones", label: "Zone Studio", desc: "Polygon ROIs", icon: Pentagon },
  { to: "/alerts", label: "Alert Log", desc: "Incidents", icon: Bell },
  { to: "/analytics", label: "Analytics", desc: "Trends & CSV", icon: BarChart3 },
  { to: "/settings", label: "Settings", desc: "Model & gates", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();
  const {
    telemetry,
    wsConnected,
    settings,
    activeAlertCount,
    toasts,
    dismissToast,
    updateSettingsPatch,
    stopCurrentStream,
    acknowledgeAlert,
  } = useLiveStream();

  const riskBadgeClass =
    telemetry.risk_level === "critical"
      ? "bg-red-500/15 text-red-300 border-red-500/45 shadow-[0_0_16px_-4px_rgba(239,68,68,0.55)]"
      : telemetry.risk_level === "warning"
        ? "bg-amber-500/15 text-amber-300 border-amber-500/45 shadow-[0_0_16px_-4px_rgba(245,158,11,0.45)]"
        : "bg-emerald-500/15 text-emerald-300 border-emerald-500/35";

  return (
    <div className="min-h-screen bg-slate-950/70 bg-tactical-grid text-slate-100 flex">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/70 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left App Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-68 bg-slate-950/90 backdrop-blur-xl border-r border-slate-800/80 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand */}
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800/80">
          <NavLink
            to="/"
            className="flex items-center gap-3 group"
            onClick={() => setSidebarOpen(false)}
          >
            <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-sky-400 via-sky-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-sky-500/25 group-hover:scale-105 group-hover:shadow-sky-400/40 transition-all duration-200">
              <ShieldAlert className="w-5 h-5 text-white" />
              {telemetry.active && (
                <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-950 animate-pulse" />
              )}
            </div>
            <div>
              <div className="font-display font-bold tracking-tight text-sm text-white group-hover:text-sky-300 transition-colors">
                CrowdGuard AI
              </div>
              <div className="text-[11px] text-slate-400">Safety Command OS</div>
            </div>
          </NavLink>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
          <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
            Operations
          </div>
          {NAV_ITEMS.map(({ to, label, desc, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `group relative flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm transition-all duration-200 active:scale-[0.98] ${
                  isActive
                    ? "bg-gradient-to-r from-sky-500/18 via-sky-500/10 to-transparent text-white border border-sky-500/35 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]"
                    : "text-slate-400 hover:text-slate-100 hover:bg-slate-900/90 hover:border-slate-700/70 border border-transparent hover:translate-x-0.5"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-sky-400 shadow-[0_0_10px_rgba(56,189,248,0.9)]" />
                  )}
                  <span className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all duration-200 ${
                        isActive
                          ? "bg-sky-500/20 text-sky-300"
                          : "bg-slate-900/80 text-slate-400 group-hover:bg-slate-800 group-hover:text-sky-300 group-hover:scale-105"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-medium leading-tight">{label}</span>
                      <span className="block text-[10px] text-slate-500 group-hover:text-slate-400 truncate">
                        {desc}
                      </span>
                    </span>
                  </span>

                  <span className="flex items-center gap-1.5 shrink-0">
                    {to === "/monitor" && telemetry.active && (
                      <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 animate-pulse">
                        Live
                      </span>
                    )}
                    {to === "/alerts" && activeAlertCount > 0 && (
                      <span className="px-2 py-0.5 text-[11px] font-semibold tabular-nums rounded-full bg-red-500/20 text-red-300 border border-red-500/40">
                        {activeAlertCount}
                      </span>
                    )}
                    {!isActive && (
                      <ChevronRight className="w-3.5 h-3.5 text-slate-600 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200" />
                    )}
                  </span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* System Status Footer Card */}
        <div className="p-3 border-t border-slate-800/80">
          <NavLink
            to="/settings"
            onClick={() => setSidebarOpen(false)}
            className="block p-3 rounded-xl bg-slate-900/80 hover:bg-slate-900 border border-slate-800 hover:border-sky-500/35 transition-all duration-200 group space-y-2"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Telemetry Socket</span>
              <span className="flex items-center gap-1.5 font-medium text-slate-200">
                <span
                  className={`w-2 h-2 rounded-full ${
                    wsConnected ? "bg-emerald-400 shadow-[0_0_8px_#34d399]" : "bg-amber-400 animate-pulse"
                  }`}
                />
                {wsConnected ? "Live" : "Syncing"}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400 flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-sky-400 group-hover:rotate-12 transition-transform" />
                Model
              </span>
              <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-950 text-sky-300 border border-slate-800">
                {settings?.model_name ?? "yolov8n.pt"}
              </span>
            </div>
          </NavLink>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Command Bar */}
        <header className="h-16 bg-slate-950/75 backdrop-blur-xl border-b border-slate-800/80 px-4 lg:px-6 flex items-center justify-between gap-3 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-300 hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => navigate("/monitor")}
              className="group flex items-center gap-2.5 min-w-0 px-2.5 py-1.5 -ml-2 rounded-xl hover:bg-slate-900/90 transition-colors"
              title="Go to Live Monitor"
            >
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 transition-all ${
                  telemetry.active
                    ? "bg-emerald-400 shadow-[0_0_10px_#34d399] animate-pulse"
                    : "bg-slate-600 group-hover:bg-slate-400"
                }`}
              />
              <span className="text-sm font-medium text-slate-200 group-hover:text-white truncate">
                {telemetry.active ? telemetry.source_name : "System Standby"}
              </span>
              {telemetry.active && (
                <span className="hidden sm:inline-block text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800 text-sky-300">
                  {telemetry.fps.toFixed(1)} FPS
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              onClick={() => navigate("/monitor")}
              className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 hover:border-sky-500/40 text-xs cursor-pointer transition-all"
              title="Live tracked headcount"
            >
              <Users className="w-3.5 h-3.5 text-sky-400" />
              <span className="text-slate-400">People:</span>
              <span className="font-semibold font-mono tabular-nums text-white">{telemetry.total_count}</span>
            </div>

            <div
              onClick={() => navigate("/analytics")}
              className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 hover:border-indigo-500/40 text-xs cursor-pointer transition-all"
              title="Motion surge index (0-100)"
            >
              <Activity className="w-3.5 h-3.5 text-indigo-400" />
              <span className="text-slate-400">Surge:</span>
              <span className="font-semibold font-mono tabular-nums text-white">
                {telemetry.surge_index.toFixed(0)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => navigate("/alerts")}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold uppercase tracking-wider transition-all btn-tactile ${riskBadgeClass}`}
              title="Current safety posture — click to open Alert Log"
            >
              {telemetry.risk_level}
            </button>

            <button
              type="button"
              onClick={() => void updateSettingsPatch({ sound_alerts: !(settings?.sound_alerts ?? true) })}
              title={settings?.sound_alerts ? "Mute alert sound" : "Unmute alert sound"}
              className="p-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 hover:border-slate-600 text-slate-300 btn-tactile"
            >
              {settings?.sound_alerts ?? true ? (
                <Volume2 className="w-4 h-4 text-sky-300" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-500" />
              )}
            </button>

            {telemetry.active && (
              <button
                type="button"
                onClick={() => void stopCurrentStream()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 hover:border-red-400 text-red-300 text-xs font-semibold btn-tactile"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span className="hidden sm:inline">Stop</span>
              </button>
            )}
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 lg:p-6 overflow-x-hidden">{children}</main>
      </div>

      {/* Real-time Alert Toast Stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 w-80 max-w-[calc(100vw-2rem)] space-y-2 pointer-events-none">
          {toasts.map((alert) => (
            <div
              key={alert.id}
              className={`pointer-events-auto p-3 rounded-xl border shadow-2xl backdrop-blur-xl flex flex-col gap-1.5 transition-all ${
                alert.severity === "critical"
                  ? "bg-red-950/90 border-red-500/50 text-red-100 shadow-red-950/50"
                  : "bg-amber-950/90 border-amber-500/50 text-amber-100 shadow-amber-950/40"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-xs uppercase tracking-wider">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{alert.alert_type.replace(/_/g, " ")}</span>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(alert.id)}
                  className="text-white/70 hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs leading-relaxed text-white/90">{alert.message}</p>
              <div className="flex items-center justify-end gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    dismissToast(alert.id);
                    navigate("/alerts");
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-medium btn-tactile"
                >
                  Open Log
                </button>
                <button
                  type="button"
                  onClick={() => void acknowledgeAlert(alert.id)}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-[11px] font-semibold btn-tactile"
                >
                  <Check className="w-3 h-3" />
                  Acknowledge
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
