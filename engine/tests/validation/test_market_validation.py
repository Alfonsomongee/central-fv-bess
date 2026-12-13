"""Validation tests for the MILP arbitrage optimizer (docs/VALIDATION.md §1 and §2.5).

Written BEFORE engine/vega/market/ (CLAUDE.md rule 3):
- §2.5 Small 6-hour known-price case: MILP optimum matches exhaustive enumeration EXACTLY.
- §2.5 Real launch day (2026-05-26): revenue recalculated independently matches <= 0.5 %,
       plus strict no-simultaneous-charge-discharge, cyclic SoC, POI cap and determinism.
"""

from __future__ import annotations

import itertools
import json
import math

import numpy as np
import pandas as pd
import pytest

from vega.market import ArbitrageConfig, optimize_arbitrage
from vega.pv import simulate_pv
from vega.registry.check import REPO_ROOT, Registry, load_registry


@pytest.fixture(scope="module")
def registry() -> Registry:
    reg = load_registry()
    assert reg.ok, [str(i) for i in reg.issues]
    return reg


def _num(reg: Registry, key: str) -> float:
    val = reg.parameters[key].value
    assert isinstance(val, int | float) and not isinstance(val, bool), key
    return float(val)


# ---------------------------------------------------------------------------
# VALIDATION §2.5 — 6-hour small case vs exhaustive enumeration (EXACT)
# ---------------------------------------------------------------------------


def test_milp_matches_exhaustive_enumeration_on_6h_discrete_case() -> None:
    """VALIDATION §2.5: 6 h known-price case matches exhaustive 3^6 enumeration exactly."""
    prices = np.array([50.0, -10.0, 0.0, 10.0, 120.0, 150.0], dtype=float)
    pv_avail = np.array([0.0, 80.0, 100.0, 60.0, 10.0, 0.0], dtype=float)
    cfg = ArbitrageConfig(
        dt_h=1.0,
        p_access_mw=100.0,
        p_bess_max_mw=40.0,
        e_nom_mwh=100.0,
        e_min_mwh=10.0,
        e_max_mwh=90.0,
        e_init_mwh=50.0,
        e_final_min_mwh=50.0,
        eta_ch=1.0,
        eta_dis=1.0,
        charge_from_grid_allowed=False,
        cycle_cost_eur_per_mwh=0.0,
    )

    milp_res = optimize_arbitrage(prices_eur_per_mwh=prices, pv_available_ac_mw=pv_avail, cfg=cfg)
    assert milp_res.optimal

    # Exhaustive enumeration over all 3^6 = 729 discrete actions (-40, 0, +40 MW).
    # With E_init=50, E_min=10, E_max=90, P_max=40, eta=1, every basic optimal vertex lies on
    # multiples of 40 MW so discrete enumeration hits the exact continuous MILP optimum.
    best_rev = -1e18
    for seq in itertools.product((-40.0, 0.0, 40.0), repeat=len(prices)):
        e = cfg.e_init_mwh
        rev = 0.0
        feasible = True
        for t, p_bess in enumerate(seq):
            p_ch = max(0.0, -p_bess)
            p_dis = max(0.0, p_bess)
            if p_ch > pv_avail[t] + 1e-9:
                feasible = False
                break
            e = e + p_ch * cfg.eta_ch - p_dis / cfg.eta_dis
            if e < cfg.e_min_mwh - 1e-9 or e > cfg.e_max_mwh + 1e-9:
                feasible = False
                break
            # Choose optimal PV dispatch in [p_ch, min(pv_avail[t], P_access - p_dis + p_ch)].
            pv_lo = p_ch
            pv_hi = min(pv_avail[t], cfg.p_access_mw - p_dis + p_ch)
            if pv_lo > pv_hi + 1e-9:
                feasible = False
                break
            p_pv = pv_hi if prices[t] >= 0.0 else pv_lo
            rev += prices[t] * (p_pv + p_dis - p_ch) * cfg.dt_h
        if feasible and e >= cfg.e_final_min_mwh - 1e-9 and rev > best_rev:
            best_rev = rev

    assert milp_res.revenue_eur == pytest.approx(best_rev, abs=1e-6)


def test_milp_forbids_simultaneous_charge_discharge_at_negative_prices() -> None:
    """Binary exclusivity prevents artificial energy-burning arbitrage at negative prices."""
    prices = np.array([-50.0, -50.0, -50.0, 100.0, 100.0, 100.0], dtype=float)
    pv_avail = np.array([100.0, 100.0, 100.0, 0.0, 0.0, 0.0], dtype=float)
    eta = math.sqrt(0.88)
    cfg = ArbitrageConfig(
        dt_h=1.0,
        p_access_mw=120.0,
        p_bess_max_mw=96.0,
        e_nom_mwh=384.0,
        e_min_mwh=19.2,
        e_max_mwh=364.8,
        e_init_mwh=76.8,
        e_final_min_mwh=76.8,
        eta_ch=eta,
        eta_dis=eta,
        charge_from_grid_allowed=False,
        cycle_cost_eur_per_mwh=0.0,
    )
    res = optimize_arbitrage(prices_eur_per_mwh=prices, pv_available_ac_mw=pv_avail, cfg=cfg)
    assert res.optimal
    # Never simultaneously charge and discharge at any step.
    assert np.all(res.p_charge_mw * res.p_discharge_mw <= 1e-9)
    # During negative-price hours, net POI export must be 0 MW (curtail excess, never pay to dump).
    p_poi = res.p_pv_mw + res.p_bess_mw
    assert np.all(p_poi[:3] <= 1e-6)
    assert np.all(p_poi[:3] >= -1e-6)


