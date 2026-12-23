"""Carbon + Electricity Cost (EPİAŞ PTF) Multi-Objective Scheduling & Pareto Frontier.

Combines Turkiye's hourly Grid Carbon Intensity forecast (gCO2eq/kWh) with EPİAŞ
Day-Ahead Market Clearing Price (PTF in TL/MWh & USD/MWh) into a dimensionless
Pareto-weighted scheduling objective:

    score_t(alpha) = alpha * (CI_t / mean(CI)) + (1 - alpha) * (PTF_t / mean(PTF))

where alpha = 1.0 optimizes Carbon Only, alpha = 0.5 balances Carbon & Cost,
and alpha = 0.0 optimizes Electricity Cost Only.

Operational realism note:
- In EPİAŞ Day-Ahead Market (GÖP), the next 24 hours of PTF prices are published
  officially every day at 14:00 (100% known ahead of time).
- For 48h deadlines, hours 1..24 use the published Day-Ahead PTF and hours 25..48
  use a leakage-free 24h seasonal-persistence forecast (today's same-hour PTF),
  while actual realized PTF is used for ground-truth cost evaluation.

Usage:
    python -m src.scheduler.multi_objective
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from src.scheduler.policies import (
    JobSpec,
    schedule_flexible_start,
    schedule_immediate,
    schedule_pause_resume,
)
from src.utils.config import ROOT, load_config

REPORTS_DIR = ROOT / "reports"
FIGURES_DIR = REPORTS_DIR / "figures"


@dataclass
class MultiObjectiveResult:
    policy: str
    carbon_weight: float
    active_hours: list[int]
    num_pauses: int
    wait_hours: int
    completion_hour: int
    deadline_met: bool
    energy_kwh: float
    predicted_gco2: float
    actual_gco2: float
    immediate_gco2: float
    co2_savings_pct: float
    actual_cost_try: float
    immediate_cost_try: float
    cost_savings_pct: float
    actual_cost_usd: float
    immediate_cost_usd: float


def schedule_carbon_cost(
    forecast_ci: np.ndarray,
    forecast_ptf_try: np.ndarray,
    job: JobSpec,
    carbon_weight: float = 0.5,
    policy: str = "pause_resume",
    actual_ci: np.ndarray | None = None,
    actual_ptf_try: np.ndarray | None = None,
    actual_ptf_usd: np.ndarray | None = None,
) -> MultiObjectiveResult:
    """Optimize a single job for weighted Carbon + Electricity Cost."""
    alpha = float(np.clip(carbon_weight, 0.0, 1.0))
    fc_ci = np.asarray(forecast_ci, dtype=float)
    fc_ptf = np.asarray(forecast_ptf_try, dtype=float)
    act_ci = fc_ci if actual_ci is None else np.asarray(actual_ci, dtype=float)
    act_ptf = fc_ptf if actual_ptf_try is None else np.asarray(actual_ptf_try, dtype=float)
    act_usd = (act_ptf / 39.5) if actual_ptf_usd is None else np.asarray(actual_ptf_usd, dtype=float)

    job.validate(min(len(fc_ci), len(fc_ptf)))

    # Min-max normalize within the feasible deadline horizon (standard Pareto scalarization)
    # so alpha=0.50 gives a true 50/50 marginal trade-off regardless of PTF vs CI variance.
    d = job.deadline_hours
    ci_win = fc_ci[:d]
    ptf_win = fc_ptf[:d]
    ci_rng = max(float(np.max(ci_win) - np.min(ci_win)), 1e-6)
    ptf_rng = max(float(np.max(ptf_win) - np.min(ptf_win)), 1e-6)
    ci_norm = (fc_ci - float(np.min(ci_win))) / ci_rng
    ptf_norm = (fc_ptf - float(np.min(ptf_win))) / ptf_rng
    # Shift by +1.0 so composite values remain strictly positive for DP pause-overhead penalty
    composite = 1.0 + alpha * ci_norm + (1.0 - alpha) * ptf_norm

    sched_fn = schedule_pause_resume if policy == "pause_resume" else schedule_flexible_start
    sched = sched_fn(composite, job, composite)
    imm = schedule_immediate(act_ci, job, act_ci)

    idx = np.asarray(sched.active_hours, dtype=int)
    imm_idx = np.asarray(imm.active_hours, dtype=int)
    extra_kwh = sched.num_pauses * job.pause_overhead_pct * job.power_kw

    pred_gco2 = float(np.sum(fc_ci[idx]) * job.power_kw + extra_kwh * np.mean(fc_ci[idx]))
    act_gco2 = float(np.sum(act_ci[idx]) * job.power_kw + extra_kwh * np.mean(act_ci[idx]))
    imm_gco2 = float(imm.actual_gco2)

    # PTF is in TL/MWh -> multiply by power_kw / 1000 for TL per hour
    mwh_per_h = job.power_kw / 1000.0
    extra_mwh = extra_kwh / 1000.0

    act_try = float(np.sum(act_ptf[idx]) * mwh_per_h + extra_mwh * np.mean(act_ptf[idx]))
    imm_try = float(np.sum(act_ptf[imm_idx]) * mwh_per_h)
    act_usd_val = float(np.sum(act_usd[idx]) * mwh_per_h + extra_mwh * np.mean(act_usd[idx]))
    imm_usd_val = float(np.sum(act_usd[imm_idx]) * mwh_per_h)

    return MultiObjectiveResult(
        policy=policy,
        carbon_weight=alpha,
        active_hours=sched.active_hours,
        num_pauses=sched.num_pauses,
        wait_hours=sched.wait_hours,
        completion_hour=sched.completion_hour,
        deadline_met=sched.deadline_met,
        energy_kwh=sched.energy_kwh,
        predicted_gco2=pred_gco2,
        actual_gco2=act_gco2,
        immediate_gco2=imm_gco2,
        co2_savings_pct=(1.0 - act_gco2 / max(imm_gco2, 1e-9)) * 100.0,
        actual_cost_try=act_try,
        immediate_cost_try=imm_try,
        cost_savings_pct=(1.0 - act_try / max(imm_try, 1e-9)) * 100.0,
        actual_cost_usd=act_usd_val,
        immediate_cost_usd=imm_usd_val,
    )


def analyze_merit_order(df_grid: pd.DataFrame, df_ptf: pd.DataFrame) -> dict:
    """Quantify Turkiye's renewable merit-order effect: CI vs PTF across 2023-2025."""
    merged = df_grid[["carbon_intensity", "share_renewable", "share_solar", "share_wind", "share_coal", "share_gas"]].join(
        df_ptf, how="inner"
    )
    m2025 = merged[merged.index.year == 2025]

    hourly_profile = []
    for h in range(24):
        sub = m2025[m2025.index.hour == h]
        hourly_profile.append(
            {
                "hour": h,
                "mean_ci": round(float(sub["carbon_intensity"].mean()), 1),
                "mean_ptf_try": round(float(sub["ptf_try_mwh"].mean()), 1),
                "mean_ptf_usd": round(float(sub["ptf_usd_mwh"].mean()), 2),
                "mean_renewable_pct": round(float(sub["share_renewable"].mean() * 100.0), 1),
            }
        )

    # Quintiles of renewable share in 2025 -> show both CI and PTF falling together
    m2025_q = m2025.copy()
    m2025_q["ren_quintile"] = pd.qcut(m2025_q["share_renewable"], 5, labels=["Q1 (Lowest Ren)", "Q2", "Q3", "Q4", "Q5 (Highest Ren)"])
    quintiles = {}
    for q_label, grp in m2025_q.groupby("ren_quintile", observed=True):
        quintiles[str(q_label)] = {
            "mean_renewable_pct": round(float(grp["share_renewable"].mean() * 100.0), 1),
            "mean_ci": round(float(grp["carbon_intensity"].mean()), 1),
            "mean_ptf_try": round(float(grp["ptf_try_mwh"].mean()), 1),
            "mean_ptf_usd": round(float(grp["ptf_usd_mwh"].mean()), 2),
        }

    return {
        "n_hours_2023_2025": int(len(merged)),
        "pearson_ci_vs_ptf_usd_all_years": round(float(merged["carbon_intensity"].corr(merged["ptf_usd_mwh"])), 4),
        "pearson_ci_vs_ptf_try_2025": round(float(m2025["carbon_intensity"].corr(m2025["ptf_try_mwh"])), 4),
        "pearson_renewable_vs_ptf_try_2025": round(float(m2025["share_renewable"].corr(m2025["ptf_try_mwh"])), 4),
        "mean_2025_ptf_try_mwh": round(float(m2025["ptf_try_mwh"].mean()), 2),
        "mean_2025_ptf_usd_mwh": round(float(m2025["ptf_usd_mwh"].mean()), 2),
        "mean_2025_ptf_eur_mwh": round(float(m2025["ptf_eur_mwh"].mean()), 2),
        "zero_or_near_zero_price_hours_2025": int((m2025["ptf_try_mwh"] <= 100.0).sum()),
        "hourly_profile_2025": hourly_profile,
        "renewable_quintiles_2025": quintiles,
    }


