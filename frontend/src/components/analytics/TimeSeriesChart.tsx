import React, { useId, useState } from "react";

interface SeriesPoint {
  label: string;
  value: number;
}

interface TimeSeriesChartProps {
  title: string;
  subtitle?: string;
  data: SeriesPoint[];
  strokeColor: string;
  fillColor: string;
  thresholdValue?: number;
  thresholdLabel?: string;
  unit?: string;
  maxHint?: number;
}

export function TimeSeriesChart({
  title,
  subtitle,
  data,
  strokeColor,
  fillColor,
  thresholdValue,
  thresholdLabel,
  unit = "",
  maxHint,
}: TimeSeriesChartProps) {
  const gradId = useId().replace(/:/g, "");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 640;
  const height = 228;
  const padLeft = 42;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 30;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const dataMax = data.reduce((acc, pt) => Math.max(acc, pt.value), 0);
  const yMax = Math.max(maxHint ?? 5, dataMax * 1.15, (thresholdValue ?? 0) * 1.1, 1);

  const coords = data.map((pt, idx) => {
    const x = data.length <= 1 ? padLeft + innerW / 2 : padLeft + (idx / (data.length - 1)) * innerW;
    const y = padTop + innerH - (pt.value / yMax) * innerH;
    return { x, y, ...pt };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`
      : "";

  const thresholdY =
    thresholdValue !== undefined ? padTop + innerH - Math.min(1, thresholdValue / yMax) * innerH : null;

  const gridTicks = [0, 0.25, 0.5, 0.75, 1];
  const hovered = hoverIdx !== null && coords[hoverIdx] ? coords[hoverIdx] : null;
  const peakVal = dataMax;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (coords.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    let closestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < coords.length; i++) {
      const dist = Math.abs(coords[i].x - relX);
      if (dist < bestDist) {
        bestDist = dist;
        closestIdx = i;
      }
    }
    setHoverIdx(closestIdx);
  };

  return (
    <div className="surface-card surface-card-hover rounded-2xl p-5">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h3 className="text-sm font-semibold text-white">{title}</h3>
          {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
        </div>
        {data.length > 0 && (
          <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono tabular-nums">
            <span className="px-2 py-1 rounded-lg bg-slate-950/80 border border-slate-800 text-slate-400">
              Peak: <span className="text-slate-100 font-semibold">{peakVal.toFixed(1)}{unit}</span>
            </span>
            <span className="px-2 py-1 rounded-lg bg-slate-950/80 border border-slate-800 text-slate-400">
              Now:{" "}
              <span className="text-sky-300 font-semibold">
                {(hovered ? hovered.value : data[data.length - 1].value).toFixed(1)}
                {unit}
              </span>
            </span>
          </div>
        )}
      </div>

      {data.length === 0 ? (
        <div className="h-56 flex items-center justify-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl bg-slate-950/40">
          Start a video, webcam, or demo stream to collect live telemetry points.
        </div>
      ) : (
        <div className="relative">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setHoverIdx(null)}
            className="w-full h-56 overflow-visible cursor-crosshair select-none"
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={strokeColor} stopOpacity="0.34" />
                <stop offset="100%" stopColor={fillColor} stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {gridTicks.map((t) => {
              const gy = padTop + innerH * (1 - t);
              const labelVal = Math.round(yMax * t);
              return (
                <g key={t}>
                  <line x1={padLeft} y1={gy} x2={width - padRight} y2={gy} stroke="#1e293b" strokeWidth="1" />
                  <text x={padLeft - 8} y={gy + 4} textAnchor="end" fontSize="10" fill="#64748b">
                    {labelVal}
                  </text>
                </g>
              );
            })}

            {thresholdY !== null && (
              <g>
                <line
                  x1={padLeft}
                  y1={thresholdY}
                  x2={width - padRight}
                  y2={thresholdY}
                  stroke="#ef4444"
                  strokeWidth="1.2"
                  strokeDasharray="5 4"
                />
                {thresholdLabel && (
                  <text x={width - padRight} y={thresholdY - 5} textAnchor="end" fontSize="10" fill="#f87171">
                    {thresholdLabel}
                  </text>
                )}
              </g>
            )}

            {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke={strokeColor}
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}

            {/* Hover crosshair and active point */}
            {hovered && (
              <g>
                <line
                  x1={hovered.x}
                  y1={padTop}
                  x2={hovered.x}
                  y2={padTop + innerH}
                  stroke="rgba(148, 163, 184, 0.45)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <circle cx={hovered.x} cy={hovered.y} r="8" fill={strokeColor} fillOpacity="0.22" />
                <circle cx={hovered.x} cy={hovered.y} r="4" fill="#ffffff" stroke={strokeColor} strokeWidth="2.5" />
                <g
                  transform={`translate(${Math.min(width - 134, Math.max(padLeft + 4, hovered.x - 56))}, ${Math.max(
                    4,
                    hovered.y - 38,
                  )})`}
                >
                  <rect width="118" height="28" rx="7" fill="rgba(2, 6, 23, 0.92)" stroke="rgba(71, 85, 105, 0.8)" />
                  <text x="8" y="13" fontSize="9.5" fill="#94a3b8">
                    {hovered.label}
                  </text>
                  <text x="110" y="20" textAnchor="end" fontSize="11" fontWeight="700" fill="#f8fafc">
                    {hovered.value.toFixed(1)}{unit}
                  </text>
                </g>
              </g>
            )}

            {coords.length > 0 && (
              <>
                <text x={padLeft} y={height - 6} fontSize="10" fill="#64748b">
                  {coords[0].label}
                </text>
                <text x={width - padRight} y={height - 6} textAnchor="end" fontSize="10" fill="#64748b">
                  {coords[coords.length - 1].label}
                </text>
              </>
            )}
          </svg>
        </div>
      )}
    </div>
  );
}
