"""Read PVGIS 5.3 (JRC) JSON responses stored under ``data/weather/pvgis/`` (ADR 0007).

Only reads local files; the download commands are documented in that folder's ``SOURCE.md``.

References:
    [pvgis-5.3] respuestas guardadas de TMY y PVcalc
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pandas as pd

TMY_REFERENCE_YEAR = 2019  # literal-ok: non-leap year onto which the TMY months are mapped


def load_pvgis_tmy_hourly(path: Path) -> tuple[pd.DataFrame, float]:
    """Return the PVGIS TMY as hourly weather in ``vega.pv`` format, plus site elevation (m).

    PVGIS stamps each hourly irradiance value at ``hh:00`` while it represents the instant
    ``hh:00 + irradiance_time_offset``; it is treated here as the average of the hour centred on
    that instant (interval start = stamp + offset - 30 min). TMY months come from different
    years and are mapped onto one non-leap year so the series is continuous.
    """
    doc: dict[str, Any] = json.loads(path.read_text(encoding="utf-8"))
    offset_h = float(doc["inputs"]["location"]["irradiance_time_offset"])
    elevation_m = float(doc["inputs"]["location"]["elevation"])
    rows = doc["outputs"]["tmy_hourly"]
    stamps = pd.to_datetime([r["time(UTC)"] for r in rows], format="%Y%m%d:%H%M", utc=True)
    index = pd.DatetimeIndex([t.replace(year=TMY_REFERENCE_YEAR) for t in stamps])
    weather = pd.DataFrame(
        {
            "ghi_w_per_m2": [float(r["G(h)"]) for r in rows],
            "dni_w_per_m2": [float(r["Gb(n)"]) for r in rows],
            "dhi_w_per_m2": [float(r["Gd(h)"]) for r in rows],
            "temp_air_c": [float(r["T2m"]) for r in rows],
            "wind_speed_m_per_s": [float(r["WS10m"]) for r in rows],
        },
        index=index,
    ).sort_index()
    shifted = weather.index + pd.Timedelta(hours=offset_h) - pd.Timedelta(minutes=30)
    weather.index = pd.DatetimeIndex(shifted.round("min"), name="interval_start_utc")
    return weather, elevation_m


def load_pvgis_pvcalc(path: Path) -> dict[str, Any]:
    """Return a stored PVGIS ``PVcalc`` JSON response."""
    doc: dict[str, Any] = json.loads(path.read_text(encoding="utf-8"))
    return doc
