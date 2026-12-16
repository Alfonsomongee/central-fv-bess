"""Build and solve the pandapower steady-state and IEC 60909 short-circuit network.

Single source of truth: ``data/topology/plant.yaml`` + ``data/registry/*.yaml``.
Zero numerical domain literals live in this module.

Sign convention (CLAUDE.md rule 4):
- P > 0 exported toward the transmission grid (``p_poi_mw > 0``).
- ``p_bess_mw > 0`` discharging, ``< 0`` charging.
- Q > 0 reactive power injected toward the grid (capacitive from the grid's perspective).
"""

from __future__ import annotations

import copy
import math
import re
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any, Literal

import pandapower as pp
import pandapower.shortcircuit as sc

from vega.registry.check import Registry
from vega.topology.check import resolve_float, resolve_int, resolve_kv, resolve_str
from vega.topology.generated import InjectionKind, PlantTopology, SwitchTargetKind

GridStrength = Literal["normal", "weak"]
THEVENIN_C_MAX_KEY = "grid.sc_voltage_factor_cmax_ratio"
ShortCircuitCase = Literal["max", "min"]

_VECTOR_GROUP_CLOCK = re.compile(r"(\d+)$")


def _vector_group_shift_deg(vector_group: str) -> float:
    """Convert IEC 60076 vector group clock number to pandapower HV->LV shift_degree.

    In IEC 60076, clock number ``n`` means the LV phasor lags the HV phasor by ``n * 30°``
    (e.g. ``YNd11`` -> LV lags by 330°, i.e. leads by 30°, so ``shift_degree = -30.0``).
    """
    match = _VECTOR_GROUP_CLOCK.search(vector_group.strip())
    if match is None:
        return 0.0
    clock = int(match.group(1)) % 12
    if clock > 6:
        return float((clock - 12) * 30)
    return float(clock * 30)


def _finite_or_zero(value: float) -> float:
    return 0.0 if math.isnan(value) else float(value)


@dataclass(frozen=True)
class PlantNetwork:
    """Compiled pandapower network with stable topology ID -> pandapower index maps."""

    net: Any
    topology: PlantTopology
    registry: Registry
    grid_strength: GridStrength
    bus_idx: dict[str, int]
    line_idx: dict[str, int]
    trafo_idx: dict[str, int]
    switch_idx: dict[str, int]
    sgen_idx: dict[str, int]
    ext_grid_idx: int
    thevenin_idx: int
    s_base_mva: float


@dataclass(frozen=True)
class PowerFlowResult:
    converged: bool
    p_poi_mw: float
    q_poi_mvar: float
    v_poi_pu: float
    p_pv_mw: float
    q_pv_mvar: float
    p_bess_mw: float
    q_bess_mvar: float
    p_losses_mw: float
    q_losses_mvar: float
    bus_vm_pu: dict[str, float]
    bus_va_deg: dict[str, float]
    trafo_pl_mw: dict[str, float]
    trafo_ql_mvar: dict[str, float]
    trafo_loading_pct: dict[str, float]
    line_pl_mw: dict[str, float]
    line_loading_pct: dict[str, float]


@dataclass(frozen=True)
class ShortCircuitResult:
    bus_id: str
    ikss_ka: float
    skss_mva: float
    ip_ka: float
    r_ohm: float
    x_ohm: float


