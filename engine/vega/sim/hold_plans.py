"""Every answer of the cover: the battery stores from noon and sells from a quarter on (ADR 0049).

The visitor holds a button while the day goes by; when they let go, the battery starts to sell.
There is one plan for each quarter in which that can happen, and the web picks one: it computes
nothing. The day is the published one until noon. After it, the battery model and the energy
boundary are the ones of the shadow EMS (ADR 0024), so the income is not the one of the run's KPIs.
"""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from vega import __version__
from vega.artifacts import sha256_file, write_json
from vega.bess import BessModel
from vega.contracts import HoldPlans, RunManifest, parse
from vega.market import ArbitrageConfig
from vega.market.arbitrage import pv_only_export_mw
from vega.market.ems import EmsStrategyResult, simulate_hold
from vega.registry.check import Registry

#: Instant of the story in which the gesture begins, like the ones of the tour (``chapters``).
START_LOCAL = "12:00"

SCOPE = (
    "Energy boundary of the shadow EMS (ADR 0024): day-ahead prices only, without the losses of "
    "the network. Income since the start of the plans"
)
RULE = (
    "Until the release the battery stores at rated power, as much as the sun gives, until it is "
    "full. From the release it sells at rated power down to the reserve"
)
_POWER_DECIMALS = 1
_SOC_DECIMALS = 1
_HALF_STEP = 0.5 / 10**_POWER_DECIMALS


def hold_plans_path(runs_dir: Path, day: str) -> Path:
    return runs_dir / f"{day}.hold-plans.json"


def _start_step(quarters: pd.DataFrame) -> int:
    return list(quarters["local_time"]).index(START_LOCAL)


def simulate_plans(quarters: pd.DataFrame, reg: Registry) -> dict[int, EmsStrategyResult]:
    """The day for each quarter of release; the last one never sells what it stored."""
    cfg = ArbitrageConfig.from_registry(reg)
    model = BessModel.from_registry(reg)
    start = _start_step(quarters)
    return {
        release: simulate_hold(
            start_step=start,
            release_step=release,
            p_bess_before_mw=quarters["p_bess_mw"].to_numpy(),
            prices_eur_per_mwh=quarters["price_es_eur_per_mwh"].to_numpy(),
            pv_actual_ac_mw=quarters["p_pv_ac_available_mw"].to_numpy(),
            arb_cfg=cfg,
            bess_model=model,
            temp_air_c=quarters["temp_air_c"].to_numpy(),
        )
        for release in range(start, len(quarters) + 1)
    }


def _pv_only_income(quarters: pd.DataFrame, cfg: ArbitrageConfig) -> np.ndarray:
    price = quarters["price_es_eur_per_mwh"].to_numpy()
    export = pv_only_export_mw(price, quarters["p_pv_ac_available_mw"].to_numpy(), cfg.p_access_mw)
    income: np.ndarray = np.cumsum(price * export * cfg.dt_h)
    return income


def _since(cumulative: np.ndarray, start: int) -> list[int]:
    """Whole euros earned from ``start`` on, at the end of each quarter."""
    before = cumulative[start - 1] if start > 0 else 0.0
    return [int(v) for v in np.rint(cumulative[start:] - before)]


def _rounded(values: np.ndarray, start: int, decimals: int) -> list[float]:
    # `+ 0.0` turns the -0.0 of the rounding into 0.0.
    return [float(v) + 0.0 for v in np.round(values[start:], decimals)]


