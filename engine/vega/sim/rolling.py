"""Day-by-day dispatch with a 48 h horizon (ADR 0020), shared by every run of a whole period.

Each local day is optimised knowing that day and the next one, only the first day is carried out
and the battery starts the following one with the energy it has left. The PV power is the one the
MILP schedules, which already respects the export limit; the EMS comparison
(``vega.market.ems``) decides it quarter by quarter instead, because its strategies do not all
come from an optimiser.
"""

from __future__ import annotations

from collections.abc import Iterator, Sequence
from dataclasses import dataclass, replace
from datetime import date, timedelta

import numpy as np
import pandas as pd

from vega.bess import BessModel, BessState, BessTrajectory
from vega.data.live_weather import local_day_bounds_utc
from vega.market import ArbitrageConfig, optimize_arbitrage


@dataclass(frozen=True)
class RollingWindow:
    """What the optimiser knows when it plans ``day``; every array starts with that day."""

    day: date
    quarters: pd.DatetimeIndex
    prices_eur_per_mwh: np.ndarray
    pv_available_mw: np.ndarray
    export_limit_mw: np.ndarray | None
    temp_air_c: np.ndarray


@dataclass(frozen=True)
class DispatchedDay:
    """One local day as carried out."""

    quarters: pd.DatetimeIndex
    prices_eur_per_mwh: np.ndarray
    pv_available_mw: np.ndarray
    export_limit_mw: np.ndarray | None
    temp_air_c: np.ndarray
    p_pv_mw: np.ndarray
    bess: BessTrajectory

    @property
    def p_net_mw(self) -> np.ndarray:
        """Power to the grid at the energy boundary: PV and battery minus auxiliaries."""
        p_net_mw: np.ndarray = self.p_pv_mw + self.bess.p_bess_mw - self.bess.p_aux_mw
        return p_net_mw


def rolling_windows(
    pv_timeseries: pd.DataFrame,
    price_eur_per_mwh: pd.Series,
    *,
    start: date,
    end: date,
    cfg: ArbitrageConfig,
    export_limit_mw: pd.Series | None = None,
) -> list[RollingWindow]:
    """One window per local day of ``[start, end]``; the last one only sees its own day.

    ``pv_timeseries`` is the output of ``simulate_pv``. A gap in any series raises ``ValueError``.
    """
    freq = f"{round(cfg.dt_h * 60)}min"
    windows: list[RollingWindow] = []
    day = start
    while day <= end:
        t0, t1 = local_day_bounds_utc(day)
        quarters = pd.date_range(t0, t1, freq=freq, inclusive="left")
        horizon = quarters
        if day < end:
            _, t2 = local_day_bounds_utc(day + timedelta(days=1))
            horizon = pd.date_range(t0, t2, freq=freq, inclusive="left")
        pv = pv_timeseries["p_pv_ac_mw"].reindex(horizon)
        price = price_eur_per_mwh.reindex(horizon)
        temp = pv_timeseries["temp_air_c"].reindex(quarters)
        if pv.isna().any() or price.isna().any() or temp.isna().any():
            raise ValueError(f"{day}: weather or prices do not cover the rolling horizon")
        limit: np.ndarray | None = None
        if export_limit_mw is not None:
            on_grid = export_limit_mw.reindex(horizon)
            if on_grid.isna().any():
                raise ValueError(f"{day}: export limit does not cover the rolling horizon")
            limit = np.minimum(on_grid.to_numpy(dtype=float), cfg.p_access_mw)
        windows.append(
            RollingWindow(
                day=day,
                quarters=quarters,
                prices_eur_per_mwh=price.to_numpy(dtype=float),
                pv_available_mw=pv.to_numpy(dtype=float),
                export_limit_mw=limit,
                temp_air_c=temp.to_numpy(dtype=float),
            )
        )
        day += timedelta(days=1)
    return windows


def dispatch_rolling(
    windows: Sequence[RollingWindow],
    *,
    cfg: ArbitrageConfig,
    bess_model: BessModel,
    initial_state: BessState,
) -> Iterator[DispatchedDay]:
    """Plan and carry out each window in turn, carrying the battery state from day to day."""
    state = initial_state
    for w in windows:
        plan = optimize_arbitrage(
            prices_eur_per_mwh=w.prices_eur_per_mwh,
            pv_available_ac_mw=w.pv_available_mw,
            cfg=replace(cfg, e_init_mwh=state.energy_mwh, e_final_min_mwh=cfg.e_min_mwh),
            export_limit_mw=w.export_limit_mw,
        )
        if not plan.optimal:
            raise RuntimeError(
                f"{w.day}: arbitrage MILP not optimal for a battery of {cfg.p_bess_max_mw:g} MW "
                f"and {cfg.e_nom_mwh:g} MWh ({plan.message})"
            )
        n = len(w.quarters)
        bess = bess_model.follow(state, plan.p_bess_mw[:n], temp_air_c=w.temp_air_c, dt_h=cfg.dt_h)
        state = bess.final_state
        yield DispatchedDay(
            quarters=w.quarters,
            prices_eur_per_mwh=w.prices_eur_per_mwh[:n],
            pv_available_mw=w.pv_available_mw[:n],
            export_limit_mw=None if w.export_limit_mw is None else w.export_limit_mw[:n],
            temp_air_c=w.temp_air_c,
            p_pv_mw=plan.p_pv_mw[:n],
            bess=bess,
        )
