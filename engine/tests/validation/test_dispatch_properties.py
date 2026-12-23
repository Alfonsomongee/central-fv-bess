"""VALIDATION §1 and §2.5: what holds on any day, for every strategy and for the optimum.

The days are random but repeatable: dear, negative and nearly flat prices, clouds, clipping at the
access limit and charging from the grid. No figure is expected; only the laws no day may break.
"""

from __future__ import annotations

from dataclasses import dataclass, replace

import numpy as np
import pytest
from synthetic_days import synthetic_day

from vega.bess import BessModel
from vega.market import (
    ArbitrageConfig,
    EmsRuleConfig,
    EmsStrategyResult,
    compare_ems_strategies,
    optimize_arbitrage,
)
from vega.market.ems import simulate_energy_schedule
from vega.registry.check import load_registry

REG = load_registry()
CFG = ArbitrageConfig.from_registry(REG)
TOL = 1e-6  # MW or MWh, as in VALIDATION §1


@dataclass(frozen=True)
class Weather:
    seed: int
    price_low: float
    price_high: float
    sun: float


DAYS = [
    Weather(seed=11, price_low=5.0, price_high=180.0, sun=90.0),
    Weather(seed=12, price_low=-60.0, price_high=120.0, sun=135.0),
    Weather(seed=13, price_low=20.0, price_high=160.0, sun=220.0),
    Weather(seed=14, price_low=-80.0, price_high=-1.0, sun=110.0),
    Weather(seed=15, price_low=0.0, price_high=400.0, sun=25.0),
    # Deeply negative: burning energy by charging and discharging at once would pay.
    Weather(seed=16, price_low=-500.0, price_high=50.0, sun=100.0),
    # A spread that the losses and the cycling eat up in part.
    Weather(seed=17, price_low=50.0, price_high=75.0, sun=100.0),
]


def _day(w: Weather) -> dict[str, np.ndarray]:
    rng = np.random.default_rng(w.seed)
    return synthetic_day(rng, price_low=w.price_low, price_high=w.price_high, sun=w.sun)


def _strategies(
    cfg: ArbitrageConfig, day: dict[str, np.ndarray], model: BessModel
) -> list[EmsStrategyResult]:
    result = compare_ems_strategies(
        **day, arb_cfg=cfg, rule_cfg=EmsRuleConfig.from_registry(REG), bess_model=model
    )
    assert result.predictive_mpc is not None
    return [result.fixed_rules, result.predictive_mpc, result.perfect_foresight]


@pytest.mark.parametrize("grid", [False, True], ids=["pv-only", "grid"])
@pytest.mark.parametrize("weather", DAYS, ids=lambda w: f"seed{w.seed}")
def test_no_strategy_breaks_the_physics_of_the_plant(weather: Weather, grid: bool) -> None:
    cfg = replace(CFG, charge_from_grid_allowed=grid)
    day = _day(weather)
    sun = day["pv_actual_ac_mw"]
    for s in _strategies(cfg, day, BessModel.from_registry(REG)):
        charge, discharge = s.p_charge_mw, s.p_discharge_mw
        stored = np.diff(np.concatenate([[cfg.e_init_mwh], s.energy_mwh]))
        moved = (cfg.eta_ch * charge - discharge / cfg.eta_dis) * cfg.dt_h
        assert np.abs(stored - moved).max() <= TOL, s.name
        assert s.energy_mwh.min() >= cfg.e_min_mwh - TOL, s.name
        assert s.energy_mwh.max() <= cfg.e_max_mwh + TOL, s.name
        assert max(charge.max(), discharge.max()) <= cfg.p_bess_max_mw + TOL, s.name
        assert not np.any((charge > 0.0) & (discharge > 0.0)), s.name
        assert np.all((s.p_pv_mw >= 0.0) & (s.p_pv_mw <= sun + TOL)), s.name
        assert np.abs(s.p_poi_mw - (s.p_pv_mw + s.p_bess_mw - s.p_aux_mw)).max() <= TOL, s.name
        assert s.p_poi_mw.max() <= cfg.p_access_mw + TOL, s.name
        if not grid:
            assert np.all(charge <= s.p_pv_mw + TOL), s.name


