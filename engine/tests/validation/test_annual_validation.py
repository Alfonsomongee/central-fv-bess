"""Published real year at energy level (ADR 0020, VALIDATION §2.2 and §4)."""

from __future__ import annotations

import json
from dataclasses import replace

import numpy as np
import pandas as pd
import pytest

from vega.data.live_weather import local_day_bounds_utc
from vega.defaults import DEFAULT_RUNS_DIR, DEFAULT_WEATHER_CSV
from vega.market import ArbitrageConfig, optimize_arbitrage
from vega.pv import simulate_pv
from vega.registry.check import load_registry
from vega.sim.annual import DAY_COLUMNS, DEFAULT_YEAR_ID, run_annual, simulate_days

# Values in year.json are rounded to 3 decimals: sums/differences carry <= 3e-3.
_ROUND_TOL = 3.5e-3


def _published() -> dict:
    path = DEFAULT_RUNS_DIR / f"{DEFAULT_YEAR_ID}.json"
    assert path.is_file(), "run `vega annual`"
    return json.loads(path.read_text(encoding="utf-8"))


@pytest.mark.heavy
def test_published_year_is_fresh_and_deterministic() -> None:
    pub = _published()
    reg = load_registry()
    assert pub["manifest"]["registry_hash"] == reg.registry_hash
    fresh = run_annual()
    assert fresh.manifest["kpis"] == pub["manifest"]["kpis"]
    assert list(fresh.days.index) == pub["dates"]


def test_every_day_respects_bounds() -> None:
    """Shape, bounds and daily energy balance including BESS auxiliaries (ADR 0020 amendment)."""
    pub = _published()
    d = {c: np.asarray(pub["days"][c], dtype=float) for c in DAY_COLUMNS}
    n = len(pub["dates"])
    assert n == pub["manifest"]["kpis"]["days"]
    assert all(len(v) == n for v in d.values())
    reg = load_registry()
    cfg = ArbitrageConfig.from_registry(reg)
    assert np.all(d["poi_export_mwh"] <= cfg.p_access_mw * 24.0 + _ROUND_TOL)

    # Daily energy conservation with auxiliaries:
    # poi_export == pv_avail - pv_curt + bess_discharged - bess_charged - bess_aux
    expected_poi = (
        d["pv_ac_available_mwh"]
        - d["pv_curtailed_mwh"]
        + d["bess_discharged_mwh"]
        - d["bess_charged_mwh"]
        - d["bess_aux_mwh"]
    )
    assert np.max(np.abs(d["poi_export_mwh"] - expected_poi)) <= _ROUND_TOL

    soc_min = 100.0 * cfg.e_min_mwh / cfg.e_nom_mwh
    soc_max = 100.0 * cfg.e_max_mwh / cfg.e_nom_mwh
    assert np.all(d["soc_end_pct"] >= soc_min - 1e-3)
    assert np.all(d["soc_max_pct"] <= soc_max + 1e-3)
    assert np.all(d["pv_curtailed_mwh"] >= -1e-3)
    assert np.all(d["bess_aux_mwh"] > 0.0)

    k = pub["manifest"]["kpis"]
    assert k["revenue_eur"] > k["pv_only_revenue_eur"]
    assert k["bess_aux_gwh"] > 0.0
    assert k["days_with_overnight_carryover"] > 0
    assert k["bess_temp_cell_max_c"] < float(reg.parameters["bess.cell_temp_alarm_c"].value)
    for key in (
        "bess.thermal_ambient_coupling_ratio",
        "bess.thermal_load_exponent_ratio",
        "bess.thermal_rise_full_load_c",
        "bess.thermal_time_constant_h",
    ):
        assert key in pub["manifest"]["illustrative_parameters"]


