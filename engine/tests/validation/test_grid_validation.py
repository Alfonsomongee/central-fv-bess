"""Validation tests for the static grid model (docs/VALIDATION.md §1 and §2.3).

Written BEFORE the grid implementation (CLAUDE.md rule 3):
- §2.3 Toolchain control: IEEE/MATPOWER 9-bus case reproduced in pandapower + Y-bus KCL check.
- §2.3 Plant power flow vs hand calculation of voltage drop and active losses across TR-30-220
       at 3 operating points (<= 0.5 % voltage, <= 2 % losses).
- §2.3 IEC 60909 short-circuit at the POI coherent with the declared external-grid SCR
       (both normal and weak grid).
- §1   Invariants (hypothesis): active power balance (<= 1e-6 pu), sign convention and determinism.
"""

from __future__ import annotations

import cmath
import math
from typing import cast

import numpy as np
import pandapower as pp
import pandapower.networks as pn
import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from vega.grid import (
    build_plant_network,
    run_power_flow,
    run_short_circuit_poi,
)
from vega.registry.check import Registry, load_registry
from vega.topology import load_topology


@pytest.fixture(scope="module")
def registry() -> Registry:
    reg = load_registry()
    assert reg.ok, [str(i) for i in reg.issues]
    return reg


@pytest.fixture(scope="module")
def plant_topology(registry: Registry):
    result = load_topology(registry=registry)
    assert result.ok, [str(i) for i in result.issues]
    assert result.topology is not None
    return result.topology


def _num(reg: Registry, key: str) -> float:
    val = reg.parameters[key].value
    assert isinstance(val, int | float) and not isinstance(val, bool), key
    return float(val)


def _hand_trafo_lv_and_losses(
    *,
    v_hv_pu: float,
    p_hv_mw: float,
    q_hv_mvar: float,
    sn_mva: float,
    vk_pct: float,
    vkr_pct: float,
    pfe_kw: float,
    i0_pct: float,
) -> tuple[float, float]:
    """Independent hand calculation of a two-winding transformer T-equivalent circuit.

    Sign convention: ``p_hv_mw > 0`` and ``q_hv_mvar > 0`` flow from LV to HV (exporting to grid).
    Returns ``(v_lv_pu, p_loss_mw)``.
    """
    z_pu = vk_pct / 100.0
    r_pu = vkr_pct / 100.0
    x_pu = math.sqrt(z_pu**2 - r_pu**2)
    z_series = complex(r_pu, x_pu)

    g_fe_pu = pfe_kw / (1000.0 * sn_mva)
    y0_pu = i0_pct / 100.0
    b_m_pu = -math.sqrt(max(0.0, y0_pu**2 - g_fe_pu**2))
    y_shunt = complex(g_fe_pu, b_m_pu)

    v_hv = complex(v_hv_pu, 0.0)
    s_hv_pu = complex(p_hv_mw, q_hv_mvar) / sn_mva
    # Current flowing out of the HV terminal toward the grid.
    i_hv = (s_hv_pu / v_hv).conjugate()
    # Voltage at the midpoint shunt branch of the T-equivalent.
    v_mid = v_hv + i_hv * (z_series / 2.0)
    i_shunt = y_shunt * v_mid
    # Current entering from the LV winding.
    i_lv = i_hv + i_shunt
    v_lv = v_mid + i_lv * (z_series / 2.0)

    p_cu_pu = (r_pu / 2.0) * (abs(i_hv) ** 2 + abs(i_lv) ** 2)
    p_fe_pu = g_fe_pu * (abs(v_mid) ** 2)
    p_loss_mw = (p_cu_pu + p_fe_pu) * sn_mva
    return abs(v_lv), p_loss_mw


# ---------------------------------------------------------------------------
# VALIDATION §2.3 — Toolchain control: IEEE / MATPOWER 9-bus test case
# ---------------------------------------------------------------------------


