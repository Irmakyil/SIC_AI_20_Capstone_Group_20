"""4-Season Expanding-Window Walk-Forward CV, Slice Error Analysis & Hybrid Tree+DL Ensemble.

Closes three key methodological questions for production and capstone review:
1. Seasonal Generalization: Does the model generalize across ALL FOUR Turkish seasons
   (Winter, Spring hydro snowmelt, Summer solar/AC peaks, Autumn dry thermal), not just
   the single chronological test holdout?
2. Hard-Regime Slice Analysis: How accurately does the model perform during Turkish
   public holidays, religious Bayrams, high wind-ramp transitions, and summer peaks?
3. Hybrid Tree + Deep Learning Ensemble: Does combining tabular gradient boosting
   (LightGBM + XGBoost) with neural sequence models (CNN-LSTM + TFT) improve accuracy
   and reduce variance under realistic Historical Forecast weather?

Usage:
    python -m src.models.seasonal_cv_and_ensemble
"""

from __future__ import annotations

import json
from pathlib import Path

import joblib
import lightgbm as lgb
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from src.features.build_features import build_origin_features, make_supervised, time_ordered_split
from src.models.metrics import compute_point_metrics
from src.models.sequence_dataset import load_hourly_frame
from src.models.train_ml_baselines import get_feature_cols
from src.utils.config import ROOT, load_config

REPORTS_DIR = ROOT / "reports"
FIGURES_DIR = REPORTS_DIR / "figures"

SEASON_FOLDS = [
    ("Winter", "2024-12-01", "2025-02-28"),
    ("Spring", "2025-03-01", "2025-05-31"),
    ("Summer", "2025-06-01", "2025-08-31"),
    ("Autumn", "2025-09-01", "2025-11-30"),
]


