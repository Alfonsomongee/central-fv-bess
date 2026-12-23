"""Weather for real-day runs (ADR 0014, 0015): yesterday observed, today blended, tomorrow forecast.

Two Open-Meteo endpoints, both requested in UTC with the same variable semantics as the ERA5
archive used for the launch day (``vega.data.weather``): radiation at timestamp ``t`` is the mean
over the step that ends at ``t`` and is re-indexed to the start of that step.

Satellite radiation is asked for at its native step (10 minutes) and resampled to quarters of an
hour (``vega.data.satellite_native``, ADR 0047). If that answer cannot be used, the day falls back
to the hourly request, whose quarters are shaped by the clear sky. The sources of the manifest say
which one was used, and why.

- **Observed** (``kind="observed"``): GHI, DNI and DHI from the Open-Meteo Satellite Radiation
  API (``satellite_radiation_seamless``: EUMETSAT MSG/MTG products), air temperature and wind
  from the Open-Meteo Forecast API's recent past (``past_days``: archived short-range forecasts,
  not an analysis). Satellite radiation is an observation; temperature and wind are model
  fields, and the manifest says so.
- **Scheduled** (``kind="scheduled"``): every variable from the Open-Meteo Forecast API. It is a
  forecast, not a measurement.
- **Today** (``kind="today"``, ADR 0015): radiation from the Satellite Radiation API for the part
  of the day it has already published and from the Forecast API for the
  rest of the local day; temperature and wind from the Forecast API. ``observed_until_utc`` in
  the sources says where observation ends and forecast begins.

The output has exactly the columns of ``data/weather/open_meteo_merida_<date>.csv``, by hours or
by quarters of an hour, so the same ``simulate_day`` pipeline runs on it.

References:
    [open-meteo] Satellite Radiation y Forecast API
"""

from __future__ import annotations

import json
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any, Literal
from zoneinfo import ZoneInfo

import pandas as pd

from vega.artifacts import write_json
from vega.data.http import get_json
from vega.data.satellite_native import (
    NativeUnavailableError,
    parse_native,
    to_quarters,
)
from vega.pv.model import disaggregate_hourly_weather_to_15min

MADRID_TZ = ZoneInfo("Europe/Madrid")
SATELLITE_ARCHIVE_URL = "https://satellite-api.open-meteo.com/v1/archive"
SATELLITE_MODEL = "satellite_radiation_seamless"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"

RADIATION_VARS = ("shortwave_radiation", "direct_normal_irradiance", "diffuse_radiation")
AIR_VARS = ("temperature_2m", "wind_speed_10m")
_COLUMNS = {
    "shortwave_radiation": "ghi_w_per_m2",
    "direct_normal_irradiance": "dni_w_per_m2",
    "diffuse_radiation": "dhi_w_per_m2",
    "temperature_2m": "temp_air_c",
    "wind_speed_10m": "wind_speed_m_per_s",
}
_RADIATION_COLUMNS = tuple(_COLUMNS[v] for v in RADIATION_VARS)
_AIR_COLUMNS = [_COLUMNS[v] for v in AIR_VARS]
# Physical plausibility bounds for a site in Extremadura: a value outside them is a data fault,
# not weather, and the run is refused (they gate input data; they are not plant parameters).
_BOUNDS: dict[str, tuple[float, float]] = {
    "ghi_w_per_m2": (0.0, 1400.0),  # literal-ok: plausibility bound
    "dni_w_per_m2": (0.0, 1100.0),  # literal-ok: plausibility bound
    "dhi_w_per_m2": (0.0, 800.0),  # literal-ok: plausibility bound
    "temp_air_c": (-25.0, 55.0),  # literal-ok: plausibility bound
    "wind_speed_m_per_s": (0.0, 60.0),  # literal-ok: plausibility bound
}

#: How far back the Forecast API answers (``past_days``), counting the day of margin.
FORECAST_PAST_DAYS_MAX = 92  # literal-ok: limit of the provider

RealDayKind = Literal["observed", "today", "scheduled"]
#: ``native`` falls back to ``hourly``; ``hourly`` repeats a day closed before ADR 0047 as it was.
SatelliteResolution = Literal["native", "hourly"]
Fetcher = Callable[[str, dict[str, str | float]], dict[str, Any]]


class LiveDataUnavailableError(RuntimeError):
    """The provider has not published (all of) the data for the requested day yet."""


