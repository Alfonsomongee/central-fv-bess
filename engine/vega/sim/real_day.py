"""Real-day runs (ADR 0014, ADR 0015): yesterday observed, today in progress, tomorrow scheduled.

The plant stays fictional; the inputs are the latest real data. Each run goes through the same
``simulate_day`` pipeline (and the same in-run invariants: power balance, POI limit, power-flow
convergence) as the launch day, and is written as ``observed.*`` / ``today.*`` / ``scheduled.*``
next to an
``index.json`` that the web reads (``apps/web/src/data/live.ts``).

References:
    [open-meteo] meteorología
    [hersbach2020] ERA5, base de la meteorología histórica de Open-Meteo
    [omie-marginal] precios del mercado diario
"""

from __future__ import annotations

import os
import re
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import pandas as pd

from vega import __version__
from vega.artifacts import sha256_file, write_json
from vega.contracts import LiveIndex
from vega.data.http import get_json
from vega.data.live_weather import (
    Fetcher,
    LiveDataUnavailableError,
    RealDayKind,
    fetch_live_weather,
)
from vega.data.omie import OMIE_MARGINALPDBC_URL, fetch_omie_day
from vega.pv import simulate_pv
from vega.registry.check import DEFAULT_ADR_DIR, DEFAULT_REGISTRY_DIR, load_registry
from vega.sim.forecasts import (
    ForecastSnapshot,
    MissingForecast,
    forecast_for_run,
    pv_model_hash,
    save_forecast_snapshot,
)
from vega.sim.history import compact_months, read_json_object
from vega.sim.launch_day import LaunchDayOutput, simulate_day, write_launch_day_artifacts
from vega.sim.ledger import build_ledger_row, load_daily_ledger_rows, update_daily_ledger
from vega.sim.supabase_sync import SyncReport, sync_ledger
from vega.topology import DEFAULT_TOPOLOGY_PATH

MADRID_TZ = ZoneInfo("Europe/Madrid")
INDEX_SCHEMA_VERSION = 1
REAL_DAY_KINDS: tuple[RealDayKind, ...] = ("observed", "today", "scheduled")

_OPEN_METEO_LICENSE = (
    "Open-Meteo data CC BY 4.0 with attribution; free API tier for non-commercial use "
    "(docs/LICENSING.md)"
)
_OMIE_LICENSE = "Public data, free use with attribution (omie.es/es/aviso-legal)"

_ASSUMPTIONS: dict[RealDayKind, dict[str, str]] = {
    "observed": {
        "dispatch": (
            "Perfect hindsight: the day-ahead MILP is solved with the OMIE prices of the day and "
            "the PV production simulated from observed weather. Revenues are an upper bound for "
            "this day, not an operating result."
        ),
        "day_selection": (
            "Not selected: the most recent complete day (yesterday, Europe/Madrid), whatever its "
            "prices and weather. It may have no negative prices and no curtailment."
        ),
    },
    "today": {
        "dispatch": (
            "Today, recomputed every hour: the MILP is solved for the whole local day with the "
            "OMIE prices of the day and the PV production simulated from satellite-observed "
            "irradiance up to observed_until_utc and forecast irradiance after it. Past hours "
            "use hindsight, future hours a forecast; it is not an operating result."
        ),
        "day_selection": (
            "Not selected: today (Europe/Madrid), whatever its prices and weather. It may have "
            "no negative prices and no curtailment."
        ),
    },
    "scheduled": {
        "dispatch": (
            "Day-ahead schedule: the MILP uses the OMIE prices already published for tomorrow "
            "and the PV production simulated from a weather forecast. It is a plan made the day "
            "before, not a measurement; forecast errors are not modelled."
        ),
        "day_selection": (
            "Not selected: tomorrow (Europe/Madrid), as soon as OMIE publishes its day-ahead "
            "prices. It may have no negative prices and no curtailment."
        ),
    },
}

_DISCLAIMER: dict[RealDayKind, str] = {
    "observed": (
        "Planta híbrida ficticia Vega del Guadiana (Mérida); irradiancia observada por satélite, "
        "temperatura y viento de modelo, y precios OMIE reales del día."
    ),
    "today": (
        "Planta híbrida ficticia Vega del Guadiana (Mérida); hoy, recalculado cada hora: "
        "irradiancia observada por satélite hasta la última hora publicada y previsión después, "
        "precios OMIE reales del día. No es una medida."
    ),
    "scheduled": (
        "Planta híbrida ficticia Vega del Guadiana (Mérida); programa del día siguiente con "
        "previsión meteorológica y precios OMIE ya publicados. No es una medida."
    ),
}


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
    warnings: list[str]


