import * as React from "react";
import { CheckCircle2, Droplets, Factory, Layers, Leaf, Scale, ShieldAlert, ShieldCheck, ThermometerSun, TrendingDown } from "lucide-react";
import { TurkiyeGridMap } from "./TurkiyeGridMap";
import type { ScheduleResponse } from "@/lib/api";
import { cn } from "@/lib/utils";

interface AdvancedEvidenceViewProps {
  metrics: Record<string, any> | null;
  advanced: Record<string, any> | null;
  data: ScheduleResponse | null;
  powerKw: number;
}

export function AdvancedEvidenceView({
  metrics,
  advanced,
  data,
  powerKw,
}: AdvancedEvidenceViewProps) {
  const m1 = metrics?.m1_validation?.overall;
  const p4 = metrics?.phase4_dl_and_stress_test;
  const shap = metrics?.shap_top_features;

  const mef = advanced?.marginal_emissions;
  const seas = advanced?.seasonal_cv_and_ensemble;
  const pareto = advanced?.carbon_cost_pareto;
  const roi = advanced?.turkiye_impact_roi;
  const thermal = advanced?.thermal_water_nexus;
  const conformal = advanced?.conformal_risk;

  const p48: any[] = pareto?.pareto_simulation?.by_deadline?.["48h"]?.pause_resume ?? [];
  const dc10 = roi?.single_10mw_ai_datacenter;
  const nat = roi?.national_scale_win_win_alpha_0_6 ?? roi?.["national_scale_win_win_alpha_0.6"];
  const folds24 = seas?.walk_forward_4season_cv?.["24h"]?.folds;
  const slices = seas?.hard_regime_slice_analysis_h24?.slices;
  const ensHf = seas?.hybrid_ensemble?.historical_forecast;

  const ankSummer = thermal?.cities?.ankara?.air_evaporative?.summer_jja;
  const ankNexus = thermal?.facility_10mw_ankara_nexus;
  const diurnalSummer: any[] = thermal?.summer_diurnal_paradox_ankara ?? [];

  const confPrAll = conformal?.risk_aware_scheduling_48h?.pause_resume?.all_test_windows;
  const confPrVol = conformal?.risk_aware_scheduling_48h?.pause_resume?.high_uncertainty_top20pct_windows;
  const confCone: any[] = conformal?.sample_72h_conformal_cone ?? [];
  const confRegimes = conformal?.regime_diagnostics_24h;

  return (
    <div className="space-y-6">
      {/* Top 6 Verified Headline KPIs */}
      <section aria-label="Doğrulanmış bilimsel kilometre taşları" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        {[
          {
            tag: "M1 · DOĞRULAMA",
            value: m1 ? `+${m1.average_difference_pct}%` : "+0.35%",
            sub: m1 ? `Electricity Maps TR · r = ${m1.pearson_r}` : "26.301 saat · r = 0.9987",
            icon: CheckCircle2,
          },
          {
            tag: "4 MEVSİM WALK-FORWARD",
            value: seas ? `%${Number(seas.walk_forward_4season_cv["24h"].four_season_mean.mape_pct).toFixed(2)}` : "%4.00",
            sub: "8.760 saat tam yıl · Tüm mevsimde +25–48%",
            icon: Layers,
          },
          {
            tag: "PARETO (α = 0.70)",
            value: "-%7.9 / -%12.4",
            sub: "Aynı anda CO₂ ve EPİAŞ PTF fatura düşüşü",
            icon: Scale,
          },
          {
            tag: "MARJİNAL EMİSYON",
            value: mef ? `${mef.overall.mef_net_load_gco2_kwh} g` : "268.9 g",
            sub: mef
              ? `Hidro %${mef.overall.marginal_fuel_shares_pct.dammed_hydro} · Gaz %${mef.overall.marginal_fuel_shares_pct.natural_gas}`
              : "R² = 0.682 · Kömür baz yük (%9)",
            icon: Leaf,
          },
          {
            tag: "ISIL & SU NEXUS (SDG 6)",
            value: ankNexus ? `${ankNexus.modern_nvl72_liquid_dry_cooler.water_eliminated_vs_evaporative_million_liters_yr} Mn L` : "37.6 Mn L",
            sub: ankSummer
              ? `Yaz suyu +${ankSummer.thermal_over_grid_only.extra_water_reduction_pct.toFixed(1)}% · Net-0 Su`
              : "15 olimpik havuz/yıl · PUE(T)×CI",
            icon: Droplets,
          },
          {
            tag: "CONFORMAL SIFIR-PİŞMANLIK",
            value: confPrAll ? `%${confPrAll.cqr_gated_zero_regret.zero_regret_rate_pct}` : "%97.02",
            sub: conformal
              ? `ACI %${conformal.aci_online_24h.empirical_coverage_pct.toFixed(1)} · Zor gün P99 \u2212%0.30`
              : "CQR-Gated güvenilir karar garantisi",
            icon: ShieldCheck,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.tag}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 flex flex-col justify-between gap-1.5"
            >
              <div className="flex items-center justify-between text-[10px] font-mono-num tracking-wider text-[var(--muted)]">
                <span className="truncate">{card.tag}</span>
                <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
              </div>
              <div className="font-mono-num text-lg font-bold text-[var(--ink)] whitespace-nowrap">{card.value}</div>
              <div className="text-[11px] text-[var(--muted)] leading-snug">{card.sub}</div>
            </div>
          );
        })}
      </section>

      {/* Row 2: Two Capstone Differentiators — Thermal-Water Nexus & Conformal Zero-Regret */}
      {(thermal || conformal) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Thermal-Aware Carbon + PUE + Water Nexus */}
          {thermal && (
            <section className="lg:col-span-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col justify-between gap-3">
              <div>
                <h2 className="font-display text-sm font-bold text-[var(--ink)] flex items-center gap-1.5">
                  <ThermometerSun className="h-4 w-4 text-[var(--solar)]" />
                  Isıl-Farkında (Thermal + Su + PUE) Nexus · CO₂ = IT × PUE(T) × CI
                </h2>
                <p className="text-xs text-[var(--muted)] mt-0.5">
                  Yaz öğle paradoksu: Sadece şebeke karbonunu izleyen klasik zamanlayıcı Ankara&apos;da 34–38°C sıcağa atlayarak
                  buharlaşmalı su tüketimini <strong className="text-[var(--warn)]">+%19,0 artırır</strong>; Isıl-Farkında zamanlama hem gerçek
                  tesis CO₂&apos;sini daha çok düşürür hem suyu kurtarır.
                </p>
              </div>

              {/* Ankara Summer Diurnal Paradox SVG */}
              {diurnalSummer.length > 0 && (
                <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]/45 p-2.5">
                  <svg viewBox="0 0 520 155" className="w-full h-auto" role="img" aria-label="Ankara Yaz Öğle Karbon ve PUE Paradoksu">
                    {(() => {
                      const pad = { l: 38, r: 16, t: 22, b: 22 };
                      const w = 520 - pad.l - pad.r;
                      const h = 155 - pad.t - pad.b;
                      const minV = 350;
                      const maxV = 655;
                      const xMap = (hr: number) => pad.l + (hr / 23) * w;
                      const yMap = (v: number) => pad.t + h - ((v - minV) / (maxV - minV)) * h;
                      const gridPath = diurnalSummer
                        .map((r, i) => `${i === 0 ? "M" : "L"}${xMap(r.hour).toFixed(1)},${yMap(r.grid_ci).toFixed(1)}`)
                        .join(" ");
                      const effPath = diurnalSummer
                        .map((r, i) => `${i === 0 ? "M" : "L"}${xMap(r.hour).toFixed(1)},${yMap(r.eff_ci_evap).toFixed(1)}`)
                        .join(" ");
                      const liqPath = diurnalSummer
                        .map((r, i) => `${i === 0 ? "M" : "L"}${xMap(r.hour).toFixed(1)},${yMap(r.eff_ci_liq).toFixed(1)}`)
                        .join(" ");
                      return (
                        <>
                          {/* Midday heat penalty zone (12-16h) */}
                          <rect
                            x={xMap(12)}
                            y={pad.t}
                            width={xMap(16) - xMap(12)}
                            height={h}
                            fill="#f59e0b"
                            opacity="0.14"
                          />
                          <text x={(xMap(12) + xMap(16)) / 2} y={pad.t + h - 5} textAnchor="middle" fontSize="7.8" fontWeight="700" fill="#b45309" className="font-mono-num">
                            ÖĞLE ISI CEZASI (31°C+)
                          </text>
                          {[400, 500, 600].map((v) => (
                            <g key={v}>
                              <line x1={pad.l} y1={yMap(v)} x2={520 - pad.r} y2={yMap(v)} stroke="var(--border)" strokeDasharray="2 3" />
                              <text x={pad.l - 5} y={yMap(v) + 3} textAnchor="end" fontSize="8.5" fill="var(--muted)" className="font-mono-num">
                                {v}
                              </text>
                            </g>
                          ))}
                          <path d={effPath} fill="none" stroke="#dc2626" strokeWidth="2.2" />
                          <path d={liqPath} fill="none" stroke="#059669" strokeWidth="1.9" strokeDasharray="4 2" />
                          <path d={gridPath} fill="none" stroke="#0284c7" strokeWidth="1.9" />
                          {[0, 6, 12, 18, 23].map((hr) => (
                            <text key={hr} x={xMap(hr)} y={150} textAnchor="middle" fontSize="8.5" fill="var(--muted)" className="font-mono-num">
                              {String(hr).padStart(2, "0")}:00
                            </text>
                          ))}
                          {/* Dedicated top legend row (zero overlap with chart or heat zone!) */}
                          <g className="font-mono-num" fontSize="8">
                            <line x1={pad.l} y1={10} x2={pad.l + 14} y2={10} stroke="#dc2626" strokeWidth="2.2" />
                            <text x={pad.l + 18} y={13} fill="var(--ink)">Evap PUE×CI</text>
                            <line x1={pad.l + 92} y1={10} x2={pad.l + 106} y2={10} stroke="#059669" strokeWidth="2" strokeDasharray="3 2" />
                            <text x={pad.l + 110} y={13} fill="var(--ink)">NVL72 PUE×CI</text>
                            <line x1={pad.l + 190} y1={10} x2={pad.l + 204} y2={10} stroke="#0284c7" strokeWidth="2" />
                            <text x={pad.l + 208} y={13} fill="var(--ink)">Şebeke CI</text>
                          </g>
                        </>
                      );
                    })()}
                  </svg>
                </div>
              )}

              {/* 3-City Summer Benchmark Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse font-mono-num">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--muted)] font-sans">
                      <th className="text-left py-1.5 px-2">Şehir (Yaz · Haz–Ağu)</th>
                      <th className="text-right py-1.5 px-2">Saf CI CO₂</th>
                      <th className="text-right py-1.5 px-2">Isıl-Farkında CO₂</th>
                      <th className="text-right py-1.5 px-2">Saf CI Su</th>
                      <th className="text-right py-1.5 px-2">Isıl Su Farkı</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {(["ankara", "izmir", "konya"] as const).map((ck) => {
                      const c = thermal.cities?.[ck];
                      const s = c?.air_evaporative?.summer_jja;
                      if (!s) return null;
                      return (
                        <tr key={ck}>
                          <td className="py-1.5 px-2 font-sans font-medium text-[var(--ink)]">{c.label}</td>
                          <td className="py-1.5 px-2 text-right text-[var(--muted)]">-%{s.grid_only.facility_co2_savings_pct.toFixed(2)}</td>
                          <td className="py-1.5 px-2 text-right font-semibold text-[var(--accent)]">-%{s.thermal_aware.facility_co2_savings_pct.toFixed(2)}</td>
                          <td className="py-1.5 px-2 text-right text-[var(--warn)]">
                            {s.grid_only.water_savings_pct < 0 ? `+${Math.abs(s.grid_only.water_savings_pct).toFixed(1)}% artar` : `-${s.grid_only.water_savings_pct.toFixed(1)}%`}
                          </td>
                          <td className="py-1.5 px-2 text-right font-semibold text-[var(--wind)]">
                            -%{s.thermal_over_grid_only.extra_water_reduction_pct.toFixed(1)} su
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {ankNexus && (
                <div className="rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)]/35 p-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[var(--ink)]">
                    <strong>10 MW Ankara Kampüsü:</strong> Geleneksel kule{" "}
                    <span className="font-mono-num font-semibold">{ankNexus.legacy_air_evaporative.baseline_water_million_liters_yr} Mn L/yıl</span> su harcar →{" "}
                    <strong className="text-[var(--accent)]">NVL72 Kapalı Devre: 0 L (15 olimpik havuz/yıl kurtarır)</strong>
                  </span>
                  <span className="font-mono-num font-bold text-[var(--accent)]">
                    -{Math.round(ankNexus.modern_nvl72_liquid_dry_cooler.combined_hardware_plus_ai_co2_saved_tonnes_yr).toLocaleString("tr-TR")} tCO₂/yıl
                  </span>
                </div>
              )}
            </section>
          )}

          {/* Right: Conformal Prediction (CQR + Online ACI) & Zero-Regret Scheduling */}
          {conformal && (
            <section className="lg:col-span-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col justify-between gap-3">
              <div>
                <h2 className="font-display text-sm font-bold text-[var(--ink)] flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 text-[var(--accent)]" />
                  Conformal Prediction (CQR + Online ACI) &amp; Sıfır-Pişmanlık Garantisi
                </h2>
                <p className="text-xs text-[var(--muted)] mt-0.5">
                  &ldquo;Tahmin yanılırsa ne olur?&rdquo; sorusuna istatistiksel yanıt: Mevsim kaymasında statik CQR %{conformal.coverage_by_horizon["All 1-72h"].cqr_90_coverage_pct}&apos;e düşerken{" "}
                  <strong className="text-[var(--ink)]">Online ACI (Gibbs &amp; Candès) %{conformal.aci_online_24h.empirical_coverage_pct}</strong> kapsama sağlar;{" "}
                  <strong className="text-[var(--accent)]">CQR-Gated</strong> kararların %{confPrAll?.cqr_gated_zero_regret?.zero_regret_rate_pct}&apos;ında sıfır pişmanlık verir.
                </p>
              </div>

              {/* 72-Hour Calibrated Conformal Uncertainty Cone SVG */}
              {confCone.length > 0 && (
                <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]/45 p-2.5">
                  <svg viewBox="0 0 520 155" className="w-full h-auto" role="img" aria-label="72 Saatlik Kalibreli Conformal Güven Konisi">
                    {(() => {
                      const pad = { l: 38, r: 16, t: 14, b: 22 };
                      const w = 520 - pad.l - pad.r;
                      const h = 155 - pad.t - pad.b;
                      const vals = confCone.flatMap((r) => [r.cqr90_lo, r.cqr90_hi, r.actual]);
                      const minV = Math.floor(Math.min(...vals) / 20) * 20;
                      const maxV = Math.ceil(Math.max(...vals) / 20) * 20;
                      const xMap = (hr: number) => pad.l + ((hr - 1) / 71) * w;
                      const yMap = (v: number) => pad.t + h - ((v - minV) / Math.max(maxV - minV, 1)) * h;

                      const poly90 =
                        confCone.map((r) => `${xMap(r.hour).toFixed(1)},${yMap(r.cqr90_hi).toFixed(1)}`).join(" ") +
                        " " +
                        [...confCone]
                          .reverse()
                          .map((r) => `${xMap(r.hour).toFixed(1)},${yMap(r.cqr90_lo).toFixed(1)}`)
                          .join(" ");
                      const poly80 =
                        confCone.map((r) => `${xMap(r.hour).toFixed(1)},${yMap(r.cqr80_hi).toFixed(1)}`).join(" ") +
                        " " +
                        [...confCone]
                          .reverse()
                          .map((r) => `${xMap(r.hour).toFixed(1)},${yMap(r.cqr80_lo).toFixed(1)}`)
                          .join(" ");
                      const p50Path = confCone
                        .map((r, i) => `${i === 0 ? "M" : "L"}${xMap(r.hour).toFixed(1)},${yMap(r.p50).toFixed(1)}`)
                        .join(" ");
                      const actPath = confCone
                        .map((r, i) => `${i === 0 ? "M" : "L"}${xMap(r.hour).toFixed(1)},${yMap(r.actual).toFixed(1)}`)
                        .join(" ");
                      return (
                        <>
                          {[minV + (maxV - minV) * 0.25, (minV + maxV) / 2, minV + (maxV - minV) * 0.75].map((v) => (
                            <g key={v}>
                              <line x1={pad.l} y1={yMap(v)} x2={520 - pad.r} y2={yMap(v)} stroke="var(--border)" strokeDasharray="2 3" />
                              <text x={pad.l - 5} y={yMap(v) + 3} textAnchor="end" fontSize="8.5" fill="var(--muted)" className="font-mono-num">
                                {Math.round(v)}
                              </text>
                            </g>
                          ))}
                          <polygon points={poly90} fill="#0284c7" opacity="0.14" />
                          <polygon points={poly80} fill="#0284c7" opacity="0.22" />
                          <path d={p50Path} fill="none" stroke="#0284c7" strokeWidth="2.0" />
                          <path d={actPath} fill="none" stroke="var(--ink)" strokeWidth="1.5" strokeDasharray="3 2" />
                          {[1, 24, 48, 72].map((hr) => (
                            <text key={hr} x={xMap(hr)} y={150} textAnchor="middle" fontSize="8.5" fill="var(--muted)" className="font-mono-num">
                              +{hr}s
                            </text>
                          ))}
                          <g className="font-mono-num" fontSize="8">
                            <rect x={pad.l + 4} y={pad.t + 2} width="12" height="7" fill="#0284c7" opacity="0.24" />
                            <text x={pad.l + 20} y={pad.t + 9} fill="var(--ink)">CQR %90/%80 Bant</text>
                            <line x1={pad.l + 115} y1={pad.t + 6} x2={pad.l + 129} y2={pad.t + 6} stroke="#0284c7" strokeWidth="2" />
                            <text x={pad.l + 133} y={pad.t + 9} fill="var(--ink)">P50 Tahmin</text>
                            <line x1={pad.l + 195} y1={pad.t + 6} x2={pad.l + 209} y2={pad.t + 6} stroke="var(--ink)" strokeWidth="1.6" strokeDasharray="3 2" />
                            <text x={pad.l + 213} y={pad.t + 9} fill="var(--ink)">Gerçek EPİAŞ</text>
                          </g>
                        </>
                      );
                    })()}
                  </svg>
                </div>
              )}

              {/* Zero-Regret Reliability Table */}
              {confPrAll && (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse font-mono-num">
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--muted)] font-sans">
                        <th className="text-left py-1.5 px-2">Karar Politikası (48s · 1.308 İş)</th>
                        <th className="text-right py-1.5 px-2">Gerçek CO₂</th>
                        <th className="text-right py-1.5 px-2">Sıfır-Pişmanlık</th>
                        <th className="text-right py-1.5 px-2">Zor %20 P99</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {[
                        ["Standart Nokta Tahmin (P50)", "point_p50", false],
                        ["CQR-Dengeli (P50 + 0.5·W)", "cqr_balanced", false],
                        ["CQR-U90 Üst Güven Sınırı", "cqr_u90_conservative", false],
                        ["CQR-Gated (Sıfır-Pişmanlık Koruması)", "cqr_gated_zero_regret", true],
                      ].map(([lbl, key, hl]: any) => {
                        const a = confPrAll[key];
                        const v = confPrVol?.[key];
                        return (
                          <tr key={key} className={cn(hl && "bg-[var(--accent-soft)]/50 font-semibold")}>
                            <td className="py-1.5 px-2 font-sans text-[var(--ink)]">{lbl}</td>
                            <td className="py-1.5 px-2 text-right text-[var(--accent)]">-%{a.mean_realized_savings_pct.toFixed(2)}</td>
                            <td className="py-1.5 px-2 text-right text-[var(--ink)]">%{a.zero_regret_rate_pct.toFixed(2)}</td>
                            <td className="py-1.5 px-2 text-right text-[var(--wind)]">
                              {v ? `${v.p99_worst_case_savings_pct.toFixed(2)}%` : `${a.p99_worst_case_savings_pct.toFixed(2)}%`}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* 4-Regime Online ACI Coverage Pills */}
              {confRegimes && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center font-mono-num">
                  {[
                    ["İş Günleri", confRegimes["Normal Workdays"]],
                    ["Hafta Sonu", confRegimes["Weekends"]],
                    ["Rüzgâr Rampası", confRegimes["High Wind Ramps (Top 15%)"]],
                    ["29 Ekim Tatili", confRegimes["Public Holidays (29 Ekim)"]],
                  ].map(([lbl, obj]: any) =>
                    obj ? (
                      <div key={lbl} className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]/60 p-2">
                        <div className="text-[10px] font-sans text-[var(--muted)] truncate">{lbl}</div>
                        <div className="text-xs font-bold text-[var(--accent)] mt-0.5">ACI %{obj.aci_90_coverage_pct.toFixed(1)}</div>
                        <div className="text-[10px] text-[var(--muted)]">Statik %{obj.cqr_90_coverage_pct.toFixed(1)}</div>
                      </div>
                    ) : null
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Row 2: Carbon-Cost Pareto Frontier + 10 MW Turkiye DC ROI */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Pareto Table */}
        <section className="lg:col-span-7 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="font-display text-sm font-bold text-[var(--ink)] flex items-center gap-1.5">
                <Scale className="h-4 w-4 text-[var(--accent)]" />
                Karbon + EPİAŞ PTF Çift Amaçlı Pareto Eğrisi (48s · Pause &amp; Resume)
              </h2>
              <p className="text-xs text-[var(--muted)] mt-0.5">
                Sadece karbona bakmak akşam PTF piki nedeniyle faturayı +%10,5 artırır; α=0.60–0.70 ikisini birlikte düşürür.
              </p>
            </div>
          </div>

          {/* Interactive Pareto Frontier SVG Curve */}
          {p48.length > 0 && (
            <div className="mb-3 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]/45 p-2.5">
              <svg viewBox="0 0 540 165" className="w-full h-auto" role="img" aria-label="Karbon ve Fatura Pareto Eğrisi">
                {/* Zero reference lines */}
                {(() => {
                  const pad = { l: 42, r: 22, t: 14, b: 26 };
                  const w = 540 - pad.l - pad.r;
                  const h = 165 - pad.t - pad.b;
                  const xMap = (v: number) => pad.l + ((v - -3) / 14) * w;
                  const yMap = (v: number) => pad.t + h - ((v - -15) / 50) * h;
                  const pathD = p48
                    .map((r, i) => `${i === 0 ? "M" : "L"}${xMap(r.co2_savings_pct).toFixed(1)},${yMap(r.cost_savings_pct).toFixed(1)}`)
                    .join(" ");
                  return (
                    <>
                      {/* Win-Win Quadrant Shading (CO2 > 0 & Cost > 0) */}
                      <rect
                        x={xMap(0)}
                        y={pad.t}
                        width={540 - pad.r - xMap(0)}
                        height={yMap(0) - pad.t}
                        fill="var(--accent)"
                        opacity="0.08"
                      />
                      <text x={540 - pad.r - 6} y={pad.t + 12} textAnchor="end" fontSize="8.5" fontWeight="700" fill="var(--accent)" className="font-mono-num">
                        KAZAN-KAZAN BÖLGESİ (CO₂ ↓ &amp; TL ↓)
                      </text>
                      {/* Axes */}
                      <line x1={pad.l} y1={yMap(0)} x2={540 - pad.r} y2={yMap(0)} stroke="var(--muted)" strokeDasharray="3 3" strokeWidth="1" />
                      <line x1={xMap(0)} y1={pad.t} x2={xMap(0)} y2={165 - pad.b} stroke="var(--muted)" strokeDasharray="3 3" strokeWidth="1" />
                      <path d={pathD} fill="none" stroke="var(--accent)" strokeWidth="2.2" />
                      {p48.map((r) => {
                        const cx = xMap(r.co2_savings_pct);
                        const cy = yMap(r.cost_savings_pct);
                        const isKnee = r.carbon_weight_alpha === 0.7 || r.carbon_weight_alpha === 0.6;
                        const isTrap = r.carbon_weight_alpha === 1.0 || r.carbon_weight_alpha === 0.0;
                        return (
                          <g key={r.carbon_weight_alpha}>
                            <circle
                              cx={cx}
                              cy={cy}
                              r={isKnee ? 5 : 3.5}
                              fill={isKnee ? "var(--accent)" : isTrap ? "var(--warn)" : "var(--ink)"}
                              stroke="var(--surface)"
                              strokeWidth="1.5"
                            />
                            {(isKnee || isTrap) && (
                              <text
                                x={r.carbon_weight_alpha === 1.0 ? cx - 6 : cx + 6}
                                y={r.carbon_weight_alpha === 1.0 ? cy + 3 : cy - 5}
                                textAnchor={r.carbon_weight_alpha === 1.0 ? "end" : "start"}
                                fontSize="8.5"
                                fontWeight="700"
                                fill={isKnee ? "var(--accent)" : "var(--warn)"}
                                className="font-mono-num"
                              >
                                α={r.carbon_weight_alpha.toFixed(1)}
                              </text>
                            )}
                          </g>
                        );
                      })}
                      <text x={pad.l + w / 2} y={160} textAnchor="middle" fontSize="9" fill="var(--muted)" className="font-mono-num">
                        Gerçekleşen CO₂ Tasarrufu (%)
                      </text>
                      <text x={11} y={pad.t + h / 2} textAnchor="middle" fontSize="9" fill="var(--muted)" transform={`rotate(-90, 11, ${pad.t + h / 2})`} className="font-mono-num">
                        Fatura (%)
                      </text>
                    </>
                  );
                })()}
              </svg>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--muted)]">
                  <th className="text-left py-2 px-2.5 font-medium">Ağırlık (α)</th>
                  <th className="text-left py-2 px-2.5 font-medium">Mod</th>
                  <th className="text-right py-2 px-2.5 font-medium">CO₂ Tasarrufu</th>
                  <th className="text-right py-2 px-2.5 font-medium">Fatura (TL) Tasarrufu</th>
                  <th className="text-right py-2 px-2.5 font-medium">Ort. Bekleme</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] font-mono-num">
                {p48.map((row) => {
                  const isWinWin = row.carbon_weight_alpha === 0.6 || row.carbon_weight_alpha === 0.7;
                  return (
                    <tr
                      key={row.carbon_weight_alpha}
                      className={cn(isWinWin && "bg-[var(--accent-soft)]/50 font-semibold")}
                    >
                      <td className="py-2 px-2.5 text-[var(--ink)]">α = {row.carbon_weight_alpha.toFixed(2)}</td>
                      <td className="py-2 px-2.5 font-sans text-[var(--ink)]">
                        {row.carbon_weight_alpha === 0
                          ? "Sadece Maliyet (PTF)"
                          : row.carbon_weight_alpha === 1
                            ? "Sadece Karbon (CI)"
                            : row.carbon_weight_alpha === 0.7
                              ? "Önerilen Dengeli (70/30)"
                              : row.carbon_weight_alpha === 0.6
                                ? "Kazan-Kazan (60/40)"
                                : row.label}
                      </td>
                      <td
                        className={cn(
                          "py-2 px-2.5 text-right",
                          row.co2_savings_pct > 0 ? "text-[var(--accent)]" : "text-[var(--warn)]"
                        )}
                      >
                        {row.co2_savings_pct > 0 ? `-${row.co2_savings_pct.toFixed(2)}%` : `+${Math.abs(row.co2_savings_pct).toFixed(2)}%`}
                      </td>
                      <td
                        className={cn(
                          "py-2 px-2.5 text-right",
                          row.cost_savings_pct > 0 ? "text-[var(--accent)]" : "text-[var(--warn)]"
                        )}
                      >
                        {row.cost_savings_pct > 0 ? `-${row.cost_savings_pct.toFixed(2)}%` : `+${Math.abs(row.cost_savings_pct).toFixed(2)}%`}
                      </td>
                      <td className="py-2 px-2.5 text-right text-[var(--muted)]">{row.mean_wait_hours}s</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* 10 MW & National ROI */}
        <section className="lg:col-span-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-bold text-[var(--ink)] flex items-center gap-1.5">
              <Factory className="h-4 w-4 text-[var(--accent)]" />
              Türkiye AI Veri Merkezi Yıllık Etki &amp; AB SKDM (CBAM)
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Gerçekçi %60 esnek portföy (%40 anlık inference dokunulmaz · PUE 1.25 · 2025 EPİAŞ PTF).
            </p>
          </div>

          {dc10 && (
            <div className="space-y-2.5">
              {[
                {
                  title: "10 MW Tek Tesis · Dengeli (α = 0.70)",
                  co2: `${dc10["balanced_alpha_0.7"].saved_tonnes_co2_year.toLocaleString("tr-TR")} ton CO₂/yıl`,
                  bill: `+${dc10["balanced_alpha_0.7"].saved_bill_million_try_year.toFixed(1)} Mn TL/yıl`,
                  extra: `AB SKDM €${Math.round(dc10["balanced_alpha_0.7"].eu_cbam_carbon_value_eur_year).toLocaleString("tr-TR")} · ${dc10["balanced_alpha_0.7"].equivalents.mature_trees_absorbed_year.toLocaleString("tr-TR")} ağaç`,
                  highlight: true,
                },
                {
                  title: "10 MW Tek Tesis · Kazan-Kazan (α = 0.60)",
                  co2: `${dc10["win_win_alpha_0.6"].saved_tonnes_co2_year.toLocaleString("tr-TR")} ton CO₂/yıl`,
                  bill: `+${dc10["win_win_alpha_0.6"].saved_bill_million_try_year.toFixed(1)} Mn TL/yıl`,
                  extra: `AB SKDM €${Math.round(dc10["win_win_alpha_0.6"].eu_cbam_carbon_value_eur_year).toLocaleString("tr-TR")} · %10,6 tesis faturası düşüşü`,
                  highlight: false,
                },
                {
                  title: "500 MW Türkiye 2030 Ölçeği (α = 0.60)",
                  co2: nat ? `${(nat.turkiye_2030_500mw.saved_tonnes_co2_year / 1000).toFixed(1)} bin ton CO₂/yıl` : "56.9 bin ton CO₂/yıl",
                  bill: nat ? `+${nat.turkiye_2030_500mw.saved_bill_million_try_year.toFixed(0)} Mn TL/yıl` : "+1.215 Mn TL/yıl",
                  extra: nat
                    ? `Toplam ekonomik değer (CBAM dahil): €${(nat.turkiye_2030_500mw.total_economic_value_eur_year_with_cbam / 1e6).toFixed(2)}M / yıl`
                    : "Toplam değer €31.87M/yıl",
                  highlight: false,
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className={cn(
                    "rounded-lg border p-3",
                    item.highlight
                      ? "border-[var(--accent)] bg-[var(--accent-soft)]/40"
                      : "border-[var(--border)] bg-[var(--surface-subtle)]/50"
                  )}
                >
                  <div className="text-xs font-semibold text-[var(--ink)]">{item.title}</div>
                  <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2 font-mono-num">
                    <span className="text-sm font-bold text-[var(--accent)]">{item.co2}</span>
                    <span className="text-sm font-bold text-[var(--solar)]">{item.bill}</span>
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--muted)]">{item.extra}</div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Row 3: 4-Season Walk-Forward CV + Hard-Regime Slices + Marginal Emissions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 4-Season CV & Slices */}
        <section className="lg:col-span-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h2 className="font-display text-sm font-bold text-[var(--ink)] flex items-center gap-1.5 mb-2">
            <TrendingDown className="h-4 w-4 text-[var(--accent)]" />
            4 Mevsim Walk-Forward CV &amp; Zor Gün Hata Analizi (2025 · 8.760 Saat)
          </h2>

          {folds24 && (
            <div className="grid grid-cols-4 gap-2 mb-3">
              {(["Winter", "Spring", "Summer", "Autumn"] as const).map((s) => {
                const trName = { Winter: "Kış", Spring: "İlkbahar", Summer: "Yaz", Autumn: "Sonbahar" }[s];
                const f = folds24[s];
                return (
                  <div key={s} className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]/60 p-2.5 text-center">
                    <div className="text-[11px] text-[var(--muted)]">{trName}</div>
                    <div className="font-mono-num text-base font-bold text-[var(--ink)] mt-0.5">
                      %{f.lightgbm.mape_pct.toFixed(2)}
                    </div>
                    <div className="font-mono-num text-[10px] text-[var(--accent)] font-semibold">
                      +{f.rmse_improvement_vs_naive_pct.toFixed(0)}% vs Naive
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {slices && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-[var(--muted)] mb-1">Kritik Rejim Dilimleri (24s MAPE)</div>
              {[
                ["Normal İş Günleri", slices["Regular Workdays"]],
                ["Yaz Öğle Pikleri (13–17h)", slices["Summer Peak Afternoons (13-17h)"]],
                ["En Sert %10 Rüzgâr Rampaları", slices["High Wind Ramps (Top 10%)"]],
                ["Resmi Tatiller", slices["Turkish Public Holidays"]],
                ["Dini Bayramlar (En Zor Durum)", slices["Religious Bayrams"]],
              ].map(([label, obj]: any) => (
                <div key={label} className="flex items-center gap-2 text-xs">
                  <span className="w-44 truncate text-[var(--ink)]">{label}</span>
                  <div className="flex-1 h-2 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                    <div
                      className={cn(
                        "h-full rounded-full",
                        obj.mape_pct < 6
                          ? "bg-[var(--accent)]"
                          : obj.mape_pct < 9.5
                            ? "bg-[var(--solar)]"
                            : "bg-[var(--warn)]"
                      )}
                      style={{ width: `${Math.min(100, (obj.mape_pct / 12) * 100)}%` }}
                    />
                  </div>
                  <span className="w-12 text-right font-mono-num font-semibold text-[var(--ink)]">
                    %{obj.mape_pct.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {ensHf && (
            <div className="mt-3 pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[var(--muted)]">
                <strong className="text-[var(--ink)]">Hibrit Tree+DL Ensemble (Gerçekçi Tahmin):</strong>
              </span>
              <span className="font-mono-num text-[var(--accent)] font-semibold">
                48s RMSE {ensHf["48h"].hybrid_ensemble.rmse} (+{ensHf["48h"].rmse_gain_vs_best_single_pct}%) · 72s RMSE{" "}
                {ensHf["72h"].hybrid_ensemble.rmse} (+{ensHf["72h"].rmse_gain_vs_best_single_pct}%)
              </span>
            </div>
          )}
        </section>

        {/* Marginal Emissions (MEF) + Models Stress Test */}
        <section className="lg:col-span-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-bold text-[var(--ink)] flex items-center gap-1.5 mb-1">
              <Leaf className="h-4 w-4 text-[var(--accent)]" />
              Ortalama vs. Marjinal Emisyon (MEF) &amp; Model Karşılaştırması
            </h2>
            <p className="text-xs text-[var(--muted)]">
              +1 MW ek AI yükünü hangi santral karşılıyor? (Hawkes/Callaway net-yük regresyonu, R² ={" "}
              {mef?.overall?.mef_net_load_r2 ?? "0.682"})
            </p>
          </div>

          {mef && (
            <div className="grid grid-cols-3 gap-2 text-center font-mono-num">
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]/60 p-2.5">
                <div className="text-[10px] font-sans text-[var(--muted)]">Barajlı Hidro</div>
                <div className="text-base font-bold text-[var(--wind)]">
                  %{mef.overall.marginal_fuel_shares_pct.dammed_hydro}
                </div>
                <div className="text-[10px] text-[var(--muted)]">~24 gCO₂</div>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]/60 p-2.5">
                <div className="text-[10px] font-sans text-[var(--muted)]">Doğalgaz</div>
                <div className="text-base font-bold text-[var(--solar)]">
                  %{mef.overall.marginal_fuel_shares_pct.natural_gas}
                </div>
                <div className="text-[10px] text-[var(--muted)]">~490 gCO₂</div>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]/60 p-2.5">
                <div className="text-[10px] font-sans text-[var(--muted)]">Kömür (Baz Yük)</div>
                <div className="text-base font-bold text-[var(--baseline)]">
                  %{mef.overall.marginal_fuel_shares_pct.coal_all}
                </div>
                <div className="text-[10px] text-[var(--muted)]">~820 gCO₂</div>
              </div>
            </div>
          )}

          {p4?.historical_forecast_stress_test && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse font-mono-num">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--muted)] font-sans">
                    <th className="text-left py-1.5 px-2">Model (Gerçekçi Tahmin)</th>
                    <th className="text-right py-1.5 px-2">24s MAPE</th>
                    <th className="text-right py-1.5 px-2">48s MAPE</th>
                    <th className="text-right py-1.5 px-2">72s MAPE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {[
                    ["LightGBM (Optuna)", "lightgbm"],
                    ["XGBoost (Optuna)", "xgboost"],
                    ["CNN-LSTM (1–72h)", "cnn_lstm"],
                    ["TFT + CQR (1–72h)", "tft"],
                  ].map(([lbl, key]) => {
                    const m = p4.historical_forecast_stress_test[key];
                    return (
                      <tr key={key}>
                        <td className="py-1.5 px-2 font-sans font-medium text-[var(--ink)]">{lbl}</td>
                        <td className="py-1.5 px-2 text-right">%{m["24h"].mape_pct.toFixed(2)}</td>
                        <td className="py-1.5 px-2 text-right">%{m["48h"].mape_pct.toFixed(2)}</td>
                        <td className="py-1.5 px-2 text-right">%{m["72h"].mape_pct.toFixed(2)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Row 4: Real Natural Earth Turkiye Grid Map + SHAP Drivers */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7">
          {data && (
            <TurkiyeGridMap
              data={data}
              jobName="Ankara NVL72 Pod B"
              powerKw={powerKw}
              cursorHour={null}
              isPlaying={false}
            />
          )}
        </div>
        <div className="lg:col-span-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h2 className="font-display text-sm font-bold text-[var(--ink)] mb-1">
            SHAP Açıklanabilirlik: Model Neye Bakıyor? (72s Ufku)
          </h2>
          <p className="text-xs text-[var(--muted)] mb-3">
            3 gün ötesini tahmin ederken rüzgâr hızı tahmini ve 7 günlük yenilenebilir trendi başrole geçer.
          </p>
          <div className="space-y-2">
            {(shap?.h72_top10 ?? []).slice(0, 7).map((item: any) => {
              const maxV = shap?.h72_top10?.[0]?.mean_abs_shap ?? 14;
              return (
                <div key={item.feature} className="space-y-0.5">
                  <div className="flex justify-between text-xs">
                    <span className="font-mono-num text-[var(--ink)]">{item.feature}</span>
                    <span className="font-mono-num text-[var(--muted)]">{item.mean_abs_shap.toFixed(2)}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--accent)]"
                      style={{ width: `${(item.mean_abs_shap / maxV) * 100}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
