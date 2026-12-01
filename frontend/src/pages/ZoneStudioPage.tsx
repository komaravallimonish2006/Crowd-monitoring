import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, Plus, RefreshCw, Trash2, Undo2, X } from "lucide-react";
import { api } from "../api/client";
import type { Point, Zone } from "../types";

const COLOR_PRESETS = ["#38bdf8", "#a855f7", "#22c55e", "#f59e0b", "#ec4899", "#14b8a6"];

function pointInPoly(pt: Point, poly: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const intersect = yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function ZoneStudioPage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImgRef = useRef<HTMLImageElement | null>(null);

  const [zones, setZones] = useState<Zone[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [hoveredZoneId, setHoveredZoneId] = useState<number | null>(null);
  const [snapshotUrl, setSnapshotUrl] = useState<string>(`/api/streams/snapshot?ts=${Date.now()}`);

  // Drawing mode
  const [drawing, setDrawing] = useState(false);
  const [draftPoints, setDraftPoints] = useState<Point[]>([]);
  const [hoverPoint, setHoverPoint] = useState<Point | null>(null);

  // Form fields
  const [name, setName] = useState("New Zone");
  const [color, setColor] = useState(COLOR_PRESETS[0]);
  const [warningThreshold, setWarningThreshold] = useState(8);
  const [criticalThreshold, setCriticalThreshold] = useState(14);
  const [enabled, setEnabled] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadZones = useCallback(async () => {
    try {
      const list = await api.getZones();
      setZones(list);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load zones.");
    }
  }, []);

  useEffect(() => {
    void loadZones();
  }, [loadZones]);

  const selectZone = (zone: Zone) => {
    setDrawing(false);
    setDraftPoints([]);
    setSelectedId(zone.id);
    setName(zone.name);
    setColor(zone.color);
    setWarningThreshold(zone.warning_threshold);
    setCriticalThreshold(zone.critical_threshold);
    setEnabled(zone.enabled);
    setStatusMsg(null);
    setErrorMsg(null);
  };

  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (bgImgRef.current && bgImgRef.current.complete && bgImgRef.current.naturalWidth > 0) {
      ctx.drawImage(bgImgRef.current, 0, 0, w, h);
    } else {
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(0, 0, w, h);
    }

    // Draw existing zones with cross-hover highlighting
    for (const zone of zones) {
      if (zone.points.length < 3) continue;
      const isSelected = zone.id === selectedId && !drawing;
      const isHovered = zone.id === hoveredZoneId && !drawing;

      ctx.beginPath();
      zone.points.forEach(([nx, ny], idx) => {
        const px = nx * w;
        const py = ny * h;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();

      ctx.fillStyle = `${zone.color}${isHovered ? "55" : isSelected ? "44" : "22"}`;
      ctx.fill();
      ctx.lineWidth = isHovered ? 3.5 : isSelected ? 3 : 2;
      ctx.strokeStyle = isHovered ? "#ffffff" : zone.enabled ? zone.color : "#64748b";
      if (!zone.enabled) ctx.setLineDash([6, 4]);
      else ctx.setLineDash([]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Draw vertex pins on selected/hovered zone
      if (isSelected || isHovered) {
        for (const [nx, ny] of zone.points) {
          ctx.beginPath();
          ctx.arc(nx * w, ny * h, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
          ctx.strokeStyle = zone.color;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      const [lx, ly] = zone.points[0];
      const label = `${zone.name} (${zone.warning_threshold}/${zone.critical_threshold})`;
      ctx.font = "600 13px Inter, sans-serif";
      const tw = ctx.measureText(label).width;
      const boxX = Math.max(6, Math.min(w - tw - 16, lx * w));
      const boxY = Math.max(24, Math.min(h - 10, ly * h - 6));
      ctx.fillStyle = "rgba(2, 6, 23, 0.88)";
      ctx.fillRect(boxX - 5, boxY - 16, tw + 12, 22);
      ctx.fillStyle = zone.enabled ? zone.color : "#94a3b8";
      ctx.fillText(label, boxX + 1, boxY);
    }

    // Draw in-progress polygon
    if (drawing && draftPoints.length > 0) {
      ctx.beginPath();
      draftPoints.forEach(([nx, ny], idx) => {
        const px = nx * w;
        const py = ny * h;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      if (hoverPoint) {
        ctx.lineTo(hoverPoint[0] * w, hoverPoint[1] * h);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      const snapReady =
        draftPoints.length >= 3 &&
        hoverPoint !== null &&
        Math.hypot(hoverPoint[0] - draftPoints[0][0], hoverPoint[1] - draftPoints[0][1]) < 0.025;

      draftPoints.forEach(([nx, ny], idx) => {
        if (idx === 0 && snapReady) {
          ctx.beginPath();
          ctx.arc(nx * w, ny * h, 12, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(56, 189, 248, 0.25)";
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(nx * w, ny * h, idx === 0 ? 7 : 5, 0, Math.PI * 2);
        ctx.fillStyle = idx === 0 ? "#ffffff" : color;
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.stroke();
      });
    }
  }, [zones, selectedId, hoveredZoneId, drawing, draftPoints, hoverPoint, color]);

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      bgImgRef.current = img;
      renderCanvas();
    };
    img.src = snapshotUrl;
  }, [snapshotUrl, renderCanvas]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  const toNormalized = (e: React.MouseEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return [Number(x.toFixed(4)), Number(y.toFixed(4))];
  };

  const handleCanvasMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = toNormalized(e);
    if (drawing) {
      setHoverPoint(pt);
      return;
    }
    const hit = zones.find((z) => z.points.length >= 3 && pointInPoly(pt, z.points));
    setHoveredZoneId(hit ? hit.id : null);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = toNormalized(e);
    if (drawing) {
      if (draftPoints.length >= 3) {
        const [fx, fy] = draftPoints[0];
        if (Math.hypot(pt[0] - fx, pt[1] - fy) < 0.025) {
          void handleSaveNewZone();
          return;
        }
      }
      setDraftPoints((prev) => [...prev, pt]);
      return;
    }

    const hit = zones.find((z) => z.points.length >= 3 && pointInPoly(pt, z.points));
    if (hit) selectZone(hit);
  };

  const handleStartDrawing = () => {
    setSelectedId(null);
    setDrawing(true);
    setDraftPoints([]);
    setName(`Zone ${zones.length + 1}`);
    setColor(COLOR_PRESETS[zones.length % COLOR_PRESETS.length]);
    setWarningThreshold(8);
    setCriticalThreshold(14);
    setEnabled(true);
    setStatusMsg("Click at least 3 points on the canvas to define the polygon.");
    setErrorMsg(null);
  };

  const handleSaveNewZone = async () => {
    if (draftPoints.length < 3) {
      setErrorMsg("Click at least 3 vertices on the frame first.");
      return;
    }
    setErrorMsg(null);
    try {
      const created = await api.createZone({
        name: name.trim() || `Zone ${zones.length + 1}`,
        points: draftPoints,
        color,
        warning_threshold: warningThreshold,
        critical_threshold: Math.max(warningThreshold, criticalThreshold),
        enabled,
      });
      await loadZones();
      setDrawing(false);
      setDraftPoints([]);
      setSelectedId(created.id);
      setStatusMsg(`Created zone "${created.name}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save zone.");
    }
  };

  const handleUpdateSelected = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedId === null) return;
    setErrorMsg(null);
    try {
      const updated = await api.updateZone(selectedId, {
        name,
        color,
        warning_threshold: warningThreshold,
        critical_threshold: Math.max(warningThreshold, criticalThreshold),
        enabled,
      });
      await loadZones();
      setStatusMsg(`Updated "${updated.name}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to update zone.");
    }
  };

  const handleDeleteZone = async (id: number) => {
    setErrorMsg(null);
    try {
      await api.deleteZone(id);
      if (selectedId === id) setSelectedId(null);
      await loadZones();
      setStatusMsg("Zone deleted.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete zone.");
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Interactive Polygon Zone Studio</h1>
          <p className="text-xs text-slate-400">
            Hover zones to highlight boundaries across the canvas and list, or draw custom monitoring polygons.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSnapshotUrl(`/api/streams/snapshot?ts=${Date.now()}`)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 btn-tactile"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh Frame
          </button>

          {!drawing ? (
            <button
              type="button"
              onClick={handleStartDrawing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold shadow-lg shadow-sky-500/20 btn-tactile"
            >
              <Plus className="w-4 h-4" />
              Draw New Zone
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setDraftPoints((p) => p.slice(0, -1))}
                disabled={draftPoints.length === 0}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 disabled:opacity-40 btn-tactile"
              >
                <Undo2 className="w-3.5 h-3.5" />
                Undo Point
              </button>
              <button
                type="button"
                onClick={() => void handleSaveNewZone()}
                disabled={draftPoints.length < 3}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold disabled:opacity-40 btn-tactile"
              >
                <Check className="w-3.5 h-3.5" />
                Save Polygon ({draftPoints.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawing(false);
                  setDraftPoints([]);
                }}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs btn-tactile"
              >
                <X className="w-3.5 h-3.5" />
                Cancel
              </button>
            </>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/30 text-sky-200 text-xs">{statusMsg}</div>
      )}
      {errorMsg && (
        <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs">{errorMsg}</div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Interactive Canvas */}
        <div className="xl:col-span-8 surface-card rounded-2xl p-3">
          <canvas
            ref={canvasRef}
            width={960}
            height={540}
            onClick={handleCanvasClick}
            onMouseMove={handleCanvasMove}
            onMouseLeave={() => {
              setHoverPoint(null);
              setHoveredZoneId(null);
            }}
            className={`w-full aspect-video rounded-xl border border-slate-800 bg-slate-950 transition-colors ${
              drawing ? "cursor-crosshair" : hoveredZoneId !== null ? "cursor-pointer" : "cursor-default"
            }`}
          />
          <p className="text-[11px] text-slate-400 mt-2 px-1">
            {drawing
              ? "Click on the frame to place vertices. Hover near the first white point to snap-close, or click Save Polygon."
              : "Click or hover any polygon on the canvas to sync and inspect its capacity thresholds."}
          </p>
        </div>

        {/* Zone Config & List Panel */}
        <div className="xl:col-span-4 space-y-4">
          {(drawing || selectedId !== null) && (
            <form
              onSubmit={
                drawing
                  ? (e) => {
                      e.preventDefault();
                      void handleSaveNewZone();
                    }
                  : handleUpdateSelected
              }
              className="surface-card rounded-2xl p-4 space-y-3"
            >
              <h3 className="text-sm font-semibold text-white">
                {drawing ? "New Polygon Settings" : "Edit Selected Zone"}
              </h3>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Zone Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 hover:border-slate-500 text-sm text-white focus:outline-none focus:border-sky-500 transition-colors"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Zone Accent Color</label>
                <div className="flex items-center gap-2">
                  {COLOR_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      className={`w-6 h-6 rounded-full border-2 transition-transform hover:scale-115 ${
                        color === c ? "border-white scale-110" : "border-transparent opacity-70"
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Warning Limit</label>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={warningThreshold}
                    onChange={(e) => setWarningThreshold(Number(e.target.value))}
                    className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 hover:border-slate-500 text-sm font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Critical Limit</label>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={criticalThreshold}
                    onChange={(e) => setCriticalThreshold(Number(e.target.value))}
                    className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 hover:border-slate-500 text-sm font-mono text-white"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="rounded accent-sky-500"
                />
                Zone monitoring enabled
              </label>

              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold btn-tactile"
              >
                {drawing ? "Create Polygon Zone" : "Save Zone Changes"}
              </button>
            </form>
          )}

          {/* Saved Zones List */}
          <div className="surface-card rounded-2xl p-4 space-y-2.5">
            <h3 className="text-sm font-semibold text-white">Configured Zones ({zones.length})</h3>
            {zones.length === 0 ? (
              <p className="text-xs text-slate-500">No zones configured yet. Click Draw New Zone to begin.</p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {zones.map((z) => {
                  const isHighlighted = hoveredZoneId === z.id || (selectedId === z.id && !drawing);
                  return (
                    <div
                      key={z.id}
                      onMouseEnter={() => setHoveredZoneId(z.id)}
                      onMouseLeave={() => setHoveredZoneId(null)}
                      onClick={() => selectZone(z)}
                      className={`p-3 rounded-xl border cursor-pointer transition-all duration-150 flex items-center justify-between gap-2 ${
                        isHighlighted
                          ? "bg-sky-500/12 border-sky-400/50 translate-x-0.5"
                          : "bg-slate-950/65 border-slate-800 hover:border-slate-600"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: z.color }} />
                          <span className="text-xs font-semibold text-white truncate">{z.name}</span>
                          {!z.enabled && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">Paused</span>
                          )}
                        </div>
                        <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                          Warn: {z.warning_threshold} • Crit: {z.critical_threshold} • {z.points.length} pts
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDeleteZone(z.id);
                        }}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                        title="Delete zone"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