def build_plant_network(
    topology: PlantTopology,
    registry: Registry,
    *,
    grid_strength: GridStrength = "normal",
    tap_pos: int | None = None,
    switch_overrides: Mapping[str, bool] | None = None,
) -> PlantNetwork:
    """Build a pandapower network strictly from ``plant.yaml`` and ``data/registry/``."""
    f_hz = resolve_float(registry, topology.frequency_hz_ref)
    s_base_mva = resolve_float(registry, topology.s_base_mva_ref)
    net = pp.create_empty_network(name=topology.plant_id, f_hz=f_hz, sn_mva=s_base_mva)

    bus_idx: dict[str, int] = {}
    for bus in topology.buses:
        vn_kv = resolve_kv(registry, bus.voltage_kv_ref)
        idx = int(pp.create_bus(net, vn_kv=vn_kv, name=bus.id, zone=bus.zone.value))
        bus_idx[bus.id] = idx

    # External grid (ADR 0007): ideal source behind the IEC 60909 network-feeder impedance
    # Z_th = c_max * Un^2 / S''k, with S''k = SCR * P_ref. P_POI/Q_POI are read at the POI end.
    eg = topology.external_grid
    vm_pu = resolve_float(registry, eg.vm_pu_ref)
    scr_key = eg.scr_normal_ref if grid_strength == "normal" else eg.scr_weak_ref
    scr = resolve_float(registry, scr_key)
    p_ref_mw = resolve_float(registry, eg.s_ref_mw_ref)
    sk_mva = scr * p_ref_mw
    x_over_r = resolve_float(registry, eg.x_over_r_ref)
    c_max = resolve_float(registry, THEVENIN_C_MAX_KEY)
    rx_ratio = 1.0 / x_over_r
    poi_bus = bus_idx[eg.bus]
    src_bus = int(
        pp.create_bus(
            net, vn_kv=float(net.bus.at[poi_bus, "vn_kv"]), name=f"{eg.id}-SRC", zone="grid"
        )
    )
    # On the S''k base the feeder impedance magnitude is exactly c_max.
    r_th_pu = c_max / math.sqrt(1.0 + x_over_r * x_over_r)
    thevenin_idx = int(
        pp.create_impedance(
            net,
            from_bus=poi_bus,
            to_bus=src_bus,
            rft_pu=r_th_pu,
            xft_pu=x_over_r * r_th_pu,
            sn_mva=sk_mva,
            name=f"{eg.id}-ZTH",
        )
    )
    # The internal source is an infinite bus for IEC 60909 (S_sc = 1e9 * S''k).
    ext_grid_idx = int(
        pp.create_ext_grid(
            net,
            bus=src_bus,
            vm_pu=vm_pu,
            va_degree=0.0,
            name=eg.id,
            s_sc_max_mva=sk_mva * 1e9,
            s_sc_min_mva=sk_mva * 1e9,
            rx_max=rx_ratio,
            rx_min=rx_ratio,
        )
    )

    line_idx: dict[str, int] = {}
    for line in topology.lines:
        parallel = resolve_int(registry, line.parallel_ref) if line.parallel_ref else 1
        idx = int(
            pp.create_line_from_parameters(
                net,
                from_bus=bus_idx[line.from_bus],
                to_bus=bus_idx[line.to_bus],
                length_km=resolve_float(registry, line.length_km_ref),
                r_ohm_per_km=resolve_float(registry, line.r_ohm_per_km_ref),
                x_ohm_per_km=resolve_float(registry, line.x_ohm_per_km_ref),
                c_nf_per_km=resolve_float(registry, line.c_nf_per_km_ref),
                max_i_ka=resolve_float(registry, line.max_i_ka_ref),
                parallel=parallel,
                type="ol" if line.kind.value == "overhead" else "cs",
                name=line.id,
            )
        )
        line_idx[line.id] = idx

    trafo_idx: dict[str, int] = {}
    for tr in topology.transformers:
        parallel = resolve_int(registry, tr.parallel_ref) if tr.parallel_ref else 1
        vector_group = resolve_str(registry, tr.vector_group_ref)
        shift_deg = _vector_group_shift_deg(vector_group)

        oltc_kwargs: dict[str, Any] = {}
        if tr.oltc is not None:
            t_neutral = resolve_int(registry, tr.oltc.tap_neutral_ref)
            oltc_kwargs = {
                "tap_side": tr.oltc.tap_side.value,
                "tap_step_percent": resolve_float(registry, tr.oltc.tap_step_pct_ref),
                "tap_min": resolve_int(registry, tr.oltc.tap_min_ref),
                "tap_max": resolve_int(registry, tr.oltc.tap_max_ref),
                "tap_neutral": t_neutral,
                "tap_pos": t_neutral if tap_pos is None else tap_pos,
                "tap_changer_type": "Ratio",
                "oltc": True,
            }

        idx = int(
            pp.create_transformer_from_parameters(
                net,
                hv_bus=bus_idx[tr.hv_bus],
                lv_bus=bus_idx[tr.lv_bus],
                sn_mva=resolve_float(registry, tr.sn_mva_ref),
                vn_hv_kv=resolve_kv(registry, tr.vn_hv_kv_ref),
                vn_lv_kv=resolve_kv(registry, tr.vn_lv_kv_ref),
                vk_percent=resolve_float(registry, tr.vk_pct_ref),
                vkr_percent=resolve_float(registry, tr.vkr_pct_ref),
                pfe_kw=resolve_float(registry, tr.pfe_kw_ref),
                i0_percent=resolve_float(registry, tr.i0_pct_ref),
                shift_degree=shift_deg,
                vector_group=vector_group,
                parallel=parallel,
                name=tr.id,
                **oltc_kwargs,
            )
        )
        trafo_idx[tr.id] = idx

    overrides = switch_overrides or {}
    switch_idx: dict[str, int] = {}
    for sw in topology.switches:
        closed = overrides.get(sw.id, sw.closed)
        if sw.target_kind == SwitchTargetKind.bus:
            et = "b"
            element = bus_idx[sw.target]
        elif sw.target_kind == SwitchTargetKind.line:
            et = "l"
            element = line_idx[sw.target]
        else:
            et = "t"
            element = trafo_idx[sw.target]
        idx = int(
            pp.create_switch(
                net,
                bus=bus_idx[sw.bus],
                element=element,
                et=et,
                closed=closed,
                type="CB",
                name=sw.id,
            )
        )
        switch_idx[sw.id] = idx

    sgen_idx: dict[str, int] = {}
    for inj in topology.injections:
        unit_s = resolve_float(registry, inj.unit_s_nom_mva_ref)
        units = resolve_int(registry, inj.units_per_group_ref)
        idx = int(
            pp.create_sgen(
                net,
                bus=bus_idx[inj.bus],
                p_mw=0.0,
                q_mvar=0.0,
                sn_mva=unit_s * units,
                name=inj.id,
                type=inj.kind.value,
            )
        )
        sgen_idx[inj.id] = idx

    return PlantNetwork(
        net=net,
        topology=topology,
        registry=registry,
        grid_strength=grid_strength,
        bus_idx=bus_idx,
        line_idx=line_idx,
        trafo_idx=trafo_idx,
        switch_idx=switch_idx,
        sgen_idx=sgen_idx,
        ext_grid_idx=ext_grid_idx,
        thevenin_idx=thevenin_idx,
        s_base_mva=s_base_mva,
    )


