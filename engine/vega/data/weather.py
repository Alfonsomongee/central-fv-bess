"""Open-Meteo Historical Weather API client and parser (UTC, ERA5/IFS reanalysis).

Open-Meteo ``shortwave_radiation`` (GHI), ``direct_normal_irradiance`` (DNI) and
``diffuse_radiation`` (DHI) at timestamp ``t`` are the **mean over the preceding hour**
``[t - 1 h, t]``. This module indexes each hourly row by ``interval_start_utc = t - 1 h``
so every local-time window check and Ineichen clear-sky hourly average aligns exactly.

References:
    [open-meteo] Historical Weather API
"""

from __future__ import annotations

import json
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import pandas as pd
import requests

OPEN_METEO_ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"
_HOURLY_VARS = (
    "shortwave_radiation",
    "direct_normal_irradiance",
    "diffuse_radiation",
    "temperature_2m",
    "wind_speed_10m",
)
_USER_AGENT = "vega-del-guadiana-sim/0.0.0 (+https://github.com/Alfonsomongee/central-fv-bess)"


def parse_open_meteo_hourly(payload: dict[str, Any]) -> tuple[pd.DataFrame, float]:
    """Parse an Open-Meteo Archive JSON payload (requested in UTC) into a DataFrame.

    Returns ``(df, elevation_m)`` where ``df`` is indexed by ``interval_start_utc``
    (start of the 1-hour averaging window ``[t - 1 h, t]``).
    """
    if "hourly" not in payload:
        raise ValueError("Open-Meteo payload missing 'hourly' section")
    hourly = payload["hourly"]
    if payload.get("utc_offset_seconds", 0) != 0:
        raise ValueError(
            f"Expected UTC Open-Meteo payload (utc_offset_seconds=0), got "
            f"{payload.get('utc_offset_seconds')}"
        )

    times_end_utc = pd.to_datetime(hourly["time"], utc=True)
    # Open-Meteo radiation variables at timestamp t are the mean over [t - 1 h, t].
    interval_start_utc = times_end_utc - pd.Timedelta(hours=1)

    df = pd.DataFrame(
        {
            "ghi_w_per_m2": [float(v) for v in hourly["shortwave_radiation"]],
            "dni_w_per_m2": [float(v) for v in hourly["direct_normal_irradiance"]],
            "dhi_w_per_m2": [float(v) for v in hourly["diffuse_radiation"]],
            "temp_air_c": [float(v) for v in hourly["temperature_2m"]],
            "wind_speed_m_per_s": [float(v) for v in hourly["wind_speed_10m"]],
        },
        index=pd.DatetimeIndex(interval_start_utc, name="interval_start_utc"),
    )
    elevation_m = float(payload.get("elevation", 0.0))
    return df.sort_index(), elevation_m


def fetch_open_meteo_hourly(
    *,
    latitude_deg: float,
    longitude_deg: float,
    start_date: date,
    end_date: date,
    cache_dir: Path,
    refresh: bool = False,
    timeout_s: float = 30.0,  # literal-ok: HTTP timeout
) -> tuple[pd.DataFrame, float]:
    """Fetch (or read from local gitignored cache) UTC hourly weather for ``[start, end]``.

    Requests 1 day of padding on each side in UTC so every local Europe/Madrid hour of
    ``[start_date, end_date]`` is covered cleanly across UTC+1/UTC+2 offsets.
    """
    if end_date < start_date:
        raise ValueError(f"end_date {end_date} < start_date {start_date}")

    pad_start = start_date - timedelta(days=1)
    pad_end = end_date + timedelta(days=1)

    om_dir = cache_dir / "open_meteo"
    om_dir.mkdir(parents=True, exist_ok=True)
    cache_file = om_dir / (
        f"archive_{latitude_deg:.4f}_{longitude_deg:.4f}_{pad_start}_{pad_end}.json"
    )

    if cache_file.is_file() and not refresh:
        payload = json.loads(cache_file.read_text(encoding="utf-8"))
    else:
        params: dict[str, str | float] = {
            "latitude": latitude_deg,
            "longitude": longitude_deg,
            "start_date": pad_start.isoformat(),
            "end_date": pad_end.isoformat(),
            "hourly": ",".join(_HOURLY_VARS),
            "wind_speed_unit": "ms",
            "timezone": "UTC",
        }
        resp = requests.get(
            OPEN_METEO_ARCHIVE_URL,
            params=params,
            headers={"User-Agent": _USER_AGENT},
            timeout=timeout_s,
        )
        resp.raise_for_status()
        payload = resp.json()
        cache_file.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    return parse_open_meteo_hourly(payload)