def run_4season_walkforward(cfg: dict) -> dict:
    """Expanding-window chronological CV across all 4 seasons of 2024-2025."""
    ml_metrics = json.loads((REPORTS_DIR / "ml_baseline_metrics.json").read_text(encoding="utf-8"))
    out_by_horizon: dict = {}
    h24_oof_frames: list[pd.DataFrame] = []

    for h in [24, 72]:
        sup = pd.read_parquet(ROOT / cfg["data"]["processed_dir"] / f"features_h{h}.parquet")
        feat_cols = get_feature_cols(sup)
        best_p = dict(ml_metrics["horizons"][f"{h}h"]["models"]["lightgbm"]["best_params"])
        best_p.pop("best_iteration", None)
        best_p["n_estimators"] = 1200
        best_p["n_jobs"] = 4
        best_p["verbose"] = -1

        fold_results = {}
        for season_name, start_s, end_s in SEASON_FOLDS:
            t_start = pd.Timestamp(start_s, tz="Europe/Istanbul")
            t_end = pd.Timestamp(end_s, tz="Europe/Istanbul") + pd.Timedelta(hours=23)
            embargo_cut = t_start - pd.Timedelta(hours=h)

            train_full = sup[sup.index <= embargo_cut]
            test_df = sup[(sup.index >= t_start) & (sup.index <= t_end)]

            # Last 12% of expanding training window as internal early-stopping validation (with h-hour embargo)
            n_tr_val = len(train_full)
            val_size = max(int(n_tr_val * 0.12), 500)
            tr_df = train_full.iloc[: n_tr_val - val_size - h]
            va_df = train_full.iloc[n_tr_val - val_size :]

            model = lgb.LGBMRegressor(**best_p)
            model.fit(
                tr_df[feat_cols],
                tr_df["target"],
                eval_set=[(va_df[feat_cols], va_df["target"])],
                callbacks=[lgb.early_stopping(40, verbose=False)],
            )
            preds = model.predict(test_df[feat_cols])
            y_true = test_df["target"].to_numpy()

            naive_col = "ci_same_hour_last_day" if h == 24 else "ci_same_hour_last_week"
            naive_pred = test_df[naive_col].to_numpy()

            m_lgb = compute_point_metrics(y_true, preds)
            m_naive = compute_point_metrics(y_true, naive_pred)
            impr = (1.0 - m_lgb["rmse"] / m_naive["rmse"]) * 100.0

            fold_results[season_name] = {
                "date_range": f"{start_s}..{end_s}",
                "train_rows": int(len(tr_df)),
                "test_rows": int(len(test_df)),
                "naive_rmse": m_naive["rmse"],
                "naive_mape_pct": m_naive["mape_pct"],
                "lightgbm": m_lgb,
                "rmse_improvement_vs_naive_pct": round(impr, 2),
            }

            if h == 24:
                oof = pd.DataFrame(
                    {
                        "season": season_name,
                        "y_true": y_true,
                        "y_pred": preds,
                        "target_hour": (test_df.index + pd.Timedelta(hours=h)).hour.to_numpy(),
                        "is_weekend": test_df["target_is_weekend"].to_numpy(),
                        "is_holiday": test_df["target_is_holiday"].to_numpy(),
                        "is_bayram": test_df["target_is_bayram"].to_numpy(),
                        "wind_ramp_24h": test_df["target_wind100_mean"].diff(24).abs().fillna(0.0).to_numpy(),
                    },
                    index=test_df.index,
                )
                h24_oof_frames.append(oof)

        mean_rmse = float(np.mean([v["lightgbm"]["rmse"] for v in fold_results.values()]))
        mean_mape = float(np.mean([v["lightgbm"]["mape_pct"] for v in fold_results.values()]))
        mean_impr = float(np.mean([v["rmse_improvement_vs_naive_pct"] for v in fold_results.values()]))
        out_by_horizon[f"{h}h"] = {
            "folds": fold_results,
            "four_season_mean": {
                "rmse": round(mean_rmse, 2),
                "mape_pct": round(mean_mape, 2),
                "rmse_improvement_vs_naive_pct": round(mean_impr, 2),
            },
        }

    # Hard-regime slice error analysis on full 4-season 2024-2025 out-of-sample h=24h predictions
    oof_all = pd.concat(h24_oof_frames)
    ramp_thresh = float(oof_all["wind_ramp_24h"].quantile(0.90))

    slice_masks = {
        "All 4 Seasons (Overall)": np.ones(len(oof_all), dtype=bool),
        "Regular Workdays": (oof_all["is_weekend"] == 0) & (oof_all["is_holiday"] == 0),
        "Weekends": (oof_all["is_weekend"] == 1) & (oof_all["is_holiday"] == 0),
        "Turkish Public Holidays": oof_all["is_holiday"] == 1,
        "Religious Bayrams": oof_all["is_bayram"] == 1,
        "High Wind Ramps (Top 10%)": oof_all["wind_ramp_24h"] >= ramp_thresh,
        "Calm / Steady Wind": oof_all["wind_ramp_24h"] < ramp_thresh,
        "Summer Peak Afternoons (13-17h)": (oof_all["season"] == "Summer")
        & (oof_all["target_hour"].between(13, 17)),
        "Overnight Off-Peak (00-05h)": oof_all["target_hour"].between(0, 5),
    }

    slices = {}
    for name, mask in slice_masks.items():
        sub = oof_all[mask]
        m = compute_point_metrics(sub["y_true"].to_numpy(), sub["y_pred"].to_numpy())
        slices[name] = {
            "n_hours": int(len(sub)),
            "mean_actual_ci": round(float(sub["y_true"].mean()), 1),
            **m,
        }

    return {
        "walk_forward_4season_cv": out_by_horizon,
        "hard_regime_slice_analysis_h24": {
            "wind_ramp_90th_pct_threshold_ms": round(ramp_thresh, 2),
            "slices": slices,
        },
    }