# ---------------------------------------------------------------------------
# VALIDATION §2.5 — Real launch day (2026-05-26) revenue recalculated independently
# ---------------------------------------------------------------------------


def test_milp_launch_day_2026_05_26_matches_independent_revenue_check(
    registry: Registry,
) -> None:
    """2026-05-26 MILP: determinism, feasibility and internal revenue consistency.

    This is an internal-consistency check of the optimizer's reported objective, not the
    independent recalculation of VALIDATION §2.5 (see
    ``test_published_revenue_recalculated_independently`` below).
    """
    weather_csv = REPO_ROOT / "data" / "weather" / "open_meteo_merida_2026-05-26.csv"
    market_csv = REPO_ROOT / "data" / "market" / "omie_2026-05-26.csv"

    weather_h = pd.read_csv(weather_csv, index_col="interval_start_utc", parse_dates=True)
    prices_df = pd.read_csv(market_csv, index_col="timestamp_utc", parse_dates=True)
    pv_res = simulate_pv(weather_h, registry)

    prices = prices_df["price_es_eur_per_mwh"].to_numpy(dtype=float)
    pv_avail = pv_res.timeseries["p_pv_ac_mw"].to_numpy(dtype=float)
    cfg = ArbitrageConfig.from_registry(registry)

    sol_a = optimize_arbitrage(prices_eur_per_mwh=prices, pv_available_ac_mw=pv_avail, cfg=cfg)
    sol_b = optimize_arbitrage(prices_eur_per_mwh=prices, pv_available_ac_mw=pv_avail, cfg=cfg)
    assert sol_a.optimal
    # Bit-for-bit determinism.
    assert np.array_equal(sol_a.p_bess_mw, sol_b.p_bess_mw)
    assert np.array_equal(sol_a.p_pv_mw, sol_b.p_pv_mw)

    # Internal consistency: reported objective == price x scheduled net power (same arrays).
    p_net_mw = sol_a.p_pv_mw + sol_a.p_bess_mw
    recalc_rev_eur = float(np.sum(prices * p_net_mw * cfg.dt_h))
    rel_err_pct = abs(recalc_rev_eur - sol_a.revenue_eur) / max(1.0, abs(recalc_rev_eur)) * 100.0
    assert rel_err_pct <= 0.5

    # Strict feasibility invariants.
    assert np.all(sol_a.p_charge_mw * sol_a.p_discharge_mw <= 1e-9)
    assert np.all(p_net_mw <= cfg.p_access_mw + 1e-6)
    assert np.all(sol_a.p_charge_mw <= sol_a.p_pv_mw + 1e-6)
    assert float(np.min(sol_a.energy_mwh)) >= cfg.e_min_mwh - 1e-6
    assert float(np.max(sol_a.energy_mwh)) <= cfg.e_max_mwh + 1e-6
    assert float(sol_a.energy_mwh[-1]) >= cfg.e_final_min_mwh - 1e-6

    # Hybrid BESS arbitrage adds substantial revenue over optimal PV-only operation.
    pv_only_rev_eur = float(np.sum(np.maximum(prices, 0.0) * pv_avail * cfg.dt_h))
    assert sol_a.revenue_eur > pv_only_rev_eur + 25_000.0


def test_milp_suppresses_zigzag_cycling_below_rte_plus_cycle_cost() -> None:
    """VALIDATION §2.5 (ADR 0022): zigzag spread below RTE + cycle_cost yields zero cycling."""
    prices = np.array([20.0, 30.0, 20.0, 30.0, 20.0, 30.0], dtype=float)
    pv_avail = np.full(6, 100.0, dtype=float)
    eta = math.sqrt(0.88)
    base_cfg = ArbitrageConfig(
        dt_h=1.0,
        p_access_mw=120.0,
        p_bess_max_mw=96.0,
        e_nom_mwh=384.0,
        e_min_mwh=19.2,
        e_max_mwh=364.8,
        e_init_mwh=76.8,
        e_final_min_mwh=76.8,
        eta_ch=eta,
        eta_dis=eta,
        charge_from_grid_allowed=False,
        cycle_cost_eur_per_mwh=0.0,
    )
    # 30 * sqrt(0.88)^2 = 26.4 > 20 -> without cycle cost it cycles; with 10 €/MWh
    # net spread 26.4 - 20 = 6.4 < 10 -> zero cycling is strictly optimal.
    res_zero = optimize_arbitrage(
        prices_eur_per_mwh=prices, pv_available_ac_mw=pv_avail, cfg=base_cfg
    )
    assert float(res_zero.p_discharge_mw.sum()) > 0.0

    from dataclasses import replace

    res_cost = optimize_arbitrage(
        prices_eur_per_mwh=prices,
        pv_available_ac_mw=pv_avail,
        cfg=replace(base_cfg, cycle_cost_eur_per_mwh=10.0),
    )
    assert res_cost.optimal
    assert np.allclose(res_cost.p_charge_mw, 0.0, atol=1e-6)
    assert np.allclose(res_cost.p_discharge_mw, 0.0, atol=1e-6)
    assert res_cost.cycle_cost_eur == pytest.approx(0.0, abs=1e-6)