def test_ieee_9bus_toolchain_control() -> None:
    """Reproduce the 9-bus benchmark in pandapower and check exact AC KCL residuals."""
    net = pn.case9()
    pp.runpp(net, algorithm="nr", calculate_voltage_angles=True, numba=False)
    assert net.converged

    # Reference MATPOWER case9 operating point (345 kV, V_gen = 1.0 pu, P_load = 315 MW).
    p_load_mw = float(net.load["p_mw"].sum())
    assert p_load_mw == pytest.approx(315.0, abs=1e-9)

    p_slack_mw = float(net.res_ext_grid["p_mw"].sum())
    p_gen_mw = float(net.res_gen["p_mw"].sum())
    p_losses_mw = float(net.res_line["pl_mw"].sum())
    assert p_slack_mw == pytest.approx(71.955, rel=1e-3)
    assert p_gen_mw == pytest.approx(248.0, abs=1e-6)
    assert p_slack_mw + p_gen_mw - p_load_mw == pytest.approx(p_losses_mw, abs=1e-6)

    # Check extreme bus voltages against MATPOWER case9 reference.
    vm = net.res_bus["vm_pu"]
    assert float(vm.min()) == pytest.approx(0.9576, abs=5e-4)
    assert float(vm.max()) == pytest.approx(1.0034, abs=5e-4)

    # Independent AC nodal power balance via Ybus: S_calc = V * conj(Ybus @ V) must match S_bus.
    ybus = net._ppc["internal"]["Ybus"]
    v_complex = np.array(
        [
            cmath.rect(float(row["vm_pu"]), math.radians(float(row["va_degree"])))
            for _, row in net.res_bus.iterrows()
        ],
        dtype=np.complex128,
    )
    s_calc_mva = v_complex * np.conj(ybus @ v_complex) * float(net.sn_mva)
    # In pandapower res_bus, p_mw/q_mvar follow load convention (injection = -p_mw - j*q_mvar).
    s_bus_mva = np.array(
        [complex(-float(row["p_mw"]), -float(row["q_mvar"])) for _, row in net.res_bus.iterrows()],
        dtype=np.complex128,
    )
    max_mismatch_pu = float(np.max(np.abs(s_calc_mva - s_bus_mva))) / float(net.sn_mva)
    assert max_mismatch_pu < 1e-8


# ---------------------------------------------------------------------------
# VALIDATION §2.3 — Plant power flow vs hand calculation (3 operating points)
# Tolerances from docs/VALIDATION.md §2.3: <= 0.5 % voltage, <= 2 % losses.
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("label", "p_pv_mw", "q_pv_mvar", "p_bess_mw", "q_bess_mvar"),
    [
        ("full_export_unity_pf", 120.0, 0.0, 0.0, 0.0),
        ("export_with_reactive", 90.0, 20.0, 10.0, 10.0),
        ("night_bess_charge_from_grid", 0.0, 0.0, -60.0, 0.0),
    ],
)
def test_main_transformer_voltage_drop_and_losses_vs_hand_calc(
    plant_topology,
    registry: Registry,
    label: str,
    p_pv_mw: float,
    q_pv_mvar: float,
    p_bess_mw: float,
    q_bess_mvar: float,
) -> None:
    plant = build_plant_network(plant_topology, registry, grid_strength="normal")
    res = run_power_flow(
        plant,
        p_pv_mw=p_pv_mw,
        q_pv_mvar=q_pv_mvar,
        p_bess_mw=p_bess_mw,
        q_bess_mvar=q_bess_mvar,
    )
    assert res.converged, label

    tr_idx = plant.trafo_idx["TR-30-220"]
    # pandapower res_trafo: p_hv_mw > 0 means power entering HV side from HV bus;
    # so exported power LV -> HV at the HV terminal is -p_hv_mw, -q_hv_mvar.
    p_hv_export_mw = -float(plant.net.res_trafo.at[tr_idx, "p_hv_mw"])
    q_hv_export_mvar = -float(plant.net.res_trafo.at[tr_idx, "q_hv_mvar"])
    v_hv_pu = res.bus_vm_pu["BUS-AIS-220"]
    v_lv_sim_pu = res.bus_vm_pu["BUS-GIS-30-A"]
    p_loss_sim_mw = res.trafo_pl_mw["TR-30-220"]

    v_lv_hand_pu, p_loss_hand_mw = _hand_trafo_lv_and_losses(
        v_hv_pu=v_hv_pu,
        p_hv_mw=p_hv_export_mw,
        q_hv_mvar=q_hv_export_mvar,
        sn_mva=_num(registry, "substation.transformer_rating_mva"),
        vk_pct=_num(registry, "substation.transformer_vk_pct"),
        vkr_pct=_num(registry, "substation.transformer_vkr_pct"),
        pfe_kw=_num(registry, "substation.transformer_pfe_kw"),
        i0_pct=_num(registry, "substation.transformer_i0_pct"),
    )

    voltage_err_pct = abs(v_lv_sim_pu - v_lv_hand_pu) / v_lv_hand_pu * 100.0
    loss_err_pct = abs(p_loss_sim_mw - p_loss_hand_mw) / p_loss_hand_mw * 100.0

    # Tolerances fixed in docs/VALIDATION.md §2.3.
    assert voltage_err_pct <= 0.5, f"{label}: voltage error {voltage_err_pct:.4f} %"
    assert loss_err_pct <= 2.0, f"{label}: loss error {loss_err_pct:.4f} %"


