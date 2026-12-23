"""Empirical Marginal Emission Factor (MEF) analysis for Turkiye's electricity grid.

Implements the first-difference econometric method of Hawkes (2010) and the
net-load dispatchable refinement of Callaway et al. (2018) on 2023-2025 EPİAŞ
15-source hourly generation data:

    Delta E_disp,t = alpha + MEF_{s,h} * Delta L_net,t + eps_t

where L_net,t = TotalDomesticGen_t - Wind_t - Solar_t is the residual demand
met by dispatchable generators (dammed hydro, natural gas, coal, etc.).

Also computes marginal fuel shares per hour-of-day and evaluates Average-CI vs.
Marginal-CI (MEF) workload scheduling on the 2025 test window.

Usage:
    python -m src.analysis.marginal_emissions
"""

from __future__ import annotations

import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from src.scheduler.policies import JobSpec, schedule_flexible_start, schedule_immediate, schedule_pause_resume
from src.utils.config import ROOT, load_config, load_emission_factors

REPORTS_DIR = ROOT / "reports"
FIGURES_DIR = REPORTS_DIR / "figures"

SEASONS = {
    12: "Winter", 1: "Winter", 2: "Winter",
    3: "Spring", 4: "Spring", 5: "Spring",
    6: "Summer", 7: "Summer", 8: "Summer",
    9: "Autumn", 10: "Autumn", 11: "Autumn",
}


def _ols_slope_se(x: np.ndarray, y: np.ndarray) -> tuple[float, float, float]:
    """Return (slope, standard_error, r2) for y = a + b*x."""
    mask = np.isfinite(x) & np.isfinite(y)
    x, y = x[mask], y[mask]
    n = len(x)
    if n < 10 or np.var(x) < 1e-9:
        return float("nan"), float("nan"), 0.0
    xm = x - x.mean()
    ym = y - y.mean()
    sxx = float(np.dot(xm, xm))
    sxy = float(np.dot(xm, ym))
    syy = float(np.dot(ym, ym))
    slope = sxy / sxx
    resid = ym - slope * xm
    s2 = float(np.dot(resid, resid)) / max(n - 2, 1)
    se = float(np.sqrt(s2 / sxx))
    r2 = float((sxy ** 2) / (sxx * syy)) if syy > 1e-9 else 0.0
    return float(slope), se, r2


