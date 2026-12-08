"""Hybrid Plant Power Controller (PPC) coordinating PV, BESS and AC power flow (T10).

Enforces:
- POI active export limit (``poi.access_capacity_mw``, 120 MW) strictly in steady state.
- PV-only charging by default (``ppc.charge_from_grid_default_flag``).
- Converter apparent-power capability envelopes (``|S| <= S_nom``).
- Optional POI ramp-rate limit (``ppc.poi_ramp_rate_pct_per_min``).
- Exact AC power balance ``P_PV + P_BESS - P_losses - P_aux == P_POI`` via pandapower.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Literal

from vega.bess import BessModel, BessState
from vega.grid import PlantNetwork, build_plant_network, run_power_flow
from vega.registry.check import Registry
from vega.topology.generated import PlantTopology


def _num(reg: Registry, key: str) -> float:
    val = reg.parameters[key].value
    if not isinstance(val, int | float) or isinstance(val, bool):
        raise TypeError(f"Registry parameter {key!r} must be numeric, got {type(val).__name__}")
    return float(val)


def _flag(reg: Registry, key: str) -> bool:
    val = reg.parameters[key].value
    if not isinstance(val, bool):
        raise TypeError(f"Registry parameter {key!r} must be bool, got {type(val).__name__}")
    return val


@dataclass(frozen=True)
class PPCStepResult:
    """Result of one quasi-static PPC + BESS + pandapower step."""

    converged: bool
    p_pv_mw: float
    q_pv_mvar: float
    p_pv_curtailed_ppc_mw: float
    p_bess_mw: float
    q_bess_mvar: float
    p_aux_mw: float
    p_losses_mw: float
    p_poi_mw: float
    q_poi_mvar: float
    v_poi_pu: float
    v_gis_30_pu: float
    max_trafo_loading_pct: float
    max_line_loading_pct: float
    bess_thermal_alarm: bool
    poi_limit_active: bool
    next_bess_state: BessState


class HybridPPC:
    """Coordinated hybrid PPC enforcing POI access limits and pandapower AC power balance."""

    def __init__(
        self,
        *,
        plant: PlantNetwork,
        bess: BessModel,
        p_access_mw: float,
        pv_s_nom_mva: float,
        ramp_rate_mw_per_min: float,
        charge_from_grid_default: bool,
    ) -> None:
        self.plant = plant
        self.bess = bess
        self.p_access_mw = p_access_mw
        self.pv_s_nom_mva = pv_s_nom_mva
        self.bess_s_nom_mva = bess.s_nom_mva
        self.ramp_rate_mw_per_min = ramp_rate_mw_per_min
        self.charge_from_grid_default = charge_from_grid_default

    @classmethod
    def from_registry(
        cls,
        topology: PlantTopology,
        reg: Registry,
        *,
        grid_strength: Literal["normal", "weak"] = "normal",
    ) -> HybridPPC:
        plant = build_plant_network(topology, reg, grid_strength=grid_strength)
        bess = BessModel.from_registry(reg)
        p_access_mw = _num(reg, "poi.access_capacity_mw")
        pv_s_nom_mva = (
            _num(reg, "pv.mv_feeder_count")
            * _num(reg, "pv.mv_stations_per_feeder_count")
            * _num(reg, "pv.mv_station_rating_mva")
        )
        ramp_pct_per_min = _num(reg, "ppc.poi_ramp_rate_pct_per_min")
        ramp_mw_per_min = p_access_mw * (ramp_pct_per_min / 100.0)
        return cls(
            plant=plant,
            bess=bess,
            p_access_mw=p_access_mw,
            pv_s_nom_mva=pv_s_nom_mva,
            ramp_rate_mw_per_min=ramp_mw_per_min,
            charge_from_grid_default=_flag(reg, "ppc.charge_from_grid_default_flag"),
        )

    def _clamp_reactive(self, p_mw: float, q_req_mvar: float, s_nom_mva: float) -> float:
        q_max = math.sqrt(max(0.0, s_nom_mva * s_nom_mva - p_mw * p_mw))
        return max(-q_max, min(q_max, q_req_mvar))

    def step(
        self,
        *,
        bess_state: BessState,
        p_pv_available_ac_mw: float,
        p_bess_setpoint_mw: float,
        dt_h: float,
        temp_air_c: float,
        q_pv_setpoint_mvar: float = 0.0,
        q_bess_setpoint_mvar: float = 0.0,
        charge_from_grid_allowed: bool | None = None,
        p_poi_prev_mw: float | None = None,
        enforce_ramp: bool = False,
    ) -> PPCStepResult:
        """Execute one coordinated hybrid control step with exact AC power flow."""
        allow_grid_chg = (
            self.charge_from_grid_default
            if charge_from_grid_allowed is None
            else charge_from_grid_allowed
        )
        p_pv_avail = max(0.0, p_pv_available_ac_mw)

        # 1. Enforce PV-only charging rule (ADR 0002 & ADR 0005).
        p_bess_cmd = p_bess_setpoint_mw
        if not allow_grid_chg and p_bess_cmd < 0.0:
            p_bess_cmd = max(p_bess_cmd, -p_pv_avail)

        # 2. Effective POI upper ceiling (access capacity + optional ramp rate).
        p_poi_ceiling = self.p_access_mw
        if enforce_ramp and p_poi_prev_mw is not None:
            max_delta = self.ramp_rate_mw_per_min * (dt_h * 60.0)
            p_poi_ceiling = min(p_poi_ceiling, p_poi_prev_mw + max_delta)

        # 3. Run BESS step and iteratively enforce P_POI <= p_poi_ceiling via pandapower.
        bess_out = self.bess.step(bess_state, p_cmd_mw=p_bess_cmd, dt_h=dt_h, temp_air_c=temp_air_c)
        # Initial PV dispatch leaves room for losses + auxiliaries up to POI ceiling.
        p_pv_cmd = min(p_pv_avail, max(0.0, p_poi_ceiling - bess_out.p_bess_mw + bess_out.p_aux_mw))
        poi_limit_active = p_pv_cmd < p_pv_avail - 1e-9

        q_pv = self._clamp_reactive(p_pv_cmd, q_pv_setpoint_mvar, self.pv_s_nom_mva)
        q_bess = self._clamp_reactive(bess_out.p_bess_mw, q_bess_setpoint_mvar, self.bess_s_nom_mva)

        # Auxiliary load is drawn at the BESS LV bus so pandapower's power balance equals:
        # P_PV + (P_BESS - P_aux) - P_losses == P_POI.
        pf = run_power_flow(
            self.plant,
            p_pv_mw=p_pv_cmd,
            q_pv_mvar=q_pv,
            p_bess_mw=bess_out.p_bess_mw - bess_out.p_aux_mw,
            q_bess_mvar=q_bess,
        )

        for _ in range(8):
            if not pf.converged or pf.p_poi_mw <= p_poi_ceiling:
                break
            poi_limit_active = True
            overshoot = pf.p_poi_mw - p_poi_ceiling
            trim = overshoot * 1.02 + 1e-6  # literal-ok: solver trim margin
            if p_pv_cmd > 0.0:
                p_pv_cmd = max(0.0, p_pv_cmd - trim)
            else:
                p_bess_cmd = max(-self.bess.p_nom_mw, bess_out.p_bess_mw - trim)
                bess_out = self.bess.step(
                    bess_state, p_cmd_mw=p_bess_cmd, dt_h=dt_h, temp_air_c=temp_air_c
                )
            q_pv = self._clamp_reactive(p_pv_cmd, q_pv_setpoint_mvar, self.pv_s_nom_mva)
            q_bess = self._clamp_reactive(
                bess_out.p_bess_mw, q_bess_setpoint_mvar, self.bess_s_nom_mva
            )
            pf = run_power_flow(
                self.plant,
                p_pv_mw=p_pv_cmd,
                q_pv_mvar=q_pv,
                p_bess_mw=bess_out.p_bess_mw - bess_out.p_aux_mw,
                q_bess_mvar=q_bess,
            )

        max_trafo_load = max(pf.trafo_loading_pct.values()) if pf.trafo_loading_pct else 0.0
        max_line_load = max(pf.line_loading_pct.values()) if pf.line_loading_pct else 0.0

        return PPCStepResult(
            converged=pf.converged,
            p_pv_mw=p_pv_cmd,
            q_pv_mvar=q_pv,
            p_pv_curtailed_ppc_mw=max(0.0, p_pv_avail - p_pv_cmd),
            p_bess_mw=bess_out.p_bess_mw,
            q_bess_mvar=q_bess,
            p_aux_mw=bess_out.p_aux_mw,
            p_losses_mw=pf.p_losses_mw,
            p_poi_mw=pf.p_poi_mw,
            q_poi_mvar=pf.q_poi_mvar,
            v_poi_pu=pf.v_poi_pu,
            v_gis_30_pu=pf.bus_vm_pu["BUS-GIS-30-A"],
            max_trafo_loading_pct=max_trafo_load,
            max_line_loading_pct=max_line_load,
            bess_thermal_alarm=bess_out.thermal_alarm,
            poi_limit_active=poi_limit_active,
            next_bess_state=bess_out.next_state,
        )
