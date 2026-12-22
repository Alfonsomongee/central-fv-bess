"""Interannual PV variability from PVGIS 5.3 ``seriescalc`` (2005-2023) and local horizon (B3).

Three hourly series for the site are downloaded once (``--prepare``) and reduced to one row per
calendar year in ``data/weather/pvgis/pvgis_seriescalc_merida_annual.csv``:

- global horizontal irradiation (fixed plane, slope 0);
- specific yield of a horizontal N-S single-axis tracker with the registry loss chain, with the
  DEM horizon (``usehorizon=1``) and without it (``usehorizon=0``).

``build_interannual`` turns that table into ``apps/web/public/validation/pvgis_interannual.json``:
P10/P50/P90 yield, coefficient of variation, horizon loss and where the reference year's
irradiation (Open-Meteo ERA5, a different dataset) falls in the PVGIS distribution.

References:
    [pvgis-5.3] PVGIS 5.3, JRC (SARAH3 radiation, ERA5 meteorology)
    [open-meteo] Open-Meteo historical weather (reference year)
    [hersbach2020] ERA5, the reanalysis behind Open-Meteo and PVGIS meteorology
"""

from __future__ import annotations

import csv
import hashlib
import json
from collections import defaultdict
from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import numpy as np
from pydantic import BaseModel, ConfigDict, Field

from vega import __version__
from vega.data.http import RetryPolicy, get_json
from vega.registry.check import REPO_ROOT, Registry

PVGIS_DIR = REPO_ROOT / "data" / "weather" / "pvgis"
ANNUAL_CSV = PVGIS_DIR / "pvgis_seriescalc_merida_annual.csv"
REQUESTS_JSON = PVGIS_DIR / "pvgis_seriescalc_requests.json"
DEFAULT_INTERANNUAL_JSON_PATH = (
    REPO_ROOT / "apps" / "web" / "public" / "validation" / "pvgis_interannual.json"
)
SERIESCALC_URL = "https://re.jrc.ec.europa.eu/api/v5_3/seriescalc"
#: PVGIS-SARAH3 coverage served by API 5.3 (``inputs.meteo_data.year_min/max`` of the response).
START_YEAR = 2005
END_YEAR = 2023
ANNUAL_COLUMNS = (
    "year",
    "hours",
    "ghi_kwh_per_m2",
    "yield_kwh_per_kwp",
    "yield_no_horizon_kwh_per_kwp",
)

_W_TO_KW = 1e-3  # literal-ok: unit conversion W -> kW (hourly sums of W/m2 or W/kWp)

Fetch = Callable[[str, dict[str, str | float | int]], dict[str, Any]]


def _pct(reg: Registry, key: str) -> float:
    value = reg.parameters[key].value
    if not isinstance(value, int | float) or isinstance(value, bool):
        raise TypeError(f"{key} is not numeric")
    return float(value) / 100.0


def system_loss_pct(reg: Registry) -> float:
    """Lumped PVGIS ``loss`` equal to the registry DC losses and inverter efficiency (ADR 0007)."""
    chain = (
        (1.0 - _pct(reg, "pv.dc_soiling_loss_pct"))
        * (1.0 - _pct(reg, "pv.dc_mismatch_loss_pct"))
        * (1.0 - _pct(reg, "pv.dc_wiring_loss_pct"))
        * (1.0 - _pct(reg, "pv.dc_availability_loss_pct"))
        * _pct(reg, "pv.inverter_efficiency_pct")
    )
    return round((1.0 - chain) * 100.0, 2)


def seriescalc_requests(reg: Registry) -> dict[str, dict[str, str | float | int]]:
    """The three ``seriescalc`` queries, keyed by the annual column they feed."""
    base: dict[str, str | float | int] = {
        "lat": float(reg.parameters["site.latitude_deg"].value),
        "lon": float(reg.parameters["site.longitude_deg"].value),
        "startyear": START_YEAR,
        "endyear": END_YEAR,
        "outputformat": "json",
    }
    tracker: dict[str, str | float | int] = {
        **base,
        "pvcalculation": 1,
        "peakpower": 1,
        "loss": system_loss_pct(reg),
        "pvtechchoice": "crystSi",
        "mountingplace": "free",
        "trackingtype": 1,
    }
    return {
        "ghi_kwh_per_m2": {**base, "angle": 0, "aspect": 0, "usehorizon": 0},
        "yield_kwh_per_kwp": {**tracker, "usehorizon": 1},
        "yield_no_horizon_kwh_per_kwp": {**tracker, "usehorizon": 0},
    }


def request_url(params: dict[str, str | float | int]) -> str:
    query = "&".join(f"{k}={v}" for k, v in params.items())
    return f"{SERIESCALC_URL}?{query}"


def annual_sums(payload: dict[str, Any], field: str) -> dict[int, tuple[int, float]]:
    """Hours and sum (kWh per m2 or per kWp) of one hourly field, per calendar year."""
    hourly = payload["outputs"]["hourly"]
    out: dict[int, list[float]] = defaultdict(lambda: [0.0, 0.0])
    for row in hourly:
        year = int(str(row["time"])[:4])
        out[year][0] += 1
        out[year][1] += float(row[field]) * _W_TO_KW
    return {y: (int(h), s) for y, (h, s) in sorted(out.items())}


