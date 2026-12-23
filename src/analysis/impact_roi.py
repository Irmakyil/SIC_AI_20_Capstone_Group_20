"""Turkiye AI Data Center Annual Impact & Financial ROI Calculator (incl. EU CBAM / TR-ETS).

Translates our verified realistic-forecast Carbon-Cost Pareto simulation results
(reports/multi_objective_pareto.json) into realistic facility-level and national-scale
annual CO2, electricity bill (TRY/USD), and carbon-market compliance savings.

Realistic AI Data Center Workload Portfolio (non-exaggerated, industry-aligned):
- 40% Latency-Sensitive Real-Time Inference & APIs -> 0% shiftable (runs immediately)
- 35% AI Model Training / Fine-Tuning / Sweeps     -> 48h deadline (Pause & Resume)
- 25% Nightly Batch ETL / RAG Indexing / Embeddings -> 24h deadline (Flexible Start)

Total shiftable share = 60% of total facility compute energy.

Usage:
    python -m src.analysis.impact_roi
"""

from __future__ import annotations

import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

from src.utils.config import ROOT

REPORTS_DIR = ROOT / "reports"
FIGURES_DIR = REPORTS_DIR / "figures"

HOURS_PER_YEAR = 8760
# Standard conversion factors
KG_CO2_PER_MATURE_TREE_YEAR = 21.77     # US EPA / USDA urban tree annual sequestration
TONNES_CO2_PER_CAR_YEAR = 4.6           # Typical passenger vehicle annual tailpipe CO2
TR_HOUSEHOLD_KWH_YEAR = 3000.0          # Average Turkish residential annual electricity

# Carbon pricing benchmarks (EUR / tonne CO2)
TR_ETS_EUR_PER_TONNE = 35.0             # Conservative Turkiye Emissions Trading System (TR-ETS) ramp-up
EU_CBAM_EUR_PER_TONNE = 80.0            # EU ETS / CBAM (SKDM) reference price

PORTFOLIO_WEIGHTS = {
    "realtime_inference_unshiftable": {"share": 0.40, "deadline": None, "policy": "immediate"},
    "ai_training_finetuning_48h": {"share": 0.35, "deadline": "48h", "policy": "pause_resume"},
    "batch_etl_embeddings_24h": {"share": 0.25, "deadline": "24h", "policy": "flexible_start"},
}


def _find_alpha_point(curve: list[dict], target_alpha: float) -> dict:
    return min(curve, key=lambda r: abs(r["carbon_weight_alpha"] - target_alpha))


