"""Tests for shadow EMS strategies (fixed rules, predictive D-1 MPC, optimal MILP) (ADR 0024)."""

from __future__ import annotations

from dataclasses import replace
from typing import Any

import numpy as np
import pandas as pd
import pytest
from live_fixtures import NOW, TODAY, fake_fetch, fake_prices

from vega.bess import BessModel
from vega.data.live_weather import fetch_live_weather
from vega.defaults import REPO_ROOT
from vega.market import (
    ArbitrageConfig,
    EmsRuleConfig,
    compare_ems_strategies,
    simulate_fixed_rules,
    simulate_predictive_mpc,
)
from vega.pv import simulate_pv
from vega.registry.check import load_registry


def _assert_strategy_invariants(res: Any, cfg: ArbitrageConfig, pv_avail: np.ndarray) -> None:
    assert np.all(res.p_charge_mw * res.p_discharge_mw <= 1e-9)
    assert np.all(res.p_poi_mw <= cfg.p_access_mw + 1e-6)
    assert np.all(res.p_charge_mw <= res.p_pv_mw + 1e-6)
    assert np.all(res.p_charge_mw <= pv_avail + 1e-6)
    soc_min = 100.0 * cfg.e_min_mwh / cfg.e_nom_mwh
    soc_max = 100.0 * cfg.e_max_mwh / cfg.e_nom_mwh
    assert float(np.min(res.soc_pct)) >= soc_min - 1e-6
    assert float(np.max(res.soc_pct)) <= soc_max + 1e-6
    assert np.all(res.p_aux_mw >= 0.0)


def test_ems_invariants_and_hierarchy_on_launch_day() -> None:
    reg = load_registry()
    cfg = ArbitrageConfig.from_registry(reg)
    rule_cfg = EmsRuleConfig.from_registry(reg)
    bess = BessModel.from_registry(reg)

    w = pd.read_csv(
        REPO_ROOT / "data" / "weather" / "open_meteo_merida_2026-05-26.csv",
        index_col="interval_start_utc",
        parse_dates=True,
    )
    m = pd.read_csv(
        REPO_ROOT / "data" / "market" / "omie_2026-05-26.csv",
        index_col="timestamp_utc",
        parse_dates=True,
    )
    pv_ts = simulate_pv(w, reg).timeseries
    prices = m["price_es_eur_per_mwh"].to_numpy(dtype=float)
    pv_avail = pv_ts["p_pv_ac_mw"].to_numpy(dtype=float)
    temp_air = pv_ts["temp_air_c"].to_numpy(dtype=float)

    # Synthetic cloud-perturbed forecast (-20% morning, +10% afternoon) vs exact observed.
    fc = pv_avail.copy()
    fc[:48] *= 0.8
    fc[48:] *= 1.1

    cmp = compare_ems_strategies(
        prices_eur_per_mwh=prices,
        pv_actual_ac_mw=pv_avail,
        temp_air_c=temp_air,
        arb_cfg=cfg,
        rule_cfg=rule_cfg,
        bess_model=bess,
        pv_forecast_ac_mw=fc,
    )
    assert cmp.predictive_mpc is not None
    assert cmp.forecast_error_cost_eur is not None

    _assert_strategy_invariants(cmp.fixed_rules, cfg, pv_avail)
    _assert_strategy_invariants(cmp.predictive_mpc, cfg, pv_avail)
    _assert_strategy_invariants(cmp.perfect_foresight, cfg, pv_avail)

    # Information hierarchy on real market/PV day: rules <= perfect, MPC <= perfect.
    assert cmp.fixed_rules.revenue_eur <= cmp.perfect_foresight.revenue_eur + 1.0
    assert cmp.predictive_mpc.revenue_eur <= cmp.perfect_foresight.revenue_eur + 1.0
    assert cmp.fixed_rules.revenue_eur > cmp.pv_only_revenue_eur
    assert cmp.predictive_mpc.revenue_eur > cmp.fixed_rules.revenue_eur

    # Exact-forecast MPC collapses to the theoretical MILP optimum.
    exact_mpc = simulate_predictive_mpc(
        prices_eur_per_mwh=prices,
        pv_forecast_ac_mw=pv_avail,
        pv_actual_ac_mw=pv_avail,
        arb_cfg=cfg,
        bess_model=bess,
        temp_air_c=temp_air,
    )
    assert abs(exact_mpc.revenue_eur - cmp.perfect_foresight.revenue_eur) <= 50.0