@dataclass(frozen=True)
class LiveWeather:
    """Weather of one local day plus the provenance the manifest needs.

    ``quarters`` is only there when the satellite answered at its native step; then ``hourly`` has
    the hourly means of the same radiation.
    """

    hourly: pd.DataFrame
    elevation_m: float
    sources: dict[str, str | int]
    forecast_hourly: pd.DataFrame | None = None
    quarters: pd.DataFrame | None = None

    @property
    def for_model(self) -> pd.DataFrame:
        """The finest series there is, as ``simulate_pv`` takes it."""
        return self.hourly if self.quarters is None else self.quarters


def local_day_bounds_utc(day: date, tz: ZoneInfo = MADRID_TZ) -> tuple[pd.Timestamp, pd.Timestamp]:
    """UTC instants of the local midnights that open and close ``day`` (23, 24 or 25 h)."""
    start = datetime(day.year, day.month, day.day, tzinfo=tz).astimezone(UTC)
    nxt = day + timedelta(days=1)
    end = datetime(nxt.year, nxt.month, nxt.day, tzinfo=tz).astimezone(UTC)
    return pd.Timestamp(start), pd.Timestamp(end)


def parse_hourly(payload: dict[str, Any], variables: Sequence[str]) -> tuple[pd.DataFrame, float]:
    """Parse an Open-Meteo UTC payload into columns of ``data/weather/`` (nulls kept as NaN)."""
    if payload.get("error"):
        raise ValueError(f"Open-Meteo error: {payload.get('reason')}")
    if payload.get("utc_offset_seconds", 0) != 0:
        raise ValueError("Expected a UTC Open-Meteo payload (utc_offset_seconds=0)")
    hourly = payload.get("hourly")
    if not isinstance(hourly, dict):
        raise ValueError("Open-Meteo payload missing 'hourly' section")
    missing = [v for v in variables if v not in hourly]
    if missing:
        raise ValueError(f"Open-Meteo payload missing variables: {missing}")
    end_utc = pd.to_datetime(hourly["time"], utc=True)
    index = pd.DatetimeIndex(end_utc - pd.Timedelta(hours=1), name="interval_start_utc")
    df = pd.DataFrame(
        {
            _COLUMNS[v]: [float("nan") if x is None else float(x) for x in hourly[v]]
            for v in variables
        },
        index=index,
    )
    return df.sort_index(), float(payload.get("elevation", 0.0))


def _cached(
    fetch: Fetcher, url: str, params: dict[str, str | float], cache_file: Path | None
) -> dict[str, Any]:
    if cache_file is not None and cache_file.is_file():
        cached: dict[str, Any] = json.loads(cache_file.read_text(encoding="utf-8"))
        return cached
    payload = fetch(url, params)
    if cache_file is not None:
        write_json(cache_file, payload, indent=None)
    return payload


def _select_day(df: pd.DataFrame, day: date, what: str) -> pd.DataFrame:
    start, end = local_day_bounds_utc(day)
    expected = pd.date_range(start, end, freq="1h", inclusive="left", name="interval_start_utc")
    out = df.reindex(expected)
    if out.isna().any().any():
        bad = out[out.isna().any(axis=1)].index
        raise LiveDataUnavailableError(
            f"{what} for {day}: {len(bad)} of {len(expected)} hours missing "
            f"(first {bad[0].isoformat()}); the provider has not published the full day yet"
        )
    return out


def check_plausible(hourly: pd.DataFrame) -> None:
    """Refuse values outside physical bounds and diffuse above global irradiance."""
    for col, (lo, hi) in _BOUNDS.items():
        vals = hourly[col]
        if bool(((vals < lo) | (vals > hi)).any()):
            raise ValueError(
                f"{col} outside plausible range [{lo}, {hi}]: {vals.min()}..{vals.max()}"
            )
    tol = 1.0  # literal-ok: W/m2 rounding tolerance of the provider
    if bool((hourly["dhi_w_per_m2"] > hourly["ghi_w_per_m2"] + tol).any()):
        raise ValueError("diffuse irradiance above global irradiance")


