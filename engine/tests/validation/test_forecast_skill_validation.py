"""VALIDATION §2.12: does the day-ahead forecast hit? Figures worked out by hand (ADR 0043)."""

from __future__ import annotations

import math
from datetime import date

import numpy as np
import pandas as pd
import pytest

from vega.data.live_weather import local_day_bounds_utc
from vega.sim.forecast_skill import ObservedDay, compare_day, exclude_day, summarize


def _series(day: date, hours: dict[int, float]) -> pd.Series:
    """Quarter-hourly power that is constant within each local hour of ``hours``."""
    t0, t1 = local_day_bounds_utc(day)
    idx = pd.date_range(t0, t1, freq="15min", inclusive="left")
    local = idx.tz_convert("Europe/Madrid").hour
    return pd.Series([hours.get(int(h), 0.0) for h in local], index=idx, dtype=float)


D1, D2, D3 = date(2026, 12, 9), date(2026, 12, 10), date(2026, 12, 11)


def test_two_days_by_hand() -> None:
    """Two hours of sun, 12 and 13 h.

    Observed: D1 10+10, D2 20+40, D3 30+30 MWh. Forecast: D2 26+42, D3 22+28 MWh.
    Errors of the day: +8 and -10 MWh: bias -1, MAE 9, RMSE sqrt(82), 18/120 = 15 %.
    Hourly: forecast 6, 2, -8, -2 (squares 108); repeating the day before -10, -30, -10, 10
    (squares 1200). Skill = 1 - sqrt(108/1200) = 0.7.
    """
    observed = {
        D1: _series(D1, {12: 10.0, 13: 10.0}),
        D2: _series(D2, {12: 20.0, 13: 40.0}),
        D3: _series(D3, {12: 30.0, 13: 30.0}),
    }
    days = [
        compare_day(
            D2,
            forecast=_series(D2, {12: 26.0, 13: 42.0}),
            observed=observed[D2],
            previous=observed[D1],
            net_cost_eur=12.5,
        ),
        compare_day(
            D3,
            forecast=_series(D3, {12: 22.0, 13: 28.0}),
            observed=observed[D3],
            previous=observed[D2],
            net_cost_eur=-2.5,
        ),
    ]
    assert [d.error_mwh for d in days] == [pytest.approx(8.0), pytest.approx(-10.0)]
    s = summarize(days)
    assert (s.days_count, s.excluded_count, s.persistence_days_count) == (2, 0, 2)
    assert s.bias_mwh == pytest.approx(-1.0, abs=1e-9)
    assert s.mae_mwh == pytest.approx(9.0, abs=1e-9)
    assert s.rmse_mwh == pytest.approx(math.sqrt(82.0), abs=1e-9)
    assert s.mae_relative_pct == pytest.approx(15.0, abs=1e-9)
    # Hours without sun in any of the three series do not count.
    assert s.hourly_rmse_mw == pytest.approx(math.sqrt(108.0 / 4.0), abs=1e-9)
    assert s.persistence_hourly_rmse_mw == pytest.approx(math.sqrt(1200.0 / 4.0), abs=1e-9)
    assert s.skill_vs_persistence == pytest.approx(0.7, abs=1e-12)
    assert s.net_cost_eur == pytest.approx(10.0, abs=1e-9)
    assert s.net_cost_days_count == 2


def test_repeating_yesterday_exactly_has_no_skill_and_a_perfect_forecast_has_all() -> None:
    today = _series(D2, {12: 20.0})
    yesterday = _series(D1, {12: 10.0})
    same = compare_day(
        D2, forecast=_series(D2, {12: 10.0}), observed=today, previous=yesterday, net_cost_eur=None
    )
    assert summarize([same]).skill_vs_persistence == pytest.approx(0.0, abs=1e-12)
    perfect = compare_day(D2, forecast=today, observed=today, previous=yesterday, net_cost_eur=None)
    assert summarize([perfect]).skill_vs_persistence == 1.0


