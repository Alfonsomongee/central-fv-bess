"""Weather for real-day runs (ADR 0014, 0015): yesterday observed, today blended, tomorrow forecast.

Two Open-Meteo endpoints, both requested in UTC with the same hourly variable semantics as the
ERA5 archive used for the launch day (``vega.data.weather``): radiation at timestamp ``t`` is
the mean over ``[t - 1 h, t]`` and is re-indexed to ``interval_start_utc = t - 1 h``.

- **Observed** (``kind="observed"``): GHI, DNI and DHI from the Open-Meteo Satellite Radiation
  API (``satellite_radiation_seamless``: EUMETSAT MSG/MTG products), air temperature and wind
  from the Open-Meteo Forecast API's recent past (``past_days``: archived short-range forecasts,
  not an analysis). Satellite radiation is an observation; temperature and wind are model
  fields, and the manifest says so.
- **Scheduled** (``kind="scheduled"``): every variable from the Open-Meteo Forecast API. It is a
  forecast, not a measurement.
- **Today** (``kind="today"``, ADR 0015): radiation from the Satellite Radiation API for the hours
  it has already published (about one hour behind real time) and from the Forecast API for the
  rest of the local day; temperature and wind from the Forecast API. ``observed_until_utc`` in
  the sources says where observation ends and forecast begins.

The output has exactly the columns of ``data/weather/open_meteo_merida_<date>.csv`` so the same
``simulate_day`` pipeline runs on it.

References:
    [open-meteo] Satellite Radiation y Forecast API
"""

from __future__ import annotations

import json
import time
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any, Literal
from zoneinfo import ZoneInfo

import pandas as pd
import requests

MADRID_TZ = ZoneInfo("Europe/Madrid")
SATELLITE_ARCHIVE_URL = "https://satellite-api.open-meteo.com/v1/archive"
SATELLITE_MODEL = "satellite_radiation_seamless"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
_USER_AGENT = "vega-del-guadiana-sim/0.0.0 (+https://github.com/Alfonsomongee/central-fv-bess)"

RADIATION_VARS = ("shortwave_radiation", "direct_normal_irradiance", "diffuse_radiation")
AIR_VARS = ("temperature_2m", "wind_speed_10m")
_COLUMNS = {
    "shortwave_radiation": "ghi_w_per_m2",
    "direct_normal_irradiance": "dni_w_per_m2",
    "diffuse_radiation": "dhi_w_per_m2",
    "temperature_2m": "temp_air_c",
    "wind_speed_10m": "wind_speed_m_per_s",
}
# Physical plausibility bounds for a site in Extremadura: a value outside them is a data fault,
# not weather, and the run is refused (they gate input data; they are not plant parameters).
_BOUNDS: dict[str, tuple[float, float]] = {
    "ghi_w_per_m2": (0.0, 1400.0),  # literal-ok: plausibility bound
    "dni_w_per_m2": (0.0, 1100.0),  # literal-ok: plausibility bound
    "dhi_w_per_m2": (0.0, 800.0),  # literal-ok: plausibility bound
    "temp_air_c": (-25.0, 55.0),  # literal-ok: plausibility bound
    "wind_speed_m_per_s": (0.0, 60.0),  # literal-ok: plausibility bound
}

RealDayKind = Literal["observed", "today", "scheduled"]
Fetcher = Callable[[str, dict[str, str | float]], dict[str, Any]]


class LiveDataUnavailableError(RuntimeError):
    """The provider has not published (all of) the data for the requested day yet."""


@dataclass(frozen=True)
class LiveWeather:
    """Hourly weather of one local day plus the provenance the manifest needs."""

    hourly: pd.DataFrame
    elevation_m: float
    sources: dict[str, str]
    forecast_hourly: pd.DataFrame | None = None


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


def _http_fetch(url: str, params: dict[str, str | float]) -> dict[str, Any]:
    """GET with retries: the workflow runs every hour and a slow answer must not sink the run."""
    attempts = 3  # literal-ok: HTTP retry count
    for attempt in range(1, attempts + 1):
        try:
            resp = requests.get(
                url,
                params=params,
                headers={"User-Agent": _USER_AGENT},
                timeout=30.0,  # literal-ok: HTTP timeout
            )
            if resp.status_code >= 500 and attempt < attempts:  # literal-ok: HTTP status class
                raise requests.HTTPError(f"HTTP {resp.status_code}", response=resp)
            resp.raise_for_status()
            data: dict[str, Any] = resp.json()
            return data
        except (requests.ConnectionError, requests.Timeout, requests.HTTPError) as exc:
            retryable = not isinstance(exc, requests.HTTPError) or (
                exc.response is not None and exc.response.status_code >= 500  # literal-ok: HTTP
            )
            if not retryable or attempt == attempts:
                raise
            time.sleep(5.0 * attempt)  # literal-ok: HTTP retry backoff (s)
    raise AssertionError("unreachable")