def fetch_live_weather(
    day: date,
    kind: RealDayKind,
    *,
    latitude_deg: float,
    longitude_deg: float,
    today: date,
    now_utc: datetime,
    cache_dir: Path | None = None,
    fetch: Fetcher = get_json,
    satellite_resolution: SatelliteResolution = "native",
) -> LiveWeather:
    """Weather of local ``day`` for a real-day run of the given ``kind``.

    ``today`` is the local date the run is made on: it fixes the Forecast API window
    (``past_days`` / ``forecast_days``), which only reaches 92 days back and 16 ahead. ``now_utc``
    is the instant of the run: the satellite archive refuses dates after its UTC date.
    """
    offset = (day - today).days
    if kind == "observed" and offset >= 0:
        raise ValueError(f"observed run needs a past day, got {day} (today {today})")
    if kind == "scheduled" and offset <= 0:
        raise ValueError(f"scheduled run needs a future day, got {day} (today {today})")
    if kind == "today" and offset != 0:
        raise ValueError(f"today run needs the current day, got {day} (today {today})")

    # One day of margin on each side covers the UTC hours of a local day.
    past_days = max(0, -offset) + 1
    if past_days > FORECAST_PAST_DAYS_MAX:
        raise LiveDataUnavailableError(
            f"{day} is out of reach: the Forecast API answers for the last "
            f"{FORECAST_PAST_DAYS_MAX} days"
        )

    loc: dict[str, str | float] = {
        "latitude": latitude_deg,
        "longitude": longitude_deg,
        "timezone": "UTC",
        "wind_speed_unit": "ms",
    }
    tag = f"{latitude_deg:.4f}_{longitude_deg:.4f}_{day}_{today}"

    def cache(name: str) -> Path | None:
        return None if cache_dir is None else cache_dir / "open_meteo_live" / f"{name}_{tag}.json"

    forecast_vars = AIR_VARS if kind == "observed" else (*RADIATION_VARS, *AIR_VARS)
    forecast_params: dict[str, str | float] = {
        **loc,
        "hourly": ",".join(forecast_vars),
        "past_days": past_days,
        "forecast_days": max(0, offset) + 2,
    }
    fc_payload = _cached(fetch, FORECAST_URL, forecast_params, cache("forecast"))
    fc_df, elevation_m = parse_hourly(fc_payload, forecast_vars)
    fc_day = _select_day(fc_df, day, "Forecast API")

    quarters: pd.DataFrame | None = None
    sources: dict[str, str | int] = {
        "forecast_url": FORECAST_URL,
        "forecast_variables": ",".join(forecast_vars),
    }
    if kind in ("observed", "today"):
        start, end = local_day_bounds_utc(day)
        # The archive refuses an end date after the current UTC date (it has nothing later).
        last_hour_date = (end + pd.Timedelta(hours=1)).date()
        if kind == "today":
            last_hour_date = min(
                last_hour_date, (end - pd.Timedelta(hours=1)).date(), now_utc.astimezone(UTC).date()
            )
        sat_params: dict[str, str | float] = {
            **loc,
            "hourly": ",".join(RADIATION_VARS),
            "models": SATELLITE_MODEL,
            "start_date": start.date().isoformat(),
            "end_date": last_hour_date.isoformat(),
        }
        sources["satellite_url"] = SATELLITE_ARCHIVE_URL
        sources["satellite_model"] = SATELLITE_MODEL
        observed_until: pd.Timestamp | None = None
        if satellite_resolution == "native":
            try:
                quarters, step_min, observed_until = _native_day(
                    kind,
                    fc_day,
                    sat_params | {"temporal_resolution": "native"},
                    day=day,
                    fetch=fetch,
                    cache_file=cache("satellite_native"),
                    latitude_deg=latitude_deg,
                    longitude_deg=longitude_deg,
                    elevation_m=elevation_m,
                )
                sources["satellite_resolution_min"] = step_min
            except NativeUnavailableError as exc:
                sources["satellite_resolution_min"] = 60
                sources["satellite_resolution_fallback"] = exc.reason
        if quarters is not None:
            hourly = quarters.resample("1h").mean()
            hourly[_AIR_COLUMNS] = fc_day[_AIR_COLUMNS]
        else:
            # Never cached today: the satellite fills in and each run wants the latest.
            sat_payload = _cached(
                fetch,
                SATELLITE_ARCHIVE_URL,
                sat_params,
                None if kind == "today" else cache("satellite"),
            )
            sat_df, _ = parse_hourly(sat_payload, RADIATION_VARS)
            if kind == "observed":
                sat_day = _select_day(sat_df, day, "Satellite Radiation API")
                hourly = pd.concat([sat_day, fc_day], axis=1)
            else:
                hourly, observed_until = blend_today(sat_df, fc_day)
        if observed_until is not None:
            sources["observed_until_utc"] = observed_until.strftime("%Y-%m-%dT%H:%M:%SZ")
    else:
        hourly = fc_day

    hourly = hourly[list(_BOUNDS)]
    if quarters is None:
        check_plausible(hourly)  # The native quarters were checked before they were accepted.
    hourly = hourly.assign(elevation_m=elevation_m)

    # The forecast goes through the same PV model as the day it is compared with, so it carries
    # the same columns; ``simulate_pv`` assumes sea level when ``elevation_m`` is missing.
    forecast_hourly: pd.DataFrame | None = None
    if kind == "scheduled":
        forecast_hourly = hourly
    elif kind == "today":
        forecast_hourly = fc_day[list(_BOUNDS)]
        check_plausible(forecast_hourly)
        forecast_hourly = forecast_hourly.assign(elevation_m=elevation_m)
    return LiveWeather(
        hourly=hourly,
        elevation_m=elevation_m,
        sources=sources,
        forecast_hourly=forecast_hourly,
        quarters=None if quarters is None else quarters.assign(elevation_m=elevation_m),
    )


