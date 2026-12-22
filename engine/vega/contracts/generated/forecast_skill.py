# Generated from packages/schema/forecast-skill.schema.json by datamodel-code-generator.
# Do not edit: run pnpm schema:gen.

from __future__ import annotations

from enum import StrEnum
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, RootModel


class SkillSummary(BaseModel):
    """
    Statistics over the compared days. Null when there is nothing to compute them from.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    days_count: Annotated[int, Field(ge=0)]
    """
    Days with a day-ahead forecast and observed quarters.
    """
    excluded_count: Annotated[int, Field(ge=0)]
    """
    Closed days left out; each one says why.
    """
    bias_mwh: float | None
    """
    Mean of forecast minus observed energy per day.
    """
    mae_mwh: Annotated[float | None, Field(ge=0.0)]
    """
    Mean absolute error of the energy of the day.
    """
    rmse_mwh: Annotated[float | None, Field(ge=0.0)]
    """
    Root mean square error of the energy of the day.
    """
    mae_relative_pct: Annotated[float | None, Field(ge=0.0)]
    """
    Sum of absolute errors over the sum of observed energy.
    """
    persistence_days_count: Annotated[int, Field(ge=0)]
    """
    Compared days whose day before is archived too; the next three use only these.
    """
    hourly_rmse_mw: Annotated[float | None, Field(ge=0.0)]
    """
    Error of the hourly mean power of the forecast, in hours with sun.
    """
    persistence_hourly_rmse_mw: Annotated[float | None, Field(ge=0.0)]
    """
    Same error when repeating the observed profile of the day before.
    """
    skill_vs_persistence: Annotated[float | None, Field(le=1.0)]
    """
    1 minus the ratio of the two: 1 is perfect, 0 no better than repeating the day before, below 0 worse.
    """
    net_cost_eur: float | None
    """
    Sum of forecast_error_net_eur of the ledger over the days that have it.
    """
    net_cost_days_count: Annotated[int, Field(ge=0)]
    """
    Compared days with a net cost.
    """


class HourlyPower(RootModel[list[float | None]]):
    """
    Mean power of each local hour, 0 to 23 h. Null for the hour that a clock change skips.
    """

    root: Annotated[list[float | None], Field(max_length=24, min_length=24)]
    """
    Mean power of each local hour, 0 to 23 h. Null for the hour that a clock change skips.
    """


class ExcludedReason(StrEnum):
    """
    `pv_model_changed`: the forecast and the day cannot be shown to use the same PV parameters. `no_quarters`: the quarters of the day are not archived.
    """

    no_snapshot = "no_snapshot"
    pv_model_changed = "pv_model_changed"
    incomplete_snapshot = "incomplete_snapshot"
    no_quarters = "no_quarters"


class ForecastDay(BaseModel):
    """
    A compared day, or an excluded one with its reason and nulls.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    date_local: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}$")]
    excluded_reason: ExcludedReason | None
    """
    `pv_model_changed`: the forecast and the day cannot be shown to use the same PV parameters. `no_quarters`: the quarters of the day are not archived.
    """
    forecast_issued_utc: Annotated[
        str | None, Field(pattern="^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$")
    ]
    """
    Null in forecasts archived before 2026-12-22.
    """
    forecast_mwh: Annotated[float | None, Field(ge=0.0)]
    observed_mwh: Annotated[float | None, Field(ge=0.0)]
    """
    Available energy, before curtailment.
    """
    error_mwh: float | None
    """
    Forecast minus observed.
    """
    net_cost_eur: float | None
    """
    forecast_error_net_eur of the ledger.
    """
    forecast_hourly_mw: HourlyPower | None
    observed_hourly_mw: HourlyPower | None


class ForecastSkill(BaseModel):
    """
    `history/forecast-skill.json`: the day-ahead PV forecast against what the plant could produce (ADR 0043). Available power, before curtailment.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    schema_version: Literal[1]
    updated_utc: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$")]
    engine_version: Annotated[str, Field(min_length=1)]
    min_days_count: Annotated[int, Field(ge=1)]
    """
    Below this many days the summary is a short sample and supports no conclusion (editorial choice, ADR 0043).
    """
    summary: SkillSummary
    days: list[ForecastDay]
    """
    Every closed day of the ledger, oldest first.
    """
