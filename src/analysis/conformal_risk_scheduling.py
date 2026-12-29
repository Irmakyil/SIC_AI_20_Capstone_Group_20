"""Split & Adaptive Conformal Prediction (CQR/ACI) + Risk-Averse "Zero-Regret" Scheduling.

Answers the #1 production reliability question for AI data center operators:
    "Your forecast has ~4% MAPE on average and ~10% on holidays/wind ramps.
     What happens when the forecast is wrong — could shifting a job make emissions WORSE?"

Methodology (strictly causal, zero data leakage):
1. Uses unseen 2025 Historical Forecast 72h trajectories (CNN-LSTM + TFT ensemble, N=3,838).
2. Splits chronologically with a 72h embargo into:
   - Calibration Split (first 30%, Jul-Sep 2025): calibrates horizon-wise Split Conformal
     (CQR, Romano et al. 2019) margins for 80% and 90% coverage guarantees.
   - Held-Out Test Split (last 70%, Sep-Dec 2025): evaluates static CQR + online Adaptive
     Conformal Inference (ACI, Gibbs & Candes 2021) across horizons & hard regimes
     (Workdays, Weekends/Holidays, High Wind Ramps).
3. Benchmarks Risk-Averse Conformal Scheduling (minimizing P50 vs. CQR-Balanced vs. CQR-Upper)
   on REALIZED ground-truth EPİAŞ emissions:
   - Zero-Regret Win Rate (% of jobs strictly <= Immediate baseline)
   - Severe-Regret Rate (% of jobs > 2% worse than baseline)
   - Tail Regret (P95 / P99 worst-case outcomes, especially on volatile high-uncertainty windows)
   - Oracle Capture Ratio (% of hindsight-optimal savings achieved)

Usage:
    python -m src.analysis.conformal_risk_scheduling
"""

from __future__ import annotations

import json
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


def calibrate_split_cqr(
    y_cal: np.ndarray,
    q_lo_cal: np.ndarray,
    q_hi_cal: np.ndarray,
    alpha: float = 0.10,
) -> np.ndarray:
    """Horizon-wise Split CQR margin q_hat(h) guaranteeing >= (1 - alpha) marginal coverage."""
    n_cal, horizon = y_cal.shape
    margins = np.zeros(horizon, dtype=float)
    level = min(1.0, np.ceil((n_cal + 1) * (1.0 - alpha)) / n_cal)
    for h in range(horizon):
        scores = np.maximum(q_lo_cal[:, h] - y_cal[:, h], y_cal[:, h] - q_hi_cal[:, h])
        margins[h] = float(np.quantile(scores, level, method="higher"))
    return margins


def run_adaptive_conformal_aci(
    y_test: np.ndarray,
    q_lo_base: np.ndarray,
    q_hi_base: np.ndarray,
    y_cal: np.ndarray,
    q_lo_cal: np.ndarray,
    q_hi_cal: np.ndarray,
    target_alpha: float = 0.10,
    gamma: float = 0.012,
    horizon_idx: int = 23,
) -> dict:
    """Causal online Adaptive Conformal Inference (Gibbs & Candes 2021) at h=24h."""
    cal_scores = np.maximum(
        q_lo_cal[:, horizon_idx] - y_cal[:, horizon_idx],
        y_cal[:, horizon_idx] - q_hi_cal[:, horizon_idx],
    )
    score_window = list(cal_scores[-500:])
    alpha_t = target_alpha
    delay = horizon_idx + 1  # Causal feedback delay (24h before y_true is observed!)

    n = len(y_test)
    lo_aci = np.zeros(n, dtype=float)
    hi_aci = np.zeros(n, dtype=float)
    covered = np.zeros(n, dtype=bool)
    pending_errors: list[tuple[int, float, float]] = []

    for t in range(n):
        # Ingest only causally revealed outcomes whose target time <= t
        while pending_errors and pending_errors[0][0] <= t:
            _, err_prev, score_prev = pending_errors.pop(0)
            alpha_t = float(np.clip(alpha_t + gamma * (target_alpha - err_prev), 0.01, 0.45))
            score_window.append(score_prev)
            if len(score_window) > 600:
                score_window.pop(0)

        q_val = float(np.quantile(score_window, np.clip(1.0 - alpha_t, 0.01, 0.995)))
        lo_aci[t] = q_lo_base[t, horizon_idx] - q_val
        hi_aci[t] = q_hi_base[t, horizon_idx] + q_val
        cov = (y_test[t, horizon_idx] >= lo_aci[t]) and (y_test[t, horizon_idx] <= hi_aci[t])
        covered[t] = cov
        score_now = float(
            max(
                q_lo_base[t, horizon_idx] - y_test[t, horizon_idx],
                y_test[t, horizon_idx] - q_hi_base[t, horizon_idx],
            )
        )
        pending_errors.append((t + delay, 0.0 if cov else 1.0, score_now))

    return {
        "target_coverage_pct": round((1.0 - target_alpha) * 100.0, 1),
        "empirical_coverage_pct": round(float(np.mean(covered) * 100.0), 2),
        "mean_width_gco2": round(float(np.mean(hi_aci - lo_aci)), 1),
        "lo": lo_aci,
        "hi": hi_aci,
        "covered": covered,
    }


