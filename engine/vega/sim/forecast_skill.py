"""How well the day-ahead PV forecast hits (ADR 0043).

Compares the archived D-1 forecast with the power the plant could have produced that day, before
any curtailment. The energy of the day gives the bias, the MAE and the RMSE. The skill compares
the hourly profile with the simplest forecast there is, persistence: tomorrow repeats today.

    skill = 1 - RMSE(forecast) / RMSE(persistence)

Both errors use the same hours, those in which any of the three series has sun; the night, when
every forecast is right, would only make both look smaller. Hours are local, so a clock change
does not shift the comparison. A day without forecast is left out and counted, never filled.
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path
from typing import Any, Literal

import numpy as np
import pandas as pd

from vega import __version__
from vega.artifacts import write_json
from vega.contracts import ForecastSkill
from vega.data.live_weather import MADRID_TZ
from vega.sim.forecasts import MissingForecast, read_forecast_snapshot
from vega.sim.history import iter_history_days, iter_history_manifests
from vega.sim.ledger import load_daily_ledger_rows

FORECAST_SKILL_JSON = "forecast-skill.json"
#: Published next to the summary: with fewer days the web shows the figures and draws nothing
#: from them. It is an editorial choice (about a month), not a parameter of the plant.
MIN_DAYS_COUNT = 30  # literal-ok: editorial threshold, ADR 0043

_AVAILABLE = "p_pv_ac_available_mw"
_HOURS = range(24)

ExcludedReason = MissingForecast | Literal["no_quarters"]


@dataclass(frozen=True)
class ObservedDay:
    """Available power of an archived day and the PV parameters it was computed with."""

    series: pd.Series
    registry_hash: str
    pv_model_hash: str | None

    def same_pv_model(self, *, registry_hash: str | None, pv_model_hash: str | None) -> bool:
        """Whether another series provably comes from the same PV parameters."""
        if self.pv_model_hash is not None and pv_model_hash is not None:
            return self.pv_model_hash == pv_model_hash
        return self.registry_hash == registry_hash


@dataclass(frozen=True)
class ForecastDay:
    """One closed day: compared, or excluded with its reason and nothing else."""

    date_local: date
    excluded_reason: ExcludedReason | None = None
    issued_utc: str | None = None
    forecast_mwh: float = 0.0
    observed_mwh: float = 0.0
    net_cost_eur: float | None = None
    forecast_hourly_mw: list[float | None] | None = None
    observed_hourly_mw: list[float | None] | None = None
    #: Sums over the hours with sun, for the pooled RMSE; ``None`` without the day before.
    sun_hours_count: int | None = None
    forecast_square_sum_mw2: float | None = None
    persistence_square_sum_mw2: float | None = None

    @property
    def error_mwh(self) -> float:
        return self.forecast_mwh - self.observed_mwh

    def to_dict(self) -> dict[str, Any]:
        compared = self.excluded_reason is None
        return {
            "date_local": self.date_local.isoformat(),
            "excluded_reason": self.excluded_reason,
            "forecast_issued_utc": self.issued_utc,
            "forecast_mwh": round(self.forecast_mwh, 3) if compared else None,
            "observed_mwh": round(self.observed_mwh, 3) if compared else None,
            "error_mwh": round(self.error_mwh, 3) if compared else None,
            "net_cost_eur": self.net_cost_eur,
            "forecast_hourly_mw": self.forecast_hourly_mw,
            "observed_hourly_mw": self.observed_hourly_mw,
        }


@dataclass(frozen=True)
class SkillSummary:
    """Statistics over the compared days (``packages/schema/forecast-skill.schema.json``)."""

    days_count: int
    excluded_count: int
    bias_mwh: float | None
    mae_mwh: float | None
    rmse_mwh: float | None
    mae_relative_pct: float | None
    persistence_days_count: int
    hourly_rmse_mw: float | None
    persistence_hourly_rmse_mw: float | None
    skill_vs_persistence: float | None
    net_cost_eur: float | None
    net_cost_days_count: int

    def to_dict(self) -> dict[str, float | int | None]:
        digits = {"net_cost_eur": 2, "skill_vs_persistence": 4}
        return {
            name: round(value, digits.get(name, 3)) if isinstance(value, float) else value
            for name, value in vars(self).items()
        }


def _hourly_mean(series: pd.Series) -> pd.Series:
    """Mean power of each local hour (index 0 to 23, NaN where the clock skips the hour)."""
    local = pd.DatetimeIndex(series.index).tz_convert(MADRID_TZ)
    means: pd.Series = series.groupby(local.hour).mean().reindex(_HOURS)
    return means


def _energy_mwh(series: pd.Series) -> float:
    index = pd.DatetimeIndex(series.index)
    dt_h = (index[1] - index[0]) / pd.Timedelta(hours=1)
    return float(series.sum() * dt_h)


def _published(hourly: pd.Series) -> list[float | None]:
    return [None if math.isnan(v) else round(float(v), 2) for v in hourly]


def exclude_day(day: date, reason: ExcludedReason) -> ForecastDay:
    return ForecastDay(date_local=day, excluded_reason=reason)


def compare_day(
    day: date,
    *,
    forecast: pd.Series,
    observed: pd.Series,
    previous: pd.Series | None,
    net_cost_eur: float | None,
    issued_utc: str | None = None,
) -> ForecastDay:
    """Compare a forecast with its day; ``previous`` is the observed series of the day before."""
    fc, ob = _hourly_mean(forecast), _hourly_mean(observed)
    sun_hours: int | None = None
    forecast_squares: float | None = None
    persistence_squares: float | None = None
    if previous is not None:
        hours = pd.DataFrame({"fc": fc, "ob": ob, "pe": _hourly_mean(previous)}).dropna()
        hours = hours[(hours > 0.0).any(axis=1)]
        sun_hours = len(hours)
        forecast_squares = float(((hours["fc"] - hours["ob"]) ** 2).sum())
        persistence_squares = float(((hours["pe"] - hours["ob"]) ** 2).sum())
    return ForecastDay(
        date_local=day,
        issued_utc=issued_utc,
        forecast_mwh=_energy_mwh(forecast),
        observed_mwh=_energy_mwh(observed),
        net_cost_eur=net_cost_eur,
        forecast_hourly_mw=_published(fc),
        observed_hourly_mw=_published(ob),
        sun_hours_count=sun_hours,
        forecast_square_sum_mw2=forecast_squares,
        persistence_square_sum_mw2=persistence_squares,
    )


def summarize(days: Sequence[ForecastDay]) -> SkillSummary:
    compared = [d for d in days if d.excluded_reason is None]
    errors = np.array([d.error_mwh for d in compared], dtype=float)
    observed_mwh = sum(d.observed_mwh for d in compared)
    costs = [d.net_cost_eur for d in compared if d.net_cost_eur is not None]

    with_previous = [d for d in compared if d.sun_hours_count is not None]
    sun_hours = sum(d.sun_hours_count or 0 for d in with_previous)
    rmse_fc = rmse_pe = skill = None
    if sun_hours > 0:
        fc_squares = sum(d.forecast_square_sum_mw2 or 0.0 for d in with_previous)
        pe_squares = sum(d.persistence_square_sum_mw2 or 0.0 for d in with_previous)
        rmse_fc = math.sqrt(fc_squares / sun_hours)
        rmse_pe = math.sqrt(pe_squares / sun_hours)
        skill = None if rmse_pe == 0.0 else 1.0 - rmse_fc / rmse_pe
    n = len(compared)
    return SkillSummary(
        days_count=n,
        excluded_count=len(days) - n,
        bias_mwh=float(errors.mean()) if n else None,
        mae_mwh=float(np.abs(errors).mean()) if n else None,
        rmse_mwh=float(np.sqrt((errors**2).mean())) if n else None,
        mae_relative_pct=(
            float(100.0 * np.abs(errors).sum() / observed_mwh) if observed_mwh > 0.0 else None
        ),
        persistence_days_count=len(with_previous),
        hourly_rmse_mw=rmse_fc,
        persistence_hourly_rmse_mw=rmse_pe,
        skill_vs_persistence=skill,
        net_cost_eur=float(sum(costs)) if costs else None,
        net_cost_days_count=len(costs),
    )


def compare_history(history_dir: Path) -> list[ForecastDay]:
    """Every closed day of the ledger against its archived forecast, oldest first."""
    archived: dict[date, pd.Series] = {
        day: quarters[_AVAILABLE]
        for day, _, quarters in iter_history_days(history_dir, [_AVAILABLE])
    }
    pv_model_hashes = {
        day: manifest.get("pv_model_hash")
        for day, _, manifest in iter_history_manifests(history_dir)
    }
    rows = {
        date.fromisoformat(str(r["date_local"])): r
        for r in load_daily_ledger_rows(history_dir)
        if r.get("day_kind") == "observed"
    }

    def observed_day(day: date) -> ObservedDay | None:
        if day not in archived or day not in rows:
            return None
        return ObservedDay(
            series=archived[day],
            registry_hash=str(rows[day]["registry_hash"]),
            pv_model_hash=pv_model_hashes.get(day),
        )

    out: list[ForecastDay] = []
    for day, row in rows.items():
        snapshot = read_forecast_snapshot(day.isoformat(), history_dir)
        observed = observed_day(day)
        if snapshot is None:
            out.append(exclude_day(day, "no_snapshot"))
            continue
        if observed is None:
            out.append(exclude_day(day, "no_quarters"))
            continue
        issue = snapshot.last
        if not observed.same_pv_model(
            registry_hash=issue.registry_hash, pv_model_hash=issue.pv_model_hash
        ):
            out.append(exclude_day(day, "pv_model_changed"))
            continue
        forecast = issue.series.reindex(observed.series.index)
        if forecast.isna().any():
            out.append(exclude_day(day, "incomplete_snapshot"))
            continue
        before = observed_day(day - timedelta(days=1))
        # The cost of a day in progress mixes forecast and observation; only the closed day counts.
        closed = row.get("forecast_run_kind") == "observed"
        comparable = before is not None and observed.same_pv_model(
            registry_hash=before.registry_hash, pv_model_hash=before.pv_model_hash
        )
        out.append(
            compare_day(
                day,
                forecast=forecast,
                observed=observed.series,
                previous=before.series if before is not None and comparable else None,
                net_cost_eur=row.get("forecast_error_net_eur") if closed else None,
                issued_utc=issue.issued_utc,
            )
        )
    return out


def write_forecast_skill(history_dir: Path, *, updated_utc: str) -> Path:
    """Write ``history/forecast-skill.json`` from the ledger, the days and the forecasts."""
    days = compare_history(history_dir)
    return write_json(
        history_dir / FORECAST_SKILL_JSON,
        {
            "schema_version": 1,
            "updated_utc": updated_utc,
            "engine_version": __version__,
            "min_days_count": MIN_DAYS_COUNT,
            "summary": summarize(days).to_dict(),
            "days": [d.to_dict() for d in days],
        },
        indent=None,
        contract=ForecastSkill,
    )
