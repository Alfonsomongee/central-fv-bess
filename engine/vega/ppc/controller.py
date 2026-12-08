"""Hybrid Plant Power Controller (PPC) coordinating PV, BESS and AC power flow (T10).

Enforces:
- POI active export limit (``poi.access_capacity_mw``, 120 MW) strictly in steady state.
- PV-only charging by default (``ppc.charge_from_grid_default_flag``).
- Converter apparent-power capability envelopes (``|S| <= S_nom``).
- Optional POI ramp-rate limit (``ppc.poi_ramp_rate_pct_per_min``).
- Exact AC power balance ``P_PV + P_BESS - P_losses - P_aux == P_POI`` via pandapower.
- Steady-state voltage-droop Q/V control at the POI (ADR 0007):
  ``Q_ref = -(V_POI - V_ref) / droop * Q_max`` saturated to ``±Q_max``.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Literal

from pandapower.auxiliary import LoadflowNotConverged
from scipy.optimize import brentq

from vega.bess import BessModel, BessState
from vega.bess.model import BessStepResult
from vega.grid import PlantNetwork, PowerFlowResult, build_plant_network, run_power_flow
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
class VoltageDroopSettings:
    """Steady-state POI voltage-droop settings (ADR 0007), all read from the registry."""

    v_ref_pu: float
    droop_ratio: float
    q_max_mvar: float

    @classmethod
    def from_registry(cls, reg: Registry) -> VoltageDroopSettings:
        return cls(
            v_ref_pu=_num(reg, "grid.poi_voltage_setpoint_pu"),
            droop_ratio=_num(reg, "ppc.voltage_droop_pct") / 100.0,
            q_max_mvar=_num(reg, "poi.reactive_q_over_p_min_ratio")
            * _num(reg, "poi.access_capacity_mw"),
        )

    def q_ref_mvar(self, v_poi_pu: float) -> float:
        q = -(v_poi_pu - self.v_ref_pu) / self.droop_ratio * self.q_max_mvar
        return max(-self.q_max_mvar, min(self.q_max_mvar, q))


@dataclass(frozen=True)
class DroopSolution:
    power_flow: PowerFlowResult
    q_pv_mvar: float
    q_bess_mvar: float


def solve_voltage_droop(
    plant: PlantNetwork,
    droop: VoltageDroopSettings,
    *,
    p_pv_mw: float,
    pv_s_nom_mva: float,
    p_bess_terminal_mw: float,
    p_bess_net_mw: float,
    bess_s_nom_mva: float,
) -> DroopSolution:
    """Find the converter Q that satisfies ``Q_POI = Q_ref(V_POI)`` with exact AC power flow.

    Total converter Q is shared between PV and BESS in proportion to their reactive headroom
    ``sqrt(S_nom^2 - P^2)``. ``f(Q) = Q_POI - Q_ref(V_POI)`` increases monotonically with Q.

    Bracketing: the upper end is the first converged point, scanning up from ``+Q_max`` in
    quarters of ``Q_max``, with ``f >= 0``. Below a converged upper end the voltage only drops,
    so a power flow that fails there is a voltage collapse and counts as "too little Q". The
    root is then found with Brent's method. Raises ``RuntimeError`` if no steady state exists
    within the converters' reactive capability.
    """
    q_cap_pv = math.sqrt(max(0.0, pv_s_nom_mva**2 - p_pv_mw**2))
    q_cap_bess = math.sqrt(max(0.0, bess_s_nom_mva**2 - p_bess_terminal_mw**2))
    q_cap = q_cap_pv + q_cap_bess
    share_pv = q_cap_pv / q_cap if q_cap > 0.0 else 0.0
    collapse = -(q_cap + droop.q_max_mvar)

    def _pf(q_total: float) -> PowerFlowResult | None:
        try:
            pf = run_power_flow(
                plant,
                p_pv_mw=p_pv_mw,
                q_pv_mvar=q_total * share_pv,
                p_bess_mw=p_bess_net_mw,
                q_bess_mvar=q_total * (1.0 - share_pv),
            )
        except LoadflowNotConverged:
            return None
        return pf if pf.converged else None

    def _mismatch(q_total: float) -> float:
        pf = _pf(q_total)
        if pf is None:
            return collapse
        return pf.q_poi_mvar - droop.q_ref_mvar(pf.v_poi_pu)

    def _solution(q_total: float) -> DroopSolution:
        pf = _pf(q_total)
        if pf is None:
            raise RuntimeError(
                f"No steady-state power flow with Q/V droop at P_PV={p_pv_mw:.3f} MW, "
                f"P_BESS={p_bess_net_mw:.3f} MW (beyond reactive capability)"
            )
        return DroopSolution(
            power_flow=pf, q_pv_mvar=q_total * share_pv, q_bess_mvar=q_total * (1.0 - share_pv)
        )

    if q_cap <= 0.0:
        return _solution(0.0)

    q_hi: float | None = None
    quarters = 0
    while True:
        q_try = min(q_cap, droop.q_max_mvar * (1.0 + quarters / 4))
        f_try = _mismatch(q_try)
        if f_try != collapse and f_try >= 0.0:
            q_hi = q_try
            break
        if q_try >= q_cap:
            break
        quarters += 1
    if q_hi is None:
        # Even full capacitive capability leaves Q_POI below Q_ref: saturate.
        return _solution(q_cap)

    f_lo = _mismatch(-q_cap)
    if f_lo != collapse and f_lo >= 0.0:
        return _solution(-q_cap)
    q_root = float(brentq(_mismatch, -q_cap, q_hi, xtol=1e-9))
    return _solution(q_root)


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
        droop: VoltageDroopSettings,
    ) -> None:
        self.plant = plant
        self.bess = bess
        self.p_access_mw = p_access_mw
        self.pv_s_nom_mva = pv_s_nom_mva
        self.bess_s_nom_mva = bess.s_nom_mva
        self.ramp_rate_mw_per_min = ramp_rate_mw_per_min
        self.charge_from_grid_default = charge_from_grid_default
        self.droop = droop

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
            droop=VoltageDroopSettings.from_registry(reg),
        )

    def _solve(self, p_pv_cmd: float, bess_out: BessStepResult) -> DroopSolution:
        # Auxiliary load is drawn at the BESS LV bus so pandapower's power balance equals:
        # P_PV + (P_BESS - P_aux) - P_losses == P_POI.
        return solve_voltage_droop(
            self.plant,
            self.droop,
            p_pv_mw=p_pv_cmd,
            pv_s_nom_mva=self.pv_s_nom_mva,
            p_bess_terminal_mw=bess_out.p_bess_mw,
            p_bess_net_mw=bess_out.p_bess_mw - bess_out.p_aux_mw,
            bess_s_nom_mva=self.bess_s_nom_mva,
        )

    def step(
        self,
        *,
        bess_state: BessState,
        p_pv_available_ac_mw: float,
        p_bess_setpoint_mw: float,
        dt_h: float,
        temp_air_c: float,
        charge_from_grid_allowed: bool | None = None,
        p_poi_prev_mw: float | None = None,
        enforce_ramp: bool = False,
    ) -> PPCStepResult:
        """Execute one coordinated hybrid control step with exact AC power flow and Q/V droop."""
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

        sol = self._solve(p_pv_cmd, bess_out)
        pf = sol.power_flow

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
            sol = self._solve(p_pv_cmd, bess_out)
            pf = sol.power_flow

        # ADR 0007 / review M7: never hand back a POI above the ceiling as a valid step.
        if pf.converged and pf.p_poi_mw > p_poi_ceiling + 1e-6:
            raise RuntimeError(
                f"PPC could not bring P_POI ({pf.p_poi_mw:.6f} MW) under the ceiling "
                f"({p_poi_ceiling:.6f} MW)"
            )

        max_trafo_load = max(pf.trafo_loading_pct.values()) if pf.trafo_loading_pct else 0.0
        max_line_load = max(pf.line_loading_pct.values()) if pf.line_loading_pct else 0.0

        return PPCStepResult(
            converged=pf.converged,
            p_pv_mw=p_pv_cmd,
            q_pv_mvar=sol.q_pv_mvar,
            p_pv_curtailed_ppc_mw=max(0.0, p_pv_avail - p_pv_cmd),
            p_bess_mw=bess_out.p_bess_mw,
            q_bess_mvar=sol.q_bess_mvar,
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
