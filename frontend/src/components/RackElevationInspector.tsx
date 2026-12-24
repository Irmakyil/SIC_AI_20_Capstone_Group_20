import * as React from "react";
import { Cpu, Droplets, Flame, Layers, Power, Server } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SimulatedRack } from "./DataCenterFloor";

interface RackElevationInspectorProps {
  rack: SimulatedRack;
  activeHour: number;
  onSelectHour?: (h: number) => void;
}

export function RackElevationInspector({
  rack,
  activeHour,
  onSelectHour,
}: RackElevationInspectorProps) {
  const isRunning = rack.state === "active" || rack.state === "overload";
  const isPaused = rack.state === "checkpoint";
  const isNvl72 = rack.pod === "B";
  const activeSet = new Set(rack.activeHours);

  const statusText =
    rack.state === "active"
      ? "AKTİF"
      : rack.state === "overload"
        ? "PİK YÜK!"
        : rack.state === "checkpoint"
          ? "CHECKPOINT"
          : "BEKLEMEDE";

  const statusColor =
    rack.state === "active"
      ? "text-[var(--accent)] bg-[var(--accent-soft)] border-[var(--accent)]/40"
      : rack.state === "overload"
        ? "text-[var(--warn)] bg-[var(--warn)]/15 border-[var(--warn)]/40"
        : rack.state === "checkpoint"
          ? "text-[var(--solar)] bg-[var(--solar)]/15 border-[var(--solar)]/40"
          : "text-[var(--muted)] bg-[var(--surface-subtle)] border-[var(--border)]";

  return (
    <aside
      aria-label={`${rack.id} 42U CAD kabin kesiti`}
      className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col justify-between gap-3 h-full"
    >
      {/* CAD Header */}
      <div className="flex items-start justify-between gap-2 border-b border-[var(--border)] pb-2.5">
        <div>
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-[var(--ink)]" />
            <h2 className="font-display text-sm font-bold text-[var(--ink)]">
              Kabin {rack.id} · 42U Kesit
            </h2>
          </div>
          <p className="text-xs text-[var(--muted)] mt-0.5">
            {rack.model} · {rack.podName}
          </p>
        </div>
        <span className={cn("text-[10px] font-mono-num font-bold px-2 py-0.5 rounded border whitespace-nowrap", statusColor)}>
          {statusText}
        </span>
      </div>

      {/* Authentic 42U CAD Elevation with U-Ruler + NVLink Switch Split + Liquid Manifolds */}
      <div className="flex gap-2 items-stretch">
        {/* U42..U01 Rack Unit Ruler */}
        <div className="flex flex-col justify-between py-1 text-[8.5px] font-mono-num text-[var(--muted)] w-6 text-right select-none">
          <span>U42</span>
          <span>U32</span>
          <span>U22</span>
          <span>U12</span>
          <span>U01</span>
        </div>

        {/* Cold Liquid Manifold (45°C) */}
        <div className="flex flex-col items-center justify-between py-1 w-5">
          <Droplets className="h-3.5 w-3.5 text-[var(--wind)]" />
          <div className="w-2 flex-1 my-1 rounded-full bg-[var(--wind)]/15 border border-[var(--wind)]/40 relative overflow-hidden">
            <div
              className={cn(
                "absolute inset-x-0 bottom-0 bg-[var(--wind)] transition-all duration-300",
                isRunning ? "h-full opacity-90" : isPaused ? "h-1/2 opacity-50" : "h-1/4 opacity-30"
              )}
            />
          </div>
          <span className="font-mono-num text-[9px] text-[var(--wind)] font-bold">
            {rack.inletTempC}°
          </span>
        </div>

        {/* Steel 42U Cabinet Interior */}
        <div className="flex-1 rounded-lg border-2 border-[var(--ink)]/25 bg-[var(--surface-subtle)] p-2 flex flex-col gap-1">
          {/* U42-U40 Top of Rack Switch */}
          <div className="rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1 flex items-center justify-between text-[9.5px] font-mono-num">
            <span className="text-[var(--muted)]">ToR Switch (400G Fiber)</span>
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
          </div>

          {/* Upper Compute Trays (Trays 1..6) */}
          <div className="flex flex-col gap-[3px]">
            {Array.from({ length: 6 }).map((_, i) => {
              const trayLit = isRunning || (isPaused && i < 2);
              return (
                <div
                  key={`top-${i}`}
                  className="h-2.5 rounded-[2px] border border-[var(--border)] bg-[var(--surface)] px-1.5 flex items-center justify-between"
                >
                  <div className="flex items-center gap-1">
                    <span className="font-mono-num text-[8px] text-[var(--muted)]">
                      T{String(i + 1).padStart(2, "0")}
                    </span>
                    <div className="flex gap-0.5">
                      {Array.from({ length: 4 }).map((__, g) => (
                        <span
                          key={g}
                          className={cn(
                            "h-1.5 w-2.5 rounded-[1px] transition-colors",
                            trayLit
                              ? rack.state === "overload"
                                ? "bg-[var(--warn)]"
                                : isPaused
                                  ? "bg-[var(--solar)]/75"
                                  : "bg-[var(--accent)]/85"
                              : "bg-[var(--border)]"
                          )}
                        />
                      ))}
                    </div>
                  </div>
                  <span className="font-mono-num text-[7.5px] text-[var(--muted)]">
                    {trayLit ? (isNvl72 ? "6.6kW" : "7.2kW") : "0.6kW"}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Center NVLink Switch Spine (Authentic NVIDIA NVL72 Architecture!) */}
          <div className="rounded border border-dashed border-[var(--ink)]/30 bg-[var(--surface)]/80 px-2 py-1 flex items-center justify-between text-[9px] font-mono-num">
            <span className="font-semibold text-[var(--ink)]">
              {isNvl72 ? "NVLink 5.0 Omurga (5.000+ Bakır Hat)" : "PCIe Gen5 Switch Katmanı"}
            </span>
            <span className="text-[var(--muted)]">{isNvl72 ? "1.8 TB/s" : "400G"}</span>
          </div>

          {/* Lower Compute Trays (Trays 7..12) */}
          <div className="flex flex-col gap-[3px]">
            {Array.from({ length: 6 }).map((_, i) => {
              const trayLit = isRunning;
              return (
                <div
                  key={`bot-${i}`}
                  className="h-2.5 rounded-[2px] border border-[var(--border)] bg-[var(--surface)] px-1.5 flex items-center justify-between"
                >
                  <div className="flex items-center gap-1">
                    <span className="font-mono-num text-[8px] text-[var(--muted)]">
                      T{String(i + 7).padStart(2, "0")}
                    </span>
                    <div className="flex gap-0.5">
                      {Array.from({ length: 4 }).map((__, g) => (
                        <span
                          key={g}
                          className={cn(
                            "h-1.5 w-2.5 rounded-[1px] transition-colors",
                            trayLit
                              ? rack.state === "overload"
                                ? "bg-[var(--warn)]"
                                : "bg-[var(--accent)]/85"
                              : "bg-[var(--border)]"
                          )}
                        />
                      ))}
                    </div>
                  </div>
                  <span className="font-mono-num text-[7.5px] text-[var(--muted)]">
                    {trayLit ? (isNvl72 ? "6.6kW" : "7.2kW") : "0.6kW"}
                  </span>
                </div>
              );
            })}
          </div>

          {/* U06-U01 Power Shelf / PDU */}
          <div className="rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1 flex items-center justify-between text-[9.5px] font-mono-num">
            <span className="flex items-center gap-1 text-[var(--muted)]">
              <Power className="h-3 w-3" /> Güç Rafı (PDU)
            </span>
            <span className="font-bold text-[var(--ink)]">
              {rack.currentKw} / {rack.maxKw} kW
            </span>
          </div>
        </div>

        {/* Hot Liquid Return (65°C) */}
        <div className="flex flex-col items-center justify-between py-1 w-5">
          <Flame className="h-3.5 w-3.5 text-[var(--solar)]" />
          <div className="w-2 flex-1 my-1 rounded-full bg-[var(--solar)]/15 border border-[var(--solar)]/40 relative overflow-hidden">
            <div
              className={cn(
                "absolute inset-x-0 top-0 transition-all duration-300",
                rack.state === "overload"
                  ? "h-full bg-[var(--warn)] opacity-95"
                  : isRunning
                    ? "h-full bg-[var(--solar)] opacity-85"
                    : "h-1/4 bg-[var(--solar)] opacity-25"
              )}
            />
          </div>
          <span className="font-mono-num text-[9px] text-[var(--solar)] font-bold">
            {rack.outletTempC}°
          </span>
        </div>
      </div>

      {/* Interactive 48h Activity Strip for THIS Rack */}
      <div>
        <div className="flex items-center justify-between text-[10px] font-mono-num text-[var(--muted)] mb-1">
          <span>48 Saatlik Kabin Programı</span>
          <span>T+{activeHour}s seçili</span>
        </div>
        <div className="grid grid-cols-[repeat(24,minmax(0,1fr))] gap-[2px] rounded border border-[var(--border)] bg-[var(--surface-subtle)] p-1">
          {Array.from({ length: 48 }).map((_, h) => {
            const on = rack.pod === "A" || activeSet.has(h);
            const cur = h === activeHour;
            return (
              <button
                key={h}
                type="button"
                onClick={() => onSelectHour?.(h)}
                title={`T+${h}s: ${on ? "Aktif" : "Beklemede"}`}
                className={cn(
                  "h-2.5 rounded-[1px] transition-all cursor-pointer",
                  on
                    ? rack.state === "overload" && cur
                      ? "bg-[var(--warn)]"
                      : "bg-[var(--accent)]"
                    : "bg-[var(--border)]",
                  cur && "ring-1 ring-[var(--ink)] scale-y-125"
                )}
              />
            );
          })}
        </div>
      </div>

      {/* Rack Technical Specs */}
      <div className="space-y-1 text-xs border-t border-[var(--border)] pt-2">
        <div className="flex justify-between">
          <span className="text-[var(--muted)] flex items-center gap-1">
            <Layers className="h-3.5 w-3.5" /> İş Yükü
          </span>
          <span className="font-medium text-[var(--ink)] text-right">{rack.workloadName}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--muted)] flex items-center gap-1">
            <Cpu className="h-3.5 w-3.5" /> Kapasite
          </span>
          <span className="font-mono-num text-[var(--ink)]">
            {rack.trays} Tepsi · {rack.gpus} GPU
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--muted)]">Esneklik</span>
          <span className="font-mono-num text-[var(--ink)]">{rack.flexibility}</span>
        </div>
      </div>
    </aside>
  );
}
