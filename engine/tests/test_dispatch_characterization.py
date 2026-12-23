"""Rounded results of every battery loop, frozen before they shared one implementation.

``fixtures/dispatch_characterization.json`` was written by the code of 2026-12-22 (commit 0ddac86).
A difference here is a change of the published figures, not a detail of the refactor.
"""

from __future__ import annotations

import json
from dataclasses import replace
from datetime import date
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from vega.bess import BessModel
from vega.defaults import DEFAULT_MARKET_CSV, DEFAULT_WEATHER_CSV
from vega.market import (
    ArbitrageConfig,
    EmsRuleConfig,
    compare_ems_strategies,
)
from vega.pv import simulate_pv
from vega.registry.check import load_registry
from vega.sim.annual import simulate_year_detailed
from vega.sim.capture import run_capture_analysis
from vega.sim.sensitivity import run_bess_sensitivity

FROZEN = Path(__file__).parent / "fixtures" / "dispatch_characterization.json"
START, END = date(2026, 5, 25), date(2026, 5, 27)


def _year_inputs() -> tuple[pd.DataFrame, pd.DataFrame]:
    weather = pd.read_csv(DEFAULT_WEATHER_CSV, index_col="interval_start_utc", parse_dates=True)
    prices = pd.read_csv(DEFAULT_MARKET_CSV, index_col="timestamp_utc", parse_dates=True)
    return weather, prices


def _ems(
    day_start_utc: str, *, forecast_factors: tuple[float, float], charge_from_grid: bool
) -> Any:
    reg = load_registry()
    weather, prices_df = _year_inputs()
    first = pd.Timestamp(day_start_utc, tz="UTC")
    pv = simulate_pv(weather.loc[first : first + pd.Timedelta(hours=23)], reg).timeseries
    prices = prices_df.reindex(pv.index)["price_es_eur_per_mwh"].to_numpy(dtype=float)
    available = pv["p_pv_ac_mw"].to_numpy(dtype=float)
    forecast = available.copy()
    forecast[:48] *= forecast_factors[0]
    forecast[48:] *= forecast_factors[1]
    cfg = replace(ArbitrageConfig.from_registry(reg), charge_from_grid_allowed=charge_from_grid)
    result = compare_ems_strategies(
        prices_eur_per_mwh=prices,
        pv_actual_ac_mw=available,
        temp_air_c=pv["temp_air_c"].to_numpy(dtype=float),
        arb_cfg=cfg,
        rule_cfg=EmsRuleConfig.from_registry(reg),
        bess_model=BessModel.from_registry(reg),
        pv_forecast_ac_mw=forecast,
    )
    assert result.predictive_mpc is not None and result.forecast_error_cost_eur is not None
    return {
        "pv_only_revenue_eur": round(result.pv_only_revenue_eur, 2),
        "forecast_error_cost_eur": round(result.forecast_error_cost_eur, 2),
        "strategies": {
            s.name: s.kpi_dict()
            for s in (result.fixed_rules, result.predictive_mpc, result.perfect_foresight)
        },
    }


def measure() -> dict[str, Any]:
    reg = load_registry()
    weather, prices = _year_inputs()
    limit = pd.Series(60.0, index=pd.date_range("2026-05-24", "2026-05-29", freq="15min", tz="UTC"))
    year = {
        name: simulate_year_detailed(
            weather_h=weather, prices_df=prices, start=START, end=END, reg=reg, export_limit_mw=lim
        )
        for name, lim in (("free", None), ("limited", limit))
    }
    capture = run_capture_analysis(start=START, end=END)
    sensitivity = run_bess_sensitivity(
        powers_mw=[60.0], durations_h=[2.0], cycle_cost_multipliers=[2.0], start=START, end=END
    )
    return {
        "ems_negative_prices": _ems(
            "2026-05-25T22:00", forecast_factors=(0.8, 1.1), charge_from_grid=False
        ),
        "ems_winter_day": _ems(
            "2025-12-20T23:00", forecast_factors=(1.6, 1.6), charge_from_grid=False
        ),
        "ems_grid_charge": _ems(
            "2026-05-25T22:00", forecast_factors=(1.0, 1.0), charge_from_grid=True
        ),
        "annual": {
            name: json.loads(out.days.round(3).to_json(orient="split"))
            for name, out in year.items()
        },
        "annual_series": {
            name: [round(float(np.sum(s)), 6) for s in (out.soc_pct_series, out.temp_cell_c_series)]
            for name, out in year.items()
        },
        "capture": capture.annual.model_dump(mode="json"),
        "sensitivity": [
            *(c.model_dump(mode="json") for c in sensitivity.cells),
            *(c.model_dump(mode="json") for c in sensitivity.cycle_cost_sweep),
        ],
    }


def test_every_battery_loop_gives_its_frozen_results() -> None:
    assert measure() == json.loads(FROZEN.read_text(encoding="utf-8"))
