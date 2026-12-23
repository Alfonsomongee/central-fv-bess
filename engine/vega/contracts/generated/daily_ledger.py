# Generated from packages/schema/daily-ledger.schema.json by datamodel-code-generator.
# Do not edit: run pnpm schema:gen.

from __future__ import annotations

from enum import Enum, StrEnum
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, RootModel


class Column(RootModel[str]):
    root: Annotated[str, Field(min_length=1)]


class DayKind(StrEnum):
    """
    `observed`: closed day with observed weather. `today`: still partly forecast.
    """

    observed = "observed"
    today = "today"


class CycleBasis(Enum):
    """
    `usable`: cycles over the usable energy (SoC window). Absent in files published before 2026-12-22.
    """

    usable = "usable"
    NoneType_None = None


class ForecastOrigin(Enum):
    """
    Whether the forecast was issued the day before or on the day itself. Absent in files published before 2026-12-22.
    """

    d_minus_1 = "d_minus_1"
    same_day = "same_day"
    NoneType_None = None


class ForecastRunKind(Enum):
    """
    Kind of run that measured the forecast error. Absent in files published before 2026-12-22.
    """

    observed = "observed"
    today = "today"
    NoneType_None = None


class LedgerRow(BaseModel):
    """
    One local day.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    date_local: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}$")]
    """
    Local day (Europe/Madrid). One row per day.
    """
    day_kind: DayKind
    """
    `observed`: closed day with observed weather. `today`: still partly forecast.
    """
    pv_forecast_mwh: Annotated[float | None, Field(ge=0.0)]
    """
    Available PV energy forecast for the day. Compare it with pv_available_mwh.
    """
    pv_observed_mwh: Annotated[float, Field(ge=0.0)]
    """
    PV energy delivered after curtailment.
    """
    poi_export_mwh: float
    """
    Net energy at the point of connection, positive to the grid.
    """
    bess_charged_mwh: Annotated[float, Field(ge=0.0)]
    """
    AC energy into the battery.
    """
    bess_discharged_mwh: Annotated[float, Field(ge=0.0)]
    """
    AC energy out of the battery.
    """
    bess_equivalent_cycles: Annotated[float, Field(ge=0.0)]
    """
    Discharged energy over the energy named by cycle_basis (nominal when it is null).
    """
    bess_aux_mwh: Annotated[float, Field(ge=0.0)]
    """
    Auxiliary consumption of the plant, under its first name. Same value as plant_aux_mwh.
    """
    bess_temp_cell_max_c: float
    """
    Highest mean cell temperature of the day.
    """
    price_min_eur_per_mwh: float
    """
    Lowest OMIE day-ahead price.
    """
    price_mean_eur_per_mwh: float
    """
    Mean OMIE day-ahead price.
    """
    price_max_eur_per_mwh: float
    """
    Highest OMIE day-ahead price.
    """
    pv_only_revenue_eur: float
    """
    Gross revenue without battery, at the EMS boundary.
    """
    revenue_rules_eur: float
    """
    Gross revenue of the fixed rules.
    """
    revenue_mpc_eur: float | None
    """
    Gross revenue of the predictive controller; null without a D-1 forecast.
    """
    revenue_perfect_eur: float
    """
    Gross revenue of the optimum that knows the day.
    """
    cycle_cost_eur: Annotated[float, Field(ge=0.0)]
    """
    Cycling cost of the optimum.
    """
    forecast_error_eur: float | None
    """
    Optimum minus predictive controller, both of the run in forecast_run_kind. If day_kind is observed and that run is today, neither this nor revenue_mpc_eur can be compared with the other revenues of the row.
    """
    registry_hash: Annotated[str, Field(pattern="^[0-9a-f]{64}$")]
    """
    Registry the row was computed with.
    """
    engine_version: Annotated[str, Field(min_length=1)]
    """
    Engine the row was computed with.
    """
    weather_source: Annotated[str, Field(min_length=1)]
    """
    Provider of the weather data.
    """
    updated_utc: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$")]
    """
    When the row was last written.
    """
    cycle_basis: CycleBasis | None = None
    """
    `usable`: cycles over the usable energy (SoC window). Absent in files published before 2026-12-22.
    """
    pv_available_mwh: Annotated[float | None, Field(ge=0.0)] = None
    """
    Available PV energy before curtailment. Absent in files published before 2026-12-22.
    """
    plant_aux_mwh: Annotated[float | None, Field(ge=0.0)] = None
    """
    Auxiliary consumption of the plant. Absent in files published before 2026-12-22.
    """
    forecast_error_net_eur: float | None = None
    """
    forecast_error_eur after each strategy pays its cycling. Absent in files published before 2026-12-22.
    """
    forecast_origin: ForecastOrigin | None = None
    """
    Whether the forecast was issued the day before or on the day itself. Absent in files published before 2026-12-22.
    """
    forecast_issued_utc: Annotated[
        str | None, Field(pattern="^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$")
    ] = None
    """
    Issue the predictive controller planned with. Absent in files published before 2026-12-22.
    """
    forecast_first_issued_utc: Annotated[
        str | None, Field(pattern="^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$")
    ] = None
    """
    First issue archived for that day. Absent in files published before 2026-12-22.
    """
    forecast_run_kind: ForecastRunKind | None = None
    """
    Kind of run that measured the forecast error. Absent in files published before 2026-12-22.
    """
    forecast_run_utc: Annotated[
        str | None, Field(pattern="^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$")
    ] = None
    """
    When that run was computed. Absent in files published before 2026-12-22.
    """


class DailyLedger(BaseModel):
    """
    `history/daily-ledger.json`: one row per real day (ADR 0025). The CSV next to it has the same columns in the same order.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    schema_version: Literal[1]
    updated_utc: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$")]
    columns: list[Column]
    """
    Columns of the CSV, in order.
    """
    rows: list[LedgerRow]
    """
    Ordered by date_local.
    """