def run_pareto_simulation(df_ptf: pd.DataFrame) -> dict:
    """Run Carbon-Cost Pareto sweep across 2025 test origins with realistic forecasts."""
    npz = np.load(ROOT / "data" / "processed" / "trajectories_dl_test_hist_forecast.npz", allow_pickle=True)
    origins = pd.to_datetime(npz["origin_times"])
    ci_pred_all = npz["cnn_lstm"][:, :, 1]  # Realistic Historical Forecast P50
    ci_act_all = npz["y_true"]

    ptf_try_map = df_ptf["ptf_try_mwh"].to_dict()
    ptf_usd_map = df_ptf["ptf_usd_mwh"].to_dict()

    valid_idx, act_try_wins, act_usd_wins, fc_try_wins = [], [], [], []
    for i in range(0, len(origins), 3):  # stride 3h -> ~1,280 jobs (identical to Phase 5)
        origin_ts = origins[i]
        if origin_ts.tzinfo is None:
            origin_ts = origin_ts.tz_localize("Europe/Istanbul")
        w_try, w_usd = [], []
        ok = True
        for h in range(1, 73):
            ts = origin_ts + pd.Timedelta(hours=h)
            v_try = ptf_try_map.get(ts)
            v_usd = ptf_usd_map.get(ts)
            if v_try is None or v_usd is None:
                ok = False
                break
            w_try.append(v_try)
            w_usd.append(v_usd)
        if ok:
            valid_idx.append(i)
            act_try_wins.append(w_try)
            act_usd_wins.append(w_usd)
            # Operational PTF availability:
            # Hours 1..24: published EPİAŞ Day-Ahead Market (GÖP) price (known!)
            # Hours 25..72: seasonal 24h persistence of published Day-Ahead curve
            w_fc = list(w_try[:24]) + list(w_try[:24]) + list(w_try[:24])
            fc_try_wins.append(w_fc)

    ci_pred = ci_pred_all[valid_idx]
    ci_act = ci_act_all[valid_idx]
    ptf_act_try = np.asarray(act_try_wins, dtype=float)
    ptf_act_usd = np.asarray(act_usd_wins, dtype=float)
    ptf_fc_try = np.asarray(fc_try_wins, dtype=float)

    alphas = [0.0, 0.2, 0.4, 0.5, 0.6, 0.7, 0.8, 1.0]
    pareto_by_deadline = {}

    for deadline in [24, 48]:
        job = JobSpec(duration_hours=6, deadline_hours=deadline, power_kw=7.8, min_block_hours=2, pause_overhead_pct=0.02)
        pol_dict = {}
        for policy in ["flexible_start", "pause_resume"]:
            curve = []
            for alpha in alphas:
                tot_co2 = tot_imm_co2 = 0.0
                tot_try = tot_imm_try = 0.0
                tot_usd = tot_imm_usd = 0.0
                waits, pauses, met = [], [], 0
                for k in range(len(valid_idx)):
                    r = schedule_carbon_cost(
                        ci_pred[k],
                        ptf_fc_try[k],
                        job,
                        carbon_weight=alpha,
                        policy=policy,
                        actual_ci=ci_act[k],
                        actual_ptf_try=ptf_act_try[k],
                        actual_ptf_usd=ptf_act_usd[k],
                    )
                    tot_co2 += r.actual_gco2
                    tot_imm_co2 += r.immediate_gco2
                    tot_try += r.actual_cost_try
                    tot_imm_try += r.immediate_cost_try
                    tot_usd += r.actual_cost_usd
                    tot_imm_usd += r.immediate_cost_usd
                    waits.append(r.wait_hours)
                    pauses.append(r.num_pauses)
                    met += int(r.deadline_met)

                curve.append(
                    {
                        "carbon_weight_alpha": alpha,
                        "cost_weight": round(1.0 - alpha, 2),
                        "label": (
                            "Cost-Only (PTF)" if alpha == 0.0
                            else "Carbon-Only (CI)" if alpha == 1.0
                            else f"Balanced ({round(alpha*100)}% CO2 / {round((1-alpha)*100)}% Cost)"
                        ),
                        "n_jobs": len(valid_idx),
                        "co2_savings_pct": round((1.0 - tot_co2 / tot_imm_co2) * 100.0, 2),
                        "cost_savings_pct": round((1.0 - tot_try / tot_imm_try) * 100.0, 2),
                        "mean_wait_hours": round(float(np.mean(waits)), 2),
                        "mean_pauses": round(float(np.mean(pauses)), 2),
                        "deadline_success_pct": round(100.0 * met / len(valid_idx), 2),
                        "saved_kgco2_per_job": round((tot_imm_co2 - tot_co2) / len(valid_idx) / 1000.0, 3),
                        "saved_try_per_job": round((tot_imm_try - tot_try) / len(valid_idx), 2),
                        "saved_usd_per_job": round((tot_imm_usd - tot_usd) / len(valid_idx), 2),
                    }
                )
            pol_dict[policy] = curve
        pareto_by_deadline[f"{deadline}h"] = pol_dict

    return {
        "job_spec": {"duration_hours": 6, "power_kw": 7.8, "min_block_hours": 2, "pause_overhead_pct": 0.02},
        "ptf_forecast_assumption": "Published EPİAŞ Day-Ahead PTF for hours 1-24; 24h seasonal persistence for hours 25-48",
        "ci_forecast_source": "CNN-LSTM P50 under Open-Meteo Historical Forecast weather",
        "by_deadline": pareto_by_deadline,
    }


