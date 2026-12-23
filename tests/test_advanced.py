"""Unit and integration tests for advanced capstone extensions.

Covers:
1. Carbon + Cost (EPİAŞ PTF) multi-objective scheduler & Pareto bounds
2. Slurm sbatch & Kubernetes CronJob manifest exporters
3. FastAPI /schedule/optimize (carbon_weight < 1), /schedule/export, /metrics/advanced
4. Integrity of generated MEF, 4-Season CV + Ensemble, Pareto, and Turkiye ROI reports
"""

from __future__ import annotations

import json

import numpy as np
from fastapi.testclient import TestClient

from src.api.main import app
from src.scheduler.exporters import generate_k8s_cronjob_yaml, generate_slurm_script
from src.scheduler.multi_objective import schedule_carbon_cost
from src.scheduler.policies import JobSpec
from src.utils.config import ROOT

client = TestClient(app)


def test_multi_objective_carbon_cost_extremes_and_deadline():
    # Synthetic 24h window where hours 6..11 are dirtiest/most expensive,
    # hours 12..17 are cleanest, and hours 0..5 are cheapest.
    ci = np.array([480.0] * 6 + [550.0] * 6 + [280.0] * 6 + [450.0] * 6)
    ptf = np.array([1500.0] * 6 + [3200.0] * 6 + [2600.0] * 6 + [2900.0] * 6)
    job = JobSpec(duration_hours=4, deadline_hours=24, power_kw=10.0)

    r_cost = schedule_carbon_cost(ci, ptf, job, carbon_weight=0.0, policy="flexible_start")
    r_carb = schedule_carbon_cost(ci, ptf, job, carbon_weight=1.0, policy="flexible_start")
    r_bal = schedule_carbon_cost(ci, ptf, job, carbon_weight=0.7, policy="pause_resume")

    assert r_cost.deadline_met and r_carb.deadline_met and r_bal.deadline_met
    assert r_cost.actual_cost_try < r_carb.actual_cost_try
    assert r_carb.actual_gco2 < r_cost.actual_gco2
    assert r_carb.active_hours[0] >= 12
    assert r_cost.active_hours[-1] < 6


def test_slurm_and_kubernetes_exporters():
    ts = "2025-11-15T13:00:00+03:00"
    slurm = generate_slurm_script(
        job_name="llama3-ft",
        start_timestamp=ts,
        duration_hours=6,
        command="torchrun train.py",
        gpus=8,
        expected_savings_pct=7.89,
        expected_cost_savings_pct=12.38,
    )
    assert "#SBATCH --begin=2025-11-15T13:00:00" in slurm["script"]
    assert "#SBATCH --gres=gpu:8" in slurm["script"]
    assert "--begin=2025-11-15T13:00:00" in slurm["cli_command"]

    k8s = generate_k8s_cronjob_yaml(
        job_name="Llama3_FT",
        start_timestamp=ts,
        duration_hours=6,
        gpus=4,
        expected_savings_pct=7.89,
        expected_cost_savings_pct=12.38,
    )
    assert k8s["schedule_cron"] == "0 13 15 11 *"
    assert 'timeZone: "Europe/Istanbul"' in k8s["yaml"]
    assert 'nvidia.com/gpu: "4"' in k8s["yaml"]


def test_api_carbon_cost_optimize_and_export():
    payload = {
        "duration_hours": 6,
        "deadline_hours": 48,
        "power_kw": 7.8,
        "policy": "pause_resume",
        "risk_mode": "p50",
        "carbon_weight": 0.7,
        "model": "cnn_lstm",
        "mode": "replay",
        "origin_index": 400,
    }
    resp = client.post("/schedule/optimize", json=payload)
    assert resp.status_code == 200
    body = resp.json()
    assert body["carbon_weight"] == 0.7
    assert body["schedule"]["deadline_met"] is True
    assert "cost_estimated" in body
    assert body["cost_estimated"]["immediate_try"] > 0

    exp_payload = {
        **payload,
        "job_name": "ankara-llm-run",
        "command": "python train.py --bf16",
        "gpus": 8,
    }
    exp = client.post("/schedule/export", json=exp_payload)
    assert exp.status_code == 200
    ebody = exp.json()
    assert "#SBATCH --begin=" in ebody["slurm"]["script"]
    assert "kind: CronJob" in ebody["kubernetes"]["yaml"]


def test_api_advanced_metrics_and_artifacts():
    resp = client.get("/metrics/advanced")
    assert resp.status_code == 200
    body = resp.json()
    assert set(body.keys()) == {
        "marginal_emissions",
        "seasonal_cv_and_ensemble",
        "carbon_cost_pareto",
        "turkiye_impact_roi",
    }
    # Sanity checks on key findings
    assert 150.0 < body["marginal_emissions"]["overall"]["mef_net_load_gco2_kwh"] < 550.0
    assert body["seasonal_cv_and_ensemble"]["walk_forward_4season_cv"]["24h"]["four_season_mean"]["mape_pct"] < 10.0

    # Verify all 4 advanced figures exist
    fig_dir = ROOT / "reports" / "figures"
    for fname in [
        "adv_01_marginal_vs_average_ci.png",
        "adv_02_seasonal_cv_and_slices.png",
        "adv_03_carbon_cost_pareto.png",
        "adv_04_turkiye_dc_impact_roi.png",
    ]:
        assert (fig_dir / fname).exists(), f"Missing figure {fname}"