def compute_mef_tables(df: pd.DataFrame, ef_map: dict[str, float]) -> dict:
    """Compute overall, hourly, and seasonal-hourly MEF + marginal fuel shares."""
    sources = [c for c in ef_map if c in df.columns]
    disp_sources = [c for c in sources if c not in ("wind", "sun")]

    # Total emissions in kgCO2eq (MWh * g/kWh = kgCO2eq)
    total_gen = df[sources].sum(axis=1)
    total_em = sum(df[c] * ef_map[c] for c in sources)
    disp_gen = df[disp_sources].sum(axis=1)
    disp_em = sum(df[c] * ef_map[c] for c in disp_sources)

    work = pd.DataFrame(
        {
            "aci": df["carbon_intensity"],
            "d_total_gen": total_gen.diff(),
            "d_total_em": total_em.diff(),
            "d_net_load": disp_gen.diff(),
            "d_disp_em": disp_em.diff(),
            "d_coal": (df["lignite"] + df["blackCoal"] + df["importCoal"] + df["asphaltiteCoal"]).diff(),
            "d_gas": (df["naturalGas"] + df["lng"]).diff(),
            "d_hydro_dam": df["dammedHydro"].diff(),
            "d_other_disp": (
                df["river"] + df["geothermal"] + df["biomass"]
                + df["fueloil"] + df["naphta"] + df["wasteheat"]
            ).diff(),
            "hour": df.index.hour,
            "season": [SEASONS[m] for m in df.index.month],
        },
        index=df.index,
    ).dropna()

    # Trim extreme 0.5% delta outliers (e.g. Bayram transitions) for robust OLS
    lo, hi = work["d_net_load"].quantile([0.005, 0.995])
    clean = work[(work["d_net_load"] >= lo) & (work["d_net_load"] <= hi)].copy()

    overall_mef_net, overall_se_net, overall_r2_net = _ols_slope_se(
        clean["d_net_load"].to_numpy(), clean["d_disp_em"].to_numpy()
    )
    overall_mef_raw, overall_se_raw, overall_r2_raw = _ols_slope_se(
        clean["d_total_gen"].to_numpy(), clean["d_total_em"].to_numpy()
    )

    # Overall marginal fuel shares
    overall_fuel_shares = {}
    for label, col in [
        ("dammed_hydro", "d_hydro_dam"),
        ("natural_gas", "d_gas"),
        ("coal_all", "d_coal"),
        ("other_dispatchable", "d_other_disp"),
    ]:
        slope, _, _ = _ols_slope_se(clean["d_net_load"].to_numpy(), clean[col].to_numpy())
        overall_fuel_shares[label] = round(slope * 100.0, 2)

    # Hourly profile (0..23)
    hourly_records = []
    for h in range(24):
        sub = clean[clean["hour"] == h]
        mef, se, r2 = _ols_slope_se(sub["d_net_load"].to_numpy(), sub["d_disp_em"].to_numpy())
        mef_raw, _, _ = _ols_slope_se(sub["d_total_gen"].to_numpy(), sub["d_total_em"].to_numpy())
        s_hydro, _, _ = _ols_slope_se(sub["d_net_load"].to_numpy(), sub["d_hydro_dam"].to_numpy())
        s_gas, _, _ = _ols_slope_se(sub["d_net_load"].to_numpy(), sub["d_gas"].to_numpy())
        s_coal, _, _ = _ols_slope_se(sub["d_net_load"].to_numpy(), sub["d_coal"].to_numpy())
        s_other, _, _ = _ols_slope_se(sub["d_net_load"].to_numpy(), sub["d_other_disp"].to_numpy())
        hourly_records.append(
            {
                "hour": h,
                "mean_aci": round(float(sub["aci"].mean()), 2),
                "mef_net_load": round(mef, 2),
                "mef_se": round(se, 2),
                "mef_r2": round(r2, 4),
                "mef_raw_hawkes": round(mef_raw, 2),
                "marginal_share_hydro_pct": round(s_hydro * 100.0, 2),
                "marginal_share_gas_pct": round(s_gas * 100.0, 2),
                "marginal_share_coal_pct": round(s_coal * 100.0, 2),
                "marginal_share_other_pct": round(s_other * 100.0, 2),
            }
        )

    # Seasonal x Hourly MEF lookup (used for realistic MEF scheduling comparison)
    seasonal_hourly = {}
    seasonal_summary = {}
    for season in ["Spring", "Summer", "Autumn", "Winter"]:
        ssub = clean[clean["season"] == season]
        s_mef, s_se, s_r2 = _ols_slope_se(ssub["d_net_load"].to_numpy(), ssub["d_disp_em"].to_numpy())
        s_hydro, _, _ = _ols_slope_se(ssub["d_net_load"].to_numpy(), ssub["d_hydro_dam"].to_numpy())
        s_gas, _, _ = _ols_slope_se(ssub["d_net_load"].to_numpy(), ssub["d_gas"].to_numpy())
        s_coal, _, _ = _ols_slope_se(ssub["d_net_load"].to_numpy(), ssub["d_coal"].to_numpy())
        seasonal_summary[season] = {
            "mean_aci": round(float(ssub["aci"].mean()), 2),
            "mef_net_load": round(s_mef, 2),
            "mef_se": round(s_se, 2),
            "mef_r2": round(s_r2, 4),
            "marginal_share_hydro_pct": round(s_hydro * 100.0, 2),
            "marginal_share_gas_pct": round(s_gas * 100.0, 2),
            "marginal_share_coal_pct": round(s_coal * 100.0, 2),
        }
        seasonal_hourly[season] = {}
        for h in range(24):
            sh = ssub[ssub["hour"] == h]
            mef_sh, se_sh, _ = _ols_slope_se(sh["d_net_load"].to_numpy(), sh["d_disp_em"].to_numpy())
            # Clip physically to [15, 850] gCO2eq/kWh for small-sample hours
            mef_sh = float(np.clip(mef_sh, 15.0, 850.0))
            seasonal_hourly[season][str(h)] = {
                "mef": round(mef_sh, 2),
                "se": round(se_sh, 2),
                "aci": round(float(sh["aci"].mean()), 2),
            }

    return {
        "methodology": "Hawkes (2010) / Callaway et al. (2018) first-difference net-load OLS on 2023-2025 EPİAŞ 15-source generation",
        "n_hours_analyzed": int(len(clean)),
        "overall": {
            "mean_aci_gco2_kwh": round(float(clean["aci"].mean()), 2),
            "mef_net_load_gco2_kwh": round(overall_mef_net, 2),
            "mef_net_load_se": round(overall_se_net, 2),
            "mef_net_load_r2": round(overall_r2_net, 4),
            "mef_raw_hawkes_gco2_kwh": round(overall_mef_raw, 2),
            "mef_raw_hawkes_r2": round(overall_r2_raw, 4),
            "marginal_fuel_shares_pct": overall_fuel_shares,
        },
        "by_season": seasonal_summary,
        "by_hour": hourly_records,
        "seasonal_hourly_lookup": seasonal_hourly,
    }