def _default_fetch(url: str, params: dict[str, str | float | int]) -> dict[str, Any]:
    # 19 years of hourly data: PVGIS needs minutes, not seconds, to answer.
    return get_json(url, params, policy=RetryPolicy(timeout_s=300.0))  # literal-ok: timeout (s)


def prepare_annual_table(
    reg: Registry,
    *,
    fetch: Fetch = _default_fetch,
    out_csv: Path = ANNUAL_CSV,
    requests_json: Path = REQUESTS_JSON,
) -> Path:
    """Download the three series, reduce them per year and record the requests with SHA-256."""
    queries = seriescalc_requests(reg)
    sums: dict[str, dict[int, tuple[int, float]]] = {}
    record: list[dict[str, Any]] = []
    for column, params in queries.items():
        payload = fetch(SERIESCALC_URL, params)
        meteo = payload["inputs"]["meteo_data"]
        if (meteo["year_min"], meteo["year_max"]) != (START_YEAR, END_YEAR):
            raise ValueError(f"unexpected PVGIS coverage {meteo['year_min']}..{meteo['year_max']}")
        field = "G(i)" if column == "ghi_kwh_per_m2" else "P"
        sums[column] = annual_sums(payload, field)
        raw = json.dumps(payload, sort_keys=True).encode("utf-8")
        record.append(
            {
                "column": column,
                "url": request_url(params),
                "radiation_db": meteo["radiation_db"],
                "meteo_db": meteo["meteo_db"],
                "hours": len(payload["outputs"]["hourly"]),
                "sha256_sorted_json": hashlib.sha256(raw).hexdigest(),
            }
        )

    years = sorted(sums["ghi_kwh_per_m2"])
    out_csv.parent.mkdir(parents=True, exist_ok=True)
    with out_csv.open("w", encoding="utf-8", newline="\n") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(ANNUAL_COLUMNS)
        for year in years:
            hours = sums["ghi_kwh_per_m2"][year][0]
            for column in ("yield_kwh_per_kwp", "yield_no_horizon_kwh_per_kwp"):
                if sums[column][year][0] != hours:
                    raise ValueError(f"{year}: series have different hour counts")
            writer.writerow(
                [
                    year,
                    hours,
                    f"{sums['ghi_kwh_per_m2'][year][1]:.2f}",
                    f"{sums['yield_kwh_per_kwp'][year][1]:.2f}",
                    f"{sums['yield_no_horizon_kwh_per_kwp'][year][1]:.2f}",
                ]
            )
    requests_json.write_text(
        json.dumps(
            {
                "retrieved_utc": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
                "requests": record,
            },
            indent=2,
            ensure_ascii=False,
        )
        + "\n",
        encoding="utf-8",
        newline="\n",
    )
    return out_csv


class InterannualYear(BaseModel):
    model_config = ConfigDict(extra="forbid")

    year: int
    hours: int = Field(gt=0)
    ghi_kwh_per_m2: float = Field(gt=0.0)
    yield_kwh_per_kwp: float = Field(gt=0.0)
    yield_no_horizon_kwh_per_kwp: float = Field(gt=0.0)


class InterannualStats(BaseModel):
    """P50 is the median; P90 is the yield exceeded in nine years out of ten (10th percentile)."""

    model_config = ConfigDict(extra="forbid")

    years_count: int = Field(gt=0)
    yield_mean_kwh_per_kwp: float
    yield_p50_kwh_per_kwp: float
    yield_p90_kwh_per_kwp: float
    yield_p10_kwh_per_kwp: float
    yield_min_kwh_per_kwp: float
    yield_max_kwh_per_kwp: float
    yield_cv_pct: float = Field(ge=0.0)
    ghi_mean_kwh_per_m2: float
    ghi_min_kwh_per_m2: float
    ghi_max_kwh_per_m2: float
    horizon_loss_pct: float


class ReferenceYear(BaseModel):
    """The simulated year's irradiation, from a different dataset than PVGIS (ERA5 vs SARAH3)."""

    model_config = ConfigDict(extra="forbid")

    period_start_local: str
    period_end_local: str
    ghi_kwh_per_m2: float = Field(gt=0.0)
    source: str
    pvgis_years_below: int = Field(ge=0)
    pvgis_percentile_pct: float = Field(ge=0.0, le=100.0)


class InterannualManifest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    artifact_id: str = "pvgis-interannual"
    engine_version: str
    registry_hash: str
    pvgis_retrieved_utc: str
    pvgis_requests: list[dict[str, Any]]
    system_loss_pct: float
    attribution: str
    model_scope: str


class InterannualArtifact(BaseModel):
    model_config = ConfigDict(extra="forbid")

    manifest: InterannualManifest
    years: list[InterannualYear]
    stats: InterannualStats
    reference_year: ReferenceYear


