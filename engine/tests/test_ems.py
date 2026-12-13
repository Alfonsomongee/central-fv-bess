"""Tests for shadow EMS strategies (fixed rules, predictive D-1 MPC, optimal MILP) (ADR 0024)."""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from vega.bess import BessModel
from vega.data.live_weather import FORECAST_URL, SATELLITE_ARCHIVE_URL, fetch_live_weather
from vega.data.omie import parse_marginalpdbc
from vega.market import (
    ArbitrageConfig,
    EmsRuleConfig,
    compare_ems_strategies,
    simulate_fixed_rules,
    simulate_predictive_mpc,
)
from vega.pv import simulate_pv
from vega.registry.check import REPO_ROOT, load_registry

FIXTURES = Path(__file__).parent / "fixtures" / "live"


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
    today = date(2026, 12, 10)
    lat = float(reg.parameters["site.latitude_deg"].value)
    lon = float(reg.parameters["site.longitude_deg"].value)

    def _fake_fetch(url: str, params: dict[str, str | float]) -> dict[str, Any]:
        if url == SATELLITE_ARCHIVE_URL:
            name = "satellite_2026-12-10.json"
        elif url == FORECAST_URL and int(params["past_days"]) > 1:
            name = "forecast_observed_2026-12-09.json"
        elif url == FORECAST_URL and int(params["forecast_days"]) == 2:
            name = "forecast_today_2026-12-10.json"
        else:
            name = "forecast_scheduled_2026-12-11.json"
        return json.loads((FIXTURES / name).read_text(encoding="utf-8"))  # type: ignore[no-any-return]

    w = fetch_live_weather(
        today, "today", latitude_deg=lat, longitude_deg=lon, today=today, fetch=_fake_fetch
    )
    assert w.forecast_hourly is not None
    prices_df = parse_marginalpdbc(
        (FIXTURES / "marginalpdbc_20261210.1").read_text(encoding="latin-1")
    )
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
