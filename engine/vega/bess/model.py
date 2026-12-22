"""Electro-thermal BESS model reading all physical parameters from data/registry/ (T9).

Sign convention (CLAUDE.md rule 4):
- ``p_bess_mw > 0``: discharge (injecting AC power to the 0.69 kV PCS bus).
- ``p_bess_mw < 0``: charge (absorbing AC power from the 0.69 kV PCS bus).
- ``p_aux_mw >= 0``: positive auxiliary load (liquid cooling + BMS) on the AC bus.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np

from vega.registry.check import Registry


def equivalent_full_cycles(discharged_mwh: float, usable_energy_mwh: float) -> float:
    """Equivalent full cycles: AC energy discharged over the usable energy (SoC_min..SoC_max).

    The only definition of the engine (docs/MODEL_CARD.md). The usable window is the energy a full
    cycle can really move, so a day that empties the battery once counts one cycle.
    """
    if usable_energy_mwh <= 0.0:
        raise ValueError(f"usable energy must be > 0 MWh, got {usable_energy_mwh}")
    return discharged_mwh / usable_energy_mwh


@dataclass(frozen=True)
class BessState:
    """State of the BESS at a discrete simulation instant."""

    energy_mwh: float
    soc_pct: float
    temp_cell_c: float


@dataclass(frozen=True)
class BessStepResult:
    """Result of advancing the BESS model over one timestep ``dt_h``."""

    p_bess_mw: float
    p_aux_mw: float
    p_loss_internal_mw: float
    delta_energy_mwh: float
    thermal_alarm: bool
    next_state: BessState


@dataclass(frozen=True)
class BessTrajectory:
    """What the battery did while following a schedule; one value per step, at its end."""

    p_bess_mw: np.ndarray
    p_aux_mw: np.ndarray
    soc_pct: np.ndarray
    temp_cell_c: np.ndarray
    thermal_alarm: np.ndarray
    final_state: BessState

    @property
    def p_charge_mw(self) -> np.ndarray:
        p_charge_mw: np.ndarray = np.maximum(0.0, -self.p_bess_mw)
        return p_charge_mw

    @property
    def p_discharge_mw(self) -> np.ndarray:
        p_discharge_mw: np.ndarray = np.maximum(0.0, self.p_bess_mw)
        return p_discharge_mw


class BessModel:
    """Quasi-static BESS model with symmetric PCS RTE, AC auxiliaries and 1-node RC thermal."""

    def __init__(
        self,
        *,
        p_nom_mw: float,
        e_nom_mwh: float,
        soc_min_pct: float,
        soc_max_pct: float,
        rte_ac_pct: float,
        aux_standby_pct: float,
        aux_active_pct: float,
        temp_nom_c: float,
        temp_alarm_c: float,
        s_nom_mva: float,
        thermal_tau_h: float,
        thermal_rise_full_load_c: float,
        thermal_load_exponent: float,
        thermal_ambient_coupling: float,
    ) -> None:
        self.p_nom_mw = p_nom_mw
        self.e_nom_mwh = e_nom_mwh
        self.soc_min_pct = soc_min_pct
        self.soc_max_pct = soc_max_pct
        self.e_min_mwh = e_nom_mwh * (soc_min_pct / 100.0)
        self.e_max_mwh = e_nom_mwh * (soc_max_pct / 100.0)
        self.usable_energy_mwh = self.e_max_mwh - self.e_min_mwh
        self.rte_ac = rte_ac_pct / 100.0
        self.eta_ch = math.sqrt(self.rte_ac)
        self.eta_dis = math.sqrt(self.rte_ac)
        self.aux_standby_mw = p_nom_mw * (aux_standby_pct / 100.0)
        self.aux_active_ratio = aux_active_pct / 100.0
        self.temp_nom_c = temp_nom_c
        self.temp_alarm_c = temp_alarm_c
        self.s_nom_mva = s_nom_mva
        self.thermal_tau_h = thermal_tau_h
        self.thermal_rise_full_load_c = thermal_rise_full_load_c
        self.thermal_load_exponent = thermal_load_exponent
        self.thermal_ambient_coupling = thermal_ambient_coupling

    @classmethod
    def from_registry(cls, reg: Registry) -> BessModel:
        p_nom_mw = reg.number("bess.power_mw")
        s_nom_mva = reg.number("bess.block_count") * reg.number("bess.block_skid_rating_mva")
        return cls(
            p_nom_mw=p_nom_mw,
            e_nom_mwh=reg.number("bess.energy_mwh"),
            soc_min_pct=reg.number("bess.soc_min_pct"),
            soc_max_pct=reg.number("bess.soc_max_pct"),
            rte_ac_pct=reg.number("bess.rte_ac_pct"),
            aux_standby_pct=reg.number("bess.aux_standby_pct"),
            aux_active_pct=reg.number("bess.aux_active_pct"),
            temp_nom_c=reg.number("bess.cell_temp_nominal_c"),
            temp_alarm_c=reg.number("bess.cell_temp_alarm_c"),
            s_nom_mva=s_nom_mva,
            thermal_tau_h=reg.number("bess.thermal_time_constant_h"),
            thermal_rise_full_load_c=reg.number("bess.thermal_rise_full_load_c"),
            thermal_load_exponent=reg.number("bess.thermal_load_exponent_ratio"),
            thermal_ambient_coupling=reg.number("bess.thermal_ambient_coupling_ratio"),
        )

    def initial_state(self, *, soc_pct: float, temp_cell_c: float | None = None) -> BessState:
        clamped_soc = max(self.soc_min_pct, min(self.soc_max_pct, soc_pct))
        return BessState(
            energy_mwh=self.e_nom_mwh * (clamped_soc / 100.0),
            soc_pct=clamped_soc,
            temp_cell_c=self.temp_nom_c if temp_cell_c is None else temp_cell_c,
        )

    def step(
        self,
        state: BessState,
        *,
        p_cmd_mw: float,
        dt_h: float,
        temp_air_c: float,
    ) -> BessStepResult:
        """Advance BESS energy and cell temperature over ``dt_h`` hours."""
        if dt_h <= 0.0:
            raise ValueError(f"dt_h must be > 0, got {dt_h}")

        p_dis_mw = 0.0
        p_ch_mw = 0.0
        if p_cmd_mw > 0.0:
            max_dis_mw = max(0.0, (state.energy_mwh - self.e_min_mwh) * self.eta_dis / dt_h)
            p_dis_mw = min(p_cmd_mw, self.p_nom_mw, max_dis_mw)
        elif p_cmd_mw < 0.0:
            max_ch_mw = max(0.0, (self.e_max_mwh - state.energy_mwh) / (self.eta_ch * dt_h))
            p_ch_mw = min(-p_cmd_mw, self.p_nom_mw, max_ch_mw)

        p_bess_mw = p_dis_mw - p_ch_mw
        delta_e_mwh = (self.eta_ch * p_ch_mw - p_dis_mw / self.eta_dis) * dt_h
        e_next = max(self.e_min_mwh, min(self.e_max_mwh, state.energy_mwh + delta_e_mwh))
        soc_next = (e_next / self.e_nom_mwh) * 100.0

        p_aux_mw = self.aux_standby_mw + self.aux_active_ratio * abs(p_bess_mw)
        p_loss_int_mw = (1.0 - self.eta_ch) * p_ch_mw + (1.0 / self.eta_dis - 1.0) * p_dis_mw

        # Lumped 1-node RC liquid-cooled thermal block. All four coefficients are
        # `illustrative` registry parameters (bess.thermal_*): they only drive bess_temp_cell_c.
        load_frac = abs(p_bess_mw) / self.p_nom_mw if self.p_nom_mw > 0.0 else 0.0
        temp_eq_c = (
            self.temp_nom_c
            + self.thermal_rise_full_load_c * (load_frac**self.thermal_load_exponent)
            + self.thermal_ambient_coupling * (temp_air_c - self.temp_nom_c)
        )
        alpha = 1.0 - math.exp(-dt_h / self.thermal_tau_h)
        temp_next_c = state.temp_cell_c + alpha * (temp_eq_c - state.temp_cell_c)
        alarm = temp_next_c >= self.temp_alarm_c

        return BessStepResult(
            p_bess_mw=p_bess_mw,
            p_aux_mw=p_aux_mw,
            p_loss_internal_mw=p_loss_int_mw,
            delta_energy_mwh=e_next - state.energy_mwh,
            thermal_alarm=alarm,
            next_state=BessState(
                energy_mwh=e_next,
                soc_pct=soc_next,
                temp_cell_c=temp_next_c,
            ),
        )

    def follow(
        self, state: BessState, p_cmd_mw: np.ndarray, *, temp_air_c: np.ndarray, dt_h: float
    ) -> BessTrajectory:
        """Carry out a schedule known beforehand, step by step, from ``state``."""
        steps: list[BessStepResult] = []
        for p_cmd, temp in zip(p_cmd_mw, temp_air_c, strict=True):
            steps.append(self.step(state, p_cmd_mw=float(p_cmd), dt_h=dt_h, temp_air_c=float(temp)))
            state = steps[-1].next_state
        return BessTrajectory(
            p_bess_mw=np.array([s.p_bess_mw for s in steps], dtype=float),
            p_aux_mw=np.array([s.p_aux_mw for s in steps], dtype=float),
            soc_pct=np.array([s.next_state.soc_pct for s in steps], dtype=float),
            temp_cell_c=np.array([s.next_state.temp_cell_c for s in steps], dtype=float),
            thermal_alarm=np.array([s.thermal_alarm for s in steps], dtype=bool),
            final_state=state,
        )