def compute_facility_impact(
    it_mw: float,
    pue: float,
    utilization: float,
    pareto: dict,
    mean_ci_gco2_kwh: float,
    mean_ptf_try_mwh: float,
    mean_ptf_usd_mwh: float,
    mean_ptf_eur_mwh: float,
    alpha: float,
) -> dict:
    """Calculate annual baseline and savings for an AI data center of given IT MW."""
    avg_facility_mw = it_mw * utilization * pue
    annual_mwh = avg_facility_mw * HOURS_PER_YEAR
    annual_kwh = annual_mwh * 1000.0

    # Baseline (Immediate — no carbon/cost shifting)
    baseline_tonnes_co2 = annual_kwh * mean_ci_gco2_kwh / 1e6
    baseline_bill_try = annual_mwh * mean_ptf_try_mwh
    baseline_bill_usd = annual_mwh * mean_ptf_usd_mwh
    baseline_bill_eur = annual_mwh * mean_ptf_eur_mwh

    # Portfolio-weighted savings across the 3 workload classes
    by_dl = pareto["by_deadline"]
    co2_saved_frac = 0.0
    cost_saved_frac = 0.0
    breakdown = {}
    for wname, spec in PORTFOLIO_WEIGHTS.items():
        share = spec["share"]
        if spec["deadline"] is None:
            w_co2_pct, w_cost_pct = 0.0, 0.0
        else:
            pt = _find_alpha_point(by_dl[spec["deadline"]][spec["policy"]], alpha)
            w_co2_pct = pt["co2_savings_pct"]
            w_cost_pct = pt["cost_savings_pct"]
        co2_saved_frac += share * (w_co2_pct / 100.0)
        cost_saved_frac += share * (w_cost_pct / 100.0)
        breakdown[wname] = {
            "share_pct": round(share * 100.0, 1),
            "segment_co2_savings_pct": round(w_co2_pct, 2),
            "segment_cost_savings_pct": round(w_cost_pct, 2),
        }

    saved_tonnes_co2 = baseline_tonnes_co2 * co2_saved_frac
    saved_bill_try = baseline_bill_try * cost_saved_frac
    saved_bill_usd = baseline_bill_usd * cost_saved_frac
    saved_bill_eur = baseline_bill_eur * cost_saved_frac

    tr_ets_value_eur = saved_tonnes_co2 * TR_ETS_EUR_PER_TONNE
    eu_cbam_value_eur = saved_tonnes_co2 * EU_CBAM_EUR_PER_TONNE

    return {
        "it_capacity_mw": it_mw,
        "pue": pue,
        "utilization": utilization,
        "annual_energy_gwh": round(annual_mwh / 1000.0, 2),
        "carbon_weight_alpha": alpha,
        "facility_co2_savings_pct": round(co2_saved_frac * 100.0, 2),
        "facility_cost_savings_pct": round(cost_saved_frac * 100.0, 2),
        "baseline_tonnes_co2_year": round(baseline_tonnes_co2, 1),
        "saved_tonnes_co2_year": round(saved_tonnes_co2, 1),
        "baseline_bill_million_try_year": round(baseline_bill_try / 1e6, 2),
        "saved_bill_million_try_year": round(saved_bill_try / 1e6, 2),
        "saved_bill_usd_year": round(saved_bill_usd, 0),
        "saved_bill_eur_year": round(saved_bill_eur, 0),
        "tr_ets_carbon_value_eur_year": round(tr_ets_value_eur, 0),
        "eu_cbam_carbon_value_eur_year": round(eu_cbam_value_eur, 0),
        "total_economic_value_eur_year_with_cbam": round(saved_bill_eur + eu_cbam_value_eur, 0),
        "equivalents": {
            "mature_trees_absorbed_year": int(round(saved_tonnes_co2 * 1000.0 / KG_CO2_PER_MATURE_TREE_YEAR)),
            "passenger_cars_removed_year": int(round(saved_tonnes_co2 / TONNES_CO2_PER_CAR_YEAR)),
        },
        "workload_breakdown": breakdown,
    }