def _native_day(
    kind: RealDayKind,
    forecast_day: pd.DataFrame,
    params: dict[str, str | float],
    *,
    day: date,
    fetch: Fetcher,
    cache_file: Path | None,
    latitude_deg: float,
    longitude_deg: float,
    elevation_m: float,
) -> tuple[pd.DataFrame, int, pd.Timestamp | None]:
    """Quarters of ``day`` with native satellite radiation, its step and where observation ends.

    Air temperature and wind (and today, the radiation still to come) are the quarters that
    ``simulate_pv`` would make of the hourly forecast. Whatever is wrong with the native answer is
    a :class:`NativeUnavailableError`, because the hourly request can still serve the day.
    """
    try:
        payload = _cached(
            fetch, SATELLITE_ARCHIVE_URL, params, None if kind == "today" else cache_file
        )
    except Exception as exc:  # The hourly request decides whether the day can be published.
        raise NativeUnavailableError("request_failed", type(exc).__name__) from exc
    native, step_min = parse_native(payload, {v: _COLUMNS[v] for v in RADIATION_VARS})
    satellite = to_quarters(native)

    start, end = local_day_bounds_utc(day)
    satellite = satellite[(satellite.index >= start) & (satellite.index < end)]
    forecast = disaggregate_hourly_weather_to_15min(
        pd.DataFrame({c: 0.0 for c in _RADIATION_COLUMNS}, index=forecast_day.index).assign(
            **{c: forecast_day[c] for c in forecast_day}
        ),
        latitude_deg=latitude_deg,
        longitude_deg=longitude_deg,
        elevation_m=elevation_m,
    ).rename_axis("interval_start_utc")
    quarters, observed_until = blend_today(satellite, forecast)
    if kind == "observed" and observed_until != end:
        raise NativeUnavailableError("incomplete", f"observed until {observed_until}")
    if kind == "today" and observed_until is None:
        raise NativeUnavailableError("incomplete", "no quarter observed yet")
    if satellite[satellite.index >= observed_until].notna().any(axis=None):
        raise NativeUnavailableError("incomplete", f"gap at {observed_until}")
    quarters = quarters[list(_BOUNDS)]
    try:
        # Only what was observed: the forecast is checked by hours. The clear-sky shape of its
        # quarters is not the same for global and diffuse, which can cross at sunrise.
        check_plausible(quarters[quarters.index < observed_until])
    except ValueError as exc:
        raise NativeUnavailableError("implausible", str(exc)) from exc
    return quarters, step_min, None if kind == "observed" else observed_until


def blend_today(
    satellite: pd.DataFrame, forecast_day: pd.DataFrame
) -> tuple[pd.DataFrame, pd.Timestamp | None]:
    """Today's weather: satellite radiation for the leading steps it has, forecast afterwards.

    Both frames have the same step (hours or quarters). Only the leading run of complete satellite
    steps is used, so the series switches source once (observation, then forecast) and the switch
    instant is well defined. Returns that instant (end of the last observed step, UTC), or ``None``
    when nothing is observed yet.
    """
    rad_cols = list(_RADIATION_COLUMNS)
    sat = satellite.reindex(forecast_day.index)[rad_cols]
    complete = sat.notna().all(axis=1).to_numpy()
    n_obs = 0
    while n_obs < len(complete) and bool(complete[n_obs]):
        n_obs += 1
    out = forecast_day.copy()
    if n_obs > 0:
        out.iloc[:n_obs, [out.columns.get_loc(c) for c in rad_cols]] = sat.iloc[:n_obs].to_numpy()
    step = forecast_day.index[1] - forecast_day.index[0]
    observed_until = None if n_obs == 0 else forecast_day.index[n_obs - 1] + step
    return out, observed_until
