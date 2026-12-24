import * as React from "react";
import { motion } from "motion/react";
import {
  AlertTriangle,
  Cpu,
  Droplets,
  Flame,
  Gauge,
  PauseCircle,
  ShieldCheck,
  Thermometer,
  Zap,
} from "lucide-react";
import { cn, formatTrTime } from "@/lib/utils";

export type RackState = "active" | "checkpoint" | "standby" | "overload";

export interface SimulatedRack {
  id: string;
  pod: "A" | "B" | "C";
  podName: string;
  model: string;
  roleLabel: string;
  maxKw: number;
  currentKw: number;
  state: RackState;
  trays: number;
  gpus: number;
  flexibility: string;
  workloadName: string;
  activeHours: number[];
  inletTempC: number;
  outletTempC: number;
}

interface DataCenterFloorProps {
  racks: SimulatedRack[];
  selectedRackId: string;
  onSelectRack: (id: string) => void;
  activeHour: number;
  timestamp: string | null;
  ciValue: number;
  ptfTry: number;
  renewablePct: number;
  windPct: number;
  solarPct: number;
  hydroPct: number;
  fossilPct: number;
  ankaraTempC: number;
  transformerLoadPct: number;
  isReboundCase: boolean;
  capEnabled: boolean;
  onToggleCap?: () => void;
  reboundPeakJobs?: number;
}

function stateBadge(state: RackState) {
  switch (state) {
    case "active":
      return {
        label: "AKTİF",
        dot: "bg-[var(--accent)]",
        border: "border-[var(--accent)]",
        chipBg: "bg-[var(--accent-soft)] text-[var(--accent)]",
      };
    case "checkpoint":
      return {
        label: "CHECKPOINT",
        dot: "bg-[var(--solar)]",
        border: "border-[var(--solar)]",
        chipBg: "bg-[var(--solar)]/15 text-[var(--solar)]",
      };
    case "overload":
      return {
        label: "PİK YÜK",
        dot: "bg-[var(--warn)]",
        border: "border-[var(--warn)]",
        chipBg: "bg-[var(--warn)]/15 text-[var(--warn)]",
      };
    default:
      return {
        label: "BEKLEMEDE",
        dot: "bg-[var(--muted)]",
        border: "border-[var(--border)]",
        chipBg: "bg-[var(--surface-subtle)] text-[var(--muted)]",
      };
  }
}

