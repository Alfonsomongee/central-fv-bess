# Generated from packages/schema/year.schema.json by datamodel-code-generator.
# Do not edit: run pnpm schema:gen.

from __future__ import annotations

from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, RootModel


class Weather(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    provider: Annotated[str, Field(min_length=1)]
    file: Annotated[str, Field(min_length=1)]
    license: Annotated[str, Field(min_length=1)]


class Market(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    provider: Annotated[str, Field(min_length=1)]
    file: Annotated[str, Field(min_length=1)]
    license: Annotated[str, Field(min_length=1)]


class Sources(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    weather: Weather
    market: Market


type AssumptionsAdditionalProperty = Annotated[str, Field(min_length=1)]


class IllustrativeParameter(RootModel[str]):
    root: Annotated[str, Field(min_length=1)]


class Column(RootModel[str]):
    root: Annotated[str, Field(min_length=1)]


class Kpis(BaseModel):
    """
    Totals of the year.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    days: Annotated[int, Field(ge=0)]
    pv_ac_available_gwh: float
    poi_export_gwh: float
    pv_curtailed_mwh: float
    pv_only_curtailed_mwh: float
    bess_discharged_gwh: float
    bess_equivalent_cycles: float
    bess_aux_gwh: float
    bess_temp_cell_max_c: float
    bess_thermal_alarm_quarters: Annotated[int, Field(ge=0)]
    revenue_eur: float
    cycle_cost_eur: float
    ems_rules_revenue_eur: float
    ems_rules_added_revenue_eur: float
    pv_only_revenue_eur: float
    bess_added_revenue_eur: float
    days_pv_cannot_recharge: Annotated[int, Field(ge=0)]
    days_with_negative_prices: Annotated[int, Field(ge=0)]
    days_with_overnight_carryover: Annotated[int, Field(ge=0)]
    bess_usable_energy_mwh: float
    soh_year_10_pct: float
    usable_energy_year_10_mwh: float
    cumulative_efc_year_10: float


class Manifest(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    year_id: Annotated[str, Field(min_length=1)]
    period_start_local: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}$")]
    period_end_local: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}$")]
    engine_version: Annotated[str, Field(min_length=1)]
    registry_hash: Annotated[str, Field(pattern="^[0-9a-f]{64}$")]
    fictional_plant_disclaimer: Annotated[str, Field(min_length=1)]
    model_scope: Annotated[str, Field(min_length=1)]
    sources: Sources
    assumptions: dict[str, AssumptionsAdditionalProperty]
    illustrative_parameters: list[IllustrativeParameter]
    columns: list[Column]
    """
    Keys of `days`, in order.
    """
    kpis: Kpis
    """
    Totals of the year.
    """


class Date(RootModel[str]):
    root: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}$")]


class Days(BaseModel):
    """
    One value per date.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    pv_ac_available_mwh: list[float]
    """
    Available AC PV energy.
    """
    pv_curtailed_mwh: list[float]
    """
    PV energy curtailed with battery.
    """
    poi_export_mwh: list[float]
    """
    Energy delivered to the grid.
    """
    bess_charged_mwh: list[float]
    """
    AC energy into the battery.
    """
    bess_discharged_mwh: list[float]
    """
    AC energy out of the battery.
    """
    bess_aux_mwh: list[float]
    """
    Auxiliary consumption.
    """
    bess_temp_cell_max_c: list[float]
    """
    Highest mean cell temperature.
    """
    bess_thermal_alarm_quarters: list[float]
    """
    Quarter hours with the thermal alarm active.
    """
    soc_end_pct: list[float]
    """
    State of charge at the end of the day.
    """
    soc_max_pct: list[float]
    """
    Highest state of charge.
    """
    revenue_eur: list[float]
    """
    Gross OMIE revenue with battery.
    """
    cycle_cost_eur: list[float]
    """
    Cycling cost.
    """
    ems_rules_revenue_eur: list[float]
    """
    Gross revenue of the fixed rules.
    """
    pv_only_revenue_eur: list[float]
    """
    Counterfactual without battery.
    """
    pv_only_curtailed_mwh: list[float]
    """
    Counterfactual: PV energy curtailed.
    """
    price_mean_eur_per_mwh: list[float]
    """
    Mean OMIE price.
    """
    price_min_eur_per_mwh: list[float]
    """
    Lowest OMIE price.
    """
    price_max_eur_per_mwh: list[float]
    """
    Highest OMIE price.
    """
    negative_price_quarters: list[float]
    """
    Quarter hours with a negative price.
    """
    pv_recharge_possible_mwh: list[float]
    """
    Energy the PV could store that day within the power limit.
    """


class AgeingYear(BaseModel):
    """
    State of the battery at the end of one year.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    year: Annotated[int, Field(ge=0)]
    soh_pct: Annotated[float, Field(ge=0.0)]
    calendar_loss_pct: Annotated[float, Field(ge=0.0)]
    cycling_loss_pct: Annotated[float, Field(ge=0.0)]
    usable_energy_mwh: Annotated[float, Field(ge=0.0)]
    cumulative_efc: Annotated[float, Field(ge=0.0)]
    projected_shifted_mwh: Annotated[float, Field(ge=0.0)]
    projected_added_revenue_eur: float


class YearRun(BaseModel):
    """
    `year.json`: one simulated year with real weather and prices, by day (ADR 0020), and the ten-year ageing projection (ADR 0023).
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    manifest: Manifest
    dates: list[Date]
    """
    Local days, in order.
    """
    days: Days
    """
    One value per date.
    """
    degradation_10y: list[AgeingYear]
    """
    Year 0 is the new battery.
    """
