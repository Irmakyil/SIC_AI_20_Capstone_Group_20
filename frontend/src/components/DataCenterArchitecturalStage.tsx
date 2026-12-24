import * as React from "react";
import { AlertTriangle, Box, ShieldCheck, Zap } from "lucide-react";
import { cn, formatTrTime } from "@/lib/utils";
import type { RackState, SimulatedRack } from "./DataCenterFloor";

interface DataCenterArchitecturalStageProps {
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
  narratorText: string;
  narratorTone: "clean" | "warn" | "danger" | "neutral";
  onSwitchTo3D?: () => void;
}

function rackPalette(state: RackState) {
  switch (state) {
    case "active":
      return {
        led: "#059669",
        tray: "#10b981",
        drop: "#059669",
        frame: "#059669",
        badge: "AKTİF",
        hotOpacity: 0.9,
        coldOpacity: 0.9,
      };
    case "checkpoint":
      return {
        led: "#d97706",
        tray: "#f59e0b",
        drop: "#d97706",
        frame: "#d97706",
        badge: "CHKPT",
        hotOpacity: 0.45,
        coldOpacity: 0.5,
      };
    case "overload":
      return {
        led: "#dc2626",
        tray: "#ef4444",
        drop: "#dc2626",
        frame: "#dc2626",
        badge: "PİK!",
        hotOpacity: 1,
        coldOpacity: 0.95,
      };
    default:
      return {
        led: "#94a3b8",
        tray: "#64748b",
        drop: "#94a3b8",
        frame: "#64748b",
        badge: "BEKLE",
        hotOpacity: 0.2,
        coldOpacity: 0.25,
      };
  }
}