def test_ems_determinism_and_live_fixture_consistency() -> None:
    """Verify EMS comparison on recorded 2026-12-10 Open-Meteo/OMIE fixtures (no network)."""
    reg = load_registry()
    cfg = ArbitrageConfig.from_registry(reg)
    rule_cfg = EmsRuleConfig.from_registry(reg)
    bess = BessModel.from_registry(reg)
    lat = float(reg.parameters["site.latitude_deg"].value)
    lon = float(reg.parameters["site.longitude_deg"].value)

    w = fetch_live_weather(
        TODAY,
        "today",
        latitude_deg=lat,
        longitude_deg=lon,
        today=TODAY,
        now_utc=NOW,
        fetch=fake_fetch,
    )
    assert w.forecast_hourly is not None
    prices_df = fake_prices(TODAY)
    pv_act_ts = simulate_pv(w.hourly, reg).timeseries
    pv_fc_ts = simulate_pv(w.forecast_hourly, reg).timeseries

    prices = prices_df.reindex(pv_act_ts.index)["price_es_eur_per_mwh"].to_numpy(dtype=float)
    pv_act = pv_act_ts["p_pv_ac_mw"].to_numpy(dtype=float)
    pv_fc = pv_fc_ts["p_pv_ac_mw"].to_numpy(dtype=float)
    temp_air = pv_act_ts["temp_air_c"].to_numpy(dtype=float)

    cmp_a = compare_ems_strategies(
        prices_eur_per_mwh=prices,
        pv_actual_ac_mw=pv_act,
        temp_air_c=temp_air,
        arb_cfg=cfg,
        rule_cfg=rule_cfg,
        bess_model=bess,
        pv_forecast_ac_mw=pv_fc,
    )
    rules_b = simulate_fixed_rules(
        prices_eur_per_mwh=prices,
        pv_actual_ac_mw=pv_act,
        arb_cfg=cfg,
        rule_cfg=rule_cfg,
        bess_model=bess,
        temp_air_c=temp_air,
    )
    assert np.array_equal(cmp_a.fixed_rules.p_bess_mw, rules_b.p_bess_mw)
    assert cmp_a.predictive_mpc is not None
    _assert_strategy_invariants(cmp_a.fixed_rules, cfg, pv_act)
    _assert_strategy_invariants(cmp_a.predictive_mpc, cfg, pv_act)
    assert cmp_a.fixed_rules.revenue_eur <= cmp_a.perfect_foresight.revenue_eur + 5.0
    assert cmp_a.predictive_mpc.revenue_eur <= cmp_a.perfect_foresight.revenue_eur + 5.0


def _toy_plant(**changes: Any) -> tuple[ArbitrageConfig, BessModel]:
    """1 MW battery without losses, auxiliaries or thermal effects, on hourly steps."""
    cfg = ArbitrageConfig(
        dt_h=1.0,
        p_access_mw=10.0,
        p_bess_max_mw=1.0,
        e_nom_mwh=4.0,
        e_min_mwh=0.0,
        e_max_mwh=4.0,
        e_init_mwh=0.0,
        e_final_min_mwh=0.0,
        eta_ch=1.0,
        eta_dis=1.0,
        charge_from_grid_allowed=False,
        cycle_cost_eur_per_mwh=5.0,
    )
    bess = BessModel(
        p_nom_mw=1.0,
        e_nom_mwh=4.0,
        soc_min_pct=0.0,
        soc_max_pct=100.0,
        rte_ac_pct=100.0,
        aux_standby_pct=0.0,
        aux_active_pct=0.0,
        temp_nom_c=25.0,
        temp_alarm_c=60.0,
        s_nom_mva=1.0,
        thermal_tau_h=1.0,
        thermal_rise_full_load_c=0.0,
        thermal_load_exponent=2.0,
        thermal_ambient_coupling=0.0,
    )
    return replace(cfg, **changes), bess


def test_forecast_error_cost_net_of_cycling_solved_by_hand() -> None:
    """A3: gross and net forecast error differ in the cycling the better plan also pays.

    Prices 10, 20, 100, 100 EUR/MWh and 1 MW of PV in the first two hours. The forecast misses the
    second hour, so the controller stores 1 MWh instead of 2:

    - optimum: stores both hours, sells 2 MWh at 100 -> 200 EUR, 10 EUR of cycling;
    - controller: stores one, sells the other at 20 -> 120 EUR, 5 EUR of cycling.

    Gross error 80 EUR; net error (200 - 10) - (120 - 5) = 75 EUR.
    """
    cfg, bess = _toy_plant()
    cmp = compare_ems_strategies(
        prices_eur_per_mwh=np.array([10.0, 20.0, 100.0, 100.0]),
        pv_actual_ac_mw=np.array([1.0, 1.0, 0.0, 0.0]),
        pv_forecast_ac_mw=np.array([1.0, 0.0, 0.0, 0.0]),
        temp_air_c=np.full(4, 25.0),
        arb_cfg=cfg,
        rule_cfg=EmsRuleConfig.from_registry(load_registry()),
        bess_model=bess,
    )
    assert cmp.predictive_mpc is not None
    assert cmp.perfect_foresight.revenue_eur == pytest.approx(200.0)
    assert cmp.predictive_mpc.revenue_eur == pytest.approx(120.0)
    assert cmp.forecast_error_cost_eur == pytest.approx(80.0)
    assert cmp.forecast_error_net_eur == pytest.approx(75.0)

    manifest = cmp.to_manifest()
    assert manifest["forecast_error_cost_eur"] == 80.0
    assert manifest["forecast_error_net_eur"] == 75.0
    assert manifest["strategies"]["perfect_foresight"]["final_soc_pct"] == 0.0
    assert manifest["strategies"]["predictive_mpc"]["final_soc_pct"] == 0.0


def test_without_forecast_there_is_no_forecast_error() -> None:
    cfg, bess = _toy_plant()
    cmp = compare_ems_strategies(
        prices_eur_per_mwh=np.array([10.0, 100.0]),
        pv_actual_ac_mw=np.array([1.0, 0.0]),
        temp_air_c=np.full(2, 25.0),
        arb_cfg=cfg,
        rule_cfg=EmsRuleConfig.from_registry(load_registry()),
        bess_model=bess,
    )
    manifest = cmp.to_manifest()
    assert manifest["forecast_error_cost_eur"] is None
    assert manifest["forecast_error_net_eur"] is None
    assert manifest["strategies"]["predictive_mpc"] is None
