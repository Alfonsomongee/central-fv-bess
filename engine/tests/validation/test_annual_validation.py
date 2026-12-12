"""Published real year at energy level (ADR 0020, VALIDATION §2.2 and §4)."""

from __future__ import annotations

import json

import numpy as np
import pytest

from vega.market import ArbitrageConfig
from vega.registry.check import load_registry
from vega.sim.annual import DAY_COLUMNS, DEFAULT_RUNS_DIR, DEFAULT_YEAR_ID, run_annual

# Values in year.json are rounded to 3 decimals: a sum of four of them carries <= 2e-3.
_ROUND_TOL = 2.5e-3


def _published() -> dict:
    path = DEFAULT_RUNS_DIR / f"{DEFAULT_YEAR_ID}.json"
    assert path.is_file(), "run `vega annual`"
    return json.loads(path.read_text(encoding="utf-8"))


def test_published_year_is_fresh_and_deterministic() -> None:
    pub = _published()
    reg = load_registry()
    assert pub["manifest"]["registry_hash"] == reg.registry_hash
    fresh = run_annual()
    assert fresh.manifest["kpis"] == pub["manifest"]["kpis"]
    assert list(fresh.days.index) == pub["dates"]


def test_every_day_balances_energy_and_respects_bounds() -> None:
    pub = _published()
    d = {c: np.asarray(pub["days"][c], dtype=float) for c in DAY_COLUMNS}
    n = len(pub["dates"])
    assert n == pub["manifest"]["kpis"]["days"]
    assert all(len(v) == n for v in d.values())

    # POI energy = PV used + BESS discharge - BESS charge (energy model, no AC losses).
    pv_used = d["pv_ac_available_mwh"] - d["pv_curtailed_mwh"]
    balance = pv_used + d["bess_discharged_mwh"] - d["bess_charged_mwh"] - d["poi_export_mwh"]
    assert np.max(np.abs(balance)) <= _ROUND_TOL

    cfg = ArbitrageConfig.from_registry(load_registry())
    soc_min = 100.0 * cfg.e_min_mwh / cfg.e_nom_mwh
    soc_max = 100.0 * cfg.e_max_mwh / cfg.e_nom_mwh
    assert np.all(d["soc_end_pct"] >= soc_min - 1e-3)
    assert np.all(d["soc_max_pct"] <= soc_max + 1e-3)
    assert np.all(d["pv_curtailed_mwh"] >= -1e-3)

    # Doing nothing with the BESS is always feasible (the state of energy carried in never falls
    # below the daily end constraint), so the optimum is never worse than PV alone.
    assert np.all(d["revenue_eur"] >= d["pv_only_revenue_eur"] - 1e-2)


def test_year_energy_ledger_closes_with_round_trip_efficiency() -> None:
    """Over the year, discharged = charged·η_ch·η_dis + (E_start - E_end)·η_dis."""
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
    """VALIDATION §2.2: days in which PV alone cannot refill the usable energy are published."""
    pub = _published()
    k = pub["manifest"]["kpis"]
    usable = k["bess_usable_energy_mwh"]
    possible = np.asarray(pub["days"]["pv_recharge_possible_mwh"], dtype=float)
    assert int(np.sum(possible < usable - 1e-6)) == k["days_pv_cannot_recharge"]
    assert 0 < k["days_pv_cannot_recharge"] < k["days"]