def _cached(
    fetch: Fetcher, url: str, params: dict[str, str | float], cache_file: Path | None
) -> dict[str, Any]:
    if cache_file is not None and cache_file.is_file():
        cached: dict[str, Any] = json.loads(cache_file.read_text(encoding="utf-8"))
        return cached
    payload = fetch(url, params)
    if cache_file is not None:
        cache_file.parent.mkdir(parents=True, exist_ok=True)
        cache_file.write_text(json.dumps(payload), encoding="utf-8")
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
    cache_dir: Path | None = None,
    fetch: Fetcher = _http_fetch,
) -> LiveWeather:
    """Hourly weather of local ``day`` for a real-day run of the given ``kind``.

    ``today`` is the local date the run is made on: it fixes the Forecast API window
    (``past_days`` / ``forecast_days``), which only reaches 92 days back and 16 ahead.
    """
    offset = (day - today).days
    if kind == "observed" and offset >= 0:
        raise ValueError(f"observed run needs a past day, got {day} (today {today})")
    if kind == "scheduled" and offset <= 0:
        raise ValueError(f"scheduled run needs a future day, got {day} (today {today})")
    if kind == "today" and offset != 0:
        raise ValueError(f"today run needs the current day, got {day} (today {today})")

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
        # One day of margin on each side covers the UTC hours of a local day.
        "past_days": max(0, -offset) + 1,
        "forecast_days": max(0, offset) + 2,
    }
    fc_payload = _cached(fetch, FORECAST_URL, forecast_params, cache("forecast"))
    fc_df, elevation_m = parse_hourly(fc_payload, forecast_vars)
    fc_day = _select_day(fc_df, day, "Forecast API")

    sources: dict[str, str] = {
        "forecast_url": FORECAST_URL,
        "forecast_variables": ",".join(forecast_vars),
    }
    if kind in ("observed", "today"):
        start, end = local_day_bounds_utc(day)
        # The archive refuses an end date after the current UTC date (it has nothing later).
        last_hour_date = (end + pd.Timedelta(hours=1)).date()
        if kind == "today":
            last_hour_date = min(
                last_hour_date, (end - pd.Timedelta(hours=1)).date(), datetime.now(UTC).date()
            )
        sat_params: dict[str, str | float] = {
            **loc,
            "hourly": ",".join(RADIATION_VARS),
            "models": SATELLITE_MODEL,
            "start_date": start.date().isoformat(),
            "end_date": last_hour_date.isoformat(),
        }
        if kind == "today":
            # Never cached: the satellite fills in during the day and each run wants the latest.
            sat_payload = fetch(SATELLITE_ARCHIVE_URL, sat_params)
        else:
            sat_payload = _cached(fetch, SATELLITE_ARCHIVE_URL, sat_params, cache("satellite"))
        sat_df, _ = parse_hourly(sat_payload, RADIATION_VARS)
        sources["satellite_url"] = SATELLITE_ARCHIVE_URL
        sources["satellite_model"] = SATELLITE_MODEL
        if kind == "observed":
            sat_day = _select_day(sat_df, day, "Satellite Radiation API")
            hourly = pd.concat([sat_day, fc_day], axis=1)
        else:
            hourly, observed_until = blend_today(sat_df, fc_day)
            sources["observed_until_utc"] = (
                "" if observed_until is None else observed_until.strftime("%Y-%m-%dT%H:%M:%SZ")
            )
    else:
        hourly = fc_day

    forecast_hourly: pd.DataFrame | None = None
    if kind == "today":
        forecast_hourly = fc_day[list(_BOUNDS)].assign(elevation_m=elevation_m)
    elif kind == "scheduled":
        forecast_hourly = hourly

    hourly = hourly[list(_BOUNDS)]
    check_plausible(hourly)
    hourly = hourly.assign(elevation_m=elevation_m)
    if forecast_hourly is not None and forecast_hourly is hourly:
        forecast_hourly = hourly
    elif forecast_hourly is not None:
        check_plausible(forecast_hourly)
    return LiveWeather(
        hourly=hourly,
        elevation_m=elevation_m,
        sources=sources,
        forecast_hourly=forecast_hourly,
    )


def blend_today(
    satellite: pd.DataFrame, forecast_day: pd.DataFrame
) -> tuple[pd.DataFrame, pd.Timestamp | None]:
    """Today's weather: satellite radiation for the leading hours it has, forecast afterwards.

    Only the leading run of complete satellite hours is used, so the series switches source once
    (observation, then forecast) and the switch instant is well defined. Returns that instant
    (end of the last observed hour, UTC), or ``None`` when no hour is observed yet.
    """
    rad_cols = [_COLUMNS[v] for v in RADIATION_VARS]
    sat = satellite.reindex(forecast_day.index)[rad_cols]
    complete = sat.notna().all(axis=1).to_numpy()
    n_obs = 0
    while n_obs < len(complete) and bool(complete[n_obs]):
        n_obs += 1
    out = forecast_day.copy()
    if n_obs > 0:
        out.iloc[:n_obs, [out.columns.get_loc(c) for c in rad_cols]] = sat.iloc[:n_obs].to_numpy()
    observed_until = None if n_obs == 0 else forecast_day.index[n_obs - 1] + pd.Timedelta(hours=1)
    return out, observed_until
