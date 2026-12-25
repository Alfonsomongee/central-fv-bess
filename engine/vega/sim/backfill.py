"""Days that are missing from the archive, and how they are filled (ADR 0044).

A closed day is complete with three things of the same run: its ``observed`` row in the ledger, its
quarters and its manifest. A day that lacks any of them is simulated again with the weather and the
prices of that day, through the same pipeline as every other day.

What cannot be known afterwards is not made up. Without a forecast archived the day before there
is no predictive controller, and the manifest says why. A value that the ledger already had is
never emptied (``vega.sim.ledger.merge_rows``).
"""

from __future__ import annotations

from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from pathlib import Path

import pandas as pd

from vega.data.http import get_json
from vega.data.live_weather import Fetcher
from vega.defaults import DEFAULT_ADR_DIR, DEFAULT_REGISTRY_DIR, DEFAULT_TOPOLOGY_PATH
from vega.registry.check import load_registry
from vega.sim.day_context import TextFetcher, add_context, fetch_omie_text
from vega.sim.forecast_skill import write_forecast_skill
from vega.sim.forecasts import forecast_for_run, pv_model_hash
from vega.sim.history import (
    compact_months,
    iter_history_days,
    iter_history_manifests,
    write_history_day,
    write_history_index,
)
from vega.sim.ledger import (
    build_ledger_row,
    load_daily_ledger_rows,
    refuse_coarser,
    satellite_resolution_for,
    update_daily_ledger,
)
from vega.sim.public_reason import public_reason
from vega.sim.real_day import madrid_today, run_real_day, stamp_utc

#: Share of each publication: a simulated day takes tens of seconds, and the job has a time limit.
MAX_FILLED_PER_RUN = 2
MAX_ATTEMPTS_PER_RUN = 4


@dataclass(frozen=True)
class Gap:
    """A closed day that lacks something: ``row``, ``quarters`` or ``manifest``."""

    day: date
    missing: tuple[str, ...]
    #: Registry of its closed row, if it has one: filling the day replaces figures of that registry.
    closed_registry_hash: str | None


def find_gaps(history_dir: Path, *, start: date, end: date) -> list[Gap]:
    """Incomplete days from ``start`` to ``end``, both included, oldest first."""
    closed = {
        str(r["date_local"]): str(r["registry_hash"])
        for r in load_daily_ledger_rows(history_dir)
        if r.get("day_kind") == "observed"
    }
    have = {
        "row": {date.fromisoformat(day) for day in closed},
        "quarters": {day for day, _, _ in iter_history_days(history_dir, columns=[])},
        "manifest": {day for day, _, _ in iter_history_manifests(history_dir)},
    }
    gaps: list[Gap] = []
    for offset in range((end - start).days + 1):
        day = start + timedelta(days=offset)
        missing = tuple(name for name, days in have.items() if day not in days)
        if missing:
            gaps.append(Gap(day, missing, closed.get(day.isoformat())))
    return gaps


def backfill_days(
    *,
    days: Sequence[date],
    history_dir: Path,
    cache_dir: Path,
    now_utc: datetime,
    fetch: Fetcher = get_json,
    prices_for: Callable[[date], pd.DataFrame] | None = None,
    fetch_text: TextFetcher = fetch_omie_text,
    registry_dir: Path = DEFAULT_REGISTRY_DIR,
    adr_dir: Path = DEFAULT_ADR_DIR,
    topology_path: Path = DEFAULT_TOPOLOGY_PATH,
) -> dict[date, str | None]:
    """Simulate and archive each day; returns why it failed, or ``None`` if it is complete.

    Each day stands alone. Its files are written before its row, so an interrupted run leaves a
    gap that the next one sees.
    """
    reg = load_registry(registry_dir, adr_dir)
    stamp = stamp_utc(now_utc)
    outcome: dict[date, str | None] = {}
    for day in days:
        try:
            forecast, missing = forecast_for_run(
                day.isoformat(),
                history_dir,
                registry_hash=reg.registry_hash,
                pv_model_hash=pv_model_hash(reg),
            )
            out = run_real_day(
                "observed",
                day=day,
                today=madrid_today(now_utc),
                cache_dir=cache_dir,
                now_utc=now_utc,
                fetch=fetch,
                prices=None if prices_for is None else prices_for(day),
                forecast=forecast,
                missing_forecast=missing or "no_snapshot",
                satellite_resolution=satellite_resolution_for(history_dir, day),
                registry_dir=registry_dir,
                adr_dir=adr_dir,
                topology_path=topology_path,
            )
            refuse_coarser(history_dir, day, out.manifest)
            row = build_ledger_row(out, day_kind="observed", updated_utc=stamp)
            write_history_day(history_dir, day, quarters=out.timeseries, manifest=out.manifest)
        except Exception as exc:
            # Provider, data, solver or an invariant of the run: it belongs to this day.
            outcome[day] = public_reason(exc)
            continue
        update_daily_ledger(history_dir, [row], reg=reg, updated_utc=stamp)
        add_context(
            "observed",
            day,
            day_ahead=out.timeseries["price_es_eur_per_mwh"],
            reg=reg,
            retrieved_utc=stamp,
            fetch=fetch,
            fetch_text=fetch_text,
            history_dir=history_dir,
        )
        outcome[day] = None
    return outcome