def evaluate_aci_vs_mef_scheduling(df: pd.DataFrame, m_res: dict) -> dict:
    """Compare Average-CI vs Marginal-CI scheduling on the 2025 test split.

    For each job origin (every 3h in the last 15% of the dataset, matching Phase 5),
    we optimize a 6h GPU job (48h deadline) using:
      1. Immediate (baseline)
      2. ACI-guided (Phase 5 Historical Forecast P50 when available, else actual ACI)
      3. MEF-guided (using seasonal-hourly empirical MEF signal)
      4. Blended 50/50 (ACI + MEF)
    and evaluate EVERY schedule on BOTH Average CO2 and Marginal CO2 impact!
    """
    lookup = m_res["seasonal_hourly_lookup"]

    # Map every timestamp to its empirical seasonal-hourly MEF
    mef_series = pd.Series(
        [lookup[SEASONS[ts.month]][str(ts.hour)]["mef"] for ts in df.index],
        index=df.index,
        dtype=float,
    )

    # Align with Phase 4/5 test origins (Historical Forecast trajectories)
    npz_path = ROOT / "data" / "processed" / "trajectories_dl_test_hist_forecast.npz"
    job = JobSpec(duration_hours=6, deadline_hours=48, power_kw=7.8, min_block_hours=2, pause_overhead_pct=0.02)

    if npz_path.exists():
        npz = np.load(npz_path, allow_pickle=True)
        origins = pd.to_datetime(npz["origin_times"])
        aci_pred_all = npz["cnn_lstm"][:, :, 1]  # (N, 72) realistic historical-forecast P50
        aci_act_all = npz["y_true"]              # (N, 72) actual realized ACI
        signal_source = "realistic_historical_forecast_cnn_lstm_p50"
    else:
        n_test = int(len(df) * 0.15) - 72
        start_i = len(df) - n_test - 72
        origins = df.index[start_i : len(df) - 72]
        aci_act_all = np.stack([df["carbon_intensity"].iloc[i + 1 : i + 73].to_numpy() for i in range(start_i, len(df) - 72)])
        aci_pred_all = aci_act_all.copy()
        signal_source = "actual_aci_test_window"

    # Build aligned MEF matrix (N, 72) for each origin's +1..+72h target timestamps
    mef_lookup_ts = mef_series.to_dict()
    valid_indices = []
    mef_windows = []
    for i in range(0, len(origins), 3):  # stride 3h -> ~1,280 jobs (same as Phase 5)
        origin_ts = origins[i]
        if origin_ts.tzinfo is None:
            origin_ts = origin_ts.tz_localize("Europe/Istanbul")
        win = []
        ok = True
        for h in range(1, 73):
            ts = origin_ts + pd.Timedelta(hours=h)
            val = mef_lookup_ts.get(ts)
            if val is None:
                ok = False
                break
            win.append(val)
        if ok:
            valid_indices.append(i)
            mef_windows.append(win)

    mef_mat = np.asarray(mef_windows, dtype=float)
    aci_pred = aci_pred_all[valid_indices]
    aci_act = aci_act_all[valid_indices]

    results = {}
    for policy_name, sched_fn in [
        ("flexible_start", schedule_flexible_start),
        ("pause_resume", schedule_pause_resume),
    ]:
        imm_aci_tot = imm_mef_tot = 0.0
        totals = {
            "aci_guided": {"aci": 0.0, "mef": 0.0},
            "mef_guided": {"aci": 0.0, "mef": 0.0},
            "blended_50_50": {"aci": 0.0, "mef": 0.0},
        }
        for k in range(len(valid_indices)):
            imm_a = schedule_immediate(aci_act[k], job, aci_act[k])
            imm_m = schedule_immediate(mef_mat[k], job, mef_mat[k])
            imm_aci_tot += imm_a.actual_gco2
            imm_mef_tot += imm_m.actual_gco2

            # Normalize ACI and MEF to comparable scale for 50/50 blend
            blend_sig = 0.5 * (aci_pred[k] / max(aci_pred[k].mean(), 1.0)) + 0.5 * (
                mef_mat[k] / max(mef_mat[k].mean(), 1.0)
            )
            signals = {
                "aci_guided": aci_pred[k],
                "mef_guided": mef_mat[k],
                "blended_50_50": blend_sig * aci_pred[k].mean(),
            }
            for sname, sig in signals.items():
                res_a = sched_fn(sig, job, aci_act[k])
                # Evaluate exact same active_hours under MEF
                idx = np.asarray(res_a.active_hours, dtype=int)
                extra_kwh = res_a.num_pauses * job.pause_overhead_pct * job.power_kw
                mef_gco2 = float(np.sum(mef_mat[k][idx]) * job.power_kw + extra_kwh * np.mean(mef_mat[k][idx]))
                totals[sname]["aci"] += res_a.actual_gco2
                totals[sname]["mef"] += mef_gco2

        results[policy_name] = {
            "n_jobs": len(valid_indices),
            "strategies": {
                sname: {
                    "average_co2_savings_pct": round((1.0 - vals["aci"] / imm_aci_tot) * 100.0, 2),
                    "marginal_co2_savings_pct": round((1.0 - vals["mef"] / imm_mef_tot) * 100.0, 2),
                }
                for sname, vals in totals.items()
            },
        }

    return {
        "signal_source": signal_source,
        "job_spec": {"duration_hours": 6, "deadline_hours": 48, "power_kw": 7.8},
        "scheduling_comparison": results,
    }