def plot_carbon_cost_pareto(merit: dict, pareto: dict, out_path: Path) -> None:
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(13.5, 5.2), dpi=150)

    # Panel A: Dual-axis diurnal Merit-Order profile (2025 CI vs PTF TL/MWh)
    hp = merit["hourly_profile_2025"]
    hours = [r["hour"] for r in hp]
    ci_v = [r["mean_ci"] for r in hp]
    ptf_v = [r["mean_ptf_try"] for r in hp]

    ax1.plot(hours, ci_v, color="#0d9488", lw=2.4, marker="o", ms=4, label="Carbon Intensity (gCO2eq/kWh)")
    ax1.set_xlabel("Hour of Day (UTC+3)")
    ax1.set_ylabel("Carbon Intensity (gCO2eq/kWh)", color="#0d9488", fontweight="bold")
    ax1.tick_params(axis="y", labelcolor="#0d9488")
    ax1.set_xticks(range(0, 24, 3))
    ax1.grid(alpha=0.25)

    ax1b = ax1.twinx()
    ax1b.plot(hours, ptf_v, color="#d97706", lw=2.4, ls="--", marker="s", ms=4, label="EPİAŞ PTF Price (TL/MWh)")
    ax1b.set_ylabel("EPİAŞ Day-Ahead PTF (TL/MWh)", color="#d97706", fontweight="bold")
    ax1b.tick_params(axis="y", labelcolor="#d97706")
    ax1.set_title("Turkiye 2025 Diurnal Co-Movement: Carbon vs. Electricity Price", fontsize=10.5, fontweight="bold")
    lines = ax1.get_lines() + ax1b.get_lines()
    ax1.legend(lines, [l.get_label() for l in lines], fontsize=8.5, loc="lower left")

    # Panel B: Carbon vs Cost Pareto Frontier (24h & 48h Pause & Resume + Flexible Start)
    styles = [
        ("48h", "pause_resume", "#0d9488", "o", "-", "48h Deadline · Pause & Resume"),
        ("48h", "flexible_start", "#2563eb", "s", "--", "48h Deadline · Flexible Start"),
        ("24h", "pause_resume", "#7c3aed", "^", "-", "24h Deadline · Pause & Resume"),
        ("24h", "flexible_start", "#f59e0b", "d", "--", "24h Deadline · Flexible Start"),
    ]
    for dl, pol, col, mk, ls, lbl in styles:
        pts = pareto["by_deadline"][dl][pol]
        xs = [p["co2_savings_pct"] for p in pts]
        ys = [p["cost_savings_pct"] for p in pts]
        ax2.plot(xs, ys, color=col, marker=mk, ls=ls, lw=2.0, ms=6.5, label=lbl)
        if dl == "48h" and pol == "pause_resume":
            for p in pts:
                tag = f"α={p['carbon_weight_alpha']:.2f}"
                ax2.annotate(
                    tag,
                    (p["co2_savings_pct"], p["cost_savings_pct"]),
                    textcoords="offset points",
                    xytext=(5, 5),
                    fontsize=8,
                    fontweight="bold",
                    color="#0f766e",
                )

    ax2.set_title("Carbon vs. Electricity Bill Pareto Frontier (6h GPU Job)", fontsize=10.5, fontweight="bold")
    ax2.set_xlabel("Realized CO2 Emissions Saved (%)")
    ax2.set_ylabel("Realized Electricity Bill Saved (% TL)")
    ax2.grid(alpha=0.25)
    ax2.legend(fontsize=8, loc="lower left")

    fig.tight_layout()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def main() -> None:
    cfg = load_config()
    proc = ROOT / cfg["data"]["processed_dir"]
    df_grid = pd.read_parquet(proc / "hourly_dataset.parquet")
    df_ptf = pd.read_parquet(proc / "hourly_ptf.parquet")

    merit = analyze_merit_order(df_grid, df_ptf)
    pareto = run_pareto_simulation(df_ptf)

    payload = {"merit_order_analysis": merit, "pareto_simulation": pareto}
    out_json = REPORTS_DIR / "multi_objective_pareto.json"
    out_json.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    fig_path = FIGURES_DIR / "adv_03_carbon_cost_pareto.png"
    plot_carbon_cost_pareto(merit, pareto, fig_path)

    print(f"Saved -> {out_json.relative_to(ROOT)} & {fig_path.relative_to(ROOT)}")
    print(f"2025 CI-PTF corr: {merit['pearson_ci_vs_ptf_try_2025']} | Ren-PTF corr: {merit['pearson_renewable_vs_ptf_try_2025']}")
    print("2025 Renewable Quintiles -> CI & PTF (TL/MWh):")
    for q, v in merit["renewable_quintiles_2025"].items():
        print(f"  {q:18s}: Ren={v['mean_renewable_pct']:4.1f}% | CI={v['mean_ci']:5.1f} g | PTF={v['mean_ptf_try']:6.1f} TL (${v['mean_ptf_usd']:.1f})")
    print("\n--- Pareto Frontier (48h Deadline, Pause & Resume, Realistic Forecast) ---")
    for p in pareto["by_deadline"]["48h"]["pause_resume"]:
        print(f"  alpha={p['carbon_weight_alpha']:.2f} ({p['label']:24s}): CO2 -{p['co2_savings_pct']:5.2f}% | Bill -{p['cost_savings_pct']:5.2f}% | Wait={p['mean_wait_hours']:4.1f}h | DL={p['deadline_success_pct']}%")


if __name__ == "__main__":
    main()
