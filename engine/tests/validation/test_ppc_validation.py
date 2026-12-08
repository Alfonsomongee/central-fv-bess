"""Validation tests for the hybrid Plant Power Controller (docs/VALIDATION.md §1).

Written BEFORE engine/vega/ppc/ (CLAUDE.md rule 3):
- §1 Exact active power balance at every step: P_PV + P_BESS - losses - aux = P_POI (<= 1e-6 pu).
- §1 P_POI <= poi.access_capacity_mw (120 MW) strictly in steady state.
- §1 Converter apparent power |S| <= S_nom for both PV and BESS.
- §1 PV-only charging rule enforced when ppc.charge_from_grid_default_flag is false.
- §1 Ramp rate enforcement and bit-for-bit determinism.
"""

from __future__ import annotations

import math

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from vega.bess import BessModel
from vega.ppc import HybridPPC
from vega.registry.check import Registry, load_registry
from vega.topology import load_topology


@pytest.fixture(scope="module")
def registry() -> Registry:
    reg = load_registry()
    assert reg.ok, [str(i) for i in reg.issues]
    return reg


def _num(reg: Registry, key: str) -> float:
    val = reg.parameters[key].value
    assert isinstance(val, int | float) and not isinstance(val, bool), key
    return float(val)


def test_ppc_enforces_poi_limit_and_power_balance(registry: Registry) -> None:
    """Simultaneous 120 MW PV + 96 MW BESS discharge is strictly capped at 120 MW at POI."""
    topo_res = load_topology(registry=registry)
    assert topo_res.topology is not None
    ppc = HybridPPC.from_registry(topo_res.topology, registry)
    bess_state = BessModel.from_registry(registry).initial_state(soc_pct=60.0)

    out_a = ppc.step(
        bess_state=bess_state,
        p_pv_available_ac_mw=120.0,
        p_bess_setpoint_mw=60.0,
        dt_h=0.25,
        temp_air_c=30.0,
    )
    out_b = ppc.step(
        bess_state=bess_state,
        p_pv_available_ac_mw=120.0,
        p_bess_setpoint_mw=60.0,
        dt_h=0.25,
        temp_air_c=30.0,
    )
    assert out_a == out_b  # determinism
    assert out_a.converged
    p_access = _num(registry, "poi.access_capacity_mw")
    assert out_a.p_poi_mw <= p_access + 1e-6
    assert out_a.p_pv_curtailed_ppc_mw > 50.0

    # Exact VALIDATION §1 power balance: P_PV + P_BESS - losses - aux = P_POI (<= 1e-6 pu).
    s_base = _num(registry, "substation.transformer_rating_mva")
    residual_pu = (
        abs((out_a.p_pv_mw + out_a.p_bess_mw - out_a.p_losses_mw - out_a.p_aux_mw) - out_a.p_poi_mw)
        / s_base
    )
    assert residual_pu <= 1e-6


def test_ppc_blocks_grid_charging_by_default_and_allows_pv_charging(registry: Registry) -> None:
    """ADR 0002 & ADR 0005: BESS charges from PV surplus only unless grid charging is enabled."""
    topo_res = load_topology(registry=registry)
    assert topo_res.topology is not None
    ppc = HybridPPC.from_registry(topo_res.topology, registry)
    bess_state = BessModel.from_registry(registry).initial_state(soc_pct=30.0)

    # Nighttime (PV = 0 MW): charging request (-80 MW) is blocked when charge_from_grid is false.
    night_blocked = ppc.step(
        bess_state=bess_state,
        p_pv_available_ac_mw=0.0,
        p_bess_setpoint_mw=-80.0,
        dt_h=0.25,
        temp_air_c=20.0,
    )
    assert night_blocked.p_bess_mw == pytest.approx(0.0, abs=1e-9)

    # Same nighttime request succeeds when scenario explicitly allows grid charging.
    night_grid = ppc.step(
        bess_state=bess_state,
        p_pv_available_ac_mw=0.0,
        p_bess_setpoint_mw=-80.0,
        dt_h=0.25,
        temp_air_c=20.0,
        charge_from_grid_allowed=True,
    )
    assert night_grid.p_bess_mw == pytest.approx(-80.0, abs=1e-6)
    assert night_grid.p_poi_mw < -80.0

    # Midday PV = 120 MW, BESS charges -90 MW from PV -> zero PPC curtailment, ~30 MW to POI.
    midday_chg = ppc.step(
        bess_state=bess_state,
        p_pv_available_ac_mw=120.0,
        p_bess_setpoint_mw=-90.0,
        dt_h=0.25,
        temp_air_c=35.0,
    )
    assert midday_chg.p_bess_mw == pytest.approx(-90.0, abs=1e-6)
    assert midday_chg.p_pv_curtailed_ppc_mw == pytest.approx(0.0, abs=1e-6)
    assert 25.0 < midday_chg.p_poi_mw < 31.0


