"""Monthly compaction of observed day Parquets in ``live-runs`` (ADR 0037).

Days of the current month stay as ``history/days/YYYY-MM-DD.parquet``. Once a month is over (in
Europe/Madrid), its day files are merged into ``history/months/YYYY-MM.parquet`` and removed. A
day re-simulated after its month was compacted (the hourly run keeps refreshing yesterday) is
merged into the existing month file, replacing the rows with the same timestamps.
"""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path
from typing import Any

import pandas as pd

from vega.artifacts import write_parquet
from vega.data.live_weather import local_day_bounds_utc

DAYS_DIR = "days"
MONTHS_DIR = "months"
FORECASTS_DIR = "forecasts"


class HistoryCorruptError(RuntimeError):
    """A file of the cumulative history exists but cannot be read.

    It is never treated as «no history»: whoever finds it stops before writing, because the file
    would be replaced by one that only knows today.
    """


def read_json_object(path: Path) -> dict[str, Any] | None:
    """JSON object of a history file, or ``None`` only when the file does not exist."""
    try:
        text = path.read_text(encoding="utf-8")
    except FileNotFoundError:
        return None
    try:
        data = json.loads(text)
    except ValueError as exc:
        raise HistoryCorruptError(f"{path.name} is not valid JSON: {exc}") from exc
    if not isinstance(data, dict):
        raise HistoryCorruptError(f"{path.name} is not a JSON object")
    return data


def read_history_day(history_dir: Path, day: date) -> pd.DataFrame | None:
    """Archived quarters of ``day``, whether its month is still open or already compacted."""
    loose = history_dir / DAYS_DIR / f"{day.isoformat()}.parquet"
    if loose.is_file():
        return pd.read_parquet(loose, engine="pyarrow")
    month = history_dir / MONTHS_DIR / f"{day:%Y-%m}.parquet"
    if not month.is_file():
        return None
    frame = pd.read_parquet(month, engine="pyarrow")
    start, end = local_day_bounds_utc(day)
    rows = frame[(frame.index >= start) & (frame.index < end)]
    return None if rows.empty else rows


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
        write_parquet(target, merged)
        check = pd.read_parquet(target, engine="pyarrow")
        if len(check) != len(merged) or list(check.columns) != list(merged.columns):
            raise RuntimeError(f"{month}: compacted file does not round-trip")
        for p in paths:
            p.unlink()
        written.append(target)
    return written