# ---------------------------------------------------------------------------
# VALIDATION §2.3 — IEC 60909 short circuit at POI vs declared SCR
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("grid_strength", "scr_key"),
    [
        ("normal", "grid.scr_normal_ratio"),
        ("weak", "grid.scr_weak_ratio"),
    ],
)
def test_iec_60909_short_circuit_poi_matches_scr(
    plant_topology,
    registry: Registry,
    grid_strength: str,
    scr_key: str,
) -> None:
    strength = cast("str", grid_strength)
    plant = build_plant_network(plant_topology, registry, grid_strength=strength)  # type: ignore[arg-type]
    sc_res = run_short_circuit_poi(plant, case="max", include_plant_infeed=False)

    p_access_mw = _num(registry, "poi.access_capacity_mw")
    v_poi_kv = _num(registry, "poi.voltage_kv")
    scr = _num(registry, scr_key)
    x_over_r = _num(registry, "grid.x_over_r_ratio")

    expected_skss_mva = scr * p_access_mw
    expected_ikss_ka = expected_skss_mva / (math.sqrt(3.0) * v_poi_kv)

    assert sc_res.bus_id == "BUS-POI-220"
    assert sc_res.skss_mva == pytest.approx(expected_skss_mva, rel=1e-4)
    assert sc_res.ikss_ka == pytest.approx(expected_ikss_ka, rel=1e-4)
    assert sc_res.x_ohm / sc_res.r_ohm == pytest.approx(x_over_r, rel=1e-4)
    assert sc_res.ip_ka > math.sqrt(2.0) * sc_res.ikss_ka


# ---------------------------------------------------------------------------
# VALIDATION §1 — Invariants: power balance, sign convention, determinism
# ---------------------------------------------------------------------------


def test_sign_convention_and_determinism(plant_topology, registry: Registry) -> None:
    plant_a = build_plant_network(plant_topology, registry, grid_strength="normal")
    plant_b = build_plant_network(plant_topology, registry, grid_strength="normal")

    # BESS discharge (> 0) without PV exports to grid (P_POI > 0).
    dis_a = run_power_flow(plant_a, p_pv_mw=0.0, p_bess_mw=48.0)
    dis_b = run_power_flow(plant_b, p_pv_mw=0.0, p_bess_mw=48.0)
    assert dis_a.p_bess_mw > 0.0
    assert dis_a.p_poi_mw > 0.0
    assert dis_a.p_poi_mw < dis_a.p_bess_mw  # positive electrical losses
    # Bit-for-bit determinism on the same platform (VALIDATION §1).
    assert dis_a == dis_b

    # BESS charge (< 0) without PV imports from grid (P_POI < 0).
    chg = run_power_flow(plant_a, p_pv_mw=0.0, p_bess_mw=-48.0)
    assert chg.p_bess_mw < 0.0
    assert chg.p_poi_mw < 0.0
    assert abs(chg.p_poi_mw) > abs(chg.p_bess_mw)  # grid supplies load + losses

    # Reactive injection (> 0) raises substation voltage above unity-PF case.
    q_zero = run_power_flow(plant_a, p_pv_mw=80.0, q_pv_mvar=0.0)
    q_cap = run_power_flow(plant_a, p_pv_mw=80.0, q_pv_mvar=24.0)
    assert q_cap.q_poi_mvar > q_zero.q_poi_mvar
    assert q_cap.bus_vm_pu["BUS-GIS-30-A"] > q_zero.bus_vm_pu["BUS-GIS-30-A"]


