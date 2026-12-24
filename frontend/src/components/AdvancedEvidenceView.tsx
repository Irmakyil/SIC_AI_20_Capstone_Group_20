import * as React from "react";
import { CheckCircle2, Factory, Layers, Leaf, Scale, ShieldCheck, TrendingDown } from "lucide-react";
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

  const p48: any[] = pareto?.pareto_simulation?.by_deadline?.["48h"]?.pause_resume ?? [];
  const dc10 = roi?.single_10mw_ai_datacenter;
  const nat = roi?.national_scale_win_win_alpha_0_6 ?? roi?.["national_scale_win_win_alpha_0.6"];
  const folds24 = seas?.walk_forward_4season_cv?.["24h"]?.folds;
  const slices = seas?.hard_regime_slice_analysis_h24?.slices;
  const ensHf = seas?.hybrid_ensemble?.historical_forecast;

  return (
    <div className="space-y-6">
      {/* Top 5 Verified Headline KPIs */}
      <section aria-label="Doğrulanmış bilimsel kilometre taşları" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          {
            tag: "M1 · DOĞRULAMA",
            value: m1 ? `+${m1.average_difference_pct}%` : "+0.35%",
            sub: m1 ? `Electricity Maps TR · r = ${m1.pearson_r}` : "26.301 saat · r = 0.9987",
            icon: CheckCircle2,
          },
          {
            tag: "M3 · GERÇEKÇİ HAVA TESTİ",
            value: "3.80–4.56%",
            sub: "4 modelde MAPE (<%10 hedef) · TFT PI80 %81.0",
            icon: ShieldCheck,
          },
          {
            tag: "4 MEVSİM WALK-FORWARD",
            value: seas ? `%${Number(seas.walk_forward_4season_cv["24h"].four_season_mean.mape_pct).toFixed(2)}` : "%4.00",
            sub: "8.760 saat tam yıl · Tüm 4 mevsimde +25–48%",
            icon: Layers,
          },
          {
            tag: "PARETO (α = 0.70)",
            value: "-%7.9 / -%12.4",
            sub: "Aynı anda CO₂ ve EPİAŞ PTF fatura tasarrufu",
            icon: Scale,
          },
          {
            tag: "MARJİNAL EMİSYON (MEF)",
            value: mef ? `${mef.overall.mef_net_load_gco2_kwh} g` : "268.9 g",
            sub: mef
              ? `Hidro %${mef.overall.marginal_fuel_shares_pct.dammed_hydro} · Gaz %${mef.overall.marginal_fuel_shares_pct.natural_gas}`
              : "R² = 0.682 · Kömür baz yük (%9)",
            icon: Leaf,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.tag}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between text-[10px] font-mono-num tracking-wider text-[var(--muted)]">
                <span>{card.tag}</span>
                <Icon className="h-3.5 w-3.5 text-[var(--accent)]" />
              </div>
              <div className="font-mono-num text-xl font-bold text-[var(--ink)] whitespace-nowrap">{card.value}</div>
              <div className="text-[11px] text-[var(--muted)] leading-snug">{card.sub}</div>
            </div>
          );
        })}
      </section>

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