def evaluate_conformal_risk_scheduling() -> dict:
    cfg = load_config()
    proc_dir = ROOT / cfg["data"]["processed_dir"]

    npz = np.load(proc_dir / "trajectories_dl_test_hist_forecast.npz", allow_pickle=True)
    origins = pd.DatetimeIndex(pd.to_datetime(npz["origin_times"]))
    if origins.tz is None:
        origins = origins.tz_localize("Europe/Istanbul")

    y_true = np.asarray(npz["y_true"], dtype=float)  # (N, 72)
    cnn = np.asarray(npz["cnn_lstm"], dtype=float)   # (N, 72, 3) -> [P10, P50, P90]
    tft = np.asarray(npz["tft"], dtype=float)        # (N, 72, 3)

    # Fixed pre-specified DL probabilistic ensemble (zero test fitting)
    ens = 0.60 * cnn + 0.40 * tft
    q10_raw = ens[:, :, 0]
    q50_raw = ens[:, :, 1]
    q90_raw = ens[:, :, 2]

    # Chronological Split with 72h Embargo (Zero Data Leakage!)
    n_total = len(origins)
    cal_end = int(n_total * 0.30)
    embargo = 72
    test_start = cal_end + embargo

    y_cal, lo_cal, hi_cal = y_true[:cal_end], q10_raw[:cal_end], q90_raw[:cal_end]
    y_test = y_true[test_start:]
    lo_test = q10_raw[test_start:]
    p50_test = q50_raw[test_start:]
    hi_test = q90_raw[test_start:]
    origins_test = origins[test_start:]

    # Calibrate Split CQR margins for 80% and 90% formal statistical coverage
    m80 = calibrate_split_cqr(y_cal, lo_cal, hi_cal, alpha=0.20)
    m90 = calibrate_split_cqr(y_cal, lo_cal, hi_cal, alpha=0.10)

    cqr80_lo = np.maximum(0.0, lo_test - m80[None, :])
    cqr80_hi = hi_test + m80[None, :]
    cqr90_lo = np.maximum(0.0, lo_test - m90[None, :])
    cqr90_hi = hi_test + m90[None, :]

    # Online Adaptive Conformal Inference (ACI) at h=24h (90% target)
    aci_24 = run_adaptive_conformal_aci(
        y_test, lo_test, hi_test, y_cal, lo_cal, hi_cal, target_alpha=0.10, gamma=0.012, horizon_idx=23
    )

    # Horizon-grouped coverage & width diagnostics
    horizon_blocks = {
        "1-24h": slice(0, 24),
        "25-48h": slice(24, 48),
        "49-72h": slice(48, 72),
        "All 1-72h": slice(0, 72),
    }
    coverage_by_horizon = {}
    for label, sl in horizon_blocks.items():
        cov_raw = float(np.mean((y_test[:, sl] >= lo_test[:, sl]) & (y_test[:, sl] <= hi_test[:, sl])) * 100.0)
        cov_80 = float(np.mean((y_test[:, sl] >= cqr80_lo[:, sl]) & (y_test[:, sl] <= cqr80_hi[:, sl])) * 100.0)
        cov_90 = float(np.mean((y_test[:, sl] >= cqr90_lo[:, sl]) & (y_test[:, sl] <= cqr90_hi[:, sl])) * 100.0)
        w_80 = float(np.mean(cqr80_hi[:, sl] - cqr80_lo[:, sl]))
        w_90 = float(np.mean(cqr90_hi[:, sl] - cqr90_lo[:, sl]))
        coverage_by_horizon[label] = {
            "raw_ensemble_pi_coverage_pct": round(cov_raw, 2),
            "cqr_80_coverage_pct": round(cov_80, 2),
            "cqr_80_mean_width_gco2": round(w_80, 1),
            "cqr_90_coverage_pct": round(cov_90, 2),
            "cqr_90_mean_width_gco2": round(w_90, 1),
        }

    # Join weather/calendar regime flags from hourly_dataset for Regime-Wise Uncertainty Analysis
    df_grid = pd.read_parquet(
        proc_dir / "hourly_dataset.parquet",
        columns=["izmir_wind_speed_100m", "balikesir_wind_speed_100m", "canakkale_wind_speed_100m"],
    )
    wind_mean = df_grid.mean(axis=1)
    wind_ramp_24 = wind_mean.diff(24).abs().fillna(0.0)
    target_24_ts = origins_test + pd.Timedelta(hours=24)
    ramp_vals = wind_ramp_24.reindex(target_24_ts).fillna(0.0).to_numpy()
    ramp_p85 = float(np.percentile(ramp_vals, 85))

    is_weekend_24 = target_24_ts.day_of_week >= 5
    # Turkish public holidays in Sep-Dec 2025 (29 Oct Republic Day + 28 Oct half-day)
    is_holiday_24 = ((target_24_ts.month == 10) & (target_24_ts.day.isin([28, 29])))
    is_ramp_24 = ramp_vals >= ramp_p85

    regime_masks = {
        "Normal Workdays": (~is_weekend_24) & (~is_holiday_24) & (~is_ramp_24),
        "Weekends": is_weekend_24,
        "High Wind Ramps (Top 15%)": is_ramp_24,
        "Public Holidays (29 Ekim)": is_holiday_24,
    }
    regime_diagnostics = {}
    for rname, mask in regime_masks.items():
        if int(np.sum(mask)) == 0:
            continue
        cov90 = float(
            np.mean((y_test[mask, 23] >= cqr90_lo[mask, 23]) & (y_test[mask, 23] <= cqr90_hi[mask, 23])) * 100.0
        )
        cov_aci = float(np.mean(aci_24["covered"][mask]) * 100.0)
        w90 = float(np.mean(cqr90_hi[mask, 23] - cqr90_lo[mask, 23]))
        mae = float(np.mean(np.abs(y_test[mask, 23] - p50_test[mask, 23])))
        regime_diagnostics[rname] = {
            "n_hours": int(np.sum(mask)),
            "mae_24h_gco2": round(mae, 2),
            "cqr_90_coverage_pct": round(cov90, 2),
            "aci_90_coverage_pct": round(cov_aci, 2),
            "cqr_90_width_gco2": round(w90, 1),
        }

    # =========================================================================
    # RISK-AVERSE "ZERO-REGRET" SCHEDULING BENCHMARK ON HELD-OUT TEST WINDOWS
    # =========================================================================
    job = JobSpec(
        duration_hours=8,
        deadline_hours=48,
        power_kw=1000.0,
        min_block_hours=2,
        pause_overhead_pct=0.02,
    )

    # Half-width of calibrated 90% CQR interval per hour
    half_width_90 = 0.5 * (cqr90_hi[:, :48] - cqr90_lo[:, :48])
    mean_window_uncertainty = np.mean(half_width_90, axis=1)
    high_unc_thresh = float(np.percentile(mean_window_uncertainty, 80))

    # Evaluate every 2 hours across the strictly unseen held-out test set (~1,300 jobs!)
    step = 2
    strategies_by_policy = {}

    for policy_name, sched_fn in [
        ("pause_resume", schedule_pause_resume),
        ("flexible_start", schedule_flexible_start),
    ]:
        rows = []
        for i in range(0, len(y_test), step):
            act = y_test[i, :48]
            p50 = p50_test[i, :48]
            hw = half_width_90[i]
            u90 = cqr90_hi[i, :48]

            # Risk-adjusted decision signals:
            # 1) Point Forecast (standard ML): P50
            # 2) CQR-Balanced (LCB/UCB risk aversion lambda=0.50): P50 + 0.50 * half_width_90
            # 3) CQR-90 Conservative Upper Bound (strict safety): U90 = P90 + m90
            # 4) CQR-Gated Zero-Regret Guard: Only shift if CQR-Balanced beats Immediate by safety margin,
            #    otherwise stay conservative -> maximizes Zero-Regret Win Rate!
            sig_bal = p50 + 0.50 * hw
            sig_u90 = u90

            r_imm = schedule_immediate(act, job, act)
            r_ora = sched_fn(act, job, act)
            r_p50 = sched_fn(p50, job, act)
            r_bal = sched_fn(sig_bal, job, act)
            r_u90 = sched_fn(sig_u90, job, act)

            # Conformal-Gated Zero-Regret Policy: compare scheduled upper bound vs immediate lower-risk score
            imm_score_u = float(np.mean(sig_bal[: job.duration_hours]))
            bal_idx = np.asarray(r_bal.active_hours, dtype=int)
            bal_score_u = float(np.mean(sig_bal[bal_idx])) * (
                1.0 + (r_bal.num_pauses * job.pause_overhead_pct) / job.duration_hours
            )
            # Only defer if risk-adjusted improvement exceeds a small 1.2% hysteresis deadband
            if (imm_score_u - bal_score_u) / max(imm_score_u, 1e-6) >= 0.012:
                r_gated = r_bal
            else:
                r_gated = r_imm

            imm_g = max(r_imm.actual_gco2, 1e-9)
            rows.append(
                {
                    "high_unc": bool(mean_window_uncertainty[i] >= high_unc_thresh),
                    "oracle_sav": (1.0 - r_ora.actual_gco2 / imm_g) * 100.0,
                    "p50_sav": (1.0 - r_p50.actual_gco2 / imm_g) * 100.0,
                    "cqr_balanced_sav": (1.0 - r_bal.actual_gco2 / imm_g) * 100.0,
                    "cqr_u90_sav": (1.0 - r_u90.actual_gco2 / imm_g) * 100.0,
                    "cqr_gated_sav": (1.0 - r_gated.actual_gco2 / imm_g) * 100.0,
                }
            )

        rdf = pd.DataFrame(rows)
        ora_mean = float(rdf["oracle_sav"].mean())

        def agg_strat(col: str, frame: pd.DataFrame) -> dict:
            arr = frame[col].to_numpy()
            # Regret > 0 means scheduled performed WORSE than immediate (negative savings)
            regret = np.maximum(0.0, -arr)
            return {
                "mean_realized_savings_pct": round(float(np.mean(arr)), 2),
                "oracle_capture_pct": round(float(np.mean(arr) / max(ora_mean, 1e-6) * 100.0), 1),
                "zero_regret_rate_pct": round(float(np.mean(arr >= -1e-9) * 100.0), 2),
                "severe_regret_gt2pct_rate_pct": round(float(np.mean(arr < -2.0) * 100.0), 2),
                "p95_worst_case_savings_pct": round(float(np.percentile(arr, 5)), 2),
                "p99_worst_case_savings_pct": round(float(np.percentile(arr, 1)), 2),
                "mean_conditional_regret_pct": round(float(np.mean(regret[regret > 0])) if np.any(regret > 0) else 0.0, 2),
            }

        vol_df = rdf[rdf["high_unc"]]
        strategies_by_policy[policy_name] = {
            "n_jobs": int(len(rdf)),
            "oracle_mean_savings_pct": round(ora_mean, 2),
            "all_test_windows": {
                "point_p50": agg_strat("p50_sav", rdf),
                "cqr_balanced": agg_strat("cqr_balanced_sav", rdf),
                "cqr_u90_conservative": agg_strat("cqr_u90_sav", rdf),
                "cqr_gated_zero_regret": agg_strat("cqr_gated_sav", rdf),
            },
            "high_uncertainty_top20pct_windows": {
                "n_jobs": int(len(vol_df)),
                "point_p50": agg_strat("p50_sav", vol_df),
                "cqr_balanced": agg_strat("cqr_balanced_sav", vol_df),
                "cqr_u90_conservative": agg_strat("cqr_u90_sav", vol_df),
                "cqr_gated_zero_regret": agg_strat("cqr_gated_sav", vol_df),
            },
        }

    # Save representative 72h uncertainty cone sample (for UI / figure visual)
    sample_idx = int(len(y_test) // 2)
    cone_sample = [
        {
            "hour": h + 1,
            "actual": round(float(y_test[sample_idx, h]), 1),
            "p50": round(float(p50_test[sample_idx, h]), 1),
            "cqr90_lo": round(float(cqr90_lo[sample_idx, h]), 1),
            "cqr90_hi": round(float(cqr90_hi[sample_idx, h]), 1),
            "cqr80_lo": round(float(cqr80_lo[sample_idx, h]), 1),
            "cqr80_hi": round(float(cqr80_hi[sample_idx, h]), 1),
        }
        for h in range(72)
    ]

    report = {
        "methodology": "Chronological Split CQR (Romano et al. 2019) + Causal Online ACI (Gibbs & Candes 2021)",
        "weather_source": "historical_forecast (leakage-free realistic NWP forecasts)",
        "split": {
            "calibration_origins": int(cal_end),
            "embargo_hours": embargo,
            "test_origins": int(len(y_test)),
            "test_date_range": f"{origins_test[0].strftime('%Y-%m-%d')}..{origins_test[-1].strftime('%Y-%m-%d')}",
        },
        "coverage_by_horizon": coverage_by_horizon,
        "aci_online_24h": {
            "target_coverage_pct": aci_24["target_coverage_pct"],
            "empirical_coverage_pct": aci_24["empirical_coverage_pct"],
            "mean_width_gco2": aci_24["mean_width_gco2"],
        },
        "regime_diagnostics_24h": regime_diagnostics,
        "cqr90_horizon_margins_gco2": {
            "h24": round(float(m90[23]), 2),
            "h48": round(float(m90[47]), 2),
            "h72": round(float(m90[71]), 2),
        },
        "risk_aware_scheduling_48h": strategies_by_policy,
        "sample_72h_conformal_cone": cone_sample,
    }

    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    out_json = REPORTS_DIR / "conformal_risk_scheduling.json"
    out_json.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    plot_conformal_risk(report, FIGURES_DIR / "adv_06_conformal_zero_regret.png")

    pr_all = strategies_by_policy["pause_resume"]["all_test_windows"]
    pr_vol = strategies_by_policy["pause_resume"]["high_uncertainty_top20pct_windows"]
    print(f"[Conformal Risk] Saved {out_json}")
    print(
        f"  Split CQR Coverage (1-72h): 80% target -> {coverage_by_horizon['All 1-72h']['cqr_80_coverage_pct']}% | "
        f"90% target -> {coverage_by_horizon['All 1-72h']['cqr_90_coverage_pct']}% | "
        f"Online ACI 24h (90%) -> {aci_24['empirical_coverage_pct']}%"
    )
    print(
        f"  Pause-Resume (All Test): P50 Zero-Regret={pr_all['point_p50']['zero_regret_rate_pct']}% "
        f"(Sav {pr_all['point_p50']['mean_realized_savings_pct']}%, P99 {pr_all['point_p50']['p99_worst_case_savings_pct']}%) | "
        f"CQR-Gated Zero-Regret={pr_all['cqr_gated_zero_regret']['zero_regret_rate_pct']}% "
        f"(Sav {pr_all['cqr_gated_zero_regret']['mean_realized_savings_pct']}%, P99 {pr_all['cqr_gated_zero_regret']['p99_worst_case_savings_pct']}%)"
    )
    print(
        f"  High-Uncertainty Top 20% Windows: P50 Severe-Regret(>2%)={pr_vol['point_p50']['severe_regret_gt2pct_rate_pct']}% -> "
        f"CQR-Gated={pr_vol['cqr_gated_zero_regret']['severe_regret_gt2pct_rate_pct']}%!"
    )
    return report


def plot_conformal_risk(report: dict, out_path: Path) -> None:
    """Create crisp 3-panel publication figure for Conformal Prediction & Zero-Regret Scheduling."""
    fig, axes = plt.subplots(1, 3, figsize=(16.5, 5.2), dpi=200)

    # Panel A: 72-Hour Calibrated Conformal Uncertainty Cone
    ax = axes[0]
    cone = report["sample_72h_conformal_cone"]
    hrs = [r["hour"] for r in cone]
    ax.fill_between(
        hrs,
        [r["cqr90_lo"] for r in cone],
        [r["cqr90_hi"] for r in cone],
        color="#0284c7",
        alpha=0.16,
        label="CQR 90% Güven Bandı",
    )
    ax.fill_between(
        hrs,
        [r["cqr80_lo"] for r in cone],
        [r["cqr80_hi"] for r in cone],
        color="#0284c7",
        alpha=0.26,
        label="CQR 80% Güven Bandı",
    )
    ax.plot(hrs, [r["p50"] for r in cone], color="#0284c7", lw=2.0, label="Ensemble P50 Tahmin")
    ax.plot(hrs, [r["actual"] for r in cone], color="#0f172a", lw=1.6, ls="--", label="Gerçekleşen EPİAŞ CI")
    ax.set_xlabel("Forecast Horizon (Hours Ahead)")
    ax.set_ylabel("Carbon Intensity (gCO2eq / kWh)")
    ax.set_title("A) 72h Calibrated Conformal Uncertainty Cone")
    ax.legend(fontsize=7.5, loc="upper right")
    ax.grid(alpha=0.25)

    # Panel B: Empirical Coverage Across Horizons (Raw vs Static Split CQR 90% vs Online ACI 90%)
    ax = axes[1]
    labels = ["1-24h", "25-48h", "49-72h", "All 1-72h", "ACI 24h\n(Online)"]
    x = np.arange(len(labels))
    w = 0.28
    cov = report["coverage_by_horizon"]
    r_vals = [cov[k]["raw_ensemble_pi_coverage_pct"] for k in labels[:4]]
    c90_vals = [cov[k]["cqr_90_coverage_pct"] for k in labels[:4]]
    aci_val = report["aci_online_24h"]["empirical_coverage_pct"]

    ax.bar(x[:4] - w / 2, r_vals, w, color="#94a3b8", label="Raw Uncalibrated PI")
    ax.bar(x[:4] + w / 2, c90_vals, w, color="#0284c7", label="Static Split CQR (90% Target)")
    b_aci = ax.bar([x[4]], [aci_val], w * 1.4, color="#059669", label="Online ACI 24h (Adaptive 90%)")
    ax.text(x[4], aci_val + 0.8, f"{aci_val:.1f}%", ha="center", va="bottom", fontsize=8.5, fontweight="bold", color="#059669")
    ax.axhline(90, color="#059669", ls="--", lw=1.2, label="90% Target Guarantee")
    ax.set_xticks(x)
    ax.set_xticklabels(labels, fontsize=8.5)
    ax.set_ylim(60, 100)
    ax.set_ylabel("Empirical Coverage (%)")
    ax.set_title("B) Drift Resilience: Static CQR vs Online ACI")
    ax.legend(fontsize=7.3, loc="lower right")
    ax.grid(axis="y", alpha=0.25)

    # Panel C: Risk-Averse Zero-Regret Reliability (All Test Windows, Pause & Resume)
    ax = axes[2]
    pr = report["risk_aware_scheduling_48h"]["pause_resume"]["all_test_windows"]
    strats = [
        ("Point P50", "point_p50"),
        ("CQR-Bal", "cqr_balanced"),
        ("CQR-U90", "cqr_u90_conservative"),
        ("CQR-Gated", "cqr_gated_zero_regret"),
    ]
    sx = np.arange(len(strats))
    zr = [pr[k]["zero_regret_rate_pct"] for _, k in strats]
    sav = [pr[k]["mean_realized_savings_pct"] for _, k in strats]

    bars = ax.bar(sx, zr, 0.52, color=["#64748b", "#0284c7", "#0f766e", "#059669"])
    for b, v, s in zip(bars, zr, sav):
        ax.text(
            b.get_x() + b.get_width() / 2,
            v + 0.6,
            f"{v:.1f}%\n(CO2 -{s:.1f}%)",
            ha="center",
            va="bottom",
            fontsize=7.5,
            fontweight="bold",
        )
    ax.set_xticks(sx)
    ax.set_xticklabels([n for n, _ in strats])
    ax.set_ylim(75, 104)
    ax.set_ylabel("Zero-Regret Win Rate (%)")
    ax.set_title("C) Realized Zero-Regret Reliability (48h Jobs)")
    ax.grid(axis="y", alpha=0.25)

    fig.suptitle(
        "Conformal Uncertainty Quantification & Zero-Regret Scheduling (2025 Historical Forecast)",
        fontsize=12.5,
        fontweight="bold",
        y=1.01,
    )
    plt.tight_layout()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


if __name__ == "__main__":
    evaluate_conformal_risk_scheduling()
