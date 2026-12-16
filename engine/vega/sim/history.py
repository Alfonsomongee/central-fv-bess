"""Monthly compaction of observed day Parquets in ``live-runs`` (ADR 0037).

Days of the current month stay as ``history/days/YYYY-MM-DD.parquet``. Once a month is over (in
Europe/Madrid), its day files are merged into ``history/months/YYYY-MM.parquet`` and removed. A
day re-simulated after its month was compacted (the hourly run keeps refreshing yesterday) is
merged into the existing month file, replacing the rows with the same timestamps.
"""

from __future__ import annotations

from datetime import date
from pathlib import Path

import pandas as pd

DAYS_DIR = "days"
MONTHS_DIR = "months"


def _month_of(path: Path) -> str:
    return path.stem[:7]


def compact_months(history_dir: Path, today_local: date) -> list[Path]:
    """Compact every complete month before ``today_local``'s month; return the files written."""
    days_dir = history_dir / DAYS_DIR
    if not days_dir.is_dir():
        return []
    current = today_local.strftime("%Y-%m")
    by_month: dict[str, list[Path]] = {}
    for path in sorted(days_dir.glob("????-??-??.parquet")):
        month = _month_of(path)
        if month < current:
            by_month.setdefault(month, []).append(path)

    written: list[Path] = []
    months_dir = history_dir / MONTHS_DIR
    for month, paths in sorted(by_month.items()):
        frames = [pd.read_parquet(p, engine="pyarrow") for p in paths]
        target = months_dir / f"{month}.parquet"
        if target.is_file():
            frames.insert(0, pd.read_parquet(target, engine="pyarrow"))
        merged = pd.concat(frames)
        merged = merged[~merged.index.duplicated(keep="last")].sort_index()
        months_dir.mkdir(parents=True, exist_ok=True)
        tmp = target.with_suffix(".parquet.tmp")
        merged.to_parquet(tmp, engine="pyarrow", compression="zstd")
        check = pd.read_parquet(tmp, engine="pyarrow")
        if len(check) != len(merged) or list(check.columns) != list(merged.columns):
            tmp.unlink()
            raise RuntimeError(f"{month}: compacted file does not round-trip")
        tmp.replace(target)
        for p in paths:
            p.unlink()
        written.append(target)
    return written
