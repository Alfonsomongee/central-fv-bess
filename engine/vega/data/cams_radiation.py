"""CAMS solar radiation time-series (Copernicus ADS): an independent check of the input GHI.

The request is the one the dataset's download form generates
(``https://ads.atmosphere.copernicus.eu/datasets/cams-solar-radiation-timeseries``, read
2026-12-17) for both sky types, 15-minute steps, universal time and CSV::

    {"sky_type": "observed_cloud", "location": {"longitude": ..., "latitude": ...},
     "altitude": ["-999"], "date": ["YYYY-MM-DD/YYYY-MM-DD"], "time_step": "15minute",
     "time_reference": "universal_time", "data_format": "csv"}

It is sent with ``cdsapi`` (the client the ADS documents; the REST API is «not supported»; ADR
0040). The ADS gives irradiation in Wh/m² per step, with the time stamping the END of the period.
The CSV column layout is not documented on the page: ``parse_csv`` reads the last ``#`` comment
line as the header and checks the columns it needs (OPEN_QUESTIONS).

References:
    [cams-radiation] CAMS solar radiation time-series
"""

from __future__ import annotations

import io
from datetime import date
from pathlib import Path
from typing import Any

import pandas as pd

from vega.data.secrets import require_key

DATASET = "cams-solar-radiation-timeseries"
KEY_ENV = "CAMS_ADS_KEY"
URL_ENV = "CAMS_ADS_URL"
DEFAULT_URL = "https://ads.atmosphere.copernicus.eu/api"
# The form's value for «altitude not given»: the service then uses its own terrain height.
UNKNOWN_ALTITUDE = "-999"

# CAMS column -> project column (mean irradiance over the step, W/m²).
COLUMNS: dict[str, str] = {
    "GHI": "ghi_w_per_m2",
    "Clear sky GHI": "ghi_clear_w_per_m2",
    "DHI": "dhi_w_per_m2",
    "BNI": "dni_w_per_m2",
}


class CamsError(RuntimeError):
    """The CSV does not have the layout the parser expects."""


def build_request(
    latitude_deg: float, longitude_deg: float, start: date, end: date
) -> dict[str, Any]:
    return {
        "sky_type": "observed_cloud",
        "location": {"longitude": longitude_deg, "latitude": latitude_deg},
        "altitude": [UNKNOWN_ALTITUDE],
        "date": [f"{start.isoformat()}/{end.isoformat()}"],
        "time_step": "15minute",
        "time_reference": "universal_time",
        "data_format": "csv",
    }


def parse_csv(text: str) -> pd.DataFrame:
    """CAMS CSV -> ``interval_start_utc`` plus the ``COLUMNS`` in W/m² (mean over the step)."""
    lines = text.splitlines()
    header_idx = max((i for i, ln in enumerate(lines) if ln.startswith("#")), default=-1)
    if header_idx < 0:
        raise CamsError("no '#' header line")
    header = [c.strip() for c in lines[header_idx].lstrip("#").split(";")]
    body = "\n".join(ln for ln in lines[header_idx + 1 :] if ln.strip())
    df = pd.read_csv(io.StringIO(body), sep=";", header=None, names=header)
    period_col = next((c for c in header if c.lower().startswith("observation period")), None)
    missing = [c for c in COLUMNS if c not in df.columns]
    if period_col is None or missing:
        raise CamsError(f"unexpected columns {header}; missing {missing or ['Observation period']}")
    bounds = df[period_col].astype(str).str.split("/", n=1, expand=True)
    start = pd.to_datetime(bounds[0], utc=True)
    end = pd.to_datetime(bounds[1], utc=True)
    hours = (end - start).dt.total_seconds() / 3600  # literal-ok: seconds per hour
    out = pd.DataFrame({"interval_start_utc": start})
    for src, dst in COLUMNS.items():
        out[dst] = pd.to_numeric(df[src], errors="coerce") / hours
    return out.reset_index(drop=True)


def fetch(
    latitude_deg: float, longitude_deg: float, start: date, end: date, target: Path
) -> pd.DataFrame:
    """Download the CSV to ``target`` with ``cdsapi`` (extra ``validation``) and parse it."""
    try:
        import cdsapi  # type: ignore[import-not-found,import-untyped,unused-ignore]
    except ImportError as exc:  # pragma: no cover - depends on the installed extras
        raise CamsError("install the 'validation' extra: uv sync --extra validation") from exc
    import os

    client = cdsapi.Client(
        url=os.environ.get(URL_ENV, DEFAULT_URL),
        key=require_key(KEY_ENV),
        quiet=True,
        progress=False,
    )
    target.parent.mkdir(parents=True, exist_ok=True)
    client.retrieve(DATASET, build_request(latitude_deg, longitude_deg, start, end)).download(
        str(target)
    )
    return parse_csv(target.read_text(encoding="utf-8"))