def test_gaps_are_counted_and_never_filled() -> None:
    """A day without forecast, one without the day before, and one whose cost is unknown."""
    alone = compare_day(
        D3,
        forecast=_series(D3, {12: 30.0}),
        observed=_series(D3, {12: 20.0}),
        previous=None,
        net_cost_eur=None,
    )
    s = summarize([exclude_day(D2, "no_snapshot"), alone])
    assert (s.days_count, s.excluded_count, s.persistence_days_count) == (1, 1, 0)
    assert s.bias_mwh == pytest.approx(10.0)
    assert s.hourly_rmse_mw is None
    assert s.persistence_hourly_rmse_mw is None
    assert s.skill_vs_persistence is None
    assert s.net_cost_eur is None
    assert s.net_cost_days_count == 0

    empty = summarize([exclude_day(D2, "no_snapshot")])
    assert (empty.days_count, empty.excluded_count) == (0, 1)
    assert empty.bias_mwh is empty.mae_mwh is empty.rmse_mwh is empty.mae_relative_pct is None


def test_a_day_without_sun_has_no_relative_error() -> None:
    dark = compare_day(
        D2, forecast=_series(D2, {}), observed=_series(D2, {}), previous=None, net_cost_eur=0.0
    )
    s = summarize([dark])
    assert s.mae_mwh == 0.0
    assert s.mae_relative_pct is None


@pytest.mark.parametrize(
    ("day", "quarters"), [(date(2026, 3, 29), 92), (date(2026, 10, 25), 100)], ids=["23h", "25h"]
)
def test_clock_changes_line_up_by_local_hour(day: date, quarters: int) -> None:
    """The day before has 24 h: 12 h local is compared with 12 h local, not with 12 h UTC."""
    before = date.fromordinal(day.toordinal() - 1)
    observed = _series(day, {12: 40.0})
    assert len(observed) == quarters
    result = compare_day(
        day,
        forecast=observed,
        observed=observed,
        previous=_series(before, {12: 40.0}),
        net_cost_eur=None,
    )
    assert result.persistence_square_sum_mw2 == 0.0
    assert result.observed_hourly_mw is not None
    assert result.observed_hourly_mw[12] == 40.0
    assert (result.observed_hourly_mw[2] is None) == (quarters == 92)


def test_errors_of_random_days_match_the_definitions() -> None:
    """The summary equals the textbook formulas applied to the raw quarters."""
    rng = np.random.default_rng(20261222)
    days, errors, energy = [], [], []
    start = date(2026, 6, 1)
    for k in range(20):
        day = date.fromordinal(start.toordinal() + k)
        fc = _series(day, {h: float(rng.uniform(0.0, 120.0)) for h in range(7, 21)})
        ob = _series(day, {h: float(rng.uniform(0.0, 120.0)) for h in range(7, 21)})
        days.append(compare_day(day, forecast=fc, observed=ob, previous=None, net_cost_eur=None))
        errors.append(float((fc - ob).sum() * 0.25))
        energy.append(float(ob.sum() * 0.25))
    s = summarize(days)
    err = np.array(errors)
    assert s.bias_mwh == pytest.approx(float(err.mean()), abs=1e-9)
    assert s.mae_mwh == pytest.approx(float(np.abs(err).mean()), abs=1e-9)
    assert s.rmse_mwh == pytest.approx(float(np.sqrt((err**2).mean())), abs=1e-9)
    assert s.mae_relative_pct == pytest.approx(100.0 * float(np.abs(err).sum() / np.sum(energy)))


def test_observed_day_knows_when_another_pv_model_made_the_forecast() -> None:
    series = _series(D2, {12: 1.0})
    old = ObservedDay(series, registry_hash="r1", pv_model_hash=None)
    new = ObservedDay(series, registry_hash="r1", pv_model_hash="p1")
    assert old.same_pv_model(registry_hash="r1", pv_model_hash=None)
    assert old.same_pv_model(registry_hash="r1", pv_model_hash="p1")
    assert not old.same_pv_model(registry_hash="r2", pv_model_hash="p1")
    assert new.same_pv_model(registry_hash="r2", pv_model_hash="p1")
    assert not new.same_pv_model(registry_hash="r1", pv_model_hash="p2")