export function DataCenterArchitecturalStage({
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
  narratorText,
  narratorTone,
  onSwitchTo3D,
}: DataCenterArchitecturalStageProps) {
  const totalItKw = racks.reduce((s, r) => s + r.currentKw, 0);
  const hourOfDay = timestamp ? new Date(timestamp).getHours() : activeHour % 24;
  const diurnalTempOffset = Math.sin(((hourOfDay - 9) / 24) * Math.PI * 2) * 4.5;
  const effectiveAmbient = Math.round((ankaraTempC + diurnalTempOffset) * 10) / 10;
  const dynamicPue = Math.round((1.17 + Math.max(0, effectiveAmbient - 12) * 0.0042) * 100) / 100;
  const totalFacilityKw = Math.round(totalItKw * dynamicPue);
  const coolingHeatKw = Math.round(totalItKw * 0.96);

  const isDaylight = hourOfDay >= 7 && hourOfDay <= 17;
  const sunProgress = isDaylight ? (hourOfDay - 7) / 10 : 0.5;
  const sunX = 110 + sunProgress * 900;
  const sunY = isDaylight ? 44 - Math.sin(sunProgress * Math.PI) * 24 : 26;

  const isOverloaded = transformerLoadPct > 85;
  const isCleanHour = ciValue <= 415;
  const isExpensivePtf = ptfTry >= 2850;
  const buswayColor = isOverloaded
    ? "#dc2626"
    : isExpensivePtf
      ? "#d97706"
      : isCleanHour
        ? "#059669"
        : "#0284c7";

  // Fan rotation duration scales inversely with cooling load (faster when hot!)
  const fanDuration = Math.max(1.2, 5.2 - (coolingHeatKw / 800) * 3.4);

  // Exact horizontal x-positions of our 8 2.5D racks grouped into 3 physical pods
  const rackLayout: Record<string, { x: number; w: number; h: number }> = {
    "A-01": { x: 256, w: 46, h: 132 },
    "A-02": { x: 310, w: 46, h: 132 },
    "A-03": { x: 364, w: 46, h: 132 },
    "B-01": { x: 454, w: 54, h: 142 }, // Taller/wider 120kW NVL72 cabinets!
    "B-02": { x: 516, w: 54, h: 142 },
    "B-03": { x: 578, w: 54, h: 142 },
    "C-01": { x: 676, w: 46, h: 132 },
    "C-02": { x: 730, w: 46, h: 132 },
  };

  const floorY = 326;
  const buswayY = 122;
  const coldPipeY = 354;
  const hotPipeY = 366;

  return (
    <section
      aria-label="Ankara Tier-3 AI Veri Merkezi Mimari Kesit Simülasyonu"
      className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden shadow-xs"
    >
      {/* Top Blueprint Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[var(--border)] bg-[var(--surface-subtle)]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={cn(
              "inline-flex h-2 w-2 rounded-full shrink-0",
              isOverloaded ? "bg-[var(--warn)]" : "bg-[var(--accent)]"
            )}
          />
          <span className="font-display text-xs font-bold tracking-wider uppercase text-[var(--ink)]">
            ANKARA TIER-3 AI VERİ MERKEZİ · MİMARİ KESİT
          </span>
          <span className="hidden md:inline text-[11px] font-mono-num text-[var(--muted)]">
            39.93°N 32.86°E · T+{activeHour}s{timestamp ? ` (${formatTrTime(timestamp)})` : ""}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-num">
          {isReboundCase && onToggleCap && (
            <button
              type="button"
              onClick={onToggleCap}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-sans text-xs font-semibold transition-all cursor-pointer",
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
          <span className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[var(--ink)] font-semibold">
            <Zap className="h-3 w-3 text-[var(--accent)]" />
            {totalFacilityKw} kW
          </span>
          <span className="inline-flex items-center rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[var(--muted)]">
            PUE {dynamicPue.toFixed(2)}
          </span>
          <span className="hidden sm:inline-flex items-center rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[var(--muted)]">
            Ankara {effectiveAmbient.toFixed(1)}°C
          </span>
          {onSwitchTo3D && (
            <button
              type="button"
              onClick={onSwitchTo3D}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--ink)] bg-[var(--ink)] text-[var(--surface)] px-2.5 py-0.5 font-sans text-[11px] font-semibold hover:opacity-90 cursor-pointer"
            >
              <Box className="h-3 w-3" />
              3D Maket
            </button>
          )}
        </div>
      </div>

      {/* UNIFIED 2.5D ARCHITECTURAL CUTAWAY SVG CANVAS */}
      <div className="relative bg-ops-dots border-b border-[var(--border)] px-2 pt-2 pb-1">
        <svg
          viewBox="0 0 1120 426"
          className="w-full h-auto block select-none"
          role="img"
          aria-label="TEİAŞ şebeke trafosundan 3 pod 8 kabinli AI salonuna ve kapalı devre sıvı soğutma kulesine uzanan gerçek zamanlı veri merkezi mimari kesiti"
        >
          <defs>
            {/* Subtle architectural concrete hatch */}
            <pattern id="slabHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="8" stroke="var(--border)" strokeWidth="1" opacity="0.65" />
            </pattern>
            {/* Subtle cabinet isometric right side shading */}
            <linearGradient id="rackBodyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--surface)" />
              <stop offset="100%" stopColor="var(--surface-subtle)" />
            </linearGradient>
            <linearGradient id="skyBand" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={isDaylight ? "#0284c7" : "#1e293b"} stopOpacity={isDaylight ? "0.08" : "0.14"} />
              <stop offset="50%" stopColor={isDaylight ? "#f59e0b" : "#334155"} stopOpacity={isDaylight ? "0.10" : "0.12"} />
              <stop offset="100%" stopColor={isDaylight ? "#0284c7" : "#0f172a"} stopOpacity={isDaylight ? "0.08" : "0.14"} />
            </linearGradient>
          </defs>

          {/* 0. SKY / DIURNAL SOLAR-WIND ATMOSPHERE STRIP */}
          <rect x="16" y="10" width="1088" height="52" rx="6" fill="url(#skyBand)" stroke="var(--border)" strokeWidth="1" />
          {/* Sun / Moon celestial arc */}
          <path d="M 110 52 Q 560 -2 1010 52" fill="none" stroke="var(--border)" strokeWidth="1" strokeDasharray="3 4" />
          {isDaylight ? (
            <g transform={`translate(${sunX}, ${sunY})`}>
              <circle r="10" fill="#f59e0b" opacity="0.22" />
              <circle r="5.5" fill="#f59e0b" />
            </g>
          ) : (
            <g transform={`translate(${sunX}, ${sunY})`}>
              <circle r="6" fill="#64748b" opacity="0.85" />
              <circle cx="3" cy="-2" r="5" fill="var(--surface)" />
            </g>
          )}

          {/* Top Atmospheric Telemetry Readout */}
          <text x="30" y="30" fontSize="9.5" fontWeight="700" fill="var(--muted)" className="font-mono-num">
            {isDaylight ? "GÜNDÜZ · GÜNEŞ + RÜZGÂR PENCERESİ" : "GECE · BAZ YÜK + RÜZGÂR REJİMİ"}
          </text>
          <text x="30" y="47" fontSize="11" fontWeight="700" fill="var(--ink)" className="font-mono-num">
            EPİAŞ TR: {Math.round(ciValue)} gCO₂/kWh · PTF {Math.round(ptfTry).toLocaleString("tr-TR")} TL/MWh · Yenilenebilir %{renewablePct.toFixed(0)}
          </text>

          {/* Compact Fuel Mix Pill in Sky Strip (Right Side) */}
          <g transform="translate(778, 20)">
            <text x="0" y="9" fontSize="9" fill="var(--muted)" className="font-mono-num">
              Rüzgâr %{windPct.toFixed(0)} · Güneş %{solarPct.toFixed(0)} · Hidro %{hydroPct.toFixed(0)} · Fosil %{fossilPct.toFixed(0)}
            </text>
            <rect x="0" y="15" width="308" height="9" rx="2" fill="var(--surface)" stroke="var(--border)" strokeWidth="1" />
            <rect x="1" y="16" width={(windPct / 100) * 306} height="7" fill="#0284c7" />
            <rect x={1 + (windPct / 100) * 306} y="16" width={(solarPct / 100) * 306} height="7" fill="#d97706" />
            <rect x={1 + ((windPct + solarPct) / 100) * 306} y="16" width={(hydroPct / 100) * 306} height="7" fill="#059669" />
            <rect
              x={1 + ((windPct + solarPct + hydroPct) / 100) * 306}
              y="16"
              width={Math.max(0, (fossilPct / 100) * 306)}
              height="7"
              fill="#64748b"
            />
          </g>

          {/* ================================================================= */}
          {/* 1. BUILDING ARCHITECTURAL SHELL & REINFORCED FLOOR SLAB           */}
          {/* ================================================================= */}
          {/* Main Data Center Roofline & Walls */}
          <rect
            x="224"
            y="78"
            width="596"
            height="312"
            rx="6"
            fill="var(--surface)"
            stroke="var(--ink)"
            strokeOpacity="0.22"
            strokeWidth="1.5"
          />
          {/* Roof Truss / Ceiling Beam */}
          <rect x="224" y="78" width="596" height="22" rx="4" fill="var(--surface-subtle)" stroke="var(--border)" strokeWidth="1" />
          <text x="238" y="93" fontSize="9.5" fontWeight="700" fill="var(--muted)" className="font-mono-num">
            BÖLÜM 02 · GÜÇLENDİRİLMİŞ BETON KABİN SALONU (1.5 TON / NVL72 KABİN · SICAK/SOĞUK KORİDOR)
          </text>

          {/* Raised Floor Plenum (Underfloor Liquid Cooling Zone) */}
          <rect x="225" y={floorY} width="594" height="64" fill="url(#slabHatch)" stroke="var(--border)" strokeWidth="1" />
          <line x1="225" y1={floorY} x2="819" y2={floorY} stroke="var(--ink)" strokeOpacity="0.35" strokeWidth="2" />
          <text x="238" y="384" fontSize="8.5" fill="var(--muted)" className="font-mono-num">
            YÜKSELTİLMİŞ DÖŞEME ALTI · DIRECT-TO-CHIP SIVI SOĞUTMA HATTI (45°C GİRİŞ / {totalItKw > 450 ? "65°C" : "56°C"} DÖNÜŞ)
          </text>

          {/* ================================================================= */}
          {/* 2. LEFT MODULE: TEİAŞ 34.5 kV SUBSTATION & TRANSFORMER            */}
          {/* ================================================================= */}
          <g>
            {/* Transmission Pylon */}
            <path
              d={`M 48 ${floorY} L 58 158 L 68 ${floorY} M 44 190 L 72 190 M 48 218 L 68 218 M 51 258 L 65 258`}
              fill="none"
              stroke="var(--muted)"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <text x="58" y="146" textAnchor="middle" fontSize="9" fontWeight="700" fill="var(--muted)" className="font-mono-num">
              TEİAŞ 34.5kV
            </text>

            {/* High-Voltage Cable from Pylon to Transformer */}
            <path
              d="M 68 190 Q 88 210 104 202"
              fill="none"
              stroke={buswayColor}
              strokeWidth="2.4"
              className="animate-grid-flow"
            />

            {/* Substation / Transformer Cabinet */}
            <rect
              x="104"
              y="174"
              width="98"
              height={floorY - 174}
              rx="5"
              fill="var(--surface)"
              stroke={isOverloaded ? "#dc2626" : "var(--ink)"}
              strokeOpacity={isOverloaded ? "0.95" : "0.28"}
              strokeWidth={isOverloaded ? "2" : "1.4"}
            />
            {/* Transformer Cooling Fins */}
            {[188, 196, 204, 212, 220].map((fy) => (
              <line key={fy} x1="112" y1={fy} x2="124" y2={fy} stroke="var(--muted)" strokeWidth="2" />
            ))}
            {/* Dual Transformer Coil Symbol */}
            <circle cx="154" cy="202" r="11" fill="none" stroke={buswayColor} strokeWidth="1.8" />
            <circle cx="166" cy="202" r="11" fill="none" stroke={buswayColor} strokeWidth="1.8" />

            <text x="148" y="164" textAnchor="middle" fontSize="9" fontWeight="700" fill="var(--muted)" className="font-mono-num">
              01 · TRAFO &amp; UPS
            </text>

            {/* Transformer Load Bar Inside Substation */}
            <text x="114" y="240" fontSize="8.5" fill="var(--muted)" className="font-mono-num">
              TRAFO YÜKÜ
            </text>
            <text
              x="192"
              y="240"
              textAnchor="end"
              fontSize="10"
              fontWeight="700"
              fill={isOverloaded ? "#dc2626" : "var(--ink)"}
              className="font-mono-num"
            >
              %{Math.round(transformerLoadPct)}
            </text>
            <rect x="114" y="246" width="78" height="8" rx="2" fill="var(--surface-subtle)" stroke="var(--border)" strokeWidth="1" />
            <rect
              x="115"
              y="247"
              width={Math.min(76, Math.max(6, (transformerLoadPct / 100) * 76))}
              height="6"
              rx="1"
              fill={isOverloaded ? "#dc2626" : transformerLoadPct > 65 ? "#d97706" : "#059669"}
            />

            {/* Status Readout Inside Transformer */}
            <rect
              x="112"
              y="264"
              width="82"
              height="48"
              rx="3"
              fill={isOverloaded ? "#dc262618" : "var(--surface-subtle)"}
              stroke={isOverloaded ? "#dc2626" : "var(--border)"}
              strokeWidth="1"
            />
            <text x="153" y="280" textAnchor="middle" fontSize="9" fontWeight="700" fill={isOverloaded ? "#dc2626" : "var(--ink)"} className="font-mono-num">
              {isReboundCase ? (capEnabled ? `CAP = ${reboundPeakJobs ?? 8} İŞ` : `${reboundPeakJobs ?? 24} İŞ PİK!`) : `${totalFacilityKw} kW`}
            </text>
            <text x="153" y="294" textAnchor="middle" fontSize="8" fill="var(--muted)" className="font-mono-num">
              {isOverloaded ? "ŞEBEKE RİSKİ" : isExpensivePtf ? "PTF PİK SAAT" : "400V BUSWAY"}
            </text>
            <text x="153" y="306" textAnchor="middle" fontSize="8" fill={isExpensivePtf ? "#d97706" : "#059669"} fontWeight="700" className="font-mono-num">
              {Math.round(ptfTry).toLocaleString("tr-TR")} TL/MWh
            </text>

            {/* Foundation Slab under Substation */}
            <rect x="16" y={floorY} width="208" height="64" fill="url(#slabHatch)" stroke="var(--border)" strokeWidth="1" />
            <line x1="16" y1={floorY} x2="224" y2={floorY} stroke="var(--ink)" strokeOpacity="0.3" strokeWidth="2" />
          </g>

          {/* ================================================================= */}
          {/* 3. OVERHEAD 400V POWER BUSWAY (SUBSTATION -> ALL 8 RACKS)         */}
          {/* ================================================================= */}
          <path
            d={`M 196 174 L 196 ${buswayY} L 762 ${buswayY}`}
            fill="none"
            stroke="var(--border)"
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={`M 196 174 L 196 ${buswayY} L 762 ${buswayY}`}
            fill="none"
            stroke={buswayColor}
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="animate-grid-flow"
          />
          <text x="238" y={buswayY - 7} fontSize="8.5" fontWeight="700" fill={buswayColor} className="font-mono-num">
            ÜST GÜÇ KANALI (400V AC → 48V DC BUSWAY)
          </text>

          {/* ================================================================= */}
          {/* 4. UNDERFLOOR COLD (45°C) & HOT (65°C) LIQUID COOLING LOOP        */}
          {/* ================================================================= */}
          {/* Cold Supply Pipe (CDU -> Racks, Blue) */}
          <path
            d={`M 848 ${coldPipeY} L 268 ${coldPipeY}`}
            fill="none"
            stroke="#0284c7"
            strokeWidth="3.5"
            opacity="0.25"
          />
          <path
            d={`M 848 ${coldPipeY} L 268 ${coldPipeY}`}
            fill="none"
            stroke="#0284c7"
            strokeWidth="2"
            className="animate-grid-flow"
          />
          {/* Hot Return Pipe (Racks -> CDU, Vermilion/Amber) */}
          <path
            d={`M 268 ${hotPipeY} L 848 ${hotPipeY}`}
            fill="none"
            stroke={isOverloaded ? "#dc2626" : "#d97706"}
            strokeWidth="3.5"
            opacity="0.25"
          />
          <path
            d={`M 268 ${hotPipeY} L 848 ${hotPipeY}`}
            fill="none"
            stroke={isOverloaded ? "#dc2626" : "#d97706"}
            strokeWidth="2"
            className="animate-grid-flow"
          />

          {/* ================================================================= */}
          {/* 5. 3 POD GROUP FRAMES + 8 INTERACTIVE 2.5D 42U RACKS              */}
          {/* ================================================================= */}
          {/* Draw background Pod Frames FIRST */}
          {[
            { label: "POD A · INFERENCE (%40)", x: 244, w: 184, color: "var(--muted)" },
            { label: "POD B · NVL72 EĞİTİM (%35 · 48s)", x: 442, w: 208, color: "var(--accent)" },
            { label: "POD C · BATCH (%25)", x: 664, w: 130, color: "var(--wind)" },
          ].map((g) => (
            <rect
              key={`frame-${g.label}`}
              x={g.x}
              y="148"
              width={g.w}
              height={floorY - 148}
              rx="4"
              fill="var(--surface-subtle)"
              fillOpacity="0.4"
              stroke="var(--border)"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
          ))}

          {/* Draw Vertical Busway Power Drops BEHIND Pod Label Pills so zero text is ever crossed! */}
          {racks.map((rack) => {
            const geom = rackLayout[rack.id];
            if (!geom) return null;
            const pal = rackPalette(rack.state);
            const topY = floorY - geom.h;
            const cx = geom.x + geom.w / 2;
            return (
              <line
                key={`drop-${rack.id}`}
                x1={cx}
                y1={buswayY}
                x2={cx}
                y2={topY}
                stroke={pal.drop}
                strokeWidth={rack.state === "active" || rack.state === "overload" ? "2.2" : "1.2"}
                strokeDasharray={rack.state === "standby" ? "2 3" : undefined}
                opacity={rack.state === "standby" ? 0.45 : 0.85}
              />
            );
          })}

          {/* Crisp Opaque Pod Label Pills ABOVE the racks (completely clear of busway drops & focus halos!) */}
          {[
            { label: "POD A · INFERENCE (%40)", x: 244, w: 184, color: "var(--ink)" },
            { label: "POD B · NVL72 EĞİTİM (%35 · 48s)", x: 442, w: 208, color: "var(--accent)" },
            { label: "POD C · BATCH (%25)", x: 664, w: 130, color: "var(--wind)" },
          ].map((g) => (
            <g key={`pill-${g.label}`}>
              <rect
                x={g.x + 6}
                y="140"
                width={g.w - 12}
                height="16"
                rx="3"
                fill="var(--surface)"
                stroke="var(--border)"
                strokeWidth="1"
              />
              <text x={g.x + g.w / 2} y="151" textAnchor="middle" fontSize="8.2" fontWeight="700" fill={g.color} className="font-mono-num">
                {g.label}
              </text>
            </g>
          ))}

          {racks.map((rack) => {
            const geom = rackLayout[rack.id];
            if (!geom) return null;
            const pal = rackPalette(rack.state);
            const isSelected = rack.id === selectedRackId;
            const topY = floorY - geom.h;
            const cx = geom.x + geom.w / 2;
            const activeTrays =
              rack.state === "active" || rack.state === "overload"
                ? 9
                : rack.state === "checkpoint"
                  ? 3
                  : 1;

            return (
              <g
                key={rack.id}
                onClick={() => onSelectRack(rack.id)}
                role="button"
                tabIndex={0}
                aria-label={`Kabin ${rack.id} (${rack.model}) — ${pal.badge}, ${rack.currentKw} kW`}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectRack(rack.id);
                  }
                }}
                className="cursor-pointer focus:outline-none"
              >
                {/* Vertical Liquid Cooling Risers into Floor Plenum */}
                <line x1={geom.x + 10} y1={floorY} x2={geom.x + 10} y2={coldPipeY} stroke="#0284c7" strokeWidth="1.6" opacity={pal.coldOpacity} />
                <line x1={geom.x + geom.w - 8} y1={floorY} x2={geom.x + geom.w - 8} y2={hotPipeY} stroke="#d97706" strokeWidth="1.6" opacity={pal.hotOpacity} />

                {/* 2.5D Isometric Right Side Depth Panel */}
                <polygon
                  points={`${geom.x + geom.w},${topY} ${geom.x + geom.w + 7},${topY - 6} ${geom.x + geom.w + 7},${floorY - 6} ${geom.x + geom.w},${floorY}`}
                  fill="var(--border)"
                  stroke="var(--ink)"
                  strokeOpacity="0.2"
                  strokeWidth="0.8"
                />
                {/* 2.5D Isometric Top Roof Panel */}
                <polygon
                  points={`${geom.x},${topY} ${geom.x + 7},${topY - 6} ${geom.x + geom.w + 7},${topY - 6} ${geom.x + geom.w},${topY}`}
                  fill="var(--surface-subtle)"
                  stroke="var(--ink)"
                  strokeOpacity="0.2"
                  strokeWidth="0.8"
                />

                {/* Main Front 42U Cabinet Bezel */}
                <rect
                  x={geom.x}
                  y={topY}
                  width={geom.w}
                  height={geom.h}
                  rx="2"
                  fill="url(#rackBodyGrad)"
                  stroke={isSelected ? "var(--ink)" : pal.frame}
                  strokeWidth={isSelected ? "2.4" : "1.3"}
                />

                {/* Selected Bracket Halo (tight around cabinet, never touching Pod labels or status tags!) */}
                {isSelected && (
                  <rect
                    x={geom.x - 3}
                    y={topY - 8}
                    width={geom.w + 12}
                    height={geom.h + 10}
                    rx="4"
                    fill="none"
                    stroke="var(--ink)"
                    strokeWidth="1.2"
                    strokeDasharray="3 2"
                    opacity="0.7"
                  />
                )}

                {/* Top Header Strip (Rack ID + Pinpoint Status LED) */}
                <rect x={geom.x + 2} y={topY + 2} width={geom.w - 4} height="15" rx="1" fill="var(--surface-subtle)" />
                <text x={geom.x + 5} y={topY + 12.5} fontSize="8.5" fontWeight="700" fill="var(--ink)" className="font-mono-num">
                  {rack.id}
                </text>
                <circle cx={geom.x + geom.w - 7} cy={topY + 9.5} r="2.6" fill={pal.led} />

                {/* Top-of-Rack Switch */}
                <rect x={geom.x + 4} y={topY + 20} width={geom.w - 8} height="5" rx="1" fill="var(--ink)" opacity="0.22" />

                {/* 9 Horizontal Server Trays + Side Liquid Manifolds */}
                {Array.from({ length: 9 }).map((_, tIdx) => {
                  const ty = topY + 28 + tIdx * 8.8;
                  const lit = tIdx < activeTrays;
                  return (
                    <g key={tIdx}>
                      <rect
                        x={geom.x + 4}
                        y={ty}
                        width={geom.w - 13}
                        height="6"
                        rx="1"
                        fill="var(--ink)"
                        opacity="0.09"
                      />
                      <rect
                        x={geom.x + 5.5}
                        y={ty + 1.8}
                        width={lit ? (geom.w - 17) * (rack.state === "checkpoint" ? 0.55 : 0.85) : 6}
                        height="2.4"
                        rx="1"
                        fill={lit ? pal.tray : "var(--muted)"}
                        opacity={lit ? 0.92 : 0.35}
                      />
                    </g>
                  );
                })}

                {/* Internal Vertical Cold (Blue) & Hot (Orange) Liquid Pipes */}
                <rect
                  x={geom.x + geom.w - 7.5}
                  y={topY + 27}
                  width="2"
                  height="80"
                  rx="1"
                  fill="#0284c7"
                  opacity={pal.coldOpacity}
                />
                <rect
                  x={geom.x + geom.w - 4.5}
                  y={topY + 27}
                  width="2"
                  height="80"
                  rx="1"
                  fill="#d97706"
                  opacity={pal.hotOpacity}
                />

                {/* Bottom Power Shelf + Live kW Readout */}
                <rect x={geom.x + 3} y={floorY - 19} width={geom.w - 6} height="16" rx="1" fill="var(--surface-subtle)" stroke="var(--border)" strokeWidth="0.7" />
                <text x={cx} y={floorY - 8} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="var(--ink)" className="font-mono-num">
                  {rack.currentKw}kW
                </text>

                {/* Crisp Opaque Status Pill Sitting Cleanly ABOVE the Underfloor Pipes */}
                <rect
                  x={cx - 19}
                  y={floorY + 5}
                  width="38"
                  height="13"
                  rx="2"
                  fill="var(--surface)"
                  stroke={pal.led}
                  strokeWidth="0.8"
                />
                <text x={cx} y={floorY + 14} textAnchor="middle" fontSize="7.4" fontWeight="700" fill={pal.led} className="font-mono-num">
                  {pal.badge}
                </text>
              </g>
            );
          })}

          {/* ================================================================= */}
          {/* 6. RIGHT MODULE: CDU & CLOSED-LOOP DRY-COOLER FANS                */}
          {/* ================================================================= */}
          <g>
            <rect x="820" y={floorY} width="284" height="64" fill="url(#slabHatch)" stroke="var(--border)" strokeWidth="1" />
            <line x1="820" y1={floorY} x2="1104" y2={floorY} stroke="var(--ink)" strokeOpacity="0.3" strokeWidth="2" />

            {/* CDU Heat Exchanger Unit (Widened to 132px for crisp non-overlapping rows!) */}
            <rect x="836" y="174" width="132" height={floorY - 174} rx="5" fill="var(--surface)" stroke="var(--ink)" strokeOpacity="0.28" strokeWidth="1.4" />
            <text x="902" y="164" textAnchor="middle" fontSize="9" fontWeight="700" fill="var(--muted)" className="font-mono-num">
              03 · CDU &amp; SOĞUTMA
            </text>

            {/* Underfloor risers into CDU bottom */}
            <line x1="848" y1={floorY} x2="848" y2={coldPipeY} stroke="#0284c7" strokeWidth="2" />
            <line x1="862" y1={floorY} x2="862" y2={hotPipeY} stroke={isOverloaded ? "#dc2626" : "#d97706"} strokeWidth="2" />

            {/* Heat Exchanger Coil Graphic */}
            <rect x="846" y="184" width="112" height="48" rx="3" fill="var(--surface-subtle)" stroke="var(--border)" strokeWidth="1" />
            <path
              d="M 856 194 L 948 194 L 856 204 L 948 204 L 856 214 L 948 214"
              fill="none"
              stroke="#0284c7"
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            <text x="902" y="227" textAnchor="middle" fontSize="7.6" fill="var(--muted)" className="font-mono-num">
              45°C ↔ {totalItKw > 450 ? "65°C" : "56°C"} KAPALI DEVRE
            </text>

            {/* CDU Metrics — generous spacing, zero collision! */}
            <text x="848" y="252" fontSize="8.2" fill="var(--muted)" className="font-mono-num">
              ATILAN ISI
            </text>
            <text x="956" y="252" textAnchor="end" fontSize="9.5" fontWeight="700" fill="var(--ink)" className="font-mono-num">
              {coolingHeatKw} kW
            </text>
            <text x="848" y="270" fontSize="8.2" fill="var(--muted)" className="font-mono-num">
              SU (WUE)
            </text>
            <text x="956" y="270" textAnchor="end" fontSize="9" fontWeight="700" fill="#059669" className="font-mono-num">
              ~0 L (Net-0)
            </text>
            <text x="848" y="288" fontSize="8.2" fill="var(--muted)" className="font-mono-num">
              ANKARA
            </text>
            <text x="956" y="288" textAnchor="end" fontSize="9" fontWeight="700" fill="var(--ink)" className="font-mono-num">
              {effectiveAmbient.toFixed(1)}°C · {dynamicPue.toFixed(2)}
            </text>
            <text x="902" y="312" textAnchor="middle" fontSize="8" fill="var(--muted)" className="font-mono-num">
              Aktif Kabin: {racks.filter((r) => r.state === "active" || r.state === "overload").length} / 8
            </text>

            {/* Pipe bridge from CDU to External Dry-Cooler Fans */}
            <line x1="968" y1="216" x2="990" y2="216" stroke="#d97706" strokeWidth="2.4" className="animate-grid-flow" />
            <line x1="968" y1="286" x2="990" y2="286" stroke="#0284c7" strokeWidth="2.4" className="animate-grid-flow" />

            {/* External Dry-Cooler Fan Tower (2 Real Spinning Vector Fans!) */}
            <rect x="990" y="174" width="108" height={floorY - 174} rx="5" fill="var(--surface)" stroke="var(--ink)" strokeOpacity="0.25" strokeWidth="1.4" />
            <text x="1044" y="164" textAnchor="middle" fontSize="9" fontWeight="700" fill="var(--muted)" className="font-mono-num">
              KURU SOĞUTUCU
            </text>

            {[216, 282].map((cy, fIdx) => (
              <g key={fIdx} transform={`translate(1044, ${cy})`}>
                <circle r="24" fill="var(--surface-subtle)" stroke="var(--border)" strokeWidth="1.4" />
                <g>
                  <animateTransform
                    attributeName="transform"
                    type="rotate"
                    from="0 0 0"
                    to="360 0 0"
                    dur={`${fanDuration.toFixed(2)}s`}
                    repeatCount="indefinite"
                  />
                  {[0, 90, 180, 270].map((ang) => (
                    <path
                      key={ang}
                      d="M 0 0 C 6 -4 14 -6 19 -1 C 16 4 7 4 0 0 Z"
                      fill="var(--ink)"
                      opacity="0.55"
                      transform={`rotate(${ang})`}
                    />
                  ))}
                  <circle r="4" fill="var(--surface)" stroke="var(--ink)" strokeWidth="1.2" />
                </g>
              </g>
            ))}

            {/* Heat Exhaust Upward Lines Above Dry-Cooler */}
            {[1022, 1044, 1066].map((hx) => (
              <path
                key={hx}
                d={`M ${hx} 154 Q ${hx + 4} 142 ${hx} 130`}
                fill="none"
                stroke="#d97706"
                strokeWidth="1.3"
                opacity={Math.min(0.85, 0.25 + coolingHeatKw / 900)}
                className="animate-grid-flow"
              />
            ))}
          </g>

          {/* Bottom Engineering Legend Bar inside SVG */}
          <g transform="translate(20, 410)">
            <circle cx="6" cy="0" r="4" fill="#059669" />
            <text x="15" y="3.5" fontSize="9.5" fill="var(--muted)" className="font-mono-num">
              Aktif Hesaplama
            </text>
            <circle cx="122" cy="0" r="4" fill="#d97706" />
            <text x="131" y="3.5" fontSize="9.5" fill="var(--muted)" className="font-mono-num">
              Checkpoint (Duraklatıldı)
            </text>
            <circle cx="294" cy="0" r="4" fill="#94a3b8" />
            <text x="303" y="3.5" fontSize="9.5" fill="var(--muted)" className="font-mono-num">
              Temiz Saat Bekliyor
            </text>
            <circle cx="436" cy="0" r="4" fill="#dc2626" />
            <text x="445" y="3.5" fontSize="9.5" fill="var(--muted)" className="font-mono-num">
              Rebound Pik / Aşırı Yük
            </text>
            <text x="1080" y="3.5" textAnchor="end" fontSize="9.5" fontWeight="600" fill="var(--ink)" className="font-mono-num">
              Detaylı 42U kesit için herhangi bir kabine tıkla →
            </text>
          </g>
        </svg>
      </div>

      {/* Live Hour-by-Hour Dynamic Turkish Engineering Narrator Strip */}
      <div
        className={cn(
          "px-4 py-2.5 flex items-center justify-between gap-3 text-xs",
          narratorTone === "danger"
            ? "bg-[var(--warn)]/12 text-[var(--warn)]"
            : narratorTone === "warn"
              ? "bg-[var(--solar)]/12 text-[var(--ink)]"
              : narratorTone === "clean"
                ? "bg-[var(--accent-soft)]/55 text-[var(--ink)]"
                : "bg-[var(--surface-subtle)]/70 text-[var(--ink)]"
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={cn(
              "font-mono-num text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 uppercase",
              narratorTone === "danger"
                ? "bg-[var(--warn)] text-white"
                : narratorTone === "warn"
                  ? "bg-[var(--solar)] text-white"
                  : narratorTone === "clean"
                    ? "bg-[var(--accent)] text-white"
                    : "bg-[var(--ink)] text-[var(--surface)]"
            )}
          >
            T+{activeHour}s DURUM
          </span>
          <p className="truncate sm:whitespace-normal font-medium leading-snug">{narratorText}</p>
        </div>
      </div>
    </section>
  );
}
