"""VALIDATION §2.10: voltage control service (ADR 0031).

Expected values are hand calculations from BOE-A-2026-15127 (P.O. 7.4 §10.3, §11 and annex 2;
P.O. 14.4 §29).
"""

from __future__ import annotations

import pandas as pd
import pytest

from vega.grid import voltage_control as vc
from vega.grid.network import build_plant_network, run_power_flow
from vega.registry.check import load_registry
from vega.topology.check import load_topology

TOL_EUR = 1e-9


@pytest.fixture(scope="module")
def params() -> vc.VoltageControlParams:
    return vc.load_voltage_control_parameters()


@pytest.fixture(scope="module")
def plant() -> vc.VoltagePlant:
    return vc.load_voltage_plant()


def test_prices(params: vc.VoltageControlParams) -> None:
    assert vc.energy_price_eur(params, "tr", p_net_mw=10.0, pma=40.0) == pytest.approx(2.0)
    assert vc.energy_price_eur(params, "tr", p_net_mw=0.0, pma=40.0) == pytest.approx(7.3)
    assert vc.energy_price_eur(params, "tr", p_net_mw=-1.0, pma=-10.0) == pytest.approx(5.0)
    assert vc.energy_price_eur(params, "fixed", p_net_mw=10.0, pma=40.0) == pytest.approx(0.0)
    assert vc.energy_price_eur(params, "fixed", p_net_mw=0.0, pma=40.0) == pytest.approx(6.3)


def test_penalties(params: vc.VoltageControlParams) -> None:
    pay = lambda m, p: vc.penalty_eur(params, m, q_mvarh=10.0, p_net_mw=p, pma=40.0)  # noqa: E731
    assert pay("tr", 10.0) == pytest.approx(24.0, abs=TOL_EUR)
    assert pay("tr", 0.0) == pytest.approx(87.6, abs=TOL_EUR)
    assert pay("fixed", 10.0) == pytest.approx(10.0, abs=TOL_EUR)
    assert pay("fixed", 0.0) == pytest.approx(75.6, abs=TOL_EUR)
    assert pay("basic", 0.0) == pytest.approx(10.0, abs=TOL_EUR)


def test_fixed_term_needs_half_of_the_required_energy(params: vc.VoltageControlParams) -> None:
    term = lambda m, share: vc.fixed_term_eur(  # noqa: E731
        params, m, installed_mw=216.0, days=30, delivered_share=share
    )
    assert term("tr", 0.5) == pytest.approx(17496.0)
    assert term("fixed", 1.0) == pytest.approx(4536.0)
    assert term("tr", 0.49) == 0.0


def test_required_reactive_in_voltage_mode(params: vc.VoltageControlParams) -> None:
    # (223 - 225) / 220 * 30 * 36 = -9.818 Mvar (absorbs), no deadband.
    q = vc.q_required_mvar(params, u_ref_kv=223.0, u_kv=225.0, u_base_kv=220.0, q_max_mvar=36.0)
    assert q == pytest.approx(-9.818181818, abs=1e-6)
    assert vc.q_required_mvar(
        params, u_ref_kv=223.0, u_kv=223.0, u_base_kv=220.0, q_max_mvar=36.0
    ) == pytest.approx(0.0)


@pytest.mark.parametrize(
    ("q_req", "q", "p", "expected"),
    [
        (0.0, 1.0, 10.0, 5.4),  # Qreq = 0: 15 % Qmax
        (-3.0, -2.0, 10.0, 5.4),  # |Qreq| <= 15 % Qmax
        (-20.0, -25.0, 10.0, 5.4),  # same direction, above the requirement
        (-20.0, -15.0, 10.0, 1.8),  # same direction, below: 5 % Qmax
        (-20.0, 4.0, 10.0, 1.8),  # opposite direction
        (-20.0, -15.0, 0.0, 20.0),  # P <= 0, same direction and below: Qreq
        (-20.0, -25.0, 0.0, 1.8),  # P <= 0, above
        (-20.0, 4.0, 0.0, 21.8),  # P <= 0, opposite: Qreq + 5 % Qmax, capped at Qreq + 5
        (0.0, 1.0, 0.0, 5.4),
    ],
)
def test_reactive_tolerance(
    params: vc.VoltageControlParams, q_req: float, q: float, p: float, expected: float
) -> None:
    got = vc.q_tolerance_mvar(params, q_req_mvar=q_req, q_mvar=q, p_mw=p, q_max_mvar=36.0)
    assert got == pytest.approx(expected)


