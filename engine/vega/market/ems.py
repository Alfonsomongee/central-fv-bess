"""Shadow EMS strategies on real OMIE + weather data (ADR 0024).

Compares three dispatch strategies on an equal ``BessModel`` energy boundary:
1. ``fixed_rules``: causal deterministic rules using only D-1 OMIE prices and live PV.
2. ``predictive_mpc``: hourly rolling-horizon MILP over forecasted PV and real OMIE prices,
   clamped physically against actual PV availability at execution.
3. ``perfect_foresight``: hindsight MILP benchmark over actual PV and OMIE prices.

Sign convention (CLAUDE.md rule 4):
- ``p_bess_mw = p_discharge_mw - p_charge_mw`` (> 0 discharge, < 0 charge).
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, replace
from typing import Any

import numpy as np

from vega.bess import BessModel, BessState, equivalent_full_cycles
from vega.market.added_value import AddedValue, added_value
from vega.market.arbitrage import ArbitrageConfig, optimize_arbitrage, pv_only_export_mw
from vega.registry.check import Registry

_MPC_REOPT_STEPS = 4  # Re-optimize once per hour on 15-min steps.


@dataclass(frozen=True)
class EmsRuleConfig:
    """Parameters governing the causal fixed-rule EMS heuristic (ADR 0024)."""

    charge_price_max_eur_per_mwh: float
    discharge_min_margin_eur_per_mwh: float
    charge_percentile_pct: float
    discharge_percentile_pct: float

    @classmethod
    def from_registry(cls, reg: Registry) -> EmsRuleConfig:
        return cls(
            charge_price_max_eur_per_mwh=reg.number("market.ems_rule_charge_price_max_eur_per_mwh"),
            discharge_min_margin_eur_per_mwh=reg.number(
                "market.ems_rule_discharge_min_margin_eur_per_mwh"
            ),
            charge_percentile_pct=reg.number("market.ems_rule_charge_percentile_pct"),
            discharge_percentile_pct=reg.number("market.ems_rule_discharge_percentile_pct"),
        )


@dataclass(frozen=True)
class EmsStrategyResult:
    """Physical execution trajectories and market KPIs of one EMS strategy."""

    name: str
    p_pv_mw: np.ndarray
    p_charge_mw: np.ndarray
    p_discharge_mw: np.ndarray
    p_bess_mw: np.ndarray
    p_poi_mw: np.ndarray
    p_aux_mw: np.ndarray
    energy_mwh: np.ndarray
    soc_pct: np.ndarray
    revenue_eur: float
    revenue_cum_eur: np.ndarray
    cycle_cost_eur: float
    bess_charged_mwh: float
    bess_discharged_mwh: float
    equivalent_cycles: float
    pv_curtailed_mwh: float
    final_state: BessState

    def kpi_dict(self) -> dict[str, float]:
        return {
            "revenue_eur": round(self.revenue_eur, 2),
            "cycle_cost_eur": round(self.cycle_cost_eur, 2),
            "net_after_cycle_cost_eur": round(self.net_revenue_eur, 2),
            "bess_charged_mwh": round(self.bess_charged_mwh, 3),
            "bess_discharged_mwh": round(self.bess_discharged_mwh, 3),
            "bess_equivalent_cycles": round(self.equivalent_cycles, 4),
            "pv_curtailed_mwh": round(self.pv_curtailed_mwh, 3),
            "final_soc_pct": round(self.final_state.soc_pct, 3),
        }

    @property
    def net_revenue_eur(self) -> float:
        return self.revenue_eur - self.cycle_cost_eur


@dataclass(frozen=True)
class EmsComparison:
    """Side-by-side comparison across Fixed Rules, Predictive D-1 MPC and Optimal MILP.

    The forecast error cost is the optimum minus the MPC. ``forecast_error_cost_eur`` compares
    gross market revenue; ``forecast_error_net_eur`` also subtracts the cycling each one pays,
    which is what the MILP optimises. Either can be slightly negative: the optimum ignores the
    auxiliary load and must end the day at the reserve SoC, and the MPC can end below it when the
    sun that was forecast does not come (``final_soc_pct`` of each strategy tells).
    """

    fixed_rules: EmsStrategyResult
    predictive_mpc: EmsStrategyResult | None
    perfect_foresight: EmsStrategyResult
    pv_only_revenue_eur: float
    forecast_error_cost_eur: float | None
    forecast_error_net_eur: float | None
    pv_forecast_mwh: float | None
    pv_actual_mwh: float
    added_values: dict[str, AddedValue]

    def _strategy(self, result: EmsStrategyResult) -> dict[str, Any]:
        return {
            **result.kpi_dict(),
            "added_value": self.added_values[result.name].to_manifest(
                revenue_eur=result.revenue_eur, pv_only_revenue_eur=self.pv_only_revenue_eur
            ),
        }

    def to_manifest(self) -> dict[str, Any]:
        return {
            "scope": "Shadow EMS on OMIE day-ahead prices only (no plant actuation, no aFRR/mFRR)",
            "pv_actual_mwh": round(self.pv_actual_mwh, 3),
            "pv_forecast_mwh": None
            if self.pv_forecast_mwh is None
            else round(self.pv_forecast_mwh, 3),
            "pv_only_revenue_eur": round(self.pv_only_revenue_eur, 2),
            "forecast_error_cost_eur": (
                None
                if self.forecast_error_cost_eur is None
                else round(self.forecast_error_cost_eur, 2)
            ),
            "forecast_error_net_eur": (
                None
                if self.forecast_error_net_eur is None
                else round(self.forecast_error_net_eur, 2)
            ),
            "strategies": {
                "fixed_rules": self._strategy(self.fixed_rules),
                "predictive_mpc": (
                    None if self.predictive_mpc is None else self._strategy(self.predictive_mpc)
                ),
                "perfect_foresight": self._strategy(self.perfect_foresight),
            },
        }


def _execute_physical_step(
    *,
    bess_model: BessModel,
    state: BessState,
    p_bess_cmd_mw: float,
    pv_avail_mw: float,
    price_t: float,
    temp_air_c: float,
    arb_cfg: ArbitrageConfig,
) -> tuple[float, float, float, float, BessState]:
    """Advance ``BessModel`` for one step while respecting PV-only charge and POI limits."""
    dt_h = arb_cfg.dt_h
    cmd = float(p_bess_cmd_mw)
    if cmd < 0.0 and not arb_cfg.charge_from_grid_allowed:
        cmd = -min(-cmd, max(0.0, pv_avail_mw))

    step = bess_model.step(state, p_cmd_mw=cmd, dt_h=dt_h, temp_air_c=temp_air_c)
    p_bess_act = step.p_bess_mw
    p_ch_act = max(0.0, -p_bess_act)
    p_pv_lo = p_ch_act if not arb_cfg.charge_from_grid_allowed else 0.0
    p_pv_hi = min(pv_avail_mw, max(p_pv_lo, arb_cfg.p_access_mw - p_bess_act))
    p_pv_hi = max(p_pv_lo, p_pv_hi)
    p_pv = p_pv_hi if price_t > 0.0 else p_pv_lo
    p_poi = min(arb_cfg.p_access_mw, p_pv + p_bess_act - step.p_aux_mw)
    return p_pv, p_bess_act, p_poi, step.p_aux_mw, step.next_state


def _carry_out(
    *,
    name: str,
    command: Callable[[int, BessState], float],
    prices: np.ndarray,
    pv_actual: np.ndarray,
    temp_air_c: np.ndarray,
    arb_cfg: ArbitrageConfig,
    bess_model: BessModel,
    initial_state: BessState,
) -> EmsStrategyResult:
    """Run one strategy: before each step, ``command`` sees the battery and asks for a power."""
    dt_h = arb_cfg.dt_h
    n = len(prices)
    p_pv, p_bess, p_poi, p_aux, energy, soc = (np.zeros(n, dtype=float) for _ in range(6))
    state = initial_state
    for t in range(n):
        p_pv[t], p_bess[t], p_poi[t], p_aux[t], state = _execute_physical_step(
            bess_model=bess_model,
            state=state,
            p_bess_cmd_mw=command(t, state),
            pv_avail_mw=float(pv_actual[t]),
            price_t=float(prices[t]),
            temp_air_c=float(temp_air_c[t]),
            arb_cfg=arb_cfg,
        )
        energy[t] = state.energy_mwh
        soc[t] = state.soc_pct

    p_ch = np.maximum(0.0, -p_bess)
    p_dis = np.maximum(0.0, p_bess)
    rev_cum = np.cumsum(prices * p_poi * dt_h)
    e_dis = float(p_dis.sum() * dt_h)
    return EmsStrategyResult(
        name=name,
        p_pv_mw=p_pv,
        p_charge_mw=p_ch,
        p_discharge_mw=p_dis,
        p_bess_mw=p_bess,
        p_poi_mw=p_poi,
        p_aux_mw=p_aux,
        energy_mwh=energy,
        soc_pct=soc,
        revenue_eur=float(rev_cum[-1]),
        revenue_cum_eur=rev_cum,
        cycle_cost_eur=float(e_dis * arb_cfg.cycle_cost_eur_per_mwh),
        bess_charged_mwh=float(p_ch.sum() * dt_h),
        bess_discharged_mwh=e_dis,
        equivalent_cycles=equivalent_full_cycles(e_dis, arb_cfg.usable_energy_mwh),
        pv_curtailed_mwh=float((pv_actual - p_pv).sum() * dt_h),
        final_state=state,
    )


def _opening_state(arb_cfg: ArbitrageConfig, bess_model: BessModel) -> BessState:
    return bess_model.initial_state(soc_pct=(arb_cfg.e_init_mwh / arb_cfg.e_nom_mwh) * 100.0)


class _FixedRules:
    """Threshold rules with a memory of what the stored energy cost."""

    def __init__(
        self,
        *,
        prices: np.ndarray,
        pv_actual: np.ndarray,
        arb_cfg: ArbitrageConfig,
        rule_cfg: EmsRuleConfig,
        initial_state: BessState,
        e_reserve_mwh: float,
    ) -> None:
        self._prices = prices
        self._pv = pv_actual
        self._arb = arb_cfg
        self._rule = rule_cfg
        self._e_reserve_mwh = e_reserve_mwh
        self._rte = max(1e-6, arb_cfg.eta_ch * arb_cfg.eta_dis)
        cheap = float(np.percentile(prices, rule_cfg.charge_percentile_pct))
        self._charge_ceiling = min(rule_cfg.charge_price_max_eur_per_mwh, cheap)
        self._discharge_floor = float(np.percentile(prices, rule_cfg.discharge_percentile_pct))
        self._avg_charge_cost = max(0.0, cheap)
        self._energy_mwh = initial_state.energy_mwh

    def command(self, t: int, state: BessState) -> float:
        if t > 0:
            self._remember_charge(float(self._prices[t - 1]), state)
        arb = self._arb
        price = float(self._prices[t])
        pv = float(self._pv[t])
        # Running marginal break-even price including RTE and cycle cost.
        min_profitable = (
            self._avg_charge_cost / self._rte
            + arb.cycle_cost_eur_per_mwh
            + self._rule.discharge_min_margin_eur_per_mwh
        )
        cheap = price <= 0.0 or price <= self._charge_ceiling
        pv_excess = max(0.0, pv - arb.p_access_mw)
        if pv > 0.0 and (cheap or pv_excess > 0.0):
            # Full charge at <= 0 or cheap percentile, else capture POI-clipped PV.
            headroom_mw = max(0.0, (arb.e_max_mwh - state.energy_mwh) / (arb.eta_ch * arb.dt_h))
            return -min(arb.p_bess_max_mw, pv if cheap else pv_excess, headroom_mw)
        if price >= max(self._discharge_floor, min_profitable) and price > 0.0:
            above_reserve = max(0.0, state.energy_mwh - self._e_reserve_mwh)
            max_dis_mw = above_reserve * arb.eta_dis / arb.dt_h
            return min(arb.p_bess_max_mw, max_dis_mw, max(0.0, arb.p_access_mw - pv))
        return 0.0

    def _remember_charge(self, price: float, state: BessState) -> None:
        """Average the price of the energy that the previous step stored into the running cost."""
        stored = max(0.0, self._energy_mwh - self._arb.e_min_mwh)
        added = max(0.0, state.energy_mwh - self._energy_mwh)
        if added > 1e-9 and stored + added > 1e-9:
            self._avg_charge_cost = (self._avg_charge_cost * stored + max(0.0, price) * added) / (
                stored + added
            )
        self._energy_mwh = state.energy_mwh


def simulate_fixed_rules(
    *,
    prices_eur_per_mwh: np.ndarray,
    pv_actual_ac_mw: np.ndarray,
    arb_cfg: ArbitrageConfig,
    rule_cfg: EmsRuleConfig,
    bess_model: BessModel,
    temp_air_c: np.ndarray,
    initial_state: BessState | None = None,
    preserve_final_soc: bool = True,
) -> EmsStrategyResult:
    """Causal threshold + percentile rule dispatcher (uses only D-1 OMIE prices & live PV)."""
    prices = np.asarray(prices_eur_per_mwh, dtype=float)
    pv_avail = np.maximum(0.0, np.asarray(pv_actual_ac_mw, dtype=float))
    state = initial_state or _opening_state(arb_cfg, bess_model)
    rules = _FixedRules(
        prices=prices,
        pv_actual=pv_avail,
        arb_cfg=arb_cfg,
        rule_cfg=rule_cfg,
        initial_state=state,
        e_reserve_mwh=arb_cfg.e_final_min_mwh if preserve_final_soc else arb_cfg.e_min_mwh,
    )
    return _carry_out(
        name="fixed_rules",
        command=rules.command,
        prices=prices,
        pv_actual=pv_avail,
        temp_air_c=np.asarray(temp_air_c, dtype=float),
        arb_cfg=arb_cfg,
        bess_model=bess_model,
        initial_state=state,
    )


def simulate_predictive_mpc(
    *,
    prices_eur_per_mwh: np.ndarray,
    pv_forecast_ac_mw: np.ndarray,
    pv_actual_ac_mw: np.ndarray,
    arb_cfg: ArbitrageConfig,
    bess_model: BessModel,
    temp_air_c: np.ndarray,
) -> EmsStrategyResult:
    """Hourly rolling-horizon MPC solved on forecast PV and executed against actual PV."""
    prices = np.asarray(prices_eur_per_mwh, dtype=float)
    pv_fc = np.maximum(0.0, np.asarray(pv_forecast_ac_mw, dtype=float))
    pv_act = np.maximum(0.0, np.asarray(pv_actual_ac_mw, dtype=float))
    dt_h = arb_cfg.dt_h
    plan = np.zeros(len(prices), dtype=float)

    def replan(t0: int, state: BessState) -> None:
        pv_rem = pv_fc[t0:].copy()
        # The controller observes actual irradiance of the current interval before acting.
        pv_rem[0] = pv_act[t0]
        if not arb_cfg.charge_from_grid_allowed:
            max_charge_rem = float(np.sum(np.minimum(pv_rem, arb_cfg.p_bess_max_mw)) * dt_h)
            max_e_end = min(arb_cfg.e_max_mwh, state.energy_mwh + max_charge_rem * arb_cfg.eta_ch)
            e_target = min(arb_cfg.e_final_min_mwh, max(arb_cfg.e_min_mwh, max_e_end - 1e-5))
        else:
            e_target = arb_cfg.e_final_min_mwh

        sol = optimize_arbitrage(
            prices_eur_per_mwh=prices[t0:],
            pv_available_ac_mw=pv_rem,
            cfg=replace(arb_cfg, e_init_mwh=state.energy_mwh, e_final_min_mwh=e_target),
        )
        if not sol.optimal:
            raise RuntimeError(f"MPC MILP failed at step {t0}: {sol.message}")
        plan[t0:] = sol.p_bess_mw

    def command(t: int, state: BessState) -> float:
        if t % _MPC_REOPT_STEPS == 0:
            replan(t, state)
        return float(plan[t])

    return _carry_out(
        name="predictive_mpc",
        command=command,
        prices=prices,
        pv_actual=pv_act,
        temp_air_c=np.asarray(temp_air_c, dtype=float),
        arb_cfg=arb_cfg,
        bess_model=bess_model,
        initial_state=_opening_state(arb_cfg, bess_model),
    )


def simulate_hold(
    *,
    start_step: int,
    release_step: int,
    p_bess_before_mw: np.ndarray,
    prices_eur_per_mwh: np.ndarray,
    pv_actual_ac_mw: np.ndarray,
    arb_cfg: ArbitrageConfig,
    bess_model: BessModel,
    temp_air_c: np.ndarray,
) -> EmsStrategyResult:
    """Follow a schedule until ``start_step``, store until ``release_step``, then sell (ADR 0049).

    It stores and sells at rated power. It stops selling at the energy the day has to end with.
    """

    def command(t: int, state: BessState) -> float:
        if t < start_step:
            return float(p_bess_before_mw[t])
        if t < release_step:
            return -arb_cfg.p_bess_max_mw
        above_reserve = max(0.0, state.energy_mwh - arb_cfg.e_final_min_mwh)
        return min(arb_cfg.p_bess_max_mw, above_reserve * arb_cfg.eta_dis / arb_cfg.dt_h)

    return _carry_out(
        name=f"hold_until_{release_step}",
        command=command,
        prices=np.asarray(prices_eur_per_mwh, dtype=float),
        pv_actual=np.asarray(pv_actual_ac_mw, dtype=float),
        temp_air_c=np.asarray(temp_air_c, dtype=float),
        arb_cfg=arb_cfg,
        bess_model=bess_model,
        initial_state=_opening_state(arb_cfg, bess_model),
    )


def simulate_energy_schedule(
    *,
    name: str,
    p_bess_cmd_mw: np.ndarray,
    prices_eur_per_mwh: np.ndarray,
    pv_actual_ac_mw: np.ndarray,
    arb_cfg: ArbitrageConfig,
    bess_model: BessModel,
    temp_air_c: np.ndarray,
) -> EmsStrategyResult:
    """Step an externally optimized schedule through ``BessModel`` on the same energy boundary."""
    cmds = np.asarray(p_bess_cmd_mw, dtype=float)
    return _carry_out(
        name=name,
        command=lambda t, _state: float(cmds[t]),
        prices=np.asarray(prices_eur_per_mwh, dtype=float),
        pv_actual=np.maximum(0.0, np.asarray(pv_actual_ac_mw, dtype=float)),
        temp_air_c=np.asarray(temp_air_c, dtype=float),
        arb_cfg=arb_cfg,
        bess_model=bess_model,
        initial_state=_opening_state(arb_cfg, bess_model),
    )


def compare_ems_strategies(
    *,
    prices_eur_per_mwh: np.ndarray,
    pv_actual_ac_mw: np.ndarray,
    temp_air_c: np.ndarray,
    arb_cfg: ArbitrageConfig,
    rule_cfg: EmsRuleConfig,
    bess_model: BessModel,
    optimal_p_bess_mw: np.ndarray | None = None,
    pv_forecast_ac_mw: np.ndarray | None = None,
) -> EmsComparison:
    """Evaluate Fixed Rules, optional Predictive D-1 MPC, and Theoretical Optimal MILP."""
    prices = np.asarray(prices_eur_per_mwh, dtype=float)
    pv_act = np.maximum(0.0, np.asarray(pv_actual_ac_mw, dtype=float))
    temp = np.asarray(temp_air_c, dtype=float)
    dt_h = arb_cfg.dt_h

    if optimal_p_bess_mw is None:
        opt_milp = optimize_arbitrage(
            prices_eur_per_mwh=prices, pv_available_ac_mw=pv_act, cfg=arb_cfg
        )
        if not opt_milp.optimal:
            raise RuntimeError(f"Optimal EMS MILP failed: {opt_milp.message}")
        opt_cmds = opt_milp.p_bess_mw
    else:
        opt_cmds = np.asarray(optimal_p_bess_mw, dtype=float)

    perfect = simulate_energy_schedule(
        name="perfect_foresight",
        p_bess_cmd_mw=opt_cmds,
        prices_eur_per_mwh=prices,
        pv_actual_ac_mw=pv_act,
        arb_cfg=arb_cfg,
        bess_model=bess_model,
        temp_air_c=temp,
    )
    rules = simulate_fixed_rules(
        prices_eur_per_mwh=prices,
        pv_actual_ac_mw=pv_act,
        arb_cfg=arb_cfg,
        rule_cfg=rule_cfg,
        bess_model=bess_model,
        temp_air_c=temp,
        preserve_final_soc=True,
    )
    mpc: EmsStrategyResult | None = None
    err_cost: float | None = None
    err_net: float | None = None
    pv_fc_mwh: float | None = None
    if pv_forecast_ac_mw is not None:
        pv_fc = np.maximum(0.0, np.asarray(pv_forecast_ac_mw, dtype=float))
        pv_fc_mwh = float(pv_fc.sum() * dt_h)
        mpc = simulate_predictive_mpc(
            prices_eur_per_mwh=prices,
            pv_forecast_ac_mw=pv_fc,
            pv_actual_ac_mw=pv_act,
            arb_cfg=arb_cfg,
            bess_model=bess_model,
            temp_air_c=temp,
        )
        err_cost = perfect.revenue_eur - mpc.revenue_eur
        err_net = perfect.net_revenue_eur - mpc.net_revenue_eur

    p_cf = pv_only_export_mw(prices, pv_act, arb_cfg.p_access_mw)
    pv_only_rev = float((prices * p_cf).sum() * dt_h)
    added_values = {
        s.name: added_value(
            prices_eur_per_mwh=prices,
            pv_available_mw=pv_act,
            p_pv_mw=s.p_pv_mw,
            p_charge_mw=s.p_charge_mw,
            p_discharge_mw=s.p_discharge_mw,
            p_aux_mw=s.p_aux_mw,
            cfg=arb_cfg,
        )
        for s in (rules, mpc, perfect)
        if s is not None
    }
    return EmsComparison(
        fixed_rules=rules,
        predictive_mpc=mpc,
        perfect_foresight=perfect,
        pv_only_revenue_eur=pv_only_rev,
        forecast_error_cost_eur=err_cost,
        forecast_error_net_eur=err_net,
        pv_forecast_mwh=pv_fc_mwh,
        pv_actual_mwh=float(pv_act.sum() * dt_h),
        added_values=added_values,
    )