#: Longest reason published in ``index.json``.
_REASON_MAX_CHARS = 300
_URL = re.compile(r"https?://([^\s/?#'\"]+)[^\s'\"]*")
_ABSOLUTE_PATH = re.compile(r"(?:[A-Za-z]:[\\/]|(?<![\w./])/)[^\s'\":,;)]+")
_SECRET_NAME = re.compile(r"KEY|TOKEN|SECRET|PASSWORD", re.IGNORECASE)


def public_reason(exc: Exception) -> str:
    """Text of an error fit for the public ``index.json``: no secrets, no paths, no queries."""
    text = str(exc) or type(exc).__name__
    for name, value in os.environ.items():
        if value and _SECRET_NAME.search(name):
            text = text.replace(value, "***")
    text = _ABSOLUTE_PATH.sub(
        lambda m: re.split(r"[\\/]", m[0])[-1] or "…", _URL.sub(lambda m: m[1], text)
    )
    text = " ".join(text.split())
    return text if len(text) <= _REASON_MAX_CHARS else text[: _REASON_MAX_CHARS - 1] + "…"


def stamp_utc(instant: datetime) -> str:
    """``2026-12-10T14:41:36Z``: the only timestamp format of the live files."""
    return instant.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def madrid_today(now_utc: datetime | None = None) -> date:
    now = now_utc or datetime.now(UTC)
    return now.astimezone(MADRID_TZ).date()


def target_day(kind: RealDayKind, today: date) -> date:
    offset = {"observed": -1, "today": 0, "scheduled": 1}[kind]
    return today + timedelta(days=offset)


def _prices(day: date, cache_dir: Path) -> pd.DataFrame:
    try:
        return fetch_omie_day(day, cache_dir=cache_dir, refresh=True)
    except Exception as exc:
        raise LiveDataUnavailableError(f"OMIE prices for {day} not available: {exc}") from exc


def run_real_day(
    kind: RealDayKind,
    *,
    today: date,
    cache_dir: Path,
    now_utc: datetime,
    fetch: Fetcher = get_json,
    prices: pd.DataFrame | None = None,
    forecast: ForecastSnapshot | None = None,
    missing_forecast: MissingForecast = "no_snapshot",
    registry_dir: Path = DEFAULT_REGISTRY_DIR,
    adr_dir: Path = DEFAULT_ADR_DIR,
    topology_path: Path = DEFAULT_TOPOLOGY_PATH,
) -> LaunchDayOutput:
    """Fetch the inputs of the ``kind`` day and simulate it. Raises if data are missing.

    ``now_utc`` is the only clock: it dates the downloads and bounds the satellite window.
    ``forecast`` is the archived D-1 forecast the predictive controller plans with; without it,
    ``today`` falls back to the forecast of its own download and says so in the manifest, and
    ``observed`` has no predictive controller (``missing_forecast`` says why).
    """
    day = target_day(kind, today)
    retrieved_utc = stamp_utc(now_utc)
    reg = load_registry(registry_dir, adr_dir)
    lat = float(reg.parameters["site.latitude_deg"].value)
    lon = float(reg.parameters["site.longitude_deg"].value)
    weather = fetch_live_weather(
        day,
        kind,
        latitude_deg=lat,
        longitude_deg=lon,
        today=today,
        now_utc=now_utc,
        cache_dir=cache_dir,
        fetch=fetch,
    )
    prices_df = prices if prices is not None else _prices(day, cache_dir)

    weather_provider = (
        "Open-Meteo Satellite Radiation API (satellite_radiation_seamless: EUMETSAT "
        "MSG/MTG products) for GHI/DNI/DHI; Open-Meteo Forecast API (archived short-range "
        "forecasts of the past hours) for air temperature and wind"
        if kind == "observed"
        else (
            "Open-Meteo Satellite Radiation API (satellite_radiation_seamless) for GHI/DNI/DHI "
            "up to observed_until_utc, Open-Meteo Forecast API (forecast) for GHI/DNI/DHI after "
            "it and for air temperature and wind"
        )
        if kind == "today"
        else "Open-Meteo Forecast API (forecast) for GHI/DNI/DHI, air temperature and wind"
    )
    sources: dict[str, Any] = {
        "weather": {
            "provider": weather_provider,
            "license": _OPEN_METEO_LICENSE,
            "retrieved_utc": retrieved_utc,
            **weather.sources,
        },
        "market": {
            "provider": "OMIE (OMI-Polo Español, S.A.), marginalpdbc Spain 15-min",
            "license": _OMIE_LICENSE,
            "retrieved_utc": retrieved_utc,
            "url": OMIE_MARGINALPDBC_URL.format(ymd=day.strftime("%Y%m%d")),
        },
    }
    pv_forecast_ac = None
    provenance: dict[str, Any] = {
        "origin": None,
        "issued_utc": None,
        "first_issued_utc": None,
        "missing_reason": None,
    }
    planned = None if forecast is None else forecast.last.series.reindex(prices_df.index)
    if forecast is not None and planned is not None and not planned.isna().any():
        pv_forecast_ac = planned.to_numpy(dtype=float)
        provenance |= {
            "origin": "d_minus_1",
            "issued_utc": forecast.last.issued_utc,
            "first_issued_utc": forecast.first.issued_utc,
        }
    else:
        if kind != "scheduled":
            incomplete: MissingForecast = "incomplete_snapshot"
            provenance["missing_reason"] = missing_forecast if forecast is None else incomplete
        if weather.forecast_hourly is not None:
            pv_forecast_ac = (
                simulate_pv(weather.forecast_hourly, reg)
                .timeseries["p_pv_ac_mw"]
                .to_numpy(dtype=float)
            )
            provenance |= {
                "origin": "d_minus_1" if kind == "scheduled" else "same_day",
                "issued_utc": retrieved_utc,
                "first_issued_utc": retrieved_utc,
            }

    return simulate_day(
        date_iso=day.isoformat(),
        weather_h=weather.hourly,
        prices_df=prices_df,
        sources=sources,
        run_id=f"vega-{kind}-{day.isoformat()}",
        pv_forecast_ac_mw=pv_forecast_ac,
        manifest_overrides={
            "real_day_kind": kind,
            **(
                {"observed_until_utc": weather.sources.get("observed_until_utc")}
                if kind == "today"
                else {}
            ),
            "pv_forecast": provenance,
            "fictional_plant_disclaimer": _DISCLAIMER[kind],
        },
        assumption_overrides=_ASSUMPTIONS[kind],
        registry_dir=registry_dir,
        adr_dir=adr_dir,
        topology_path=topology_path,
    )


