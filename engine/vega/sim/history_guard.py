"""What a new version of the published history would lose with respect to the last one (A6)."""

from __future__ import annotations

from datetime import date
from pathlib import Path

from vega.sim.history import DAYS_DIR, FORECASTS_DIR, MONTHS_DIR, read_history_day
from vega.sim.ledger import BASE_COLUMNS, load_daily_ledger_rows


def _names(folder: Path, pattern: str) -> set[str]:
    return {p.name for p in folder.glob(pattern)}


def lost_history(previous: Path, current: Path) -> list[str]:
    """Everything ``previous`` holds and ``current`` does not, one line each; empty means safe.

    The monthly compaction (ADR 0037) moves the quarters of a closed month to one file: a day is
    lost only if its quarters are in neither place.
    """
    losses: list[str] = []
    rows = {str(r["date_local"]): r for r in load_daily_ledger_rows(current)}
    for old in load_daily_ledger_rows(previous):
        day = str(old["date_local"])
        new = rows.get(day)
        if new is None:
            losses.append(f"ledger: {day} is missing")
            continue
        if old.get("day_kind") == "observed" and new.get("day_kind") != "observed":
            losses.append(f"ledger: {day} day_kind goes from observed to {new.get('day_kind')}")
        losses += [
            f"ledger: {day} {column} becomes empty"
            for column in BASE_COLUMNS
            if old.get(column) is not None and new.get(column) is None
        ]

    archived = [date.fromisoformat(p.stem) for p in (previous / DAYS_DIR).glob("*.parquet")]
    months = _names(previous / MONTHS_DIR, "*.parquet")
    ledger_days = [date.fromisoformat(str(r["date_local"])) for r in rows.values()]
    archived += [
        day
        for day in ledger_days
        if f"{day:%Y-%m}.parquet" in months and read_history_day(previous, day) is not None
    ]
    losses += [
        f"quarters of {day.isoformat()} are missing"
        for day in sorted(set(archived))
        if read_history_day(current, day) is None
    ]
    for folder, pattern in ((MONTHS_DIR, "*.parquet"), (FORECASTS_DIR, "*.json")):
        gone = _names(previous / folder, pattern) - _names(current / folder, pattern)
        losses += [f"{folder}/{name} is missing" for name in sorted(gone)]
    return losses
