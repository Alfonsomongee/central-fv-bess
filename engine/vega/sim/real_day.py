"""One real day (ADR 0014, ADR 0015): observed once it is over, in progress, or scheduled.

The plant stays fictional; the inputs are the latest real data. Each run goes through the same
``simulate_day`` pipeline (and the same in-run invariants: power balance, POI limit, power-flow
convergence) as the launch day. ``vega.sim.live_publication`` runs and publishes the three days.

References:
    [open-meteo] meteorología
    [hersbach2020] ERA5, base de la meteorología histórica de Open-Meteo
    [omie-marginal] precios del mercado diario
"""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import pandas as pd

from vega.data.http import get_json
from vega.data.live_weather import (
    Fetcher,
    LiveDataUnavailableError,
    RealDayKind,
    SatelliteResolution,
    fetch_live_weather,
)
from vega.data.omie import OMIE_MARGINALPDBC_URL, fetch_omie_day
from vega.defaults import DEFAULT_ADR_DIR, DEFAULT_REGISTRY_DIR, DEFAULT_TOPOLOGY_PATH
from vega.pv import simulate_pv
from vega.registry.check import load_registry
from vega.sim.forecasts import ForecastSnapshot, MissingForecast, pv_model_hash
from vega.sim.launch_day import LaunchDayOutput, simulate_day

MADRID_TZ = ZoneInfo("Europe/Madrid")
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
            "Not selected: every complete day (Europe/Madrid) is run and archived, whatever its "
            "prices and weather. It may have no negative prices and no curtailment."
        ),
    },
    "today": {
        "dispatch": (
            "Today, recomputed several times a day: the MILP is solved for the whole local day "
            "with the OMIE prices of the day and the PV production simulated from "
            "satellite-observed irradiance up to observed_until_utc and forecast irradiance after "
            "it. Past hours use hindsight, future hours a forecast; it is not an operating result."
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
        "Planta híbrida ficticia Vega del Guadiana (Mérida); hoy, recalculado varias veces al día: "
        "irradiancia observada por satélite hasta la última hora publicada y previsión después, "
        "precios OMIE reales del día. No es una medida."
    ),
    "scheduled": (
        "Planta híbrida ficticia Vega del Guadiana (Mérida); programa del día siguiente con "
        "previsión meteorológica y precios OMIE ya publicados. No es una medida."
    ),
}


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
    day: date | None = None,
    fetch: Fetcher = get_json,
    prices: pd.DataFrame | None = None,
    forecast: ForecastSnapshot | None = None,
    missing_forecast: MissingForecast = "no_snapshot",
    satellite_resolution: SatelliteResolution = "native",
    registry_dir: Path = DEFAULT_REGISTRY_DIR,
    adr_dir: Path = DEFAULT_ADR_DIR,
    topology_path: Path = DEFAULT_TOPOLOGY_PATH,
) -> LaunchDayOutput:
    """Fetch the inputs of the ``kind`` day and simulate it. Raises if data are missing.

    ``day`` is only given to go back to an older observed day; by default it is yesterday, today
    or tomorrow, whatever ``kind`` says.
    ``now_utc`` is the only clock: it dates the downloads and bounds the satellite window.
    ``forecast`` is the archived D-1 forecast the predictive controller plans with; without it,
    ``today`` falls back to the forecast of its own download and says so in the manifest, and
    ``observed`` has no predictive controller (``missing_forecast`` says why).
    ``satellite_resolution="hourly"`` repeats a day that was closed before ADR 0047 as it was.
    """
    day = day or target_day(kind, today)
    retrieved_utc = stamp_utc(now_utc)
    reg = load_registry(registry_dir, adr_dir)
    lat = reg.number("site.latitude_deg")
    lon = reg.number("site.longitude_deg")
    weather = fetch_live_weather(
        day,
        kind,
        latitude_deg=lat,
        longitude_deg=lon,
        today=today,
        now_utc=now_utc,
        cache_dir=cache_dir,
        fetch=fetch,
        satellite_resolution=satellite_resolution,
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
        weather_h=weather.for_model,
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
            "pv_model_hash": pv_model_hash(reg),
            "fictional_plant_disclaimer": _DISCLAIMER[kind],
        },
        assumption_overrides=_ASSUMPTIONS[kind],
        registry_dir=registry_dir,
        adr_dir=adr_dir,
        topology_path=topology_path,
    )