@pytest.mark.heavy
def test_capability_respects_converter_and_transformer_ratings(
    params: vc.VoltageControlParams, plant: vc.VoltagePlant
) -> None:
    curve = vc.pq_capability(plant, params)
    assert curve["p_target_mw"].min() < 0.0 < curve["p_target_mw"].max()
    assert 0.0 in set(curve["p_target_mw"])  # night mode
    s_conv = (curve["p_conv_mw"] ** 2 + curve["q_conv_mvar"] ** 2) ** 0.5
    assert (s_conv <= plant.pv_s_mva + plant.bess_s_mva + 1e-6).all()
    assert (curve["trafo_loading_pct"] <= 100.0 + 1e-6).all()
    assert (curve["trafo_s_ratio"] <= 1.0 + 1e-6).all()  # apparent power, any winding
    # Capability is read at nominal POI voltage, with the plant buses inside their band.
    assert curve["u_poi_pu"].to_numpy() == pytest.approx(1.0, abs=1e-3)
    assert (curve["u_bus_max_pu"] <= 1.1 + 1e-4).all()
    assert (curve["u_bus_min_pu"] >= 0.9 - 1e-4).all()
    # Every point is limited by the converters, a transformer or a plant bus, not by the grid.
    converter = (curve["p_conv_mw"] ** 2 + curve["q_conv_mvar"] ** 2) ** 0.5
    binding = (
        (converter >= plant.pv_s_mva + plant.bess_s_mva - 0.5)
        | (curve["trafo_s_ratio"] >= 0.999)
        | (curve["trafo_loading_pct"] >= 99.9)
        | (curve["u_bus_max_pu"] >= 1.1 - 1e-3)
        | (curve["u_bus_min_pu"] <= 0.9 + 1e-3)
    )
    assert binding.all()
    assert (curve.loc[curve["q_conv_mvar"] > 0, "u_bus_min_pu"] > 0.9 + 1e-3).all()
    s_poi = (curve["p_poi_mw"] ** 2 + curve["q_poi_mvar"] ** 2) ** 0.5
    assert s_poi.max() <= 150.0 + 1e-3  # main transformer
    at_zero = curve[curve["p_target_mw"] == 0.0]
    assert at_zero["q_poi_mvar"].max() >= plant.q_obligatory_mvar
    assert at_zero["q_poi_mvar"].min() <= -plant.q_obligatory_mvar


def test_closed_loop_matches_power_flow(
    params: vc.VoltageControlParams, plant: vc.VoltagePlant
) -> None:
    point = vc.solve_operating_point(plant, params, p_mw=50.0, u_src_pu=1.025)
    q_req = vc.q_required_mvar(
        params,
        u_ref_kv=params.number("po74.u_ref_kv"),
        u_kv=point.u_poi_kv,
        u_base_kv=plant.u_base_kv,
        q_max_mvar=plant.q_obligatory_mvar,
    )
    expected = max(-plant.q_obligatory_mvar, min(plant.q_obligatory_mvar, q_req))
    assert point.q_poi_mvar == pytest.approx(expected, abs=0.01)

    # Losses close against an independent pandapower solve of the same injections.
    reg = load_registry()
    topo = load_topology(registry=reg).topology
    assert topo is not None
    net = build_plant_network(topo, reg)
    net.net.ext_grid.at[net.ext_grid_idx, "vm_pu"] = 1.025
    pf = run_power_flow(
        net,
        p_pv_mw=point.p_pv_mw,
        q_pv_mvar=point.q_pv_mvar,
        p_bess_mw=point.p_bess_mw,
        q_bess_mvar=point.q_bess_mvar,
    )
    branches = sum(pf.line_pl_mw.values()) + sum(pf.trafo_pl_mw.values())
    assert pf.p_losses_mw == pytest.approx(branches, abs=1e-3)
    assert point.p_losses_mw == pytest.approx(pf.p_losses_mw, abs=1e-3)


def test_loss_baseline_is_unity_power_factor(
    params: vc.VoltageControlParams, plant: vc.VoltagePlant
) -> None:
    base = vc.solve_unity_point(plant, p_mw=50.0, u_src_pu=1.025)
    assert base.q_poi_mvar == pytest.approx(0.0, abs=0.01)


def test_settlement_of_a_hand_built_month(
    params: vc.VoltageControlParams, plant: vc.VoltagePlant
) -> None:
    hours = pd.date_range("2026-06-01", periods=2, freq="h", tz="UTC")
    frame = pd.DataFrame(
        {
            "p_net_mw": [0.0, 50.0],
            "q_req_mvar": [-10.0, -10.0],
            "q_mvar": [-10.0, -10.0],
            "pma": [40.0, 40.0],
            "extra_losses_mw": [0.2, 0.1],
        },
        index=hours,
    )
    out = vc.settle(params, frame, "tr", installed_mw=216.0)
    month = out.iloc[0]
    assert month["q_mvarh"] == pytest.approx(20.0)
    assert month["variable_eur"] == pytest.approx(10.0 * 7.3 + 10.0 * 2.0)
    assert month["fixed_eur"] == pytest.approx(2.7 * 216.0 * 1)  # one day of data
    assert month["loss_cost_eur"] == pytest.approx(0.3 * 40.0)
    assert month["penalty_eur"] == 0.0


def test_every_parameter_is_cited(params: vc.VoltageControlParams) -> None:
    for key, parameter in params.parameters.items():
        assert parameter.source, key
        if parameter.kind.value == "normative":
            assert parameter.verified, key