def build_hold_plans(runs_dir: Path, day: str, reg: Registry) -> dict[str, Any]:
    """The published file, from the published run of ``day``."""
    parquet = runs_dir / f"{day}.parquet"
    text = (runs_dir / f"{day}.manifest.json").read_text(encoding="utf-8")
    manifest = parse(RunManifest, text)
    quarters = pd.read_parquet(parquet)
    cfg = ArbitrageConfig.from_registry(reg)
    start = _start_step(quarters)
    plans = simulate_plans(quarters, reg)
    never = plans[len(quarters)]
    return {
        "schema_version": 1,
        "fictional_plant_disclaimer": manifest.fictional_plant_disclaimer,
        "engine_version": __version__,
        "registry_hash": reg.registry_hash,
        "run": {
            "run_id": manifest.run_id,
            "date": day,
            "parquet_sha256": sha256_file(parquet),
            "steps": len(quarters),
            "timestep_min": manifest.timestep_min,
        },
        "scope": SCOPE,
        "rule": RULE,
        "start_step": start,
        "start_soc_pct": round(float(never.soc_pct[start - 1]), _SOC_DECIMALS),
        "reserve_soc_pct": round(cfg.e_final_min_mwh / cfg.e_nom_mwh * 100.0, _SOC_DECIMALS),
        "price_es_eur_per_mwh": [float(p) for p in quarters["price_es_eur_per_mwh"][start:]],
        "pv_only_revenue_eur": _since(_pv_only_income(quarters, cfg), start),
        "plans": [
            {
                "release_step": release,
                "p_pv_mw": _rounded(s.p_pv_mw, start, _POWER_DECIMALS),
                "p_bess_mw": _rounded(s.p_bess_mw, start, _POWER_DECIMALS),
                "p_poi_mw": _rounded(s.p_poi_mw, start, _POWER_DECIMALS),
                "soc_pct": _rounded(s.soc_pct, start, _SOC_DECIMALS),
                "revenue_eur": _since(s.revenue_cum_eur, start),
            }
            for release, s in plans.items()
        ],
    }


def write_hold_plans(runs_dir: Path, day: str, reg: Registry) -> Path:
    doc = build_hold_plans(runs_dir, day, reg)
    return write_json(hold_plans_path(runs_dir, day), doc, indent=None, contract=HoldPlans)


def hold_problems(doc: dict[str, Any], quarters: pd.DataFrame, reg: Registry) -> Iterator[str]:
    """What does not agree between the plans and the run they start from."""
    cfg = ArbitrageConfig.from_registry(reg)
    start, steps = doc["start_step"], len(quarters)
    if [p["release_step"] for p in doc["plans"]] != list(range(start, steps + 1)):
        yield "its releases are not every quarter from the start to midnight"
    price = quarters["price_es_eur_per_mwh"].to_numpy()[start:]
    if doc["price_es_eur_per_mwh"] != price.tolist():
        yield "its prices are not the ones of the run"
    if len(doc["pv_only_revenue_eur"]) != steps - start:
        yield f"has {len(doc['pv_only_revenue_eur'])} quarters without battery"
    soc_step = cfg.dt_h / cfg.e_nom_mwh * 100.0
    # Half a step for each rounded value that enters the comparison (VALIDATION §2.15).
    soc_tol = 2 * _HALF_STEP + soc_step * _HALF_STEP / cfg.eta_dis
    for plan in doc["plans"]:
        name = f"release {plan['release_step']}"
        series = [plan[k] for k in ("p_pv_mw", "p_bess_mw", "p_poi_mw", "soc_pct", "revenue_eur")]
        if {len(s) for s in series} != {steps - start}:
            yield f"{name}: its series have other lengths than the run"
            continue
        _, bess, poi, soc, income = (np.asarray(s, dtype=float) for s in series)
        if np.abs(bess).max() > cfg.p_bess_max_mw + _HALF_STEP:
            yield f"{name}: exceeds the rated power of the battery"
        if poi.max() > cfg.p_access_mw + _HALF_STEP:
            yield f"{name}: exceeds the access capacity"
        flow = np.where(bess < 0.0, -bess * cfg.eta_ch, -bess / cfg.eta_dis)
        change = np.diff(np.concatenate([[doc["start_soc_pct"]], soc]))
        if np.abs(change - flow * soc_step).max() > soc_tol:
            yield f"{name}: its state of charge is not the one of its power"
        earned = float((price * poi).sum() * cfg.dt_h)
        # Half a euro of the total, and half a step of power in each quarter.
        if abs(income[-1] - earned) > 0.5 + float(np.abs(price).sum()) * _HALF_STEP * cfg.dt_h:
            yield f"{name}: its income is not the one of its power and the prices of the run"