def test_open_bus_coupler_isolates_bess_from_poi(plant_topology, registry: Registry) -> None:
    """Opening CB-30-COUP disconnects the BESS busbar section from the main transformer."""
    plant = build_plant_network(
        plant_topology,
        registry,
        switch_overrides={"CB-30-COUP": False},
    )
    # With BESS isolated (and set to 0 MW), PV still exports cleanly to POI.
    res = run_power_flow(plant, p_pv_mw=60.0, p_bess_mw=0.0)
    assert res.converged
    assert res.p_poi_mw > 58.0


def test_pv_meets_poi_reactive_requirement_autonomously(plant_topology, registry: Registry) -> None:
    """ADR 0005 Option A: PV alone meets Q/Pmax = ±0.3 at POI within installed 140 MVA."""
    p_access_mw = _num(registry, "poi.access_capacity_mw")
    q_ratio = _num(registry, "poi.reactive_q_over_p_min_ratio")
    q_req_mvar = p_access_mw * q_ratio
    pv_s_nom_mva = (
        _num(registry, "pv.mv_feeder_count")
        * _num(registry, "pv.mv_stations_per_feeder_count")
        * _num(registry, "pv.mv_station_rating_mva")
    )

    plant = build_plant_network(plant_topology, registry, grid_strength="normal")

    # The requirement applies with the POI voltage inside its normal band; with the Thevenin
    # equivalent (ADR 0007) the grid-side source voltage is moved so that V_POI = 1.0 pu.
    def _hold_poi_at_unity(p_pv: float, q_pv: float):
        # Ramp Q in from 0 so every intermediate power flow stays near a solvable point.
        res = None
        for frac in (0.0, 0.25, 0.5, 0.75, 1.0):
            for _ in range(30):
                res = run_power_flow(plant, p_pv_mw=p_pv, q_pv_mvar=frac * q_pv, p_bess_mw=0.0)
                if abs(res.v_poi_pu - 1.0) <= 1e-6:
                    break
                plant.net.ext_grid.at[plant.ext_grid_idx, "vm_pu"] -= res.v_poi_pu - 1.0
        assert res is not None
        assert abs(res.v_poi_pu - 1.0) <= 1e-6
        return res

    # Capacitive export (+0.3 * P_max = +36 Mvar at POI) with BESS idle:
    # PV supplies active losses + internal reactive losses while staying inside pv_s_nom_mva.
    p_pv_cap, q_pv_cap = 122.0, 56.0
    res_cap = _hold_poi_at_unity(p_pv_cap, q_pv_cap)
    assert res_cap.converged
    assert res_cap.p_poi_mw >= p_access_mw
    assert res_cap.q_poi_mvar >= q_req_mvar
    assert math.hypot(p_pv_cap, q_pv_cap) <= pv_s_nom_mva

    # Inductive absorption (-0.3 * P_max = -36 Mvar at POI) with BESS idle:
    p_pv_ind, q_pv_ind = 122.0, -24.0
    res_ind = _hold_poi_at_unity(p_pv_ind, q_pv_ind)
    assert res_ind.converged
    assert res_ind.p_poi_mw >= p_access_mw
    assert res_ind.q_poi_mvar <= -q_req_mvar
    assert math.hypot(p_pv_ind, q_pv_ind) <= pv_s_nom_mva


@settings(max_examples=25, deadline=None)
@given(
    p_pv_mw=st.floats(min_value=0.0, max_value=120.0, allow_nan=False, allow_infinity=False),
    p_bess_mw=st.floats(min_value=-96.0, max_value=96.0, allow_nan=False, allow_infinity=False),
    q_pv_mvar=st.floats(min_value=-20.0, max_value=20.0, allow_nan=False, allow_infinity=False),
)
def test_active_power_balance_invariant(
    p_pv_mw: float,
    p_bess_mw: float,
    q_pv_mvar: float,
) -> None:
    """VALIDATION §1: |P_PV + P_BESS - losses - P_POI| / S_base <= 1e-6 pu."""
    # Keep net plant active power within realistic operating envelope of the 150 MVA transformer.
    net_p = p_pv_mw + p_bess_mw
    if abs(net_p) > 130.0:
        p_bess_mw = max(-96.0, min(96.0, 120.0 - p_pv_mw))

    reg = load_registry()
    topo_res = load_topology(registry=reg)
    assert topo_res.topology is not None
    plant = build_plant_network(topo_res.topology, reg, grid_strength="normal")
    res = run_power_flow(plant, p_pv_mw=p_pv_mw, q_pv_mvar=q_pv_mvar, p_bess_mw=p_bess_mw)
    assert res.converged

    element_losses_mw = sum(res.line_pl_mw.values()) + sum(res.trafo_pl_mw.values())
    balance_err_pu = abs((res.p_pv_mw + res.p_bess_mw - element_losses_mw) - res.p_poi_mw) / (
        plant.s_base_mva
    )
    assert balance_err_pu <= 1e-6
    assert abs(res.p_losses_mw - element_losses_mw) / plant.s_base_mva <= 1e-6


