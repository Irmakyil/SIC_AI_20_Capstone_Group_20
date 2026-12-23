"""Download hourly Day-Ahead Market Clearing Price (PTF / MCP) from EPİAŞ.

Fetches monthly cached chunks (TL/MWh, USD/MWh, EUR/MWh) for 2023-01-01..2025-12-31,
aligns them to UTC+3 (Europe/Istanbul) on the exact 26,304-hour grid of
hourly_dataset.parquet, and saves data/processed/hourly_ptf.parquet.

Usage:
    python -m src.data.fetch_ptf
"""

from __future__ import annotations

import argparse
import time
from pathlib import Path

import pandas as pd
import yaml
from eptr2 import EPTR2

from src.data.fetch_epias import month_ranges

ROOT = Path(__file__).resolve().parents[2]
CONFIG_PATH = ROOT / "config" / "config.yaml"


def fetch_ptf_chunk(client: EPTR2, start: str, end: str, retries: int = 3) -> pd.DataFrame:
    for attempt in range(1, retries + 1):
        try:
            return client.call("mcp", start_date=start, end_date=end)
        except Exception as exc:
            if attempt == retries:
                raise
            wait = 4 * attempt
            print(f"  ! PTF {start}..{end} failed ({exc}); retrying in {wait}s")
            time.sleep(wait)
    raise RuntimeError("unreachable")


def main() -> None:
    config = yaml.safe_load(CONFIG_PATH.read_text(encoding="utf-8"))
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--start", default=config["data"]["date_range"]["start_date"])
    parser.add_argument("--end", default=config["data"]["date_range"]["end_date"])
    args = parser.parse_args()

    raw_dir = ROOT / config["data"]["epias_dir"] / "ptf_monthly"
    raw_dir.mkdir(parents=True, exist_ok=True)

    client = EPTR2(use_dotenv=True, recycle_tgt=True)

    for start, end in month_ranges(args.start, args.end):
        chunk_path = raw_dir / f"ptf_{start[:7]}.parquet"
        if chunk_path.exists():
            print(f"= {start[:7]} cached")
            continue
        df = fetch_ptf_chunk(client, start, end)
        df.to_parquet(chunk_path, index=False)
        print(f"+ {start[:7]}: {len(df)} rows")
        time.sleep(0.4)

    frames = [pd.read_parquet(p) for p in sorted(raw_dir.glob("ptf_*.parquet"))]
    data = pd.concat(frames, ignore_index=True)
    data["timestamp"] = pd.to_datetime(data["date"], utc=True).dt.tz_convert("Europe/Istanbul")
    data = (
        data.rename(
            columns={
                "price": "ptf_try_mwh",
                "priceUsd": "ptf_usd_mwh",
                "priceEur": "ptf_eur_mwh",
            }
        )[["timestamp", "ptf_try_mwh", "ptf_usd_mwh", "ptf_eur_mwh"]]
        .drop_duplicates(subset="timestamp")
        .sort_values("timestamp")
        .set_index("timestamp")
    )

    # Align to exact 26,304-hour grid
    expected_idx = pd.date_range(
        f"{args.start} 00:00:00",
        f"{args.end} 23:00:00",
        freq="h",
        tz="Europe/Istanbul",
    )
    missing_before = int(expected_idx.difference(data.index).size)
    data = data.reindex(expected_idx)
    if missing_before > 0:
        data = data.interpolate(method="time").ffill().bfill()
    data.index.name = "timestamp"

    processed_path = ROOT / config["data"]["processed_dir"] / "hourly_ptf.parquet"
    processed_path.parent.mkdir(parents=True, exist_ok=True)
    data.to_parquet(processed_path)

    print(f"\nSaved {len(data)} rows -> {processed_path.relative_to(ROOT)} (missing filled: {missing_before})")
    print(f"2023-2025 mean PTF: {data['ptf_try_mwh'].mean():.1f} TL/MWh | "
          f"${data['ptf_usd_mwh'].mean():.2f}/MWh | €{data['ptf_eur_mwh'].mean():.2f}/MWh")
    for yr in [2023, 2024, 2025]:
        sub = data[data.index.year == yr]
        print(f"  {yr}: mean {sub['ptf_try_mwh'].mean():.1f} TL/MWh "
              f"(min {sub['ptf_try_mwh'].min():.1f}, max {sub['ptf_try_mwh'].max():.1f}) | "
              f"${sub['ptf_usd_mwh'].mean():.2f}/MWh")


if __name__ == "__main__":
    main()
