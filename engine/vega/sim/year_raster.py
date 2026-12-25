"""The published year by quarters of an hour, small enough for the web to draw it (ADR 0047).

``year.json`` has one row per day. ``year-raster.bin`` has the quarters behind those rows: price, PV
delivered, battery power, state of charge and curtailed PV, as 16-bit integers in the order signal,
day, quarter. ``year-raster.json`` says how to turn them into units.

Each column is a quarter of the local clock, so that noon is the same column all year. The day of
92 quarters leaves empty the hour that does not exist. In the day of 100, the raster has the first
02:00 to 02:45 and the header has the second one: nothing is lost and the totals still add up.

The year is simulated again with the same code as ``vega annual``. If its daily table is not the
published one, nothing is written.
"""

from __future__ import annotations

import gzip
import hashlib
import zlib
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from vega import __version__
from vega.artifacts import dumps_json, write_bytes, write_json
from vega.contracts import YearRaster, YearRun, parse
from vega.data.live_weather import MADRID_TZ, local_day_bounds_utc
from vega.defaults import (
    DEFAULT_ADR_DIR,
    DEFAULT_MARKET_CSV,
    DEFAULT_REGISTRY_DIR,
    DEFAULT_RUNS_DIR,
    DEFAULT_WEATHER_CSV,
)
from vega.registry.check import load_registry
from vega.sim.annual import DAY_COLUMNS, AnnualDetailedSimulation, simulate_year_detailed

RASTER_BIN = "year-raster.bin"
RASTER_JSON = "year-raster.json"
YEAR_JSON = "year.json"

QUARTERS_PER_DAY = 96
NODATA = int(np.iinfo(np.int16).min)
#: Hour of the clock that is skipped in spring and repeated in autumn (Europe/Madrid).
DST_COLUMNS = (8, 9, 10, 11)
_DT_H = 0.25  # literal-ok: a quarter of an hour (h)
#: ``year.json`` has three decimals.
_YEAR_DECIMALS = 3
_YEAR_ROUNDING = 0.5 / 10**_YEAR_DECIMALS
_FLOAT_NOISE = 1e-9


@dataclass(frozen=True)
class RasterSignal:
    key: str
    unit: str
    scale: float
    description: str


# One hundredth in every unit: exact for the prices of OMIE, and far below what a pixel shows.
_STEP = 0.01  # literal-ok: quantisation step of the raster
SIGNALS: tuple[RasterSignal, ...] = (
    RasterSignal("price_es_eur_per_mwh", "€/MWh", _STEP, "Day-ahead price of OMIE, Spain."),
    RasterSignal("p_pv_mw", "MW", _STEP, "PV power delivered, after curtailment."),
    RasterSignal(
        "p_bess_mw", "MW", _STEP, "Battery power: positive when it discharges, negative in charge."
    ),
    RasterSignal("soc_pct", "%", _STEP, "State of charge at the end of the quarter."),
    RasterSignal("p_pv_curtailed_mw", "MW", _STEP, "PV power available and not delivered."),
)


def quantise(values: np.ndarray, signal: RasterSignal) -> np.ndarray:
    """Nearest integer of each value; raises if any does not fit or is missing."""
    steps = np.rint(np.asarray(values, dtype=float) / signal.scale)
    limit = np.iinfo(np.int16).max
    if not (np.abs(steps) <= limit).all():
        raise ValueError(f"{signal.key} does not fit in 16 bits with a step of {signal.scale}")
    return steps.astype(np.int16)


