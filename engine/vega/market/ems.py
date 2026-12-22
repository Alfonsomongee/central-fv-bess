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

from dataclasses import dataclass, replace
from typing import Any

import numpy as np

from vega.bess import BessModel, BessState, equivalent_full_cycles
from vega.market.arbitrage import ArbitrageConfig, optimize_arbitrage
from vega.registry.check import Registry

_MPC_REOPT_STEPS = 4  # Re-optimize once per hour on 15-min steps.


def _num(reg: Registry, key: str) -> float:
    val = reg.parameters[key].value
    if not isinstance(val, int | float) or isinstance(val, bool):
        raise TypeError(f"Registry parameter {key!r} must be numeric, got {type(val).__name__}")
    return float(val)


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
            charge_price_max_eur_per_mwh=_num(reg, "market.ems_rule_charge_price_max_eur_per_mwh"),
            discharge_min_margin_eur_per_mwh=_num(
                reg, "market.ems_rule_discharge_min_margin_eur_per_mwh"
            ),
            charge_percentile_pct=_num(reg, "market.ems_rule_charge_percentile_pct"),
            discharge_percentile_pct=_num(reg, "market.ems_rule_discharge_percentile_pct"),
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
                "fixed_rules": self.fixed_rules.kpi_dict(),
                "predictive_mpc": (
                    None if self.predictive_mpc is None else self.predictive_mpc.kpi_dict()
                ),
                "perfect_foresight": self.perfect_foresight.kpi_dict(),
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


def _collect_result(
    *,
    name: str,
    p_pv: np.ndarray,
    p_bess: np.ndarray,
    p_poi: np.ndarray,
    p_aux: np.ndarray,
    energy: np.ndarray,
    soc: np.ndarray,
    prices: np.ndarray,
    pv_actual: np.ndarray,
    arb_cfg: ArbitrageConfig,
    final_state: BessState,
) -> EmsStrategyResult:
    dt_h = arb_cfg.dt_h
    p_ch = np.maximum(0.0, -p_bess)
    p_dis = np.maximum(0.0, p_bess)
    rev_step = prices * p_poi * dt_h
    rev_cum = np.cumsum(rev_step)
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
        final_state=final_state,
    )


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
    temp = np.asarray(temp_air_c, dtype=float)
    n = len(prices)
    dt_h = arb_cfg.dt_h
    rte = max(1e-6, arb_cfg.eta_ch * arb_cfg.eta_dis)

    state = initial_state or bess_model.initial_state(
        soc_pct=(arb_cfg.e_init_mwh / arb_cfg.e_nom_mwh) * 100.0
    )
    e_reserve = arb_cfg.e_final_min_mwh if preserve_final_soc else arb_cfg.e_min_mwh
    avg_charge_cost = max(0.0, float(np.percentile(prices, rule_cfg.charge_percentile_pct)))

    charge_ceiling = min(
        rule_cfg.charge_price_max_eur_per_mwh,
        float(np.percentile(prices, rule_cfg.charge_percentile_pct)),
    )
    discharge_q_thresh = float(np.percentile(prices, rule_cfg.discharge_percentile_pct))
    stored_above_min = max(0.0, state.energy_mwh - arb_cfg.e_min_mwh)

    p_pv_arr = np.zeros(n, dtype=float)
    p_bess_arr = np.zeros(n, dtype=float)
    p_poi_arr = np.zeros(n, dtype=float)
    p_aux_arr = np.zeros(n, dtype=float)
    energy_arr = np.zeros(n, dtype=float)
    soc_arr = np.zeros(n, dtype=float)

    for t in range(n):
        pr = float(prices[t])
        pv_t = float(pv_avail[t])
        # Track running marginal break-even price including RTE and cycle cost.
        min_profitable_dis = (
            avg_charge_cost / rte
            + arb_cfg.cycle_cost_eur_per_mwh
            + rule_cfg.discharge_min_margin_eur_per_mwh
        )
        dis_threshold = max(discharge_q_thresh, min_profitable_dis)

        cmd = 0.0
        pv_excess = max(0.0, pv_t - arb_cfg.p_access_mw)
        if pv_t > 0.0 and (pr <= 0.0 or pr <= charge_ceiling or pv_excess > 0.0):
            # Prefer full charge at <= 0 or cheap percentile, else capture POI-clipped PV.
            target_ch = pv_t if (pr <= 0.0 or pr <= charge_ceiling) else pv_excess
            headroom_mw = max(0.0, (arb_cfg.e_max_mwh - state.energy_mwh) / (arb_cfg.eta_ch * dt_h))
            cmd = -min(arb_cfg.p_bess_max_mw, target_ch, headroom_mw)
        elif pr >= dis_threshold and pr > 0.0:
            avail_above_floor = max(0.0, state.energy_mwh - e_reserve)
            max_dis_soc = avail_above_floor * arb_cfg.eta_dis / dt_h
            poi_room = max(0.0, arb_cfg.p_access_mw - pv_t)
            cmd = min(arb_cfg.p_bess_max_mw, max_dis_soc, poi_room)

        p_pv, p_bess, p_poi, p_aux, next_state = _execute_physical_step(
            bess_model=bess_model,
            state=state,
            p_bess_cmd_mw=cmd,
            pv_avail_mw=pv_t,
            price_t=pr,
            temp_air_c=float(temp[t]),
            arb_cfg=arb_cfg,
        )
        added_e = max(0.0, next_state.energy_mwh - state.energy_mwh)
        if added_e > 1e-9 and stored_above_min + added_e > 1e-9:
            avg_charge_cost = (avg_charge_cost * stored_above_min + max(0.0, pr) * added_e) / (
                stored_above_min + added_e
            )
        stored_above_min = max(0.0, next_state.energy_mwh - arb_cfg.e_min_mwh)

        state = next_state
        p_pv_arr[t] = p_pv
        p_bess_arr[t] = p_bess
        p_poi_arr[t] = p_poi
        p_aux_arr[t] = p_aux
        energy_arr[t] = state.energy_mwh
        soc_arr[t] = state.soc_pct

    return _collect_result(
        name="fixed_rules",
        p_pv=p_pv_arr,
        p_bess=p_bess_arr,
        p_poi=p_poi_arr,
        p_aux=p_aux_arr,
        energy=energy_arr,
        soc=soc_arr,
        prices=prices,
        pv_actual=pv_avail,
        arb_cfg=arb_cfg,
        final_state=state,
    )


