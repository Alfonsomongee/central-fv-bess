"""Validation tests for the BESS electro-thermal model (docs/VALIDATION.md §1 and §2.2).

Written BEFORE engine/vega/bess/ (CLAUDE.md rule 3):
- §2.2 Full-cycle AC-AC RTE at nominal power = registry bess.rte_ac_pct ± 0.5 pp.
- §2.2 Continuous discharge duration from SoC_max to SoC_min at nominal power coherent with
       384 MWh nominal BOL and SoC window [5 %, 95 %].
- §1   Invariants (hypothesis): energy conservation (<= 1e-6 MWh), SoC strictly within
       [SoC_min, SoC_max], sign convention (discharge => p_bess_mw > 0) and determinism.
"""

from __future__ import annotations

import math

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from vega.bess import BessModel, BessState
from vega.registry.check import Registry, load_registry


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
# VALIDATION §2.2 — Full-cycle AC-AC RTE at nominal power (± 0.5 pp)
# ---------------------------------------------------------------------------


def test_bess_full_cycle_rte_matches_registry(registry: Registry) -> None:
    """VALIDATION §2.2: full charge + discharge cycle at P_nom yields RTE = registry ± 0.5 pp."""
    model = BessModel.from_registry(registry)
    p_nom = _num(registry, "bess.power_mw")
    rte_expected_pct = _num(registry, "bess.rte_ac_pct")
    dt_h = 0.05  # 3 min steps for smooth boundary crossing

    state = model.initial_state(soc_pct=_num(registry, "bess.soc_min_pct"))
    e_ch_ac_mwh = 0.0
    for _ in range(200):
        out = model.step(state, p_cmd_mw=-p_nom, dt_h=dt_h, temp_air_c=25.0)
        state = out.next_state
        e_ch_ac_mwh += (-out.p_bess_mw) * dt_h
        if state.soc_pct >= _num(registry, "bess.soc_max_pct") - 1e-9:
            break

    assert state.soc_pct == pytest.approx(_num(registry, "bess.soc_max_pct"), abs=1e-6)

    e_dis_ac_mwh = 0.0
    for _ in range(200):
        out = model.step(state, p_cmd_mw=p_nom, dt_h=dt_h, temp_air_c=25.0)
        state = out.next_state
        e_dis_ac_mwh += out.p_bess_mw * dt_h
        if state.soc_pct <= _num(registry, "bess.soc_min_pct") + 1e-9:
            break

    assert state.soc_pct == pytest.approx(_num(registry, "bess.soc_min_pct"), abs=1e-6)
    rte_sim_pct = (e_dis_ac_mwh / e_ch_ac_mwh) * 100.0
    assert abs(rte_sim_pct - rte_expected_pct) <= 0.5


# ---------------------------------------------------------------------------
# VALIDATION §2.2 — Continuous discharge duration at P_nom
# ---------------------------------------------------------------------------


def test_bess_discharge_duration_coherent_with_nominal_bol_and_soc_window(
    registry: Registry,
) -> None:
    """VALIDATION §2.2: discharge time SoC_max -> SoC_min matches 384 MWh nominal BOL & window."""
    model = BessModel.from_registry(registry)
    p_nom = _num(registry, "bess.power_mw")
    e_nom = _num(registry, "bess.energy_mwh")
    soc_min = _num(registry, "bess.soc_min_pct") / 100.0
    soc_max = _num(registry, "bess.soc_max_pct") / 100.0
    eta_dis = math.sqrt(_num(registry, "bess.rte_ac_pct") / 100.0)

    expected_hours = (e_nom * (soc_max - soc_min) * eta_dis) / p_nom
    dt_h = 0.01  # 36 s resolution
    state = model.initial_state(soc_pct=soc_max * 100.0)
    full_power_h = 0.0
    total_dis_mwh = 0.0
    for _ in range(1000):
        out = model.step(state, p_cmd_mw=p_nom, dt_h=dt_h, temp_air_c=25.0)
        state = out.next_state
        total_dis_mwh += out.p_bess_mw * dt_h
        if abs(out.p_bess_mw - p_nom) < 1e-6:
            full_power_h += dt_h
        elif out.p_bess_mw > 0.0:
            full_power_h += (out.p_bess_mw / p_nom) * dt_h
        if state.soc_pct <= soc_min * 100.0 + 1e-9:
            break

    assert full_power_h == pytest.approx(expected_hours, abs=1e-4)
    assert total_dis_mwh == pytest.approx(e_nom * (soc_max - soc_min) * eta_dis, abs=1e-4)
    # Thermal response rises above nominal during full-power discharge without tripping alarm.
    assert state.temp_cell_c > _num(registry, "bess.cell_temp_nominal_c")
    assert state.temp_cell_c < _num(registry, "bess.cell_temp_alarm_c")


# ---------------------------------------------------------------------------
# VALIDATION §1 — Energy conservation, SoC bounds, sign convention, determinism
# ---------------------------------------------------------------------------


@settings(max_examples=40, deadline=None)
@given(
    soc_init_pct=st.floats(min_value=5.0, max_value=95.0, allow_nan=False, allow_infinity=False),
    commands=st.lists(
        st.floats(min_value=-120.0, max_value=120.0, allow_nan=False, allow_infinity=False),
        min_size=1,
        max_size=16,
    ),
)
def test_bess_energy_conservation_and_soc_bounds_invariant(
    soc_init_pct: float,
    commands: list[float],
) -> None:
    """VALIDATION §1: ΔE = (η_ch*P_ch - P_dis/η_dis)*dt (<= 1e-6 MWh), SoC strictly in bounds."""
    reg = load_registry()
    model = BessModel.from_registry(reg)
    soc_min_pct = _num(reg, "bess.soc_min_pct")
    soc_max_pct = _num(reg, "bess.soc_max_pct")
    p_nom = _num(reg, "bess.power_mw")
    dt_h = 0.25

    state: BessState = model.initial_state(soc_pct=soc_init_pct)
    for p_cmd in commands:
        out_a = model.step(state, p_cmd_mw=p_cmd, dt_h=dt_h, temp_air_c=28.0)
        out_b = model.step(state, p_cmd_mw=p_cmd, dt_h=dt_h, temp_air_c=28.0)
        assert out_a == out_b  # bit-for-bit determinism

        p_dis = max(0.0, out_a.p_bess_mw)
        p_ch = max(0.0, -out_a.p_bess_mw)
        expected_de = (model.eta_ch * p_ch - p_dis / model.eta_dis) * dt_h
        actual_de = out_a.next_state.energy_mwh - state.energy_mwh
        assert abs(actual_de - expected_de) <= 1e-6

        # Strict SoC bounds, power bounds, sign convention and positive auxiliaries.
        assert soc_min_pct - 1e-12 <= out_a.next_state.soc_pct <= soc_max_pct + 1e-12
        assert abs(out_a.p_bess_mw) <= p_nom + 1e-9
        assert out_a.p_aux_mw >= 0.0
        if p_cmd > 0.0:
            assert out_a.p_bess_mw >= 0.0
        elif p_cmd < 0.0:
            assert out_a.p_bess_mw <= 0.0
        state = out_a.next_state
