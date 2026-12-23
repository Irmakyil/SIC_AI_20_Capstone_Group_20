"""Practical cluster scheduler exporters: Slurm sbatch & Kubernetes CronJob YAML.

Converts a carbon/cost-aware dispatch decision into ready-to-run HPC (Slurm)
and cloud-native (Kubernetes) job manifests with zero extra infrastructure.
"""

from __future__ import annotations

from datetime import datetime


def _parse_iso(ts: str) -> datetime:
    return datetime.fromisoformat(ts.replace("Z", "+00:00"))


def generate_slurm_script(
    job_name: str,
    start_timestamp: str,
    duration_hours: int,
    command: str = "python train.py --epochs 20",
    gpus: int = 8,
    expected_savings_pct: float = 0.0,
    expected_cost_savings_pct: float | None = None,
    partition: str = "gpu",
) -> dict[str, str]:
    """Generate a ready-to-paste Slurm sbatch command and job script."""
    dt = _parse_iso(start_timestamp)
    slurm_begin = dt.strftime("%Y-%m-%dT%H:%M:%S")
    safe_name = "".join(c if c.isalnum() or c in "-_" else "-" for c in job_name)[:40] or "ai-carbon-job"
    time_limit = f"{duration_hours:02d}:15:00"
    cost_note = (
        f" | Est. Cost Savings: {expected_cost_savings_pct:.1f}%"
        if expected_cost_savings_pct is not None
        else ""
    )

    script = (
        "#!/bin/bash\n"
        f"#SBATCH --job-name={safe_name}\n"
        f"#SBATCH --partition={partition}\n"
        f"#SBATCH --gres=gpu:{gpus}\n"
        f"#SBATCH --time={time_limit}\n"
        f"#SBATCH --begin={slurm_begin}\n"
        f"#SBATCH --output=logs/{safe_name}_%j.out\n"
        f"# Carbon-Aware Dispatch (Zone: TR) | Est. CO2 Savings: {expected_savings_pct:.1f}%{cost_note}\n\n"
        "set -euo pipefail\n"
        f"echo \"[Carbon-Aware Dispatch] Starting {safe_name} at $(date -Is) (planned: {slurm_begin})\"\n"
        f"{command}\n"
    )
    cli_command = (
        f"sbatch --job-name={safe_name} --partition={partition} "
        f"--gres=gpu:{gpus} --time={time_limit} --begin={slurm_begin} "
        f"--wrap=\"{command}\""
    )
    return {
        "format": "slurm",
        "begin_time": slurm_begin,
        "cli_command": cli_command,
        "script": script,
    }


def generate_k8s_cronjob_yaml(
    job_name: str,
    start_timestamp: str,
    duration_hours: int,
    image: str = "nvcr.io/nvidia/pytorch:24.08-py3",
    command: str = "python train.py --epochs 20",
    gpus: int = 8,
    expected_savings_pct: float = 0.0,
    expected_cost_savings_pct: float | None = None,
    namespace: str = "ai-workloads",
) -> dict[str, str]:
    """Generate a Kubernetes CronJob manifest pinned to the optimal dispatch hour."""
    dt = _parse_iso(start_timestamp)
    cron_expr = f"{dt.minute} {dt.hour} {dt.day} {dt.month} *"
    safe_name = (
        "".join(c.lower() if c.isalnum() or c == "-" else "-" for c in job_name)
        .strip("-")[:45]
        or "carbon-aware-ai-job"
    )
    active_deadline = int(duration_hours * 3600 + 900)
    cost_anno = (
        f'\n    carbon-aware.tr/estimated-cost-savings-pct: "{expected_cost_savings_pct:.2f}"'
        if expected_cost_savings_pct is not None
        else ""
    )

    manifest = (
        "apiVersion: batch/v1\n"
        "kind: CronJob\n"
        "metadata:\n"
        f"  name: {safe_name}\n"
        f"  namespace: {namespace}\n"
        "  annotations:\n"
        '    carbon-aware.tr/grid-zone: "TR"\n'
        f'    carbon-aware.tr/planned-start-tr: "{start_timestamp}"\n'
        f'    carbon-aware.tr/estimated-co2-savings-pct: "{expected_savings_pct:.2f}"{cost_anno}\n'
        "spec:\n"
        f'  schedule: "{cron_expr}"\n'
        '  timeZone: "Europe/Istanbul"\n'
        "  concurrencyPolicy: Forbid\n"
        "  jobTemplate:\n"
        "    spec:\n"
        f"      activeDeadlineSeconds: {active_deadline}\n"
        "      backoffLimit: 1\n"
        "      template:\n"
        "        spec:\n"
        "          restartPolicy: OnFailure\n"
        "          containers:\n"
        "            - name: trainer\n"
        f"              image: {image}\n"
        '              command: ["bash", "-lc", ' + f'"{command}"' + "]\n"
        "              resources:\n"
        "                limits:\n"
        f'                  nvidia.com/gpu: "{gpus}"\n'
    )
    return {
        "format": "kubernetes_cronjob",
        "schedule_cron": cron_expr,
        "timezone": "Europe/Istanbul",
        "yaml": manifest,
    }
