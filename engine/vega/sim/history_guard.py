"""What a new version of the published history would lose with respect to the last one (A6)."""

from __future__ import annotations

from pathlib import Path

from vega.sim.history import (
    CONTEXT_DIR,
    FORECASTS_DIR,
    MONTHS_DIR,
    iter_history_days,
    iter_history_manifests,
)
from vega.sim.ledger import BASE_COLUMNS, load_daily_ledger_rows


def _names(folder: Path, pattern: str) -> set[str]:
    return {p.name for p in folder.glob(pattern)}


def lost_history(previous: Path, current: Path) -> list[str]:
    """Everything ``previous`` holds and ``current`` does not, one line each; empty means safe.

    The monthly compaction (ADR 0037) moves the days of a closed month to one file: a day is lost
    only if its quarters, or its manifest, are in neither place.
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

    quarters = {day for day, _, _ in iter_history_days(current, columns=[])}
    losses += [
        f"quarters of {day.isoformat()} are missing"
        for day, _, _ in iter_history_days(previous, columns=[])
        if day not in quarters
    ]
    manifests = {day for day, _, _ in iter_history_manifests(current)}
    losses += [
        f"manifest of {day.isoformat()} is missing"
        for day, _, _ in iter_history_manifests(previous)
        if day not in manifests
    ]
    for folder, pattern in (
        (MONTHS_DIR, "*.parquet"),
        (FORECASTS_DIR, "*.json"),
        (CONTEXT_DIR, "*.json"),
    ):
        gone = _names(previous / folder, pattern) - _names(current / folder, pattern)
        losses += [f"{folder}/{name} is missing" for name in sorted(gone)]
    return losses
