"""Curtailment by technical restrictions: the MERIDA 220 kV ERNI scenario (ADR 0029).

A contrast scenario on top of the real year, never a claim of grid connection: the POI of the plant
is fictitious (ADR 0002). Red Electrica publishes per node and month the renewable energy that could
not be integrated (ERNI) as a share of the renewable day-ahead schedule. No hourly profile is
published, so each month gets one export limit, calibrated so that the PV-only plant loses that
share of its energy; the hybrid then runs the same 48 h MILP knowing the limit.

References:
    [open-meteo] meteorología
    [hersbach2020] ERA5, base de la meteorología histórica de Open-Meteo
    [omie-marginal] precios del mercado diario
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from vega import __version__
from vega.data.live_weather import MADRID_TZ, local_day_bounds_utc
from vega.market import ArbitrageConfig
from vega.pv import simulate_pv
from vega.registry.check import (
    DEFAULT_ADR_DIR,
    DEFAULT_REGISTRY_DIR,
    REPO_ROOT,
    load_registry,
)
from vega.sim.annual import (
    DEFAULT_MARKET_CSV,
    DEFAULT_RUNS_DIR,
    DEFAULT_WEATHER_CSV,
    DEFAULT_YEAR_END,
    DEFAULT_YEAR_START,
    pv_only_export_mw,
    simulate_year_detailed,
)

__all__ = [
    "DEFAULT_ERNI_CSV",
    "ErniOutput",
    "calibrate_export_limit",
    "load_erni_series",
    "pv_only_export_mw",
    "run_erni",
    "write_erni_artifact",
]

DEFAULT_ERNI_CSV = REPO_ROOT / "data" / "market" / "esios_erni_merida220_2025-12_2026-11.csv"
ERNI_ID = "year_erni"

_NUMERIC_COLUMNS = ("pdbf_re_gwh", "erni_gwh", "erni_pct", "rank")
_CSV_COLUMNS = ("month", "status", *_NUMERIC_COLUMNS, "source_url", "document_date")
#: The bulletin prints GWh with two decimals, so ERNI / PDBF differs slightly from its own %.
_PCT_ROUNDING_PP = 0.05  # literal-ok: rounding of the printed GWh
#: Halvings of [0, access capacity]: enough to exhaust double precision.
_BISECTION_STEPS = 60

_STATUSES = ("published", "not_published", "pending")
_KPI_KEYS = (
    "pv_only_lost_mwh",
    "rescued_mwh",
    "rescued_eur",
    "recharged_from_curtailment_mwh",
    "extra_cycles",
)

_SCENARIO = (
    "Contraste: si la planta evacuara en un nudo con la congestión de MERIDA 220 kV. "
    "El punto de conexión de la planta es ficticio."
)


@dataclass(frozen=True)
class ErniOutput:
    """Monthly KPIs and manifest of the scenario, with the daily and quarter-hourly detail."""

    months: list[dict[str, Any]]
    manifest: dict[str, Any]
    days: pd.DataFrame
    base_days: pd.DataFrame
    daily: pd.DataFrame
    quarters: pd.DataFrame


def load_erni_series(path: Path, start: date, end: date) -> pd.DataFrame:
    """Read and check the monthly ERNI series; one row per month of ``[start, end]``.

    A month the node was not ranked in is ``not_published`` with empty figures, never zero. A month
    whose bulletin is not loaded yet is ``pending``. While one is pending the series is partial and
    may carry figures not yet traced to a document; a complete series may not.
    """
    raw = pd.read_csv(path, dtype=str, keep_default_na=False)
    if tuple(raw.columns) != _CSV_COLUMNS:
        raise ValueError(f"{path.name}: expected columns {','.join(_CSV_COLUMNS)}")
    if raw["month"].duplicated().any():
        raise ValueError(f"{path.name}: duplicate month")

    partial = bool((raw["status"] == "pending").any())
    rows: dict[str, dict[str, Any]] = {}
    for record in raw.to_dict("records"):
        month = str(record["month"])
        status = str(record["status"])
        if status not in _STATUSES:
            raise ValueError(
                f"{month}: status must be one of {', '.join(_STATUSES)}, got {status!r}"
            )
        if not partial and not (record["source_url"] and record["document_date"]):
            raise ValueError(f"{month}: source_url and document_date are required")
        figures: dict[str, float] = {}
        for column in _NUMERIC_COLUMNS:
            text = str(record[column])
            if status == "published" and not text:
                raise ValueError(f"{month}: published month without {column}")
            if status != "published" and text:
                raise ValueError(f"{month}: {status} month must leave {column} empty")
            figures[column] = float(text) if text else float("nan")
        if status == "published":
            pct = figures["erni_pct"]
            if not 0.0 <= pct < 100.0:
                raise ValueError(f"{month}: erni_pct must be in [0, 100), got {pct}")
            if not figures["pdbf_re_gwh"] > 0.0:
                raise ValueError(f"{month}: pdbf_re_gwh must be > 0")
            ratio = figures["erni_gwh"] / figures["pdbf_re_gwh"] * 100.0
            if abs(ratio - pct) > _PCT_ROUNDING_PP:
                raise ValueError(f"{month}: erni_pct {pct} does not match ERNI / PDBF {ratio:.2f}")
        rows[month] = {**record, **figures}

    wanted = [str(p) for p in pd.period_range(start, end, freq="M")]
    missing = [m for m in wanted if m not in rows]
    if missing:
        raise ValueError(f"{path.name}: missing months: {', '.join(missing)}")
    return pd.DataFrame([rows[m] for m in wanted], index=pd.Index(wanted, name="month_local"))


def calibrate_export_limit(p_pv_only_mw: np.ndarray, erni_pct: float, p_access_mw: float) -> float:
    """Uniform export limit under which the PV-only profile loses ``erni_pct`` of its energy."""
    if erni_pct == 0.0:
        return p_access_mw
    power = np.asarray(p_pv_only_mw, dtype=float)
    total = float(power.sum())
    if total <= 0.0:
        raise ValueError("PV-only profile has no energy to curtail")
    low, high = 0.0, p_access_mw
    for _ in range(_BISECTION_STEPS):
        mid = 0.5 * (low + high)
        if float(np.clip(power - mid, 0.0, None).sum()) / total > erni_pct / 100.0:
            low = mid
        else:
            high = mid
    return high


def _local_labels(index: pd.DatetimeIndex, fmt: str) -> np.ndarray:
    return np.asarray(index.tz_convert(MADRID_TZ).strftime(fmt))


def _data_file(path: Path) -> str:
    resolved = path.resolve()
    if resolved.is_relative_to(REPO_ROOT):
        return resolved.relative_to(REPO_ROOT).as_posix()
    return resolved.name


def run_erni(
    *,
    start: date = DEFAULT_YEAR_START,
    end: date = DEFAULT_YEAR_END,
    erni_csv: Path = DEFAULT_ERNI_CSV,
    weather_csv: Path = DEFAULT_WEATHER_CSV,
    market_csv: Path = DEFAULT_MARKET_CSV,
    registry_dir: Path = DEFAULT_REGISTRY_DIR,
    adr_dir: Path = DEFAULT_ADR_DIR,
) -> ErniOutput:
    """Simulate the period without and with the monthly limits and compare them."""
    reg = load_registry(registry_dir, adr_dir)
    if not reg.ok:
        raise ValueError(f"Invalid registry: {[str(i) for i in reg.issues]}")
    series = load_erni_series(erni_csv, start, end)
    weather_h = pd.read_csv(weather_csv, index_col="interval_start_utc", parse_dates=True)
    prices_df = pd.read_csv(market_csv, index_col="timestamp_utc", parse_dates=True)
    cfg = ArbitrageConfig.from_registry(reg)

    grid = pd.date_range(
        local_day_bounds_utc(start)[0],
        local_day_bounds_utc(end)[1],
        freq=f"{round(cfg.dt_h * 60)}min",
        inclusive="left",
    )
    pv = simulate_pv(weather_h, reg).timeseries["p_pv_ac_mw"].reindex(grid)
    price = prices_df["price_es_eur_per_mwh"].reindex(grid)
    if pv.isna().any() or price.isna().any():
        raise ValueError("weather or prices do not cover the period")
    programmable = pv_only_export_mw(
        price.to_numpy(dtype=float), pv.to_numpy(dtype=float), cfg.p_access_mw
    )

    month_of_quarter = _local_labels(grid, "%Y-%m")
    limits = np.full(len(grid), cfg.p_access_mw)
    limit_by_month: dict[str, float] = {}
    for month, row in series.iterrows():
        if row["status"] == "published":
            mask = month_of_quarter == month
            value = calibrate_export_limit(
                programmable[mask], float(row["erni_pct"]), cfg.p_access_mw
            )
            limits[mask] = value
            limit_by_month[str(month)] = value

    inputs: dict[str, Any] = {
        "weather_h": weather_h,
        "prices_df": prices_df,
        "start": start,
        "end": end,
        "reg": reg,
    }
    base = simulate_year_detailed(**inputs)
    scenario = simulate_year_detailed(**inputs, export_limit_mw=pd.Series(limits, index=grid))

    q = scenario.quarters
    lost = q["p_pv_only_unlimited_mw"] - q["p_pv_only_mw"]
    headroom = q["p_pv_only_unlimited_mw"] - q["export_limit_mw"]
    recharged = np.minimum(q["p_charge_mw"], np.clip(headroom, 0.0, None))
    daily = (
        pd.DataFrame(
            {
                "pv_only_lost_mwh": lost * scenario.dt_h,
                "recharged_from_curtailment_mwh": recharged * scenario.dt_h,
            }
        )
        .groupby(_local_labels(pd.DatetimeIndex(q.index), "%Y-%m-%d"))
        .sum()
    )

    usable_mwh = cfg.e_max_mwh - cfg.e_min_mwh
    month_of_day = scenario.days.index.str[:7]
    months: list[dict[str, Any]] = []
    totals = dict.fromkeys(_KPI_KEYS, 0.0)
    for month, row in series.iterrows():
        mask = month_of_day == month
        with_limit = scenario.days[mask]
        without = base.days[mask]
        of_month = daily.loc[with_limit.index]

        def delta(column: str, a: pd.DataFrame = without, b: pd.DataFrame = with_limit) -> float:
            return float(a[column].sum() - b[column].sum())

        pv_only_lost = float(of_month["pv_only_lost_mwh"].sum())
        kpis = {
            "pv_only_lost_mwh": pv_only_lost,
            # What the PV-only plant loses to the limit minus what the hybrid loses to it.
            "rescued_mwh": pv_only_lost - delta("poi_export_mwh"),
            "rescued_eur": delta("pv_only_revenue_eur") - delta("revenue_eur"),
            "recharged_from_curtailment_mwh": float(
                of_month["recharged_from_curtailment_mwh"].sum()
            ),
            "extra_cycles": -delta("bess_discharged_mwh") / usable_mwh,
        }
        pending = row["status"] == "pending"
        if not pending:
            for key, value in kpis.items():
                totals[key] += value
        published = row["status"] == "published"
        months.append(
            {
                "month": str(month),
                "status": row["status"],
                "erni_pct": float(row["erni_pct"]) if published else None,
                "pdbf_re_gwh": float(row["pdbf_re_gwh"]) if published else None,
                "erni_gwh": float(row["erni_gwh"]) if published else None,
                "rank": int(row["rank"]) if published else None,
                "source_url": row["source_url"],
                "document_date": row["document_date"],
                "export_limit_mw": (round(limit_by_month[str(month)], 3) if published else None),
                **(dict.fromkeys(_KPI_KEYS) if pending else _rounded(kpis)),
            }
        )

    months_pending = [m["month"] for m in months if m["status"] == "pending"]
    data_label = (
        f"Datos parciales: faltan {len(months_pending)} de {len(months)} boletines ERNI; "
        "las cifras cargadas aún no se han contrastado con su PDF."
        if months_pending
        else None
    )
    manifest: dict[str, Any] = {
        "year_id": ERNI_ID,
        "scenario": _SCENARIO,
        "period_start_local": start.isoformat(),
        "period_end_local": end.isoformat(),
        "engine_version": __version__,
        "registry_hash": reg.registry_hash,
        "fictional_plant_disclaimer": (
            "Planta ficticia: física, mercado y meteorología reales; la planta no existe."
        ),
        "sources": {
            "weather": {
                "provider": (
                    "Open-Meteo Historical Weather API (best match: ERA5 / IFS, Copernicus C3S)"
                ),
                "file": _data_file(weather_csv),
                "license": "CC BY 4.0",
            },
            "market": {
                "provider": "OMIE, mercado diario, precio marginal España (15 min)",
                "file": _data_file(market_csv),
                "license": "OMIE aviso legal: uso libre citando la fuente",
            },
        },
        "erni_data": {
            "file": _data_file(erni_csv),
            "sha256": hashlib.sha256(erni_csv.read_bytes()).hexdigest(),
            "provider": "Red Eléctrica, ERNI mensual por nudo (ESIOS)",
            "license": "Aviso legal de REE: fines informativos y no comerciales, citando la fuente",
        },
        "assumptions": {
            "limit": (
                "Illustrative: no hourly profile is published, so one export limit per month, "
                "calibrated so that the PV-only plant loses the published ERNI share."
            ),
            "calibration_base": "PV-only export after zero and negative price curtailment.",
            "limit_hours": (
                "The limit applies to the 24 hours, so it also holds back the battery's night "
                "discharge: extra cycles can be negative and the rescued value small."
            ),
            "not_published": (
                "Months marked not_published have no bulletin checked: the node was not located "
                "in the Top 30, and they add nothing to the totals."
            ),
            "dispatch": (
                "Same 48 h MILP as the year, with perfect foresight of prices, PV and limit: "
                "rescued figures are an upper bound. No intraday or balancing markets."
            ),
            "rescued": (
                "(PV-only without limit - with limit) - (hybrid without limit - with limit), "
                "for exported energy and for revenue."
            ),
            "scope": "Node figure covers all renewables and is applied to a PV plant.",
        },
        "partial_data": bool(months_pending),
        "months_pending": months_pending,
        "data_label": data_label,
        "totals_are_lower_bound": any(m["status"] != "published" for m in months),
        "totals": _rounded(totals),
    }
    return ErniOutput(
        months=months,
        manifest=manifest,
        days=scenario.days,
        base_days=base.days,
        daily=daily,
        quarters=q,
    )


def _rounded(kpis: dict[str, float]) -> dict[str, float]:
    """Publication rounding; adding zero turns -0.0 into 0.0."""
    return {k: round(v, 2 if k.endswith("_eur") else 3) + 0.0 for k, v in kpis.items()}


def write_erni_artifact(output: ErniOutput, *, out_dir: Path = DEFAULT_RUNS_DIR) -> Path:
    """Write ``<out_dir>/year_erni.json``: manifest and monthly KPIs, apart from ``year.json``."""
    out_dir.mkdir(parents=True, exist_ok=True)
    path = out_dir / f"{ERNI_ID}.json"
    path.write_text(
        json.dumps(
            {"manifest": output.manifest, "months": output.months},
            ensure_ascii=False,
            separators=(",", ":"),
        ),
        encoding="utf-8",
    )
    return path
