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

import json
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import pandas as pd
import requests

from vega import __version__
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
from vega.sim.history import compact_months
from vega.sim.launch_day import LaunchDayOutput, simulate_day, write_launch_day_artifacts
from vega.sim.ledger import (
    build_ledger_row,
    load_daily_ledger_rows,
    load_forecast_snapshot,
    pv_model_hash,
    save_forecast_snapshot,
    update_daily_ledger,
    upsert_ledger_supabase,
)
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
    kind: RealDayKind
    output: LaunchDayOutput | None
    error: str | None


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
    pv_forecast_override_ac_mw: pd.Series | None = None,
    registry_dir: Path = DEFAULT_REGISTRY_DIR,
    adr_dir: Path = DEFAULT_ADR_DIR,
    topology_path: Path = DEFAULT_TOPOLOGY_PATH,
) -> LaunchDayOutput:
    """Fetch the inputs of the ``kind`` day and simulate it. Raises if data are missing.

    ``now_utc`` is the only clock: it dates the downloads and bounds the satellite window.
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
    if pv_forecast_override_ac_mw is not None and len(pv_forecast_override_ac_mw) == len(prices_df):
        pv_forecast_ac = pv_forecast_override_ac_mw.to_numpy(dtype=float)
    elif weather.forecast_hourly is not None:
        pv_forecast_ac = (
            simulate_pv(weather.forecast_hourly, reg).timeseries["p_pv_ac_mw"].to_numpy(dtype=float)
        )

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
                {"observed_until_utc": weather.sources.get("observed_until_utc") or None}
                if kind == "today"
                else {}
            ),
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
) -> list[RealDayResult]:
    """Run real days, write what succeeded, update optional cumulative ledger and ``index.json``."""
    now = now_utc or datetime.now(UTC)
    today = madrid_today(now)
    retrieved = stamp_utc(now)
    reg = load_registry(registry_dir, adr_dir)
    results: list[RealDayResult] = []
    entries: list[dict[str, Any]] = []
    ledger_rows: list[dict[str, Any]] = []
    observed_out: LaunchDayOutput | None = None

    for kind in REAL_DAY_KINDS:
        fc_override: pd.Series | None = None
        if history_dir is not None and kind in ("observed", "today"):
            fc_override = load_forecast_snapshot(
                target_day(kind, today).isoformat(),
                history_dir,
                registry_hash=reg.registry_hash,
                pv_model_hash=pv_model_hash(reg),
            )
        try:
            out = run_real_day(
                kind,
                today=today,
                cache_dir=cache_dir,
                now_utc=now,
                fetch=fetch,
                prices=None if prices_for is None else prices_for(target_day(kind, today)),
                pv_forecast_override_ac_mw=fc_override,
                registry_dir=registry_dir,
                adr_dir=adr_dir,
                topology_path=topology_path,
            )
        except (LiveDataUnavailableError, requests.RequestException) as exc:
            # A day that cannot be fetched (not published yet, or the provider did not answer)
            # is listed with its reason; the other days are still published.
            results.append(RealDayResult(kind, None, str(exc)))
            entries.append(
                {
                    "kind": kind,
                    "date": target_day(kind, today).isoformat(),
                    "available": False,
                    "reason": str(exc),
                }
            )
            continue
        write_real_day(out, kind, out_dir)
        if history_dir is not None:
            if kind == "scheduled":
                save_forecast_snapshot(out, history_dir, pv_model_hash=pv_model_hash(reg))
            elif kind in ("observed", "today"):
                ledger_rows.append(build_ledger_row(out, day_kind=kind, updated_utc=retrieved))
                if kind == "observed":
                    observed_out = out
        results.append(RealDayResult(kind, out, None))
        entries.append(
            {
                "kind": kind,
                "date": out.date_iso,
                "available": True,
                "file": kind,
                "run_id": out.manifest["run_id"],
                "registry_hash": out.manifest["registry_hash"],
                "topology_hash": out.manifest["topology_hash"],
            }
        )

    if history_dir is not None and ledger_rows:
        update_daily_ledger(history_dir, ledger_rows, observed_output=observed_out)
    if history_dir is not None:
        compact_months(history_dir, today)
    if sync_supabase and ledger_rows:
        rows_to_sync = (
            load_daily_ledger_rows(history_dir) if history_dir is not None else list(ledger_rows)
        )
        upsert_ledger_supabase(rows_to_sync or ledger_rows)

    index = {
        "schema_version": INDEX_SCHEMA_VERSION,
        "generated_utc": retrieved,
        "engine_version": __version__,
        "timezone_display": "Europe/Madrid",
        "runs": entries,
    }
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "index.json").write_text(
        json.dumps(index, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n"
    )
    return results


def write_real_day(output: LaunchDayOutput, kind: RealDayKind, out_dir: Path) -> tuple[Path, Path]:
    """Write ``<kind>.parquet`` and ``<kind>.manifest.json`` (stable names for the web)."""
    named = LaunchDayOutput(date_iso=kind, timeseries=output.timeseries, manifest=output.manifest)
    return write_launch_day_artifacts(named, out_dir=out_dir)