def load_annual_table(path: Path = ANNUAL_CSV) -> list[InterannualYear]:
    with path.open(encoding="utf-8") as f:
        return [
            InterannualYear(
                year=int(r["year"]),
                hours=int(r["hours"]),
                ghi_kwh_per_m2=float(r["ghi_kwh_per_m2"]),
                yield_kwh_per_kwp=float(r["yield_kwh_per_kwp"]),
                yield_no_horizon_kwh_per_kwp=float(r["yield_no_horizon_kwh_per_kwp"]),
            )
            for r in csv.DictReader(f)
        ]


def reference_year_ghi(weather_csv: Path) -> tuple[str, str, float]:
    """First and last local date and annual GHI (kWh/m2) of the hourly reference-year CSV."""
    total_w = 0.0
    first = last = ""
    with weather_csv.open(encoding="utf-8") as f:
        for row in csv.DictReader(f):
            total_w += float(row["ghi_w_per_m2"])
            stamp = row["interval_start_utc"]
            first = first or stamp
            last = stamp
    return first, last, total_w * _W_TO_KW


def _local_date(stamp_utc: str) -> str:
    """``YYYY-MM-DD`` in Europe/Madrid of an ISO UTC timestamp (``...Z``)."""
    moment = datetime.fromisoformat(stamp_utc.replace("Z", "+00:00"))
    return moment.astimezone(ZoneInfo("Europe/Madrid")).date().isoformat()


def build_interannual(
    reg: Registry,
    *,
    years: list[InterannualYear],
    requests_meta: dict[str, Any],
    reference: tuple[str, str, float],
) -> InterannualArtifact:
    if not years:
        raise ValueError("no PVGIS years")
    expected = list(range(START_YEAR, END_YEAR + 1))
    if [y.year for y in years] != expected:
        raise ValueError(f"PVGIS years must be {START_YEAR}..{END_YEAR} without gaps")
    yields = np.array([y.yield_kwh_per_kwp for y in years])
    no_horizon = np.array([y.yield_no_horizon_kwh_per_kwp for y in years])
    ghi = np.array([y.ghi_kwh_per_m2 for y in years])
    stats = InterannualStats(
        years_count=len(years),
        yield_mean_kwh_per_kwp=round(float(yields.mean()), 1),
        yield_p50_kwh_per_kwp=round(float(np.percentile(yields, 50)), 1),
        yield_p90_kwh_per_kwp=round(float(np.percentile(yields, 10)), 1),
        yield_p10_kwh_per_kwp=round(float(np.percentile(yields, 90)), 1),
        yield_min_kwh_per_kwp=round(float(yields.min()), 1),
        yield_max_kwh_per_kwp=round(float(yields.max()), 1),
        # Population standard deviation (ddof=0) of the 19 years, stated in the artifact docs.
        yield_cv_pct=round(float(yields.std(ddof=0) / yields.mean() * 100.0), 2),
        ghi_mean_kwh_per_m2=round(float(ghi.mean()), 1),
        ghi_min_kwh_per_m2=round(float(ghi.min()), 1),
        ghi_max_kwh_per_m2=round(float(ghi.max()), 1),
        horizon_loss_pct=round(float((1.0 - yields.sum() / no_horizon.sum()) * 100.0), 3),
    )
    start_utc, end_utc, ref_ghi = reference
    start = _local_date(start_utc)
    end = _local_date(end_utc)
    below = int((ghi < ref_ghi).sum())
    ref = ReferenceYear(
        period_start_local=start,
        period_end_local=end,
        ghi_kwh_per_m2=round(ref_ghi, 1),
        source="Open-Meteo Historical Weather API (ERA5 / IFS)",
        pvgis_years_below=below,
        pvgis_percentile_pct=round(below / len(years) * 100.0, 1),
    )
    manifest = InterannualManifest(
        engine_version=__version__,
        registry_hash=reg.registry_hash,
        pvgis_retrieved_utc=str(requests_meta["retrieved_utc"]),
        pvgis_requests=list(requests_meta["requests"]),
        system_loss_pct=system_loss_pct(reg),
        # Exact attribution required by PVGIS (DATA_LICENSES.md), with its en dash.
        attribution=(
            "Data and calculations based on PVGIS \u2013 © European Union, Joint Research Centre"
        ),
        model_scope=(
            "PVGIS 5.3 seriescalc for an isolated horizontal N-S tracker (c-Si, lumped loss equal "
            "to the registry chain). Not the plant model: it measures how much a year varies, not "
            "the plant's yield. The reference year uses ERA5 via Open-Meteo, not SARAH3."
        ),
    )
    return InterannualArtifact(manifest=manifest, years=years, stats=stats, reference_year=ref)


def write_interannual(artifact: InterannualArtifact, out: Path) -> Path:
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(
        json.dumps(artifact.model_dump(mode="json"), ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
        newline="\n",
    )
    InterannualArtifact.model_validate_json(out.read_text(encoding="utf-8"))
    return out