def plot_marginal_analysis(m_res: dict, out_path: Path) -> None:
    hours = np.arange(24)
    hourly = m_res["by_hour"]
    aci_h = [r["mean_aci"] for r in hourly]
    mef_h = [r["mef_net_load"] for r in hourly]
    se_h = [1.96 * r["mef_se"] for r in hourly]

    spring_mef = [m_res["seasonal_hourly_lookup"]["Spring"][str(h)]["mef"] for h in hours]
    autumn_mef = [m_res["seasonal_hourly_lookup"]["Autumn"][str(h)]["mef"] for h in hours]

    hydro_s = np.array([max(0.0, r["marginal_share_hydro_pct"]) for r in hourly])
    gas_s = np.array([max(0.0, r["marginal_share_gas_pct"]) for r in hourly])
    coal_s = np.array([max(0.0, r["marginal_share_coal_pct"]) for r in hourly])
    other_s = np.array([max(0.0, r["marginal_share_other_pct"]) for r in hourly])
    denom = np.maximum(hydro_s + gas_s + coal_s + other_s, 1e-6)
    hydro_n = 100.0 * hydro_s / denom
    gas_n = 100.0 * gas_s / denom
    coal_n = 100.0 * coal_s / denom
    other_n = 100.0 * other_s / denom

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(13.5, 5.2), dpi=150)

    # Panel A: ACI vs MEF diurnal profiles
    ax1.plot(hours, aci_h, color="#1f2937", lw=2.3, marker="o", ms=4, label="Average CI (ACI)")
    ax1.plot(hours, mef_h, color="#0d9488", lw=2.3, marker="s", ms=4, label="Marginal EF (Annual MEF, ±95% CI)")
    ax1.fill_between(hours, np.array(mef_h) - np.array(se_h), np.array(mef_h) + np.array(se_h), color="#0d9488", alpha=0.18)
    ax1.plot(hours, autumn_mef, color="#dc2626", lw=1.6, ls="--", label="Autumn MEF (Dry / Gas-Heavy)")
    ax1.plot(hours, spring_mef, color="#2563eb", lw=1.6, ls="--", label="Spring MEF (Hydro-Heavy)")
    ax1.set_title("Turkiye Hourly Average CI vs. Marginal Emission Factor (MEF)", fontsize=11, fontweight="bold")
    ax1.set_xlabel("Hour of Day (UTC+3)")
    ax1.set_ylabel("Emission Intensity (gCO2eq/kWh)")
    ax1.set_xticks(range(0, 24, 3))
    ax1.grid(alpha=0.25)
    ax1.legend(fontsize=8.5, loc="best")

    # Panel B: Marginal Fuel Shares by Hour of Day
    ax2.bar(hours, hydro_n, color="#3b82f6", label="Dammed Hydro (~24 g)")
    ax2.bar(hours, gas_n, bottom=hydro_n, color="#f59e0b", label="Natural Gas (~490 g)")
    ax2.bar(hours, coal_n, bottom=hydro_n + gas_n, color="#4b5563", label="Coal & Lignite (~820 g)")
    ax2.bar(hours, other_n, bottom=hydro_n + gas_n + coal_n, color="#10b981", label="Other Dispatchable")
    ax2.set_title("Which Plant Serves +1 MW Extra AI Load? (Marginal Fuel Share)", fontsize=11, fontweight="bold")
    ax2.set_xlabel("Hour of Day (UTC+3)")
    ax2.set_ylabel("Marginal Response Share (%)")
    ax2.set_xticks(range(0, 24, 3))
    ax2.set_ylim(0, 105)
    ax2.grid(axis="y", alpha=0.25)
    ax2.legend(fontsize=8.5, loc="upper right")

    fig.tight_layout()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def main() -> None:
    cfg = load_config()
    ef_map = {k: float(v) for k, v in load_emission_factors().items()}
    df = pd.read_parquet(ROOT / cfg["data"]["processed_dir"] / "hourly_dataset.parquet")

    mef_results = compute_mef_tables(df, ef_map)
    sched_comp = evaluate_aci_vs_mef_scheduling(df, mef_results)
    mef_results["scheduling_impact"] = sched_comp

    out_json = REPORTS_DIR / "marginal_emissions.json"
    out_json.write_text(json.dumps(mef_results, indent=2), encoding="utf-8")

    fig_path = FIGURES_DIR / "adv_01_marginal_vs_average_ci.png"
    plot_marginal_analysis(mef_results, fig_path)

    ov = mef_results["overall"]
    print(f"Saved -> {out_json.relative_to(ROOT)} & {fig_path.relative_to(ROOT)}")
    print(f"Overall ACI: {ov['mean_aci_gco2_kwh']} g | Net-Load MEF: {ov['mef_net_load_gco2_kwh']} ± {ov['mef_net_load_se']} g (R2={ov['mef_net_load_r2']})")
    print(f"Marginal Fuel Shares (%): {ov['marginal_fuel_shares_pct']}")
    print("Seasonal MEF:", {k: v["mef_net_load"] for k, v in mef_results["by_season"].items()})
    print("ACI vs MEF Scheduling (48h deadline, 6h GPU job):")
    for pol, data in sched_comp["scheduling_comparison"].items():
        print(f"  {pol}: {data['strategies']}")


if __name__ == "__main__":
    main()