def test_rolling_48h_carries_energy_across_days(monkeypatch: pytest.MonkeyPatch) -> None:
    """VALIDATION §2.2 / ADR 0020: Day 1 cheap/sunny carries SoC into Day 2 expensive/cloudy."""
    reg = load_registry()
    cfg = ArbitrageConfig.from_registry(reg)
    d1 = pd.Timestamp("2026-06-10").date()
    d2 = pd.Timestamp("2026-06-11").date()
    t0, _t1 = local_day_bounds_utc(d1)
    _, t2 = local_day_bounds_utc(d2)

    q_idx = pd.date_range(t0, t2, freq="15min", inclusive="left", name="timestamp_utc")
    # Day 1: abundant midday PV at very low price (0 €/MWh). Day 2: cloudy (0 PV) at 180 €/MWh.
    pv_series = np.zeros(len(q_idx), dtype=float)
    pv_series[40:64] = 100.0  # Day 1 solar window
    prices = np.full(len(q_idx), 10.0, dtype=float)
    prices[40:64] = 0.0
    prices[96:] = 180.0

    # Patch simulate_pv so only weather/price/arbitrage/BessModel interaction is tested cleanly.
    from types import SimpleNamespace

    def _fake_pv(_weather_h: pd.DataFrame, _reg: object) -> object:
        return SimpleNamespace(
            timeseries=pd.DataFrame(
                {"p_pv_ac_mw": pv_series, "temp_air_c": np.full(len(q_idx), 25.0)},
                index=q_idx,
            )
        )

    monkeypatch.setattr("vega.sim.annual.simulate_pv", _fake_pv)
    prices_df = pd.DataFrame({"price_es_eur_per_mwh": prices}, index=q_idx)
    weather_h = pd.DataFrame({"ghi_w_per_m2": [0.0]}, index=pd.DatetimeIndex([t0]))

    days = simulate_days(weather_h=weather_h, prices_df=prices_df, start=d1, end=d2, reg=reg)
    soc_min = 100.0 * cfg.e_min_mwh / cfg.e_nom_mwh
    assert float(days.iloc[0]["soc_end_pct"]) > soc_min + 20.0
    assert float(days.iloc[1]["bess_discharged_mwh"]) > 100.0

    # Compare 2-day rolling revenue against decoupled single-day optimizations drained each night.
    dec1 = optimize_arbitrage(
        prices_eur_per_mwh=prices[:96],
        pv_available_ac_mw=pv_series[:96],
        cfg=replace(cfg, e_final_min_mwh=cfg.e_init_mwh),
    )
    dec2 = optimize_arbitrage(
        prices_eur_per_mwh=prices[96:],
        pv_available_ac_mw=pv_series[96:],
        cfg=replace(cfg, e_init_mwh=float(dec1.energy_mwh[-1]), e_final_min_mwh=cfg.e_init_mwh),
    )
    assert float(days["revenue_eur"].sum()) > (dec1.revenue_eur + dec2.revenue_eur) + 5_000.0


def test_year_energy_ledger_closes_with_round_trip_efficiency() -> None:
    """Over the year, discharged = charged·η_ch·η_dis + (E_start - E_end)·η_dis.

    The daily MILP gives no value to energy left at midnight, so every day ends at the minimum
    state of energy and the last term is zero in practice (ADR 0020, limits)."""
    pub = _published()
    reg = load_registry()
    cfg = ArbitrageConfig.from_registry(reg)
    d = pub["days"]
    charged = float(np.sum(d["bess_charged_mwh"]))
    discharged = float(np.sum(d["bess_discharged_mwh"]))
    e_end = d["soc_end_pct"][-1] / 100.0 * cfg.e_nom_mwh
    expected = charged * cfg.eta_ch * cfg.eta_dis + (cfg.e_init_mwh - e_end) * cfg.eta_dis
    assert discharged == pytest.approx(expected, rel=1e-4)


def test_recharge_count_matches_its_definition() -> None:
    """VALIDATION §2.2: days in which PV alone cannot refill the usable energy. The daily
    energy PV could put into the BESS is recomputed here from pvlib and the registry,
    sum(min(P_pv, P_bess,max))·dt·η_ch per local day, and compared with the published one."""
    pub = _published()
    k = pub["manifest"]["kpis"]
    usable = k["bess_usable_energy_mwh"]
    reg = load_registry()
    cfg = ArbitrageConfig.from_registry(reg)
    usable_reg = cfg.e_max_mwh - cfg.e_min_mwh
    assert usable == pytest.approx(usable_reg, abs=1e-3)
    weather_h = pd.read_csv(DEFAULT_WEATHER_CSV, index_col="interval_start_utc", parse_dates=True)
    pv_ac = simulate_pv(weather_h, reg).timeseries["p_pv_ac_mw"]
    recomputed = []
    for day in pub["dates"]:
        t0, t1 = local_day_bounds_utc(pd.Timestamp(day).date())
        p = pv_ac[(pv_ac.index >= t0) & (pv_ac.index < t1)].to_numpy(dtype=float)
        recomputed.append(float(np.minimum(p, cfg.p_bess_max_mw).sum() * cfg.dt_h * cfg.eta_ch))
    possible = np.asarray(pub["days"]["pv_recharge_possible_mwh"], dtype=float)
    assert np.max(np.abs(possible - np.asarray(recomputed))) <= _ROUND_TOL
    assert int(np.sum(possible < usable - 1e-6)) == k["days_pv_cannot_recharge"]
    assert 0 < k["days_pv_cannot_recharge"] < k["days"]
