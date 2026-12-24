import * as React from "react";
import { formatTrTime } from "@/lib/utils";

interface CarbonPtfChartProps {
  timestamps: string[];
  p10: number[];
  p50: number[];
  p90: number[];
  ptfTry: number[];
  activeHours: number[];
  batchHours: number[];
  deadlineHours: number;
  activeHour: number;
  onSelectHour: (h: number) => void;
}

export function CarbonPtfChart({
  timestamps,
  p10,
  p50,
  p90,
  ptfTry,
  activeHours,
  batchHours,
  deadlineHours,
  activeHour,
  onSelectHour,
}: CarbonPtfChartProps) {
  const n = Math.min(48, p50.length);
  const W = 720;
  const H = 220;
  const pad = { top: 18, right: 52, bottom: 28, left: 46 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const ciSlice = p50.slice(0, n);
  const p10Slice = p10.slice(0, n);
  const p90Slice = p90.slice(0, n);
  const ptfSlice = ptfTry.slice(0, n);

  const ciMin = Math.floor(Math.min(...p10Slice, ...ciSlice) / 20) * 20 - 10;
  const ciMax = Math.ceil(Math.max(...p90Slice, ...ciSlice) / 20) * 20 + 10;
  const ptfMin = Math.max(0, Math.floor(Math.min(...ptfSlice) / 250) * 250 - 200);
  const ptfMax = Math.ceil(Math.max(...ptfSlice) / 250) * 250 + 200;

  const xOf = (i: number) => pad.left + (i / Math.max(n - 1, 1)) * plotW;
  const yCi = (v: number) => pad.top + plotH - ((v - ciMin) / Math.max(ciMax - ciMin, 1)) * plotH;
  const yPtf = (v: number) => pad.top + plotH - ((v - ptfMin) / Math.max(ptfMax - ptfMin, 1)) * plotH;

  const linePath = (vals: number[], yFn: (v: number) => number) =>
    vals.map((v, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yFn(v).toFixed(1)}`).join(" ");

  const bandPath =
    p90Slice.map((v, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yCi(v).toFixed(1)}`).join(" ") +
    " " +
    [...p10Slice]
      .reverse()
      .map((v, idx) => {
        const i = n - 1 - idx;
        return `L${xOf(i).toFixed(1)},${yCi(v).toFixed(1)}`;
      })
      .join(" ") +
    " Z";

  const activeSet = new Set(activeHours);
  const batchSet = new Set(batchHours);
  const stepW = plotW / Math.max(n - 1, 1);

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div>
          <h3 className="font-display text-sm font-semibold text-[var(--ink)]">
            48 Saatlik Karbon Yoğunluğu (P10–P90) &amp; EPİAŞ PTF Fiyat Eğrisi
          </h3>
          <p className="text-xs text-[var(--muted)]">
            Herhangi bir saate tıklayarak veri merkezini o ana sarabilirsin.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono-num">
          <span className="inline-flex items-center gap-1.5 text-[var(--accent)]">
            <span className="h-0.5 w-4 bg-[var(--accent)]" /> Karbon (gCO₂/kWh)
          </span>
          <span className="inline-flex items-center gap-1.5 text-[var(--solar)]">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-[var(--solar)]" /> PTF (TL/MWh)
          </span>
          <span className="inline-flex items-center gap-1.5 text-[var(--ink)]">
            <span className="h-2.5 w-2.5 rounded-xs bg-[var(--accent)]/25 border border-[var(--accent)]/50" /> Pod B Eğitim
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto select-none"
        role="img"
        aria-label="48 saatlik karbon yoğunluğu ve EPİAŞ PTF elektrik fiyatı grafiği"
      >
        {/* Horizontal grid lines */}
        {[0, 0.33, 0.66, 1].map((t, idx) => {
          const y = pad.top + plotH * (1 - t);
          const ciTick = Math.round(ciMin + (ciMax - ciMin) * t);
          const ptfTick = Math.round(ptfMin + (ptfMax - ptfMin) * t);
          return (
            <g key={idx}>
              <line x1={pad.left} y1={y} x2={W - pad.right} y2={y} stroke="var(--border)" strokeWidth="1" />
              <text x={pad.left - 6} y={y + 3} textAnchor="end" fontSize="9.5" fill="var(--accent)" className="font-mono-num">
                {ciTick}
              </text>
              <text x={W - pad.right + 6} y={y + 3} textAnchor="start" fontSize="9.5" fill="var(--solar)" className="font-mono-num">
                {ptfTick}
              </text>
            </g>
          );
        })}

        {/* Active Dispatch Shading for Pod B (Training) & Pod C (Batch) */}
        {Array.from({ length: n }).map((_, h) => {
          const isPodB = activeSet.has(h);
          const isPodC = batchSet.has(h);
          if (!isPodB && !isPodC) return null;
          return (
            <g key={h}>
              {isPodB && (
                <rect
                  x={xOf(h) - stepW / 2}
                  y={pad.top}
                  width={stepW}
                  height={plotH}
                  fill="var(--accent)"
                  opacity={0.18}
                />
              )}
              {isPodC && (
                <rect
                  x={xOf(h) - stepW / 2}
                  y={pad.top + plotH - 6}
                  width={stepW}
                  height={6}
                  fill="var(--wind)"
                  opacity={0.55}
                />
              )}
            </g>
          );
        })}

        {/* Deadline marker */}
        {deadlineHours < n && (
          <line
            x1={xOf(deadlineHours - 1)}
            y1={pad.top}
            x2={xOf(deadlineHours - 1)}
            y2={pad.top + plotH}
            stroke="var(--muted)"
            strokeDasharray="3 3"
            strokeWidth="1"
          />
        )}

        {/* P10-P90 CQR Uncertainty Band */}
        <path d={bandPath} fill="var(--accent)" opacity={0.11} />

        {/* PTF Line (Dashed Amber) */}
        <path
          d={linePath(ptfSlice, yPtf)}
          fill="none"
          stroke="var(--solar)"
          strokeWidth="1.8"
          strokeDasharray="5 3"
        />

        {/* P50 Carbon Line (Solid Emerald) */}
        <path d={linePath(ciSlice, yCi)} fill="none" stroke="var(--accent)" strokeWidth="2.4" />

        {/* Active Playhead Cursor */}
        <line
          x1={xOf(Math.min(activeHour, n - 1))}
          y1={pad.top}
          x2={xOf(Math.min(activeHour, n - 1))}
          y2={pad.top + plotH}
          stroke="var(--ink)"
          strokeWidth="1.6"
        />
        <circle
          cx={xOf(Math.min(activeHour, n - 1))}
          cy={yCi(ciSlice[Math.min(activeHour, n - 1)])}
          r="4.2"
          fill="var(--accent)"
          stroke="var(--surface)"
          strokeWidth="1.5"
        />
        <circle
          cx={xOf(Math.min(activeHour, n - 1))}
          cy={yPtf(ptfSlice[Math.min(activeHour, n - 1)])}
          r="3.8"
          fill="var(--solar)"
          stroke="var(--surface)"
          strokeWidth="1.5"
        />

        {/* X Axis Labels */}
        {[0, 6, 12, 18, 24, 30, 36, 42, 47].filter((h) => h < n).map((h) => (
          <text
            key={h}
            x={xOf(h)}
            y={H - 8}
            textAnchor="middle"
            fontSize="9.5"
            fill="var(--muted)"
            className="font-mono-num"
          >
            {timestamps[h] ? formatTrTime(timestamps[h]).slice(-5) : `+${h}s`}
          </text>
        ))}

        {/* Interactive Click Targets per Hour */}
        {Array.from({ length: n }).map((_, h) => (
          <rect
            key={h}
            x={xOf(h) - stepW / 2}
            y={pad.top}
            width={stepW}
            height={plotH}
            fill="transparent"
            className="cursor-pointer"
            onClick={() => onSelectHour(h)}
          />
        ))}
      </svg>
    </div>
  );
}