def run_power_flow(
    plant: PlantNetwork,
    *,
    p_pv_mw: float = 0.0,
    q_pv_mvar: float = 0.0,
    p_bess_mw: float = 0.0,
    q_bess_mvar: float = 0.0,
    pv_group_p_mw: Mapping[str, float] | None = None,
    bess_group_p_mw: Mapping[str, float] | None = None,
) -> PowerFlowResult:
    """Run an AC Newton-Raphson power flow for the requested PV and BESS operating point.

    References:
        [pandapower-3.5.6] pandapower.runpp
        [thurner2018]
    """
    net = plant.net
    pv_injs = [inj for inj in plant.topology.injections if inj.kind == InjectionKind.pv]
    bess_injs = [inj for inj in plant.topology.injections if inj.kind == InjectionKind.bess]

    n_pv = len(pv_injs)
    n_bess = len(bess_injs)

    for inj in pv_injs:
        idx = plant.sgen_idx[inj.id]
        net.sgen.at[idx, "p_mw"] = (
            float(pv_group_p_mw[inj.id])
            if pv_group_p_mw is not None and inj.id in pv_group_p_mw
            else p_pv_mw / n_pv
        )
        net.sgen.at[idx, "q_mvar"] = q_pv_mvar / n_pv

    for inj in bess_injs:
        idx = plant.sgen_idx[inj.id]
        net.sgen.at[idx, "p_mw"] = (
            float(bess_group_p_mw[inj.id])
            if bess_group_p_mw is not None and inj.id in bess_group_p_mw
            else p_bess_mw / n_bess
        )
        net.sgen.at[idx, "q_mvar"] = q_bess_mvar / n_bess

    pp.runpp(
        net,
        algorithm="nr",
        calculate_voltage_angles=True,
        enforce_q_lims=False,
        numba=False,
    )

    converged = bool(net.converged)
    # Power entering the Thevenin impedance at its POI end = power delivered to the grid
    # (P > 0 export, Q > 0 injection). Losses in Z_th belong to the grid, not to the plant.
    p_poi_mw = float(net.res_impedance.at[plant.thevenin_idx, "p_from_mw"])
    q_poi_mvar = float(net.res_impedance.at[plant.thevenin_idx, "q_from_mvar"])
    v_poi_pu = float(net.res_bus.at[plant.bus_idx[plant.topology.poi_bus], "vm_pu"])

    p_pv_actual = sum(
        _finite_or_zero(float(net.res_sgen.at[plant.sgen_idx[inj.id], "p_mw"])) for inj in pv_injs
    )
    q_pv_actual = sum(
        _finite_or_zero(float(net.res_sgen.at[plant.sgen_idx[inj.id], "q_mvar"])) for inj in pv_injs
    )
    p_bess_actual = sum(
        _finite_or_zero(float(net.res_sgen.at[plant.sgen_idx[inj.id], "p_mw"])) for inj in bess_injs
    )
    q_bess_actual = sum(
        _finite_or_zero(float(net.res_sgen.at[plant.sgen_idx[inj.id], "q_mvar"]))
        for inj in bess_injs
    )

    p_losses_mw = p_pv_actual + p_bess_actual - p_poi_mw
    q_losses_mvar = q_pv_actual + q_bess_actual - q_poi_mvar

    bus_vm_pu = {
        bus_id: float(net.res_bus.at[idx, "vm_pu"]) for bus_id, idx in plant.bus_idx.items()
    }
    bus_va_deg = {
        bus_id: float(net.res_bus.at[idx, "va_degree"]) for bus_id, idx in plant.bus_idx.items()
    }
    trafo_pl_mw = {
        tr_id: _finite_or_zero(float(net.res_trafo.at[idx, "pl_mw"]))
        for tr_id, idx in plant.trafo_idx.items()
    }
    trafo_ql_mvar = {
        tr_id: _finite_or_zero(float(net.res_trafo.at[idx, "ql_mvar"]))
        for tr_id, idx in plant.trafo_idx.items()
    }
    trafo_loading_pct = {
        tr_id: _finite_or_zero(float(net.res_trafo.at[idx, "loading_percent"]))
        for tr_id, idx in plant.trafo_idx.items()
    }
    line_pl_mw = {
        ln_id: _finite_or_zero(float(net.res_line.at[idx, "pl_mw"]))
        for ln_id, idx in plant.line_idx.items()
    }
    line_loading_pct = {
        ln_id: _finite_or_zero(float(net.res_line.at[idx, "loading_percent"]))
        for ln_id, idx in plant.line_idx.items()
    }

    return PowerFlowResult(
        converged=converged,
        p_poi_mw=p_poi_mw,
        q_poi_mvar=q_poi_mvar,
        v_poi_pu=v_poi_pu,
        p_pv_mw=p_pv_actual,
        q_pv_mvar=q_pv_actual,
        p_bess_mw=p_bess_actual,
        q_bess_mvar=q_bess_actual,
        p_losses_mw=p_losses_mw,
        q_losses_mvar=q_losses_mvar,
        bus_vm_pu=bus_vm_pu,
        bus_va_deg=bus_va_deg,
        trafo_pl_mw=trafo_pl_mw,
        trafo_ql_mvar=trafo_ql_mvar,
        trafo_loading_pct=trafo_loading_pct,
        line_pl_mw=line_pl_mw,
        line_loading_pct=line_loading_pct,
    )