@pytest.mark.parametrize("grid", [False, True], ids=["pv-only", "grid"])
@pytest.mark.parametrize("weather", DAYS, ids=lambda w: f"seed{w.seed}")
def test_the_optimum_keeps_its_own_constraints(weather: Weather, grid: bool) -> None:
    """The limits as the solver returns them, before any battery model trims them."""
    cfg = replace(CFG, charge_from_grid_allowed=grid)
    day = _day(weather)
    limit = np.random.default_rng(weather.seed).uniform(40.0, 130.0, 96)
    got = optimize_arbitrage(
        prices_eur_per_mwh=day["prices_eur_per_mwh"],
        pv_available_ac_mw=day["pv_actual_ac_mw"],
        cfg=cfg,
        export_limit_mw=limit,
    )
    assert got.optimal
    export = got.p_pv_mw + got.p_bess_mw
    stored = np.diff(np.concatenate([[cfg.e_init_mwh], got.energy_mwh]))
    moved = (cfg.eta_ch * got.p_charge_mw - got.p_discharge_mw / cfg.eta_dis) * cfg.dt_h
    assert np.abs(stored - moved).max() <= TOL
    assert got.energy_mwh.min() >= cfg.e_min_mwh - TOL
    assert got.energy_mwh.max() <= cfg.e_max_mwh + TOL
    assert got.energy_mwh[-1] >= cfg.e_final_min_mwh - TOL
    assert max(got.p_charge_mw.max(), got.p_discharge_mw.max()) <= cfg.p_bess_max_mw + TOL
    assert np.minimum(got.p_charge_mw, got.p_discharge_mw).max() <= TOL
    assert np.all(export <= np.minimum(limit, cfg.p_access_mw) + TOL)
    assert export.min() >= -cfg.p_access_mw - TOL
    if not grid:
        assert np.all(got.p_charge_mw <= got.p_pv_mw + TOL)


@pytest.mark.parametrize("grid", [False, True], ids=["pv-only", "grid"])
@pytest.mark.parametrize("weather", DAYS, ids=lambda w: f"seed{w.seed}")
def test_nothing_earns_more_than_the_optimum_with_its_objective_and_limits(
    weather: Weather, grid: bool
) -> None:
    """Every rival plays by the rules of the MILP: no auxiliaries, revenue net of cycling and the
    same energy at the end of the day. The tie-break of the solver is worth less than 1e-3 EUR for
    each MWh that moves."""
    cfg = replace(CFG, charge_from_grid_allowed=grid)
    day = _day(weather)
    prices, sun = day["prices_eur_per_mwh"], day["pv_actual_ac_mw"]
    ideal = BessModel.from_registry(REG)
    ideal.aux_standby_mw = ideal.aux_active_ratio = 0.0

    rng = np.random.default_rng(weather.seed + 100)
    p = cfg.p_bess_max_mw
    cheap = prices <= np.median(prices)
    plans = {
        "random": rng.uniform(-p, p, 96),
        "random by blocks": np.repeat(rng.uniform(-p, p, 12), 8),
        "buy cheap, sell dear": np.where(cheap, -p, p),
        "idle": np.zeros(96),
    }
    rivals = _strategies(cfg, day, ideal)[:2] + [
        simulate_energy_schedule(
            name=name,
            p_bess_cmd_mw=plan,
            prices_eur_per_mwh=prices,
            pv_actual_ac_mw=sun,
            arb_cfg=cfg,
            bess_model=ideal,
            temp_air_c=day["temp_air_c"],
        )
        for name, plan in plans.items()
    ]
    for rival in rivals:
        best = optimize_arbitrage(
            prices_eur_per_mwh=prices,
            pv_available_ac_mw=sun,
            cfg=replace(cfg, e_final_min_mwh=float(rival.energy_mwh[-1]) - TOL),
        )
        moved_mwh = (rival.p_pv_mw + rival.p_charge_mw + best.p_charge_mw).sum() * cfg.dt_h
        assert best.optimal, rival.name
        assert best.net_objective_eur >= rival.net_revenue_eur - 1e-3 * moved_mwh, rival.name
