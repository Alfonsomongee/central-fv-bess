"""The answers of the cover: hold from noon, sell on release (VALIDATION §2.15, ADR 0049)."""

from __future__ import annotations

import json
from typing import Any

import numpy as np
import pandas as pd
import pytest

from vega.bess import BessModel
from vega.contracts import HoldPlans, parse
from vega.defaults import DEFAULT_LAUNCH_DAY, DEFAULT_RUNS_DIR
from vega.market import ArbitrageConfig
from vega.market.ems import EmsStrategyResult, simulate_energy_schedule
from vega.registry.check import load_registry
from vega.sim.hold_plans import build_hold_plans, hold_plans_path, hold_problems, simulate_plans

TOL = 1e-6  # MW or MWh, as in VALIDATION §1
TOL_EUR = 0.05  # literal-ok: VALIDATION §2.7 tolerance

REG = load_registry()
CFG = ArbitrageConfig.from_registry(REG)
DAY = DEFAULT_LAUNCH_DAY.isoformat()


@pytest.fixture(scope="module")
def quarters() -> pd.DataFrame:
    return pd.read_parquet(DEFAULT_RUNS_DIR / f"{DAY}.parquet")


@pytest.fixture(scope="module")
def published() -> dict[str, Any]:
    text = hold_plans_path(DEFAULT_RUNS_DIR, DAY).read_text(encoding="utf-8")
    parse(HoldPlans, text)
    doc: dict[str, Any] = json.loads(text)
    return doc


@pytest.fixture(scope="module")
def plans(quarters: pd.DataFrame) -> dict[int, EmsStrategyResult]:
    return simulate_plans(quarters, REG)


def test_the_same_boundary_gives_the_income_of_the_published_run(quarters: pd.DataFrame) -> None:
    manifest = json.loads((DEFAULT_RUNS_DIR / f"{DAY}.manifest.json").read_text(encoding="utf-8"))
    run = simulate_energy_schedule(
        name="run",
        p_bess_cmd_mw=quarters["p_bess_mw"].to_numpy(),
        prices_eur_per_mwh=quarters["price_es_eur_per_mwh"].to_numpy(),
        pv_actual_ac_mw=quarters["p_pv_ac_available_mw"].to_numpy(),
        arb_cfg=CFG,
        bess_model=BessModel.from_registry(REG),
        temp_air_c=quarters["temp_air_c"].to_numpy(),
    )
    optimum = manifest["ems"]["strategies"]["perfect_foresight"]["revenue_eur"]
    assert abs(run.revenue_eur - optimum) <= TOL_EUR


def test_there_is_one_plan_for_each_quarter_from_noon_to_midnight(
    plans: dict[int, EmsStrategyResult], quarters: pd.DataFrame
) -> None:
    local = list(quarters["local_time"])
    assert list(plans) == list(range(local.index("12:00"), len(quarters) + 1))


def test_no_plan_breaks_the_physics_of_the_plant(
    plans: dict[int, EmsStrategyResult], quarters: pd.DataFrame
) -> None:
    sun = quarters["p_pv_ac_available_mw"].to_numpy()
    for release, s in plans.items():
        stored = np.diff(np.concatenate([[CFG.e_init_mwh], s.energy_mwh]))
        moved = (CFG.eta_ch * s.p_charge_mw - s.p_discharge_mw / CFG.eta_dis) * CFG.dt_h
        assert np.abs(stored - moved).max() <= TOL, release
        assert s.energy_mwh.min() >= CFG.e_min_mwh - TOL, release
        assert s.energy_mwh.max() <= CFG.e_max_mwh + TOL, release
        assert max(s.p_charge_mw.max(), s.p_discharge_mw.max()) <= CFG.p_bess_max_mw + TOL, release
        assert np.all((s.p_pv_mw >= 0.0) & (s.p_pv_mw <= sun + TOL)), release
        assert np.all(s.p_charge_mw <= s.p_pv_mw + TOL), release
        assert np.abs(s.p_poi_mw - (s.p_pv_mw + s.p_bess_mw - s.p_aux_mw)).max() <= TOL, release
        assert s.p_poi_mw.max() <= CFG.p_access_mw + TOL, release


def test_it_only_stores_while_held_and_only_sells_after(
    plans: dict[int, EmsStrategyResult], quarters: pd.DataFrame
) -> None:
    start = list(quarters["local_time"]).index("12:00")
    for release, s in plans.items():
        assert not s.p_discharge_mw[start:release].any(), release
        assert not s.p_charge_mw[release:].any(), release
        # What it sells stops at the energy that the day has to end with.
        sold = s.p_discharge_mw[release:]
        after = s.energy_mwh[release:][sold > 0.0]
        assert (after >= CFG.e_final_min_mwh - TOL).all(), release


def test_before_the_release_every_plan_is_the_same_day(
    plans: dict[int, EmsStrategyResult],
) -> None:
    never = plans[max(plans)]
    for release, s in plans.items():
        assert np.array_equal(s.p_bess_mw[:release], never.p_bess_mw[:release]), release


def test_none_earns_more_than_the_optimum_of_the_day(
    plans: dict[int, EmsStrategyResult], quarters: pd.DataFrame
) -> None:
    """They are schedules that the optimiser could have chosen; it also pays for the cycling."""
    manifest = json.loads((DEFAULT_RUNS_DIR / f"{DAY}.manifest.json").read_text(encoding="utf-8"))
    best = manifest["ems"]["strategies"]["perfect_foresight"]["net_after_cycle_cost_eur"]
    for release, s in plans.items():
        assert s.net_revenue_eur <= best + TOL_EUR, release


def test_the_published_file_is_what_the_engine_writes(
    published: dict[str, Any], quarters: pd.DataFrame
) -> None:
    current = build_hold_plans(DEFAULT_RUNS_DIR, DAY, REG)
    assert {**published, "engine_version": current["engine_version"]} == current


def test_the_published_file_agrees_with_its_run(
    published: dict[str, Any], quarters: pd.DataFrame
) -> None:
    assert list(hold_problems(published, quarters, REG)) == []


@pytest.mark.parametrize(
    ("change", "message"),
    [
        (lambda d: d["plans"][3]["p_bess_mw"].__setitem__(0, -400.0), "rated power"),
        (lambda d: d["plans"][3]["soc_pct"].__setitem__(5, 99.0), "state of charge"),
        (lambda d: d["plans"][3]["revenue_eur"].__setitem__(-1, 1), "income"),
        (lambda d: d["price_es_eur_per_mwh"].__setitem__(9, 80.0), "prices"),
        (lambda d: d["plans"].pop(), "releases"),
    ],
)
def test_a_damaged_file_is_noticed(
    published: dict[str, Any], quarters: pd.DataFrame, change: Any, message: str
) -> None:
    broken = json.loads(json.dumps(published))
    change(broken)
    assert any(message in p for p in hold_problems(broken, quarters, REG))
