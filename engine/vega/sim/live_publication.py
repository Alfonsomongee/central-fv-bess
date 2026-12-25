"""What the hourly workflow publishes (ADR 0014, ADR 0015, ADR 0025): three days and the history.

Yesterday, today and tomorrow are written as ``observed.*`` / ``today.*`` / ``scheduled.*`` next
to the ``index.json`` that the web reads (``apps/web/src/data/live.ts``). ``docs/LIVE_DATA.md``
describes every file.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

import pandas as pd

from vega import __version__
from vega.artifacts import sha256_file, write_json
from vega.contracts import LiveIndex
from vega.data.http import get_json
from vega.data.live_weather import Fetcher, RealDayKind
from vega.defaults import DEFAULT_ADR_DIR, DEFAULT_REGISTRY_DIR, DEFAULT_TOPOLOGY_PATH
from vega.registry.check import load_registry
from vega.sim.backfill import fill_recent_gaps, refresh_archive
from vega.sim.day_context import TextFetcher, add_context, context_name, fetch_omie_text
from vega.sim.forecasts import (
    ForecastSnapshot,
    MissingForecast,
    forecast_for_run,
    pv_model_hash,
    save_forecast_snapshot,
)
from vega.sim.history import read_json_object, write_history_day
from vega.sim.launch_day import LaunchDayOutput, write_launch_day_artifacts
from vega.sim.ledger import (
    build_ledger_row,
    load_daily_ledger_rows,
    refuse_coarser,
    satellite_resolution_for,
    update_daily_ledger,
)
from vega.sim.public_reason import public_reason
from vega.sim.real_day import (
    REAL_DAY_KINDS,
    madrid_today,
    run_real_day,
    stamp_utc,
    target_day,
)
from vega.sim.supabase_sync import SyncReport, sync_ledger

INDEX_SCHEMA_VERSION = 1


@dataclass(frozen=True)
class RealDayResult:
    """One day of the run: its output, or why it is not published."""

    kind: RealDayKind
    date_iso: str
    output: LaunchDayOutput | None = None
    error: str | None = None
    error_type: str | None = None


@dataclass(frozen=True)
class RealDaysReport:
    days: list[RealDayResult]
    sync: SyncReport
    filled: list[date]
    warnings: list[str]


def run_real_days(
    *,
    out_dir: Path,
    cache_dir: Path,
    history_dir: Path | None = None,
    sync_supabase: bool = False,
    now_utc: datetime | None = None,
    fetch: Fetcher = get_json,
    prices_for: Callable[[date], pd.DataFrame] | None = None,
    fetch_text: TextFetcher = fetch_omie_text,
    registry_dir: Path = DEFAULT_REGISTRY_DIR,
    adr_dir: Path = DEFAULT_ADR_DIR,
    topology_path: Path = DEFAULT_TOPOLOGY_PATH,
) -> RealDaysReport:
    """Run the three days and write what succeeded, the cumulative history and ``index.json``.

    A few recent gaps of the history are filled on the way (``vega.sim.backfill``).

    Each day stands alone: whatever goes wrong with one is written in the index and the others are
    published. If ``out_dir`` holds the last publication and it has that same date, its files stay
    and the index adds the failed attempt. An unreadable ledger stops the run before anything is
    written (:class:`~vega.sim.history.HistoryCorruptError`). Supabase comes last and cannot fail
    the run.

    Each day also gets its air and its intraday prices (``vega.sim.day_context``). They come after
    its files, and what is missing is only a warning.
    """
    now = now_utc or datetime.now(UTC)
    today = madrid_today(now)
    stamp = stamp_utc(now)
    reg = load_registry(registry_dir, adr_dir)
    pv_hash = pv_model_hash(reg)
    if history_dir is not None:
        load_daily_ledger_rows(history_dir)

    def run_one(kind: RealDayKind, day: date) -> tuple[LaunchDayOutput, dict[str, Any] | None]:
        forecast: ForecastSnapshot | None = None
        missing: MissingForecast | None = None
        if history_dir is not None and kind != "scheduled":
            forecast, missing = forecast_for_run(
                day.isoformat(),
                history_dir,
                registry_hash=reg.registry_hash,
                pv_model_hash=pv_hash,
            )
        out = run_real_day(
            kind,
            today=today,
            cache_dir=cache_dir,
            now_utc=now,
            fetch=fetch,
            prices=None if prices_for is None else prices_for(day),
            forecast=forecast,
            missing_forecast=missing or "no_snapshot",
            satellite_resolution=(
                satellite_resolution_for(history_dir, day)
                if history_dir is not None and kind == "observed"
                else "native"
            ),
            registry_dir=registry_dir,
            adr_dir=adr_dir,
            topology_path=topology_path,
        )
        row = None
        if history_dir is not None and kind == "observed":
            refuse_coarser(history_dir, day, out.manifest)
        if history_dir is not None:
            if kind == "scheduled":
                save_forecast_snapshot(out, history_dir, issued_utc=stamp, pv_model_hash=pv_hash)
            else:
                row = build_ledger_row(out, day_kind=kind, updated_utc=stamp)
            if kind == "observed":
                write_history_day(history_dir, day, quarters=out.timeseries, manifest=out.manifest)
        write_real_day(out, kind, out_dir)
        warnings.extend(
            add_context(
                kind,
                day,
                day_ahead=out.timeseries["price_es_eur_per_mwh"],
                reg=reg,
                retrieved_utc=stamp,
                fetch=fetch,
                fetch_text=fetch_text,
                out_dir=out_dir,
                history_dir=history_dir,
            )
        )
        return out, row

    warnings: list[str] = []
    previous = last_published(out_dir)
    results: list[RealDayResult] = []
    entries: list[dict[str, Any]] = []
    rows: list[dict[str, Any]] = []
    for kind in REAL_DAY_KINDS:
        day = target_day(kind, today)
        entry: dict[str, Any] = {"kind": kind, "date": day.isoformat()}
        try:
            out, row = run_one(kind, day)
        except Exception as exc:
            # Whatever it is (provider, data, solver, an invariant of the run), it belongs to this
            # day; the index says so and the other days go on.
            failed = RealDayResult(
                kind, day.isoformat(), error=public_reason(exc), error_type=type(exc).__name__
            )
            results.append(failed)
            kept = previous.get((kind, day.isoformat()))
            if kept is not None:
                attempt = {"reason": failed.error, "error_type": failed.error_type}
                entries.append(kept | {"last_attempt": attempt | {"failed_utc": stamp}})
            else:
                entries.append(
                    entry
                    | {"available": False, "reason": failed.error, "error_type": failed.error_type}
                )
            continue
        if row is not None:
            rows.append(row)
        results.append(RealDayResult(kind, out.date_iso, output=out))
        entries.append(
            entry
            | {
                "available": True,
                "file": kind,
                "run_id": out.manifest["run_id"],
                "registry_hash": out.manifest["registry_hash"],
                "topology_hash": out.manifest["topology_hash"],
                "files": published_files(kind, out_dir),
            }
        )

    filled: list[date] = []
    if history_dir is not None:
        if rows:
            update_daily_ledger(history_dir, rows, reg=reg, updated_utc=stamp)
        filled, not_filled = fill_recent_gaps(
            history_dir,
            cache_dir=cache_dir,
            now_utc=now,
            fetch=fetch,
            prices_for=prices_for,
            fetch_text=fetch_text,
            registry_dir=registry_dir,
            adr_dir=adr_dir,
            topology_path=topology_path,
        )
        warnings += not_filled
        warnings += refresh_archive(history_dir, today=today, updated_utc=stamp)

    write_json(
        out_dir / "index.json",
        {
            "schema_version": INDEX_SCHEMA_VERSION,
            "generated_utc": stamp,
            "engine_version": __version__,
            "timezone_display": "Europe/Madrid",
            "runs": entries,
        },
        contract=LiveIndex,
    )
    sync = SyncReport("disabled")
    if sync_supabase and history_dir is not None:
        sync = sync_ledger(load_daily_ledger_rows(history_dir), history_dir)
    return RealDaysReport(days=results, sync=sync, filled=filled, warnings=warnings)


def write_real_day(output: LaunchDayOutput, kind: RealDayKind, out_dir: Path) -> tuple[Path, Path]:
    """Write ``<kind>.parquet`` and ``<kind>.manifest.json`` (stable names for the web)."""
    named = LaunchDayOutput(date_iso=kind, timeseries=output.timeseries, manifest=output.manifest)
    return write_launch_day_artifacts(named, out_dir=out_dir)


def last_published(out_dir: Path) -> dict[tuple[str, str], dict[str, Any]]:
    """Entries of the ``index.json`` in ``out_dir`` whose files are still the ones it describes."""
    index = read_json_object(out_dir / "index.json")
    kept: dict[tuple[str, str], dict[str, Any]] = {}
    for run in (index or {}).get("runs", []):
        kind = run.get("kind")
        if kind not in REAL_DAY_KINDS or not run.get("available"):
            continue
        try:
            files = published_files(kind, out_dir)
        except FileNotFoundError:
            continue
        # Indexes published before the digests existed have nothing to compare with.
        if run.get("files", files) == files:
            entry = {k: v for k, v in run.items() if k != "last_attempt"}
            kept[(kind, str(run.get("date")))] = entry | {"files": files}
    return kept


def published_files(kind: RealDayKind, out_dir: Path) -> dict[str, dict[str, str | int]]:
    """Digest and size of the files of a day, so a reader can tell they belong together."""
    names = {"parquet": f"{kind}.parquet", "manifest": f"{kind}.manifest.json"}
    if (out_dir / context_name(kind)).is_file():
        names["context"] = context_name(kind)
    return {
        role: {
            "path": name,
            "sha256": sha256_file(out_dir / name),
            "bytes": (out_dir / name).stat().st_size,
        }
        for role, name in names.items()
    }