def evaluate_hybrid_ensemble(cfg: dict) -> dict:
    """Evaluate fixed pre-specified Hybrid Tree+DL Ensemble on ERA5 and Historical Forecast.

    Weights are fixed a priori (zero test-set fitting / zero leakage):
        0.35 * LightGBM + 0.25 * XGBoost + 0.25 * CNN-LSTM + 0.15 * TFT
    """
    weights = {"lightgbm": 0.35, "xgboost": 0.25, "cnn_lstm": 0.25, "tft": 0.15}
    models_dir = ROOT / "models"
    proc_dir = ROOT / cfg["data"]["processed_dir"]

    results = {"weights": weights, "era5": {}, "historical_forecast": {}}

    # 1. ERA5 test set
    dl_era5 = np.load(proc_dir / "trajectories_dl_test.npz", allow_pickle=True)
    dl_origins = pd.DatetimeIndex(pd.to_datetime(dl_era5["origin_times"]))
    if dl_origins.tz is None:
        dl_origins = dl_origins.tz_localize("Europe/Istanbul")

    for h in [24, 48, 72]:
        ml_df = pd.read_parquet(proc_dir / f"predictions_ml_h{h}.parquet")
        common = ml_df.index.intersection(dl_origins)
        ml_sub = ml_df.loc[common]
        dl_idx = dl_origins.get_indexer(common)

        y_true = ml_sub["y_true"].to_numpy()
        p_lgb = ml_sub["lightgbm"].to_numpy()
        p_xgb = ml_sub["xgboost"].to_numpy()
        p_cnn = dl_era5["cnn_lstm"][dl_idx, h - 1, 1]
        p_tft = dl_era5["tft"][dl_idx, h - 1, 1]

        p_ens = (
            weights["lightgbm"] * p_lgb
            + weights["xgboost"] * p_xgb
            + weights["cnn_lstm"] * p_cnn
            + weights["tft"] * p_tft
        )

        m_lgb = compute_point_metrics(y_true, p_lgb)
        m_xgb = compute_point_metrics(y_true, p_xgb)
        m_cnn = compute_point_metrics(y_true, p_cnn)
        m_tft = compute_point_metrics(y_true, p_tft)
        m_ens = compute_point_metrics(y_true, p_ens)
        best_single_rmse = min(m_lgb["rmse"], m_xgb["rmse"], m_cnn["rmse"], m_tft["rmse"])

        results["era5"][f"{h}h"] = {
            "n_aligned": int(len(common)),
            "lightgbm": m_lgb,
            "xgboost": m_xgb,
            "cnn_lstm": m_cnn,
            "tft": m_tft,
            "hybrid_ensemble": m_ens,
            "rmse_gain_vs_best_single_pct": round((1.0 - m_ens["rmse"] / best_single_rmse) * 100.0, 2),
        }

    # 2. Historical Forecast test set (realistic weather forecasts)
    df_hf = load_hourly_frame(cfg, weather_source="historical_forecast")
    origin_hf = build_origin_features(df_hf, cfg)
    dl_hf = np.load(proc_dir / "trajectories_dl_test_hist_forecast.npz", allow_pickle=True)
    dl_hf_origins = pd.DatetimeIndex(pd.to_datetime(dl_hf["origin_times"]))
    if dl_hf_origins.tz is None:
        dl_hf_origins = dl_hf_origins.tz_localize("Europe/Istanbul")

    for h in [24, 48, 72]:
        sup_hf = make_supervised(df_hf, origin_hf, h, cfg)
        test_hf = time_ordered_split(sup_hf, cfg, embargo_hours=h)["test"]
        feat_cols = get_feature_cols(sup_hf)

        common = test_hf.index.intersection(dl_hf_origins)
        sub_hf = test_hf.loc[common]
        dl_idx = dl_hf_origins.get_indexer(common)

        lgb_m = joblib.load(models_dir / f"lightgbm_h{h}.joblib")
        xgb_m = joblib.load(models_dir / f"xgboost_h{h}.joblib")

        y_true = sub_hf["target"].to_numpy()
        p_lgb = lgb_m.predict(sub_hf[feat_cols])
        p_xgb = xgb_m.predict(sub_hf[feat_cols])
        p_cnn = dl_hf["cnn_lstm"][dl_idx, h - 1, 1]
        p_tft = dl_hf["tft"][dl_idx, h - 1, 1]

        p_ens = (
            weights["lightgbm"] * p_lgb
            + weights["xgboost"] * p_xgb
            + weights["cnn_lstm"] * p_cnn
            + weights["tft"] * p_tft
        )

        m_lgb = compute_point_metrics(y_true, p_lgb)
        m_xgb = compute_point_metrics(y_true, p_xgb)
        m_cnn = compute_point_metrics(y_true, p_cnn)
        m_tft = compute_point_metrics(y_true, p_tft)
        m_ens = compute_point_metrics(y_true, p_ens)
        best_single_rmse = min(m_lgb["rmse"], m_xgb["rmse"], m_cnn["rmse"], m_tft["rmse"])

        results["historical_forecast"][f"{h}h"] = {
            "n_aligned": int(len(common)),
            "lightgbm": m_lgb,
            "xgboost": m_xgb,
            "cnn_lstm": m_cnn,
            "tft": m_tft,
            "hybrid_ensemble": m_ens,
            "rmse_gain_vs_best_single_pct": round((1.0 - m_ens["rmse"] / best_single_rmse) * 100.0, 2),
        }

    return results