def plot_impact_roi(report: dict, out_path: Path) -> None:
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(14.0, 5.4), dpi=150)

    # Panel A: Single 10 MW Turkish AI Data Center — 4 Operating Modes (with aligned zero lines!)
    modes = [
        ("Cost-Only\n(α = 0.0)", "cost_only_alpha_0.0"),
        ("Win-Win\n(α = 0.6)", "win_win_alpha_0.6"),
        ("Balanced\n(α = 0.7)", "balanced_alpha_0.7"),
        ("Carbon-Only\n(α = 1.0)", "carbon_only_alpha_1.0"),
    ]
    dc10 = report["single_10mw_ai_datacenter"]
    labels = [m[0] for m in modes]
    co2_vals = [dc10[m[1]]["saved_tonnes_co2_year"] for m in modes]
    bill_vals = [dc10[m[1]]["saved_bill_million_try_year"] for m in modes]

    x = np.arange(len(modes))
    w = 0.36
    b1 = ax1.bar(x - w / 2, co2_vals, w, color="#0d9488", label="CO2 Saved (Tonnes/yr)")
    ax1.axhline(0, color="#475569", lw=1.0)
    # Match exact negative-to-positive ratio on both axes (-0.32 : +1.0) so zero lines coincide!
    ax1.set_ylim(-800, 2500)
    ax1.set_ylabel("Annual CO2 Saved (Tonnes / year)", color="#0d9488", fontweight="bold")
    ax1.tick_params(axis="y", labelcolor="#0d9488")
    ax1.set_xticks(x)
    ax1.set_xticklabels(labels, fontsize=8.5)
    ax1.grid(axis="y", alpha=0.25)

    ax1b = ax1.twinx()
    b2 = ax1b.bar(x + w / 2, bill_vals, w, color="#d97706", label="Electricity Bill Saved (M TL/yr)")
    ax1b.set_ylim(-16.0, 50.0)
    ax1b.set_ylabel("Annual Wholesale Bill Saved (Million TL / year)", color="#d97706", fontweight="bold")
    ax1b.tick_params(axis="y", labelcolor="#d97706")
    ax1.set_title("10 MW Turkish AI Data Center (60% Shiftable Portfolio)", fontsize=10.5, fontweight="bold")

    for rect, val in zip(b1, co2_vals):
        y_txt = val + 65 if val >= 0 else val - 155
        ax1.text(rect.get_x() + rect.get_width() / 2, y_txt, f"{val:,.0f}t", ha="center", fontsize=8, fontweight="bold", color="#0f766e")
    for rect, val in zip(b2, bill_vals):
        y_txt = val + 1.3 if val >= 0 else val - 3.1
        ax1b.text(rect.get_x() + rect.get_width() / 2, y_txt, f"{val:+.1f}M", ha="center", fontsize=8, fontweight="bold", color="#b45309")

    h1, l1 = ax1.get_legend_handles_labels()
    h2, l2 = ax1b.get_legend_handles_labels()
    ax1.legend(h1 + h2, l1 + l2, fontsize=8, loc="upper center", frameon=True)

    # Panel B: National Scale-Up (Win-Win Knee α=0.6) across 10 MW -> 150 MW -> 500 MW
    nat = report["national_scale_win_win_alpha_0.6"]
    scales = [
        ("10 MW\n(1 AI Facility)", "facility_10mw"),
        ("150 MW\n(TR Near-Term)", "turkiye_near_term_150mw"),
        ("500 MW\n(TR 2030 Target)", "turkiye_2030_500mw"),
    ]
    sx = np.arange(len(scales))
    co2_kt = [nat[k]["saved_tonnes_co2_year"] / 1000.0 for _, k in scales]
    bill_m_eur = [nat[k]["saved_bill_eur_year"] / 1e6 for _, k in scales]
    cbam_m_eur = [nat[k]["eu_cbam_carbon_value_eur_year"] / 1e6 for _, k in scales]

    ax2.bar(sx - 0.18, bill_m_eur, 0.34, color="#2563eb", label="Electricity Savings (M EUR/yr)")
    ax2.bar(sx - 0.18, cbam_m_eur, 0.34, bottom=bill_m_eur, color="#10b981", label="EU CBAM Carbon Value @ €80/t (M EUR/yr)")
    ax2.set_ylim(0, 38)
    ax2.set_ylabel("Total Economic Value (Million EUR / year)", color="#1d4ed8", fontweight="bold")
    ax2.tick_params(axis="y", labelcolor="#1d4ed8")
    ax2.set_xticks(sx)
    ax2.set_xticklabels([s[0] for s in scales], fontsize=9)
    ax2.grid(axis="y", alpha=0.25)

    ax2b = ax2.twinx()
    ax2b.plot(sx + 0.18, co2_kt, color="#0f766e", marker="o", ms=8, lw=2.4, label="CO2 Avoided (ktCO2/yr)")
    ax2b.set_ylim(0, 68)
    ax2b.set_ylabel("CO2 Avoided (Thousand Tonnes / year)", color="#0f766e", fontweight="bold")
    ax2b.tick_params(axis="y", labelcolor="#0f766e")
    for xi, (eur_tot, kt) in enumerate(zip(np.array(bill_m_eur) + np.array(cbam_m_eur), co2_kt)):
        ax2.text(xi - 0.18, eur_tot + 0.8, f"€{eur_tot:.1f}M", ha="center", fontsize=8.5, fontweight="bold", color="#1e3a8a")
        ax2b.text(xi + 0.18, kt + 2.0, f"{kt:.1f} kt", ha="center", fontsize=8.5, fontweight="bold", color="#0f766e")

    ax2.set_title("Turkiye National Impact Scale-Up (Win-Win Knee α = 0.6)", fontsize=10.5, fontweight="bold")
    h1, l1 = ax2.get_legend_handles_labels()
    h2, l2 = ax2b.get_legend_handles_labels()
    ax2.legend(h1 + h2, l1 + l2, fontsize=8, loc="upper left")

    fig.tight_layout()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def main() -> None:
    dq = json.loads((REPORTS_DIR / "data_quality_report.json").read_text(encoding="utf-8"))
    mo = json.loads((REPORTS_DIR / "multi_objective_pareto.json").read_text(encoding="utf-8"))

    mean_ci = float(dq["carbon_intensity_summary"]["mean"])  # 434.4 gCO2eq/kWh
    merit = mo["merit_order_analysis"]
    pareto = mo["pareto_simulation"]

    ptf_try = float(merit["mean_2025_ptf_try_mwh"])
    ptf_usd = float(merit["mean_2025_ptf_usd_mwh"])
    ptf_eur = float(merit["mean_2025_ptf_eur_mwh"])

    # 1. Single 10 MW Turkish AI Data Center (PUE=1.25, 80% average utilization -> 10 MW avg facility load = 87.6 GWh/yr)
    dc10 = {}
    for key, alpha in [
        ("cost_only_alpha_0.0", 0.0),
        ("win_win_alpha_0.6", 0.6),
        ("balanced_alpha_0.7", 0.7),
        ("carbon_priority_alpha_0.8", 0.8),
        ("carbon_only_alpha_1.0", 1.0),
    ]:
        dc10[key] = compute_facility_impact(
            it_mw=10.0, pue=1.25, utilization=0.80,
            pareto=pareto, mean_ci_gco2_kwh=mean_ci,
            mean_ptf_try_mwh=ptf_try, mean_ptf_usd_mwh=ptf_usd, mean_ptf_eur_mwh=ptf_eur,
            alpha=alpha,
        )

    # 2. National Turkiye AI Data Center scale-up under Win-Win Knee (alpha=0.6) & Carbon-Priority (alpha=0.8)
    national_winwin = {}
    national_carb = {}
    for label, mw in [
        ("facility_10mw", 10.0),
        ("turkiye_near_term_150mw", 150.0),
        ("turkiye_2030_500mw", 500.0),
    ]:
        national_winwin[label] = compute_facility_impact(
            it_mw=mw, pue=1.25, utilization=0.80,
            pareto=pareto, mean_ci_gco2_kwh=mean_ci,
            mean_ptf_try_mwh=ptf_try, mean_ptf_usd_mwh=ptf_usd, mean_ptf_eur_mwh=ptf_eur,
            alpha=0.6,
        )
        national_carb[label] = compute_facility_impact(
            it_mw=mw, pue=1.25, utilization=0.80,
            pareto=pareto, mean_ci_gco2_kwh=mean_ci,
            mean_ptf_try_mwh=ptf_try, mean_ptf_usd_mwh=ptf_usd, mean_ptf_eur_mwh=ptf_eur,
            alpha=0.8,
        )

    report = {
        "assumptions": {
            "pue": 1.25,
            "average_it_utilization": 0.80,
            "turkiye_mean_ci_gco2_kwh": mean_ci,
            "turkiye_2025_mean_ptf_try_mwh": ptf_try,
            "turkiye_2025_mean_ptf_usd_mwh": ptf_usd,
            "turkiye_2025_mean_ptf_eur_mwh": ptf_eur,
            "tr_ets_eur_per_tonne_co2": TR_ETS_EUR_PER_TONNE,
            "eu_cbam_eur_per_tonne_co2": EU_CBAM_EUR_PER_TONNE,
            "workload_portfolio": PORTFOLIO_WEIGHTS,
        },
        "single_10mw_ai_datacenter": dc10,
        "national_scale_win_win_alpha_0.6": national_winwin,
        "national_scale_carbon_priority_alpha_0.8": national_carb,
    }

    out_json = REPORTS_DIR / "turkiye_impact_roi.json"
    out_json.write_text(json.dumps(report, indent=2), encoding="utf-8")

    fig_path = FIGURES_DIR / "adv_04_turkiye_dc_impact_roi.png"
    plot_impact_roi(report, fig_path)

    print(f"Saved -> {out_json.relative_to(ROOT)} & {fig_path.relative_to(ROOT)}")
    print("\n--- Single 10 MW Turkish AI Data Center (87.6 GWh/yr, 60% Shiftable) ---")
    for k, v in dc10.items():
        print(f"  {k:28s}: CO2 -{v['facility_co2_savings_pct']:4.2f}% ({v['saved_tonnes_co2_year']:7.1f} t/yr) | "
              f"Bill -{v['facility_cost_savings_pct']:5.2f}% ({v['saved_bill_million_try_year']:+6.2f} M TL/yr) | "
              f"CBAM €{v['eu_cbam_carbon_value_eur_year']:,.0f}/yr | Trees={v['equivalents']['mature_trees_absorbed_year']:,}")
    print("\n--- National Scale-Up (Win-Win Knee α=0.6) ---")
    for k, v in national_winwin.items():
        print(f"  {k:26s}: {v['saved_tonnes_co2_year']:8.1f} tCO2/yr | {v['saved_bill_million_try_year']:7.2f} M TL/yr | "
              f"Total Econ w/ CBAM: €{v['total_economic_value_eur_year_with_cbam']/1e6:.2f}M/yr")


if __name__ == "__main__":
    main()