export function DataCenterFloor({
  racks,
  selectedRackId,
  onSelectRack,
  activeHour,
  timestamp,
  ciValue,
  ptfTry,
  renewablePct,
  windPct,
  solarPct,
  hydroPct,
  fossilPct,
  ankaraTempC,
  transformerLoadPct,
  isReboundCase,
  capEnabled,
  onToggleCap,
  reboundPeakJobs,
}: DataCenterFloorProps) {
  const podA = racks.filter((r) => r.pod === "A");
  const podB = racks.filter((r) => r.pod === "B");
  const podC = racks.filter((r) => r.pod === "C");

  const totalItKw = racks.reduce((sum, r) => sum + r.currentKw, 0);
  // Realistic ambient-dependent PUE for closed-loop liquid cooling (dry coolers work harder in heat)
  const hourOfDay = timestamp ? new Date(timestamp).getHours() : (activeHour % 24);
  const diurnalTempOffset = Math.sin(((hourOfDay - 9) / 24) * Math.PI * 2) * 4.5;
  const effectiveAmbient = Math.round((ankaraTempC + diurnalTempOffset) * 10) / 10;
  const dynamicPue = Math.round((1.17 + Math.max(0, effectiveAmbient - 12) * 0.0042) * 100) / 100;
  const totalFacilityKw = Math.round(totalItKw * dynamicPue);
  const coolingHeatKw = Math.round(totalItKw * 0.96); // ~96% of IT power exits as heat

  const isCleanHour = ciValue <= 415;
  const isExpensivePtf = ptfTry >= 2850;
  const isOverloaded = transformerLoadPct > 85;

  return (
    <section
      aria-label="Ankara AI Veri Merkezi Kabin Salonu Kesiti"
      className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden"
    >
      {/* Engineering Schematic Top Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[var(--border)] bg-[var(--surface-subtle)]">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-2 w-2 rounded-full bg-[var(--accent)]" aria-hidden="true" />
          <span className="font-display text-xs font-semibold tracking-wider uppercase text-[var(--ink)]">
            ANKARA TIER-3 AI VERİ MERKEZİ · KABİN SALONU KESİTİ
          </span>
          <span className="hidden sm:inline text-[11px] font-mono-num text-[var(--muted)]">
            8×42U Kabin · Kapalı Devre Sıvı Soğutma · T+{activeHour}s
            {timestamp ? ` (${formatTrTime(timestamp)})` : ""}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-num">
          {isReboundCase && onToggleCap && (
            <button
              type="button"
              onClick={onToggleCap}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-sans text-xs font-medium transition-colors cursor-pointer",
                capEnabled
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "border-[var(--warn)] bg-[var(--warn)]/15 text-[var(--warn)]"
              )}
            >
              {capEnabled ? (
                <>
                  <ShieldCheck className="h-3.5 w-3.5" />
                  ClusterCapacityCap: AÇIK (Cap = 8 · -%67 Pik)
                </>
              ) : (
                <>
                  <AlertTriangle className="h-3.5 w-3.5" />
                  ClusterCapacityCap: KAPALI (24 İş Yığılması!)
                </>
              )}
            </button>
          )}
          <span className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[var(--ink)]">
            <Zap className="h-3 w-3 text-[var(--accent)]" />
            {totalFacilityKw} kW Tesis
          </span>
          <span className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[var(--muted)]">
            PUE {dynamicPue.toFixed(2)}
          </span>
        </div>
      </div>

      {/* Main 3-Zone Architectural Flow: Grid/Transformer -> 3 Pods (8 Racks) -> CDU Cooling */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-0 divide-y xl:divide-y-0 xl:divide-x divide-[var(--border)]">
        {/* ZONE 1: GRID FEED & TRANSFORMER ROOM */}
        <div className="xl:col-span-3 p-4 flex flex-col justify-between gap-3 bg-[var(--surface)]">
          <div>
            <div className="flex items-center justify-between gap-1.5 mb-2">
              <span className="text-[10px] font-mono-num uppercase tracking-wider text-[var(--muted)] whitespace-nowrap">
                01 · ŞEBEKE &amp; TRAFO
              </span>
              <span
                className={cn(
                  "text-[10px] font-mono-num px-1.5 py-0.5 rounded font-semibold whitespace-nowrap",
                  isCleanHour
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "bg-[var(--surface-subtle)] text-[var(--muted)]"
                )}
              >
                {isCleanHour ? "TEMİZ SAAT" : "YÜKSEK CO₂"}
              </span>
            </div>

            {/* Live Carbon + EPİAŞ PTF Dual Readout */}
            <div className="grid grid-cols-2 gap-2 mb-3">
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]/60 p-2.5">
                <div className="text-[10px] text-[var(--muted)] uppercase">Karbon Yoğ.</div>
                <div className="mt-0.5 font-mono-num text-lg font-bold text-[var(--ink)] leading-tight">
                  {Math.round(ciValue)}
                </div>
                <div className="text-[10px] font-mono-num text-[var(--muted)]">gCO₂eq/kWh</div>
              </div>
              <div
                className={cn(
                  "rounded-lg border p-2.5",
                  isExpensivePtf
                    ? "border-[var(--solar)] bg-[var(--solar)]/10"
                    : "border-[var(--border)] bg-[var(--surface-subtle)]/60"
                )}
              >
                <div className="text-[10px] text-[var(--muted)] uppercase flex items-center justify-between">
                  EPİAŞ PTF
                  {isExpensivePtf && <span className="text-[9px] font-bold text-[var(--solar)]">PİK</span>}
                </div>
                <div className="mt-0.5 font-mono-num text-lg font-bold text-[var(--ink)] leading-tight">
                  {Math.round(ptfTry).toLocaleString("tr-TR")}
                </div>
                <div className="text-[10px] font-mono-num text-[var(--muted)]">TL/MWh</div>
              </div>
            </div>

            {/* Fuel Mix Bar (Real EPİAŞ telemetry) */}
            <div className="mb-3">
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-[var(--muted)]">Türkiye Kaynak Dağılımı</span>
                <span className="font-mono-num font-semibold text-[var(--accent)]">
                  %{renewablePct.toFixed(0)} Yenilenebilir
                </span>
              </div>
              <div className="h-2.5 w-full rounded-sm overflow-hidden flex border border-[var(--border)] bg-[var(--surface-subtle)]">
                <div style={{ width: `${windPct}%` }} className="bg-[var(--wind)]" title={`Rüzgâr %${windPct}`} />
                <div style={{ width: `${solarPct}%` }} className="bg-[var(--solar)]" title={`Güneş %${solarPct}`} />
                <div style={{ width: `${hydroPct}%` }} className="bg-[var(--accent)]" title={`Hidro %${hydroPct}`} />
                <div style={{ width: `${fossilPct}%` }} className="bg-[var(--baseline)]" title={`Fosil %${fossilPct}`} />
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] font-mono-num text-[var(--muted)]">
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-xs bg-[var(--wind)]" /> Rüzgâr %{windPct.toFixed(0)}
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-xs bg-[var(--solar)]" /> Güneş %{solarPct.toFixed(0)}
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-xs bg-[var(--accent)]" /> Hidro %{hydroPct.toFixed(0)}
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-xs bg-[var(--baseline)]" /> Fosil %{fossilPct.toFixed(0)}
                </span>
              </div>
            </div>
          </div>

          {/* Transformer Load Meter */}
          <div
            className={cn(
              "rounded-lg border p-2.5 transition-colors",
              isOverloaded
                ? "border-[var(--warn)] bg-[var(--warn)]/10"
                : "border-[var(--border)] bg-[var(--surface-subtle)]/50"
            )}
          >
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="flex items-center gap-1 font-medium text-[var(--ink)]">
                <Gauge className="h-3.5 w-3.5" />
                Trafo &amp; UPS Yükü
              </span>
              <span
                className={cn(
                  "font-mono-num font-bold",
                  isOverloaded ? "text-[var(--warn)]" : "text-[var(--ink)]"
                )}
              >
                %{Math.round(transformerLoadPct)}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[var(--surface)] border border-[var(--border)] overflow-hidden">
              <motion.div
                className={cn(
                  "h-full",
                  isOverloaded
                    ? "bg-[var(--warn)]"
                    : transformerLoadPct > 65
                      ? "bg-[var(--solar)]"
                      : "bg-[var(--accent)]"
                )}
                animate={{ width: `${Math.min(100, Math.max(8, transformerLoadPct))}%` }}
                transition={{ duration: 0.3 }}
              />
            </div>
            <div className="mt-1 text-[10px] text-[var(--muted)]">
              {isReboundCase
                ? capEnabled
                  ? `Kapasite sınırı aktif (maks ${reboundPeakJobs ?? 8} eşzamanlı iş · şebeke stabil)`
                  : `UYARI: ${reboundPeakJobs ?? 24} iş tek saate yığıldı — ani şebeke piki!`
                : "34.5 kV → 400V AC / 48V DC Busway"}
            </div>
          </div>
        </div>

        {/* ZONE 2: SERVER HALL — 3 PODS, 8 CLICKABLE 42U RACKS */}
        <div className="xl:col-span-6 p-4 bg-ops-dots">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[10px] font-mono-num uppercase tracking-widest text-[var(--muted)]">
              02 · KABİN SALONU (DETAY İÇİN BİR KABİNE TIKLA)
            </span>
            <div className="flex items-center gap-3 text-[10px] text-[var(--muted)]">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[var(--accent)]" /> Aktif
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[var(--solar)]" /> Checkpoint
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[var(--muted)]" /> Beklemede
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[
              {
                title: "POD A · INFERENCE",
                subtitle: "%40 · Anlık Servis (Sabit)",
                list: podA,
                note: "Kesintisiz kullanıcı trafiği",
              },
              {
                title: "POD B · NVL72 EĞİTİM",
                subtitle: "%35 · 48s Esnek (Duraklatılabilir)",
                list: podB,
                note: "120 kW/kabin · 72 GPU",
              },
              {
                title: "POD C · BATCH & ETL",
                subtitle: "%25 · 24s Esnek (Kaydırılabilir)",
                list: podC,
                note: "60 kW/kabin · Gece/Öğlen",
              },
            ].map((pod) => (
              <div
                key={pod.title}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)]/95 p-2.5 flex flex-col gap-2"
              >
                <div className="border-b border-[var(--border)] pb-1.5">
                  <div className="font-mono-num text-[10px] font-bold tracking-wider text-[var(--ink)]">
                    {pod.title}
                  </div>
                  <div className="text-[10px] text-[var(--muted)]">{pod.subtitle}</div>
                </div>

                {/* Realistic 42U Cabinet Front Miniatures */}
                <div className={cn("grid gap-2", pod.list.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
                  {pod.list.map((rack) => {
                    const badge = stateBadge(rack.state);
                    const isSelected = rack.id === selectedRackId;
                    const activeSlots =
                      rack.state === "active" || rack.state === "overload"
                        ? 8
                        : rack.state === "checkpoint"
                          ? 3
                          : 1;

                    return (
                      <button
                        key={rack.id}
                        type="button"
                        onClick={() => onSelectRack(rack.id)}
                        aria-pressed={isSelected}
                        aria-label={`${rack.id} ${rack.model} — ${badge.label}, ${rack.currentKw} kW`}
                        className={cn(
                          "group relative rounded-md border p-1.5 text-left transition-all cursor-pointer bg-[var(--surface-subtle)]/70 hover:bg-[var(--surface-subtle)]",
                          isSelected
                            ? "ring-2 ring-[var(--ink)] border-[var(--ink)]"
                            : badge.border
                        )}
                      >
                        {/* Cabinet Top Bezel + LED */}
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-mono-num text-[10px] font-bold text-[var(--ink)]">
                            {rack.id}
                          </span>
                          <span className={cn("h-1.5 w-1.5 rounded-full", badge.dot)} />
                        </div>

                        {/* Top-of-Rack Switch */}
                        <div className="h-1.5 w-full rounded-[1px] bg-[var(--ink)]/20 mb-1" />

                        {/* 42U Perforated Server Trays + Side Liquid Manifold */}
                        <div className="flex gap-1 items-stretch">
                          <div className="flex-1 flex flex-col gap-[2.5px] py-0.5">
                            {Array.from({ length: 8 }).map((_, idx) => {
                              const lit = idx < activeSlots;
                              return (
                                <div
                                  key={idx}
                                  className="h-[4px] rounded-[1px] flex items-center justify-between px-0.5 bg-[var(--ink)]/12"
                                >
                                  <div
                                    className={cn(
                                      "h-[2px] rounded-full transition-all duration-300",
                                      lit
                                        ? rack.state === "overload"
                                          ? "w-full bg-[var(--warn)]"
                                          : rack.state === "checkpoint"
                                            ? "w-1/2 bg-[var(--solar)]"
                                            : "w-4/5 bg-[var(--accent)]"
                                        : "w-1/4 bg-[var(--muted)]/30"
                                    )}
                                  />
                                </div>
                              );
                            })}
                          </div>

                          {/* Cold (blue) & Hot (amber) Liquid Cooling Manifold Pipes */}
                          <div className="flex flex-col gap-0.5 w-[4px] py-0.5">
                            <div
                              className={cn(
                                "flex-1 rounded-full transition-opacity",
                                rack.state === "active" || rack.state === "overload"
                                  ? "bg-[var(--wind)] opacity-90"
                                  : "bg-[var(--wind)] opacity-25"
                              )}
                            />
                            <div
                              className={cn(
                                "flex-1 rounded-full transition-opacity",
                                rack.state === "overload"
                                  ? "bg-[var(--warn)] opacity-95"
                                  : rack.state === "active"
                                    ? "bg-[var(--solar)] opacity-85"
                                    : "bg-[var(--solar)] opacity-20"
                              )}
                            />
                          </div>
                        </div>

                        {/* Bottom Power Shelf Readout */}
                        <div className="mt-1.5 pt-1 border-t border-[var(--border)] flex items-center justify-between">
                          <span className="font-mono-num text-[9px] font-semibold text-[var(--ink)]">
                            {rack.currentKw}kW
                          </span>
                          {rack.state === "checkpoint" && (
                            <PauseCircle className="h-2.5 w-2.5 text-[var(--solar)]" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-auto pt-1 flex items-center justify-between text-[10px] text-[var(--muted)]">
                  <span>{pod.note}</span>
                  <span className="font-mono-num font-semibold text-[var(--ink)]">
                    {pod.list.reduce((s, r) => s + r.currentKw, 0)} kW
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Cold / Hot Aisle Indicator Strip */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)]/90 px-3 py-1.5 text-[10.5px]">
            <span className="inline-flex items-center gap-1 text-[var(--wind)] font-medium whitespace-nowrap">
              <Droplets className="h-3.5 w-3.5" />
              Soğuk Giriş: <strong className="font-mono-num">45°C</strong>
            </span>
            <span className="text-[var(--muted)] text-[10px] font-mono-num whitespace-nowrap">
              Direct-to-Chip · Sıcak/Soğuk Koridor
            </span>
            <span className="inline-flex items-center gap-1 text-[var(--solar)] font-medium whitespace-nowrap">
              <Flame className="h-3.5 w-3.5" />
              Sıcak Dönüş: <strong className="font-mono-num">{totalItKw > 450 ? "65°C" : "56°C"}</strong>
            </span>
          </div>
        </div>

        {/* ZONE 3: CDU & CLOSED-LOOP COOLING */}
        <div className="xl:col-span-3 p-4 flex flex-col justify-between gap-3 bg-[var(--surface)]">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-mono-num uppercase tracking-widest text-[var(--muted)]">
                03 · CDU &amp; SOĞUTMA
              </span>
              <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-[var(--wind)]/15 text-[var(--wind)] font-semibold">
                KAPALI DEVRE
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 mb-3">
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]/60 p-2.5">
                <div className="text-[10px] text-[var(--muted)] uppercase">Atılan Isı</div>
                <div className="mt-0.5 font-mono-num text-lg font-bold text-[var(--ink)] leading-tight">
                  {coolingHeatKw}
                </div>
                <div className="text-[10px] font-mono-num text-[var(--muted)]">kW termal</div>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]/60 p-2.5">
                <div className="text-[10px] text-[var(--muted)] uppercase flex items-center gap-1">
                  <Thermometer className="h-3 w-3" /> Ankara
                </div>
                <div className="mt-0.5 font-mono-num text-lg font-bold text-[var(--ink)] leading-tight">
                  {effectiveAmbient.toFixed(1)}°C
                </div>
                <div className="text-[10px] font-mono-num text-[var(--muted)]">Dış ortam</div>
              </div>
            </div>

            {/* Active vs Flexible Power Summary */}
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--muted)] flex items-center gap-1">
                  <Cpu className="h-3.5 w-3.5" /> Aktif Kabin Sayısı
                </span>
                <span className="font-mono-num font-semibold text-[var(--ink)]">
                  {racks.filter((r) => r.state === "active" || r.state === "overload").length} / {racks.length}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--muted)]">IT Yükü / Soğutma Kaybı</span>
                <span className="font-mono-num text-[var(--ink)]">
                  {totalItKw} / {totalFacilityKw - totalItKw} kW
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--muted)]">Su Tüketimi (WUE)</span>
                <span className="font-mono-num font-semibold text-[var(--accent)]">
                  ~0 L/kWh (Net-Sıfır)
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]/50 p-2.5 text-[11px] text-[var(--muted)] leading-relaxed">
            <strong className="text-[var(--ink)]">Termodinamik Not:</strong> Kapalı devre sıvı soğutma su buharlaştırmaz; ancak dış hava ısındıkça kuru soğutucu fan gücü (PUE) artar. Serin + temiz saatlere kaydırmak soğutma yükünü de hafifletir.
          </div>
        </div>
      </div>
    </section>
  );
}