def plot_seasonal_and_ensemble(cv_res: dict, ens_res: dict, out_path: Path) -> None:
    fig, axes = plt.subplots(1, 3, figsize=(16.5, 5.2), dpi=150)

    # Panel 1: 4-Season Walk-Forward RMSE (24h)
    seasons = ["Winter", "Spring", "Summer", "Autumn"]
    f24 = cv_res["walk_forward_4season_cv"]["24h"]["folds"]
    naive_r = [f24[s]["naive_rmse"] for s in seasons]
    lgb_r = [f24[s]["lightgbm"]["rmse"] for s in seasons]
    x = np.arange(len(seasons))
    w = 0.36
    axes[0].bar(x - w / 2, naive_r, w, color="#94a3b8", label="Seasonal Naive (24h)")
    axes[0].bar(x + w / 2, lgb_r, w, color="#0d9488", label="LightGBM (Walk-Forward)")
    for i, s in enumerate(seasons):
        impr = f24[s]["rmse_improvement_vs_naive_pct"]
        axes[0].text(i + w / 2, lgb_r[i] + 0.8, f"-{impr:.0f}%", ha="center", fontsize=8.5, fontweight="bold", color="#0f766e")
    axes[0].set_title("4-Season Walk-Forward CV (24h RMSE)", fontsize=10.5, fontweight="bold")
    axes[0].set_xticks(x)
    axes[0].set_xticklabels(seasons)
    axes[0].set_ylabel("RMSE (gCO2eq/kWh)")
    axes[0].grid(axis="y", alpha=0.25)
    axes[0].legend(fontsize=8)

    # Panel 2: Hard-Regime Slice MAPE (Full 4-season OOF)
    slice_dict = cv_res["hard_regime_slice_analysis_h24"]["slices"]
    slice_order = [
        "Regular Workdays",
        "Weekends",
        "Overnight Off-Peak (00-05h)",
        "Summer Peak Afternoons (13-17h)",
        "Calm / Steady Wind",
        "High Wind Ramps (Top 10%)",
        "Turkish Public Holidays",
        "Religious Bayrams",
    ]
    labels = [s.replace(" (", "\n(") for s in slice_order]
    mapes = [slice_dict[s]["mape_pct"] for s in slice_order]
    colors = ["#0d9488" if m < 5.5 else "#f59e0b" if m < 8.0 else "#dc2626" for m in mapes]
    y_pos = np.arange(len(slice_order))
    axes[1].barh(y_pos, mapes, color=colors, height=0.65)
    axes[1].axvline(10.0, color="#dc2626", ls="--", lw=1.2, label="10% M3 Target")
    for i, m in enumerate(mapes):
        axes[1].text(m + 0.15, i, f"{m:.2f}%", va="center", fontsize=8.5)
    axes[1].set_yticks(y_pos)
    axes[1].set_yticklabels(labels, fontsize=8)
    axes[1].invert_yaxis()
    axes[1].set_xlabel("MAPE (%)")
    axes[1].set_title("Hard-Regime Slice Error (2025 Full Year)", fontsize=10.5, fontweight="bold")
    axes[1].set_xlim(0, max(mapes) + 2.5)
    axes[1].grid(axis="x", alpha=0.25)
    axes[1].legend(fontsize=8, loc="lower right")

    # Panel 3: Hybrid Ensemble vs Individual Models (Historical Forecast RMSE)
    horizons = ["24h", "48h", "72h"]
    xh = np.arange(len(horizons))
    hf = ens_res["historical_forecast"]
    for name, key, col, mk, lw in [
        ("LightGBM", "lightgbm", "#2563eb", "o", 1.8),
        ("XGBoost", "xgboost", "#7c3aed", "s", 1.8),
        ("CNN-LSTM", "cnn_lstm", "#f59e0b", "^", 1.8),
        ("TFT", "tft", "#ec4899", "d", 1.8),
        ("Hybrid Ensemble (Tree+DL)", "hybrid_ensemble", "#059669", "*", 2.8),
    ]:
        vals = [hf[h][key]["rmse"] for h in horizons]
        axes[2].plot(xh, vals, marker=mk, ms=8 if key == "hybrid_ensemble" else 5.5, color=col, lw=lw, label=name)
    axes[2].set_title("Hybrid Ensemble vs. Singles (Realistic Forecast)", fontsize=10.5, fontweight="bold")
    axes[2].set_xticks(xh)
    axes[2].set_xticklabels(horizons)
    axes[2].set_ylabel("RMSE (gCO2eq/kWh)")
    axes[2].grid(alpha=0.25)
    axes[2].legend(fontsize=8)

    fig.tight_layout()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def main() -> None:
    cfg = load_config()
    cv_res = run_4season_walkforward(cfg)
    ens_res = evaluate_hybrid_ensemble(cfg)

    payload = {**cv_res, "hybrid_ensemble": ens_res}
    out_json = REPORTS_DIR / "seasonal_ensemble_analysis.json"
    out_json.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    fig_path = FIGURES_DIR / "adv_02_seasonal_cv_and_slices.png"
    plot_seasonal_and_ensemble(cv_res, ens_res, fig_path)

    print(f"Saved -> {out_json.relative_to(ROOT)} & {fig_path.relative_to(ROOT)}")
    print("\n--- 4-Season Walk-Forward CV ---")
    for h in ["24h", "72h"]:
        print(f"  Horizon {h}: mean RMSE={cv_res['walk_forward_4season_cv'][h]['four_season_mean']['rmse']}, "
              f"mean MAPE={cv_res['walk_forward_4season_cv'][h]['four_season_mean']['mape_pct']}%, "
              f"avg vs Naive=+{cv_res['walk_forward_4season_cv'][h]['four_season_mean']['rmse_improvement_vs_naive_pct']}%")
        for s, v in cv_res["walk_forward_4season_cv"][h]["folds"].items():
            print(f"    {s:6s}: RMSE={v['lightgbm']['rmse']:5.2f} (Naive {v['naive_rmse']:5.2f}, +{v['rmse_improvement_vs_naive_pct']:.1f}%), MAPE={v['lightgbm']['mape_pct']:.2f}%")

    print("\n--- Hard-Regime Slices (h=24h Full Year) ---")
    for s, v in cv_res["hard_regime_slice_analysis_h24"]["slices"].items():
        print(f"  {s:32s} (n={v['n_hours']:4d}): RMSE={v['rmse']:5.2f}, MAPE={v['mape_pct']:5.2f}%")

    print("\n--- Hybrid Tree+DL Ensemble (Historical Forecast) ---")
    for h in ["24h", "48h", "72h"]:
        r = ens_res["historical_forecast"][h]
        print(f"  {h}: Ens RMSE={r['hybrid_ensemble']['rmse']:.2f} (MAPE {r['hybrid_ensemble']['mape_pct']:.2f}%) "
              f"vs LGBM {r['lightgbm']['rmse']:.2f} / XGB {r['xgboost']['rmse']:.2f} / "
              f"CNN-LSTM {r['cnn_lstm']['rmse']:.2f} / TFT {r['tft']['rmse']:.2f} "
              f"(gain vs best single: {r['rmse_gain_vs_best_single_pct']:+.2f}%)")


if __name__ == "__main__":
    main()