def _day_columns(day: date) -> tuple[np.ndarray, np.ndarray]:
    """Column of each quarter of ``day`` and which ones are the second pass of a repeated hour."""
    start, end = local_day_bounds_utc(day)
    local = pd.date_range(start, end, freq="15min", inclusive="left").tz_convert(MADRID_TZ)
    columns = np.asarray(local.hour * 4 + local.minute // 15)
    return columns, np.asarray(pd.Index(columns).duplicated(keep="first"))


def encode(
    quarters: pd.DataFrame, start: date, end: date
) -> tuple[np.ndarray, list[dict[str, Any]], dict[str, float]]:
    """Raster ``[signal, day, quarter]``, the days whose clock changes and the largest errors."""
    n_days = (end - start).days + 1
    raster = np.full((len(SIGNALS), n_days, QUARTERS_PER_DAY), NODATA, dtype="<i2")
    ints = np.stack([quantise(quarters[s.key].to_numpy(), s) for s in SIGNALS])
    errors = {
        s.key: float(np.abs(ints[k] * s.scale - quarters[s.key].to_numpy()).max())
        for k, s in enumerate(SIGNALS)
    }
    dst_days: list[dict[str, Any]] = []
    position = 0
    for i in range(n_days):
        day = start + timedelta(days=i)
        columns, second = _day_columns(day)
        block = ints[:, position : position + len(columns)]
        if block.shape[1] != len(columns):
            raise ValueError(f"the year ends before {day}")
        position += len(columns)
        raster[:, i, columns[~second]] = block[:, ~second]
        if len(columns) != QUARTERS_PER_DAY:
            dst_days.append(
                {
                    "date_local": day.isoformat(),
                    "day_index": i,
                    "quarters": len(columns),
                    "columns": list(DST_COLUMNS),
                    "second_pass": {
                        s.key: [int(v) for v in block[k, second]] for k, s in enumerate(SIGNALS)
                    }
                    if second.any()
                    else None,
                }
            )
    if position != len(quarters):
        raise ValueError(f"{len(quarters)} quarters and the days have {position}")
    return raster, dst_days, errors


def decode(raw: bytes, header: dict[str, Any]) -> dict[str, list[np.ndarray]]:
    """Values of each signal by day, in the order of time (92, 96 or 100 of them)."""
    n_signals, n_days, n_columns = header["binary"]["shape"]
    raster = np.frombuffer(raw, dtype="<i2").reshape(n_signals, n_days, n_columns)
    dst = {d["day_index"]: d for d in header["time"]["dst_days"]}
    out: dict[str, list[np.ndarray]] = {}
    for k, signal in enumerate(header["signals"]):
        days: list[np.ndarray] = []
        for i in range(n_days):
            row = raster[k, i]
            change = dst.get(i)
            if change is not None and change["second_pass"] is None:
                row = np.delete(row, change["columns"])
            elif change is not None:
                after = change["columns"][-1] + 1
                row = np.insert(row, after, change["second_pass"][signal["key"]])
            if (row == header["binary"]["nodata"]).any():
                raise ValueError(f"{signal['key']} has empty quarters in day {i}")
            days.append(signal["offset"] + signal["scale"] * row.astype(float))
        out[signal["key"]] = days
    return out


def table_sha256(year: dict[str, Any]) -> str:
    """Hash of the daily table of ``year.json``: a new engine version does not change it."""
    table = {"dates": year["dates"], "days": {c: year["days"][c] for c in DAY_COLUMNS}}
    return hashlib.sha256(dumps_json(table, indent=None).encode("utf-8")).hexdigest()


def raster_problems(header: dict[str, Any], packed: bytes, year: dict[str, Any]) -> Iterator[str]:
    """What does not agree between the raster and the daily table of ``year.json``.

    Tolerance of a daily sum: half a step per value that enters it, plus the rounding of the table
    (VALIDATION §2.7).
    """
    try:
        raw = gzip.decompress(packed)
    except (OSError, EOFError, zlib.error) as exc:
        yield f"is not a gzip file ({type(exc).__name__})"
        return
    binary = header["binary"]
    if len(raw) != binary["raw_bytes"] or hashlib.sha256(raw).hexdigest() != binary["raw_sha256"]:
        yield "its bytes are not the ones of the header"
        return
    if len(raw) != 2 * int(np.prod(binary["shape"])):
        yield f"has {len(raw)} bytes and its shape is {binary['shape']}"
        return
    keys = [s["key"] for s in header["signals"]]
    if keys != [s.key for s in SIGNALS] or binary["shape"][0] != len(keys):
        yield f"has the signals {', '.join(keys)}"
        return
    if binary["shape"][1:] != [len(year["dates"]), QUARTERS_PER_DAY]:
        yield f"its shape is {binary['shape']} and year.json has {len(year['dates'])} days"
        return
    try:
        v = decode(raw, header)
    except (KeyError, IndexError, ValueError) as exc:
        yield f"cannot be decoded ({exc})"
        return

    half = {s["key"]: s["scale"] / 2 for s in header["signals"]}
    price, pv, bess = v["price_es_eur_per_mwh"], v["p_pv_mw"], v["p_bess_mw"]
    soc, curtailed = v["soc_pct"], v["p_pv_curtailed_mw"]
    h_pv, h_bess, h_cut = half["p_pv_mw"], half["p_bess_mw"], half["p_pv_curtailed_mw"]
    h_price, h_soc = half["price_es_eur_per_mwh"], half["soc_pct"]
    for i, day in enumerate(year["dates"]):
        energy = len(price[i]) * _DT_H
        checks = (
            ("pv_ac_available_mwh", (pv[i] + curtailed[i]).sum() * _DT_H, energy * (h_pv + h_cut)),
            ("pv_curtailed_mwh", curtailed[i].sum() * _DT_H, energy * h_cut),
            ("bess_discharged_mwh", bess[i].clip(min=0.0).sum() * _DT_H, energy * h_bess),
            ("bess_charged_mwh", -bess[i].clip(max=0.0).sum() * _DT_H, energy * h_bess),
            ("price_mean_eur_per_mwh", price[i].mean(), h_price),
            ("price_min_eur_per_mwh", price[i].min(), h_price),
            ("price_max_eur_per_mwh", price[i].max(), h_price),
            ("soc_end_pct", soc[i][-1], h_soc),
            ("soc_max_pct", soc[i].max(), h_soc),
        )
        for column, value, tolerance in checks:
            table = year["days"][column][i]
            if abs(value - table) > tolerance + _YEAR_ROUNDING + _FLOAT_NOISE:
                yield f"{column} of {day} is {value:.6g} and year.json says {table:.6g}"


@dataclass(frozen=True)
class DayGap:
    """One figure of one day of the year simulated again that is not the published one."""

    day: str
    column: str
    gap: float

    def __str__(self) -> str:
        return f"{self.column} of {self.day} by {self.gap:.3g}"


def simulate_published_year(
    *,
    year_json: Path = DEFAULT_RUNS_DIR / YEAR_JSON,
    weather_csv: Path = DEFAULT_WEATHER_CSV,
    market_csv: Path = DEFAULT_MARKET_CSV,
    registry_dir: Path = DEFAULT_REGISTRY_DIR,
    adr_dir: Path = DEFAULT_ADR_DIR,
) -> tuple[dict[str, Any], AnnualDetailedSimulation]:
    """The year of ``year_json`` as it was published, and the same year simulated now."""
    reg = load_registry(registry_dir, adr_dir)
    if not reg.ok:
        raise ValueError(f"Invalid registry: {[str(i) for i in reg.issues]}")
    text = year_json.read_text(encoding="utf-8")
    published = parse(YearRun, text).model_dump(mode="json")
    manifest = published["manifest"]
    if manifest["registry_hash"] != reg.registry_hash:
        raise ValueError(f"{year_json.name} was made with another registry: run `vega annual`")
    start = date.fromisoformat(manifest["period_start_local"])
    end = date.fromisoformat(manifest["period_end_local"])
    return published, simulate_year_detailed(
        weather_h=pd.read_csv(weather_csv, index_col="interval_start_utc", parse_dates=True),
        prices_df=pd.read_csv(market_csv, index_col="timestamp_utc", parse_dates=True),
        start=start,
        end=end,
        reg=reg,
    )


def day_gaps(published: dict[str, Any], sim: AnnualDetailedSimulation) -> list[DayGap]:
    """Daily figures of ``sim`` that are not the published ones, beyond their rounding."""
    # Two roundings of the same figure can differ in the last decimal between platforms.
    tolerance = 2 * _YEAR_ROUNDING + _FLOAT_NOISE
    gaps: list[DayGap] = []
    for column in DAY_COLUMNS:
        again = sim.days[column].round(_YEAR_DECIMALS).to_numpy()
        table = np.asarray(published["days"][column], dtype=float)
        if len(again) != len(table):
            raise ValueError(f"the year simulated now has {len(again)} days, not {len(table)}")
        gap = np.abs(again - table)
        gaps.extend(
            DayGap(published["dates"][i], column, float(gap[i]))
            for i in np.flatnonzero(~(gap <= tolerance))
        )
    return gaps


def build_year_raster(
    *,
    year_json: Path = DEFAULT_RUNS_DIR / YEAR_JSON,
    weather_csv: Path = DEFAULT_WEATHER_CSV,
    market_csv: Path = DEFAULT_MARKET_CSV,
    registry_dir: Path = DEFAULT_REGISTRY_DIR,
    adr_dir: Path = DEFAULT_ADR_DIR,
) -> tuple[dict[str, Any], bytes]:
    """Header and gzip file of the year of ``year_json``; raises if it cannot be repeated."""
    published, sim = simulate_published_year(
        year_json=year_json,
        weather_csv=weather_csv,
        market_csv=market_csv,
        registry_dir=registry_dir,
        adr_dir=adr_dir,
    )
    gaps = day_gaps(published, sim)
    if gaps:
        raise ValueError(
            "the year simulated now is not the published one: " + "; ".join(map(str, gaps[:10]))
        )
    return pack_year(published, sim, year_file=year_json.name)


def pack_year(
    published: dict[str, Any], sim: AnnualDetailedSimulation, *, year_file: str = YEAR_JSON
) -> tuple[dict[str, Any], bytes]:
    """Header and gzip file of the quarters of ``sim``; raises if they do not add up."""
    manifest = published["manifest"]
    start = date.fromisoformat(manifest["period_start_local"])
    end = date.fromisoformat(manifest["period_end_local"])
    raster, dst_days, errors = encode(sim.quarters, start, end)
    raw = raster.tobytes()
    header: dict[str, Any] = {
        "schema_version": 1,
        "fictional_plant_disclaimer": manifest["fictional_plant_disclaimer"],
        "engine_version": __version__,
        "registry_hash": manifest["registry_hash"],
        "year": {
            "file": year_file,
            "table_sha256": table_sha256(published),
            "period_start_local": start.isoformat(),
            "period_end_local": end.isoformat(),
        },
        "binary": {
            "file": RASTER_BIN,
            "compression": "gzip",
            "raw_sha256": hashlib.sha256(raw).hexdigest(),
            "raw_bytes": len(raw),
            "dtype": "int16",
            "byte_order": "little",
            "nodata": NODATA,
            "order": ["signal", "day", "quarter"],
            "shape": list(raster.shape),
        },
        "time": {
            "timezone": "Europe/Madrid",
            "quarter_min": 15,
            "columns": (
                "Quarter of the local clock: column c starts 15 * c minutes after 00:00; row d is "
                "period_start_local + d days."
            ),
            "dst_days": dst_days,
        },
        "signals": [
            {
                "key": s.key,
                "unit": s.unit,
                "description": s.description,
                "scale": s.scale,
                "offset": 0.0,
                "min": round(float(sim.quarters[s.key].min()), _YEAR_DECIMALS) + 0.0,
                "max": round(float(sim.quarters[s.key].max()), _YEAR_DECIMALS) + 0.0,
                "max_error": round(errors[s.key], 6),
            }
            for s in SIGNALS
        ],
    }
    packed = gzip.compress(raw, 9, mtime=0)
    problems = list(raster_problems(header, packed, published))
    if problems:
        raise ValueError(f"the raster does not add up to {year_file}: {problems[0]}")
    return header, packed


def write_year_raster(
    header: dict[str, Any], packed: bytes, *, out_dir: Path = DEFAULT_RUNS_DIR
) -> tuple[Path, Path]:
    """Write ``year-raster.bin`` and then the header that describes it."""
    binary = write_bytes(out_dir / RASTER_BIN, packed)
    return binary, write_json(out_dir / RASTER_JSON, header, contract=YearRaster)
