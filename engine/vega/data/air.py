"""Air of a real day (ADR 0047): clouds by height, wind, humidity, visibility, rain, dust, aerosol.

It explains the day and dresses the scene. The PV model does not read any of it.

Two Open-Meteo requests, apart from the ones of the model so that they cannot change it: the
Forecast API (https://open-meteo.com/en/docs) and the Air Quality API, which serves the CAMS
forecasts of Copernicus (https://open-meteo.com/en/docs/air-quality-api). Everything here is the
output of a weather or composition model; nothing is an observation.

Values are given at the hour, as the provider does: gusts are the maximum and precipitation the sum
of the hour that ends there, and the rest is the state of that instant. No value is interpolated.

References:
    [open-meteo] Forecast API y Air Quality API
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from typing import Any, Literal

import pandas as pd

from vega.data.live_weather import FORECAST_URL, Fetcher, local_day_bounds_utc

AIR_QUALITY_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"

ValidTime = Literal["instant", "preceding_hour_max", "preceding_hour_sum"]


@dataclass(frozen=True)
class AirSignal:
    """One published signal: its name at the provider and what its value means."""

    key: str
    variable: str
    unit: str
    valid_time: ValidTime
    #: A value outside is a data fault, not weather.
    bounds: tuple[float, float]


WEATHER_SIGNALS: tuple[AirSignal, ...] = (
    AirSignal("cloud_cover_low_pct", "cloud_cover_low", "%", "instant", (0.0, 100.0)),
    AirSignal("cloud_cover_mid_pct", "cloud_cover_mid", "%", "instant", (0.0, 100.0)),
    AirSignal("cloud_cover_high_pct", "cloud_cover_high", "%", "instant", (0.0, 100.0)),
    AirSignal("wind_speed_m_per_s", "wind_speed_10m", "m/s", "instant", (0.0, 100.0)),
    AirSignal("wind_direction_deg", "wind_direction_10m", "°", "instant", (0.0, 360.0)),
    AirSignal("wind_gust_m_per_s", "wind_gusts_10m", "m/s", "preceding_hour_max", (0.0, 100.0)),
    AirSignal("relative_humidity_pct", "relative_humidity_2m", "%", "instant", (0.0, 100.0)),
    AirSignal("visibility_m", "visibility", "m", "instant", (0.0, 1e6)),
    AirSignal("precipitation_mm", "precipitation", "mm", "preceding_hour_sum", (0.0, 1000.0)),
)
AIR_QUALITY_SIGNALS: tuple[AirSignal, ...] = (
    AirSignal("dust_ug_per_m3", "dust", "µg/m³", "instant", (0.0, 1e6)),
    AirSignal("aerosol_optical_depth_ratio", "aerosol_optical_depth", "1", "instant", (0.0, 100.0)),
)


class IncompleteAnswerError(ValueError):
    """The provider answered, but not the hours of the day."""


def hours_of_day(day: date) -> pd.DatetimeIndex:
    """On-the-hour UTC instants from one local midnight to the next, both included."""
    start, end = local_day_bounds_utc(day)
    return pd.date_range(start, end, freq="1h", name="timestamp_utc")


def fetch_air(
    url: str,
    signals: tuple[AirSignal, ...],
    day: date,
    *,
    latitude_deg: float,
    longitude_deg: float,
    fetch: Fetcher,
) -> pd.DataFrame:
    """Hourly values of ``signals`` for local ``day`` (columns are the published keys)."""
    hours = hours_of_day(day)
    params: dict[str, str | float] = {
        "latitude": latitude_deg,
        "longitude": longitude_deg,
        "timezone": "UTC",
        "hourly": ",".join(s.variable for s in signals),
        "start_date": hours[0].date().isoformat(),
        "end_date": hours[-1].date().isoformat(),
    }
    if url == FORECAST_URL:
        params["wind_speed_unit"] = "ms"
    return parse_air(fetch(url, params), signals, day)


def parse_air(payload: dict[str, Any], signals: tuple[AirSignal, ...], day: date) -> pd.DataFrame:
    """The hours of ``day`` in a UTC payload; raises if any is missing or impossible."""
    if payload.get("error"):
        raise ValueError(f"Open-Meteo error: {payload.get('reason')}")
    if payload.get("utc_offset_seconds", 0) != 0:
        raise ValueError("Expected a UTC Open-Meteo payload (utc_offset_seconds=0)")
    hourly = payload.get("hourly")
    if not isinstance(hourly, dict) or not {"time", *(s.variable for s in signals)} <= set(hourly):
        raise ValueError("Open-Meteo payload without the variables asked for")
    frame = pd.DataFrame(
        {
            s.key: [float("nan") if x is None else float(x) for x in hourly[s.variable]]
            for s in signals
        },
        index=pd.to_datetime(hourly["time"], utc=True),
    ).reindex(hours_of_day(day))
    missing = frame.columns[frame.isna().any()]
    if len(missing):
        raise IncompleteAnswerError(f"hours missing in {', '.join(missing)}")
    for s in signals:
        low, high = s.bounds
        if not frame[s.key].between(low, high).all():
            raise ValueError(f"{s.key} outside plausible range [{low:g}, {high:g}]")
    return frame