def simulate_predictive_mpc(
    *,
    prices_eur_per_mwh: np.ndarray,
    pv_forecast_ac_mw: np.ndarray,
    pv_actual_ac_mw: np.ndarray,
    arb_cfg: ArbitrageConfig,
    bess_model: BessModel,
    temp_air_c: np.ndarray,
    reopt_interval_steps: int = _MPC_REOPT_STEPS,
) -> EmsStrategyResult:
    """Hourly rolling-horizon MPC solved on forecast PV and executed against actual PV."""
    prices = np.asarray(prices_eur_per_mwh, dtype=float)
    pv_fc = np.maximum(0.0, np.asarray(pv_forecast_ac_mw, dtype=float))
    pv_act = np.maximum(0.0, np.asarray(pv_actual_ac_mw, dtype=float))
    temp = np.asarray(temp_air_c, dtype=float)
    n = len(prices)
    dt_h = arb_cfg.dt_h

    state = bess_model.initial_state(soc_pct=(arb_cfg.e_init_mwh / arb_cfg.e_nom_mwh) * 100.0)
    p_pv_arr = np.zeros(n, dtype=float)
    p_bess_arr = np.zeros(n, dtype=float)
    p_poi_arr = np.zeros(n, dtype=float)
    p_aux_arr = np.zeros(n, dtype=float)
    energy_arr = np.zeros(n, dtype=float)
    soc_arr = np.zeros(n, dtype=float)

    block = max(1, reopt_interval_steps)
    for t0 in range(0, n, block):
        t1 = min(n, t0 + block)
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

        for k in range(t0, t1):
            p_pv, p_bess, p_poi, p_aux, state = _execute_physical_step(
                bess_model=bess_model,
                state=state,
                p_bess_cmd_mw=float(sol.p_bess_mw[k - t0]),
                pv_avail_mw=float(pv_act[k]),
                price_t=float(prices[k]),
                temp_air_c=float(temp[k]),
                arb_cfg=arb_cfg,
            )
            p_pv_arr[k] = p_pv
            p_bess_arr[k] = p_bess
            p_poi_arr[k] = p_poi
            p_aux_arr[k] = p_aux
            energy_arr[k] = state.energy_mwh
            soc_arr[k] = state.soc_pct

    return _collect_result(
        name="predictive_mpc",
        p_pv=p_pv_arr,
        p_bess=p_bess_arr,
        p_poi=p_poi_arr,
        p_aux=p_aux_arr,
        energy=energy_arr,
        soc=soc_arr,
        prices=prices,
        pv_actual=pv_act,
        arb_cfg=arb_cfg,
        final_state=state,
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
    prices = np.asarray(prices_eur_per_mwh, dtype=float)
    pv_act = np.maximum(0.0, np.asarray(pv_actual_ac_mw, dtype=float))
    temp = np.asarray(temp_air_c, dtype=float)
    cmds = np.asarray(p_bess_cmd_mw, dtype=float)
    n = len(prices)

    state = bess_model.initial_state(soc_pct=(arb_cfg.e_init_mwh / arb_cfg.e_nom_mwh) * 100.0)
    p_pv_arr = np.zeros(n, dtype=float)
    p_bess_arr = np.zeros(n, dtype=float)
    p_poi_arr = np.zeros(n, dtype=float)
    p_aux_arr = np.zeros(n, dtype=float)
    energy_arr = np.zeros(n, dtype=float)
    soc_arr = np.zeros(n, dtype=float)

    for t in range(n):
        p_pv, p_bess, p_poi, p_aux, state = _execute_physical_step(
            bess_model=bess_model,
            state=state,
            p_bess_cmd_mw=float(cmds[t]),
            pv_avail_mw=float(pv_act[t]),
            price_t=float(prices[t]),
            temp_air_c=float(temp[t]),
            arb_cfg=arb_cfg,
        )
        p_pv_arr[t] = p_pv
        p_bess_arr[t] = p_bess
        p_poi_arr[t] = p_poi
        p_aux_arr[t] = p_aux
        energy_arr[t] = state.energy_mwh
        soc_arr[t] = state.soc_pct

    return _collect_result(
        name=name,
        p_pv=p_pv_arr,
        p_bess=p_bess_arr,
        p_poi=p_poi_arr,
        p_aux=p_aux_arr,
        energy=energy_arr,
        soc=soc_arr,
        prices=prices,
        pv_actual=pv_act,
        arb_cfg=arb_cfg,
        final_state=state,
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

    p_cf = np.where(prices > 0.0, np.minimum(pv_act, arb_cfg.p_access_mw), 0.0)
    pv_only_rev = float((prices * p_cf).sum() * dt_h)
    return EmsComparison(
        fixed_rules=rules,
        predictive_mpc=mpc,
        perfect_foresight=perfect,
        pv_only_revenue_eur=pv_only_rev,
        forecast_error_cost_eur=err_cost,
        forecast_error_net_eur=err_net,
        pv_forecast_mwh=pv_fc_mwh,
        pv_actual_mwh=float(pv_act.sum() * dt_h),
    )