def run_real_days(
    *,
    out_dir: Path,
    cache_dir: Path,
    history_dir: Path | None = None,
    sync_supabase: bool = False,
    now_utc: datetime | None = None,
    fetch: Fetcher = get_json,
    prices_for: Callable[[date], pd.DataFrame] | None = None,
    registry_dir: Path = DEFAULT_REGISTRY_DIR,
    adr_dir: Path = DEFAULT_ADR_DIR,
    topology_path: Path = DEFAULT_TOPOLOGY_PATH,
) -> RealDaysReport:
    """Run the three days and write what succeeded, the cumulative history and ``index.json``.

    Each day stands alone: whatever goes wrong with one is written in the index and the others are
    published. If ``out_dir`` holds the last publication and it has that same date, its files stay
    and the index adds the failed attempt. An unreadable ledger stops the run before anything is
    written (:class:`~vega.sim.history.HistoryCorruptError`). Supabase comes last and cannot fail
    the run.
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
            registry_dir=registry_dir,
            adr_dir=adr_dir,
            topology_path=topology_path,
        )
        row = None
        if history_dir is not None:
            if kind == "scheduled":
                save_forecast_snapshot(out, history_dir, issued_utc=stamp, pv_model_hash=pv_hash)
            else:
                row = build_ledger_row(out, day_kind=kind, updated_utc=stamp)
        write_real_day(out, kind, out_dir)
        return out, row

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

    warnings: list[str] = []
    if history_dir is not None:
        if rows:
            observed = next((r.output for r in results if r.kind == "observed"), None)
            update_daily_ledger(
                history_dir, rows, reg=reg, updated_utc=stamp, observed_output=observed
            )
        try:
            compact_months(history_dir, today)
        except (OSError, RuntimeError, ValueError) as exc:
            # The day files stay where they are, so the next run tries again.
            warnings.append(f"monthly compaction skipped: {public_reason(exc)}")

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
    return RealDaysReport(days=results, sync=sync, warnings=warnings)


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
    """Digest and size of the two files of a day, so a reader can tell they belong together."""
    names = {"parquet": f"{kind}.parquet", "manifest": f"{kind}.manifest.json"}
    return {
        role: {
            "path": name,
            "sha256": sha256_file(out_dir / name),
            "bytes": (out_dir / name).stat().st_size,
        }
        for role, name in names.items()
    }
