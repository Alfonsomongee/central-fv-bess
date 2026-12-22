"""Hybrid PV + BESS day-ahead arbitrage MILP using scipy.optimize.milp (HiGHS, ADR 0006).

Sign convention (CLAUDE.md rule 4):
- ``p_bess_mw = p_discharge_mw - p_charge_mw`` (> 0 discharge, < 0 charge).
- ``p_net_mw = p_pv_mw + p_bess_mw`` (> 0 export to grid).
Binary variable ``u_ch[t]`` prevents simultaneous charge and discharge even at negative prices.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np
from scipy.optimize import Bounds, LinearConstraint, milp
from scipy.sparse import csc_matrix

from vega.registry.check import Registry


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
class ArbitrageConfig:
    """Physical and market bounds for the hybrid arbitrage MILP."""

    dt_h: float
    p_access_mw: float
    p_bess_max_mw: float
    e_nom_mwh: float
    e_min_mwh: float
    e_max_mwh: float
    e_init_mwh: float
    e_final_min_mwh: float
    eta_ch: float
    eta_dis: float
    charge_from_grid_allowed: bool
    cycle_cost_eur_per_mwh: float

    @property
    def usable_energy_mwh(self) -> float:
        return self.e_max_mwh - self.e_min_mwh

    @classmethod
    def from_registry(
        cls,
        reg: Registry,
        *,
        charge_from_grid_allowed: bool | None = None,
    ) -> ArbitrageConfig:
        e_nom = _num(reg, "bess.energy_mwh")
        rte = _num(reg, "bess.rte_ac_pct") / 100.0
        eta = math.sqrt(rte)
        allow_grid = (
            _flag(reg, "ppc.charge_from_grid_default_flag")
            if charge_from_grid_allowed is None
            else charge_from_grid_allowed
        )
        return cls(
            dt_h=_num(reg, "market.timestep_min") / 60.0,
            p_access_mw=_num(reg, "poi.access_capacity_mw"),
            p_bess_max_mw=_num(reg, "bess.power_mw"),
            e_nom_mwh=e_nom,
            e_min_mwh=e_nom * (_num(reg, "bess.soc_min_pct") / 100.0),
            e_max_mwh=e_nom * (_num(reg, "bess.soc_max_pct") / 100.0),
            e_init_mwh=e_nom * (_num(reg, "market.initial_soc_pct") / 100.0),
            e_final_min_mwh=e_nom * (_num(reg, "market.final_soc_min_pct") / 100.0),
            eta_ch=eta,
            eta_dis=eta,
            charge_from_grid_allowed=allow_grid,
            cycle_cost_eur_per_mwh=_num(reg, "market.bess_cycle_cost_eur_per_mwh"),
        )


@dataclass(frozen=True)
class ArbitrageResult:
    """Optimal schedule and market objective returned by HiGHS."""

    optimal: bool
    status: int
    message: str
    p_pv_mw: np.ndarray
    p_charge_mw: np.ndarray
    p_discharge_mw: np.ndarray
    p_bess_mw: np.ndarray
    energy_mwh: np.ndarray
    soc_pct: np.ndarray
    revenue_eur: float
    cycle_cost_eur: float
    net_objective_eur: float


def optimize_arbitrage(
    *,
    prices_eur_per_mwh: np.ndarray,
    pv_available_ac_mw: np.ndarray,
    cfg: ArbitrageConfig,
    export_limit_mw: np.ndarray | None = None,
) -> ArbitrageResult:
    """Solve the day-ahead hybrid PV + BESS arbitrage MILP via ``scipy.optimize.milp``.

    ``export_limit_mw`` optionally caps the export of each timestep below the access capacity
    (ADR 0029). Without it the constraint matrix and bounds are those of the access capacity.

    References:
        [scipy-1.16] scipy.optimize.milp
        [huangfu2018] HiGHS, el resolvedor que usa milp
    """
    prices = np.asarray(prices_eur_per_mwh, dtype=float)
    pv_avail = np.asarray(pv_available_ac_mw, dtype=float)
    if prices.ndim != 1 or pv_avail.ndim != 1 or len(prices) != len(pv_avail):
        raise ValueError("prices_eur_per_mwh and pv_available_ac_mw must be 1D arrays of same len")
    n = len(prices)
    if n == 0:
        raise ValueError("Horizon must contain at least one timestep")
    if export_limit_mw is None:
        export_cap = np.full(n, cfg.p_access_mw, dtype=float)
    else:
        limit = np.asarray(export_limit_mw, dtype=float)
        if limit.shape != (n,) or not np.all(np.isfinite(limit)) or np.any(limit < 0.0):
            raise ValueError(f"export_limit_mw must be {n} finite values >= 0")
        export_cap = np.minimum(limit, cfg.p_access_mw)

    # Variable blocks (total 5*n):
    # [0..n): p_pv, [n..2n): p_ch, [2n..3n): p_dis, [3n..4n): E_{t+1}, [4n..5n): u_ch (binary)
    n_vars = 5 * n
    dt = cfg.dt_h
    p_max = cfg.p_bess_max_mw

    c = np.zeros(n_vars, dtype=float)
    # Deterministic infinitesimal lexicographic tie-breaker (<< 0.01 EUR/MWh market tick)
    # so degenerate faces (e.g. p_pv == p_ch across negative-price quarters or price == 0)
    # yield a unique, platform-independent optimal schedule preferring deepest negative
    # prices and contiguous earlier intervals. Reported objective uses exact unperturbed prices.
    time_ramp = np.arange(n, dtype=float) / max(1, n)
    neg_price_pref = 1e-3 * np.clip(prices, -1.0, 0.0)  # literal-ok: tie-break weight
    c[0:n] = (-prices + 1e-4) * dt  # literal-ok: tie-break weight
    c[n : 2 * n] = (prices + neg_price_pref + 1e-5 * time_ramp) * dt
    c[2 * n : 3 * n] = (-prices + cfg.cycle_cost_eur_per_mwh + 1e-5 * time_ramp) * dt

    lb = np.zeros(n_vars, dtype=float)
    ub = np.zeros(n_vars, dtype=float)
    # p_pv in [0, pv_avail]
    ub[0:n] = np.clip(pv_avail, 0.0, None)
    # p_ch, p_dis in [0, p_bess_max]
    ub[n : 2 * n] = p_max
    ub[2 * n : 3 * n] = p_max
    # E_{t+1} in [e_min, e_max], with final step >= e_final_min
    lb[3 * n : 4 * n] = cfg.e_min_mwh
    ub[3 * n : 4 * n] = cfg.e_max_mwh
    lb[4 * n - 1] = max(cfg.e_min_mwh, cfg.e_final_min_mwh)
    # u_ch in {0, 1}
    ub[4 * n : 5 * n] = 1.0

    integrality = np.zeros(n_vars, dtype=int)
    integrality[4 * n : 5 * n] = 1

    # Assemble 5*n sparse linear constraints:
    # 0..n-1:     E_{t+1} - E_t - eta_ch*dt*p_ch[t] + (dt/eta_dis)*p_dis[t] == rhs_e
    # n..2n-1:    p_ch[t] - p_max*u_ch[t] <= 0
    # 2n..3n-1:   p_dis[t] + p_max*u_ch[t] <= p_max
    # 3n..4n-1:   p_pv[t] + p_dis[t] - p_ch[t] <= p_access
    # 4n..5n-1:   PV-only charge (p_ch[t] - p_pv[t] <= 0) OR POI import cap
    rows: list[int] = []
    cols: list[int] = []
    vals: list[float] = []
    con_lb = np.full(5 * n, -np.inf, dtype=float)
    con_ub = np.zeros(5 * n, dtype=float)

    def _add(row: int, col: int, val: float) -> None:
        rows.append(row)
        cols.append(col)
        vals.append(val)

    for t in range(n):
        # 1. Energy conservation equality
        r_e = t
        _add(r_e, 3 * n + t, 1.0)
        if t > 0:
            _add(r_e, 3 * n + t - 1, -1.0)
            rhs_e = 0.0
        else:
            rhs_e = cfg.e_init_mwh
        _add(r_e, n + t, -cfg.eta_ch * dt)
        _add(r_e, 2 * n + t, dt / cfg.eta_dis)
        con_lb[r_e] = rhs_e
        con_ub[r_e] = rhs_e

        # 2. Charge exclusivity: p_ch[t] - p_max * u_ch[t] <= 0
        r_ch = n + t
        _add(r_ch, n + t, 1.0)
        _add(r_ch, 4 * n + t, -p_max)
        con_ub[r_ch] = 0.0

        # 3. Discharge exclusivity: p_dis[t] + p_max * u_ch[t] <= p_max
        r_dis = 2 * n + t
        _add(r_dis, 2 * n + t, 1.0)
        _add(r_dis, 4 * n + t, p_max)
        con_ub[r_dis] = p_max

        # 4. POI export limit: p_pv[t] + p_dis[t] - p_ch[t] <= export_cap[t]
        r_poi = 3 * n + t
        _add(r_poi, t, 1.0)
        _add(r_poi, 2 * n + t, 1.0)
        _add(r_poi, n + t, -1.0)
        con_ub[r_poi] = export_cap[t]

        # 5. PV-only charging rule or POI import limit
        r_chg = 4 * n + t
        if not cfg.charge_from_grid_allowed:
            _add(r_chg, n + t, 1.0)
            _add(r_chg, t, -1.0)
            con_ub[r_chg] = 0.0
        else:
            _add(r_chg, n + t, 1.0)
            _add(r_chg, t, -1.0)
            _add(r_chg, 2 * n + t, -1.0)
            con_ub[r_chg] = cfg.p_access_mw

    a_mat = csc_matrix((vals, (rows, cols)), shape=(5 * n, n_vars))
    res = milp(
        c=c,
        integrality=integrality,
        bounds=Bounds(lb, ub),
        constraints=LinearConstraint(a_mat, con_lb, con_ub),
        options={"presolve": True, "mip_rel_gap": 0.0},
    )

    if res.status != 0 or res.x is None:
        zeros = np.zeros(n, dtype=float)
        return ArbitrageResult(
            optimal=False,
            status=int(res.status),
            message=str(res.message),
            p_pv_mw=zeros,
            p_charge_mw=zeros,
            p_discharge_mw=zeros,
            p_bess_mw=zeros,
            energy_mwh=zeros,
            soc_pct=zeros,
            revenue_eur=0.0,
            cycle_cost_eur=0.0,
            net_objective_eur=0.0,
        )

    x = np.asarray(res.x, dtype=float)
    p_pv = np.clip(x[0:n], 0.0, None)
    p_ch = np.clip(x[n : 2 * n], 0.0, None)
    p_dis = np.clip(x[2 * n : 3 * n], 0.0, None)
    # Clean numerical dust below 1e-9 MW.
    p_ch = np.where(p_ch < 1e-9, 0.0, p_ch)
    p_dis = np.where(p_dis < 1e-9, 0.0, p_dis)
    p_bess = p_dis - p_ch
    energy = x[3 * n : 4 * n]
    soc = (energy / cfg.e_nom_mwh) * 100.0

    revenue_eur = float(np.sum(prices * (p_pv + p_bess) * dt))
    cycle_cost_eur = float(np.sum(cfg.cycle_cost_eur_per_mwh * p_dis * dt))

    return ArbitrageResult(
        optimal=True,
        status=int(res.status),
        message=str(res.message),
        p_pv_mw=p_pv,
        p_charge_mw=p_ch,
        p_discharge_mw=p_dis,
        p_bess_mw=p_bess,
        energy_mwh=energy,
        soc_pct=soc,
        revenue_eur=revenue_eur,
        cycle_cost_eur=cycle_cost_eur,
        net_objective_eur=revenue_eur - cycle_cost_eur,
    )