def fill_recent_gaps(
    history_dir: Path,
    *,
    cache_dir: Path,
    now_utc: datetime,
    fetch: Fetcher = get_json,
    prices_for: Callable[[date], pd.DataFrame] | None = None,
    fetch_text: TextFetcher = fetch_omie_text,
    registry_dir: Path = DEFAULT_REGISTRY_DIR,
    adr_dir: Path = DEFAULT_ADR_DIR,
    topology_path: Path = DEFAULT_TOPOLOGY_PATH,
) -> tuple[list[date], list[str]]:
    """Fill a few gaps between the first day of the ledger and yesterday, newest first.

    Returns the days filled and the warnings: nothing that happens here stops the publication.
    Yesterday is left to the ``observed`` run. A closed day of another registry is left too: its
    figures would change, and that is only done when someone asks (``vega run backfill``).
    """
    filled: list[date] = []
    warnings: list[str] = []
    try:
        ledger = load_daily_ledger_rows(history_dir)
        if not ledger:
            return filled, warnings
        registry_hash = load_registry(registry_dir, adr_dir).registry_hash
        gaps = [
            gap.day
            for gap in find_gaps(
                history_dir,
                start=date.fromisoformat(str(ledger[0]["date_local"])),
                end=madrid_today(now_utc) - timedelta(days=2),
            )
            if gap.closed_registry_hash in (None, registry_hash)
        ]
    except (OSError, RuntimeError, ValueError) as exc:
        return filled, [f"gaps of the history not checked: {public_reason(exc)}"]
    for day in reversed(gaps[-MAX_ATTEMPTS_PER_RUN:]):
        if len(filled) == MAX_FILLED_PER_RUN:
            break
        error = backfill_days(
            days=[day],
            history_dir=history_dir,
            cache_dir=cache_dir,
            now_utc=now_utc,
            fetch=fetch,
            prices_for=prices_for,
            fetch_text=fetch_text,
            registry_dir=registry_dir,
            adr_dir=adr_dir,
            topology_path=topology_path,
        )[day]
        if error is None:
            filled.append(day)
        else:
            warnings.append(f"{day.isoformat()} is still incomplete: {error}")
    return filled, warnings


def refresh_archive(history_dir: Path, *, today: date, updated_utc: str) -> list[str]:
    """Compact the months that are over and rewrite what derives from the archive.

    Returns one warning per step that failed: the days stay where they are and the next run tries
    again.
    """
    steps: tuple[tuple[str, Callable[[], object]], ...] = (
        ("monthly compaction", lambda: compact_months(history_dir, today)),
        ("history index", lambda: write_history_index(history_dir, updated_utc=updated_utc)),
        ("forecast skill", lambda: write_forecast_skill(history_dir, updated_utc=updated_utc)),
    )
    warnings: list[str] = []
    for name, step in steps:
        try:
            step()
        except (OSError, RuntimeError, ValueError) as exc:
            warnings.append(f"{name} skipped: {public_reason(exc)}")
    return warnings