def test_ppc_ramp_rate_limit_on_short_timestep(registry: Registry) -> None:
    """Ramp rate (10 %/min = 12 MW/min) limits POI power change over a 1-minute step."""
    topo_res = load_topology(registry=registry)
    assert topo_res.topology is not None
    ppc = HybridPPC.from_registry(topo_res.topology, registry)
    bess_state = BessModel.from_registry(registry).initial_state(soc_pct=50.0)

    out = ppc.step(
        bess_state=bess_state,
        p_pv_available_ac_mw=80.0,
        p_bess_setpoint_mw=0.0,
        dt_h=1.0 / 60.0,
        temp_air_c=25.0,
        p_poi_prev_mw=0.0,
        enforce_ramp=True,
    )
    max_step_mw = (
        _num(registry, "ppc.poi_ramp_rate_pct_per_min")
        / 100.0
        * _num(registry, "poi.access_capacity_mw")
    )
    assert out.p_poi_mw <= max_step_mw + 1e-4


@settings(max_examples=20, deadline=None)
@given(
    p_pv_avail=st.floats(min_value=0.0, max_value=120.0, allow_nan=False, allow_infinity=False),
    p_bess_sp=st.floats(min_value=-96.0, max_value=96.0, allow_nan=False, allow_infinity=False),
    soc_pct=st.floats(min_value=5.0, max_value=95.0, allow_nan=False, allow_infinity=False),
)
def test_ppc_invariants_across_operating_envelope(
    p_pv_avail: float,
    p_bess_sp: float,
    soc_pct: float,
) -> None:
    """VALIDATION §1: power balance <= 1e-6 pu, P_POI <= 120 MW, |S| <= S_nom."""
    reg = load_registry()
    topo_res = load_topology(registry=reg)
    assert topo_res.topology is not None
    ppc = HybridPPC.from_registry(topo_res.topology, reg)
    state = BessModel.from_registry(reg).initial_state(soc_pct=soc_pct)

    out = ppc.step(
        bess_state=state,
        p_pv_available_ac_mw=p_pv_avail,
        p_bess_setpoint_mw=p_bess_sp,
        dt_h=0.25,
        temp_air_c=28.0,
    )
    assert out.converged
    p_access = _num(reg, "poi.access_capacity_mw")
    s_base = _num(reg, "substation.transformer_rating_mva")
    assert out.p_poi_mw <= p_access + 1e-6
    residual_pu = (
        abs((out.p_pv_mw + out.p_bess_mw - out.p_losses_mw - out.p_aux_mw) - out.p_poi_mw) / s_base
    )
    assert residual_pu <= 1e-6
    assert math.hypot(out.p_pv_mw, out.q_pv_mvar) <= ppc.pv_s_nom_mva + 1e-6
    assert math.hypot(out.p_bess_mw, out.q_bess_mvar) <= ppc.bess_s_nom_mva + 1e-6


# ---------------------------------------------------------------------------
# VALIDATION §1 — Steady-state voltage-droop Q/V control at the POI (ADR 0007)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("grid_strength", ["normal", "weak"])
@pytest.mark.parametrize(
    ("p_pv_mw", "p_bess_mw"), [(0.0, 0.0), (60.0, 0.0), (120.0, 0.0), (40.0, -40.0), (20.0, 90.0)]
)
def test_ppc_voltage_droop_q_control(
    registry: Registry, grid_strength: str, p_pv_mw: float, p_bess_mw: float
) -> None:
    topo_res = load_topology(registry=registry)
    assert topo_res.topology is not None
    ppc = HybridPPC.from_registry(topo_res.topology, registry, grid_strength=grid_strength)  # type: ignore[arg-type]
    state = BessModel.from_registry(registry).initial_state(soc_pct=50.0)
    out = ppc.step(
        bess_state=state,
        p_pv_available_ac_mw=p_pv_mw,
        p_bess_setpoint_mw=p_bess_mw,
        dt_h=0.25,
        temp_air_c=25.0,
        charge_from_grid_allowed=True,
    )
    assert out.converged

    s_base = _num(registry, "substation.transformer_rating_mva")
    q_max = _num(registry, "poi.reactive_q_over_p_min_ratio") * _num(
        registry, "poi.access_capacity_mw"
    )
    v_ref = _num(registry, "grid.poi_voltage_setpoint_pu")
    droop = _num(registry, "ppc.voltage_droop_pct") / 100.0
    q_ref = max(-q_max, min(q_max, -(out.v_poi_pu - v_ref) / droop * q_max))

    # VALIDATION §1 (ADR 0007): |Q_POI - Q_ref(V_POI)| <= 1e-6 pu and |Q_POI| <= Q_max.
    assert abs(out.q_poi_mvar - q_ref) / s_base <= 1e-6
    assert abs(out.q_poi_mvar) <= q_max + 1e-6 * s_base
    # Converter envelopes still respected.
    pv_s_nom = (
        _num(registry, "pv.mv_feeder_count")
        * _num(registry, "pv.mv_stations_per_feeder_count")
        * _num(registry, "pv.mv_station_rating_mva")
    )
    assert math.hypot(out.p_pv_mw, out.q_pv_mvar) <= pv_s_nom + 1e-9
    assert math.hypot(out.p_bess_mw, out.q_bess_mvar) <= ppc.bess_s_nom_mva + 1e-9