def run_short_circuit_poi(
    plant: PlantNetwork,
    *,
    case: ShortCircuitCase = "max",
    include_plant_infeed: bool = False,
) -> ShortCircuitResult:
    """Compute balanced 3-phase IEC 60909 short-circuit quantities at the POI bus.

    References:
        [pandapower-3.5.6] pandapower.shortcircuit.calc_sc
        [thurner2018sc] implementación de IEC 60909 en pandapower
        [iec-60909-0-2016] Tabla 1 (factor de tensión c), por fuente secundaria
    """
    net = copy.deepcopy(plant.net)
    poi_id = plant.topology.poi_bus
    poi_idx = plant.bus_idx[poi_id]

    if not include_plant_infeed:
        net.sgen["in_service"] = False
        net.line["in_service"] = False
        net.trafo["in_service"] = False

    sc.calc_sc(
        net,
        bus=poi_idx,
        fault="3ph",
        case=case,
        ip=True,
        check_connectivity=True,
    )
    row = net.res_bus_sc.loc[poi_idx]
    return ShortCircuitResult(
        bus_id=poi_id,
        ikss_ka=float(row["ikss_ka"]),
        skss_mva=float(row["skss_mw"]),
        ip_ka=float(row["ip_ka"]),
        r_ohm=float(row["rk_ohm"]),
        x_ohm=float(row["xk_ohm"]),
    )