def test_milp_matches_exhaustive_enumeration_with_positive_cycle_cost() -> None:
    """VALIDATION §2.5 (ADR 0022): 3^6 enumeration matches MILP with positive cycle cost."""
    prices = np.array([50.0, -10.0, 0.0, 10.0, 120.0, 150.0], dtype=float)
    pv_avail = np.array([0.0, 80.0, 100.0, 60.0, 10.0, 0.0], dtype=float)
    cycle_cost = 10.0
    cfg = ArbitrageConfig(
        dt_h=1.0,
        p_access_mw=100.0,
        p_bess_max_mw=40.0,
        e_nom_mwh=100.0,
        e_min_mwh=10.0,
        e_max_mwh=90.0,
        e_init_mwh=50.0,
        e_final_min_mwh=50.0,
        eta_ch=1.0,
        eta_dis=1.0,
        charge_from_grid_allowed=False,
        cycle_cost_eur_per_mwh=cycle_cost,
    )
    milp_res = optimize_arbitrage(prices_eur_per_mwh=prices, pv_available_ac_mw=pv_avail, cfg=cfg)
    assert milp_res.optimal

    best_net = -1e18
    for seq in itertools.product((-40.0, 0.0, 40.0), repeat=len(prices)):
        e = cfg.e_init_mwh
        net = 0.0
        feasible = True
        for t, p_bess in enumerate(seq):
            p_ch = max(0.0, -p_bess)
            p_dis = max(0.0, p_bess)
            if p_ch > pv_avail[t] + 1e-9:
                feasible = False
                break
            e = e + p_ch * cfg.eta_ch - p_dis / cfg.eta_dis
            if e < cfg.e_min_mwh - 1e-9 or e > cfg.e_max_mwh + 1e-9:
                feasible = False
                break
            pv_lo = p_ch
            pv_hi = min(pv_avail[t], cfg.p_access_mw - p_dis + p_ch)
            if pv_lo > pv_hi + 1e-9:
                feasible = False
                break
            p_pv = pv_hi if prices[t] >= 0.0 else pv_lo
            net += prices[t] * (p_pv + p_dis - p_ch) * cfg.dt_h - cycle_cost * p_dis * cfg.dt_h
        if feasible and e >= cfg.e_final_min_mwh - 1e-9 and net > best_net:
            best_net = net

    assert milp_res.net_objective_eur == pytest.approx(best_net, abs=1e-6)


def test_published_revenue_recalculated_independently() -> None:
    """VALIDATION §2.5: published 2026-05-26 revenue recalculated by hand, <= 0.5 %.

    Independent of the engine: reads only the published Parquet (``p_poi_mw`` at the POI, after
    losses and auxiliaries) and the raw OMIE CSV, joins them on the UTC timestamp and recomputes
    sum(price x P_POI x 0.25 h). No ``vega`` code participates in the recalculation.
    """
    run_dir = REPO_ROOT / "apps" / "web" / "public" / "runs"
    run_df = pd.read_parquet(run_dir / "2026-05-26.parquet")
    manifest = json.loads((run_dir / "2026-05-26.manifest.json").read_text(encoding="utf-8"))
    omie = pd.read_csv(REPO_ROOT / "data" / "market" / "omie_2026-05-26.csv")
    omie["timestamp_utc"] = pd.to_datetime(omie["timestamp_utc"], utc=True)

    joined = run_df[["p_poi_mw"]].join(omie.set_index("timestamp_utc")["price_es_eur_per_mwh"])
    assert len(joined) == 96
    assert not joined["price_es_eur_per_mwh"].isna().any()
    quarter_h = 0.25
    recalc_eur = float((joined["price_es_eur_per_mwh"] * joined["p_poi_mw"] * quarter_h).sum())
    published_eur = float(manifest["kpis"]["hybrid_revenue_eur"])
    rel_err_pct = abs(recalc_eur - published_eur) / abs(recalc_eur) * 100.0
    assert rel_err_pct <= 0.5, (recalc_eur, published_eur)