# ---------------------------------------------------------------------------
# VALIDATION §2.3 — Thevenin equivalent behind the POI vs analytic solution (ADR 0007)
# ---------------------------------------------------------------------------


def _analytic_poi_voltage_pu(
    *, p_mw: float, q_mvar: float, sk_mva: float, c_max: float, x_over_r: float, v_src_pu: float
) -> float:
    """|V_POI| for an ideal source V_src∠0 behind Z_th = c_max·Un²/Sk (per unit on Sk base).

    S = P + jQ leaves the POI toward the source: V_POI = V_src + Z·conj(S / V_POI).
    Solved by fixed-point iteration (contractive for the operating points tested).
    """
    r_pu = c_max / math.sqrt(1.0 + x_over_r * x_over_r)
    z_pu = complex(r_pu, x_over_r * r_pu)
    s_pu = complex(p_mw, q_mvar) / sk_mva
    v = complex(v_src_pu, 0.0)
    for _ in range(200):
        v = v_src_pu + z_pu * (s_pu / v).conjugate()
    return abs(v)


# Weak grid (SCR 1.6) at ~120 MW and unity power factor is beyond the nose of the P-V curve
# (no steady-state solution): it is only operable with reactive support, hence the Q cases.
@pytest.mark.parametrize(
    ("grid_strength", "scr_key", "p_pv_mw", "q_pv_mvar"),
    [
        ("normal", "grid.scr_normal_ratio", 60.0, 0.0),
        ("normal", "grid.scr_normal_ratio", 122.0, 0.0),
        ("normal", "grid.scr_normal_ratio", 122.0, 30.0),
        ("weak", "grid.scr_weak_ratio", 60.0, 0.0),
        ("weak", "grid.scr_weak_ratio", 60.0, 20.0),
        ("weak", "grid.scr_weak_ratio", 122.0, 60.0),
    ],
)
def test_thevenin_poi_voltage_matches_analytic(
    plant_topology,
    registry: Registry,
    grid_strength: str,
    scr_key: str,
    p_pv_mw: float,
    q_pv_mvar: float,
) -> None:
    plant = build_plant_network(plant_topology, registry, grid_strength=grid_strength)  # type: ignore[arg-type]
    res = run_power_flow(plant, p_pv_mw=p_pv_mw, q_pv_mvar=q_pv_mvar, p_bess_mw=0.0)
    assert res.converged

    v_hand = _analytic_poi_voltage_pu(
        p_mw=res.p_poi_mw,
        q_mvar=res.q_poi_mvar,
        sk_mva=_num(registry, scr_key) * _num(registry, "poi.access_capacity_mw"),
        c_max=_num(registry, "grid.sc_voltage_factor_cmax_ratio"),
        x_over_r=_num(registry, "grid.x_over_r_ratio"),
        v_src_pu=_num(registry, "grid.poi_voltage_setpoint_pu"),
    )
    err_pct = abs(res.v_poi_pu - v_hand) / v_hand * 100.0
    assert err_pct <= 0.5, f"{grid_strength} P={p_pv_mw} Q={q_pv_mvar}: {err_pct:.4f} %"


def test_grid_strength_changes_poi_voltage(plant_topology, registry: Registry) -> None:
    """ADR 0007 / review I5: the declared SCR must influence the steady-state power flow."""
    v_by_strength = {}
    for strength in ("normal", "weak"):
        plant = build_plant_network(plant_topology, registry, grid_strength=strength)  # type: ignore[arg-type]
        v_by_strength[strength] = run_power_flow(plant, p_pv_mw=60.0).v_poi_pu
    assert v_by_strength["normal"] != 1.0
    assert abs(v_by_strength["weak"] - 1.0) > abs(v_by_strength["normal"] - 1.0)
