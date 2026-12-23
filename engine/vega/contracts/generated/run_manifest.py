# Generated from packages/schema/run-manifest.schema.json by datamodel-code-generator.
# Do not edit: run pnpm schema:gen.

from __future__ import annotations

from enum import Enum, IntEnum, StrEnum
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, RootModel


class RealDayKind(StrEnum):
    """
    Only in real days (ADR 0014 and 0015).
    """

    observed = "observed"
    today = "today"
    scheduled = "scheduled"


class IllustrativeParameter(RootModel[str]):
    root: Annotated[str, Field(min_length=1)]


class Column(RootModel[str]):
    root: Annotated[str, Field(min_length=1)]


class KpiKey(RootModel[str]):
    root: Annotated[str, Field(min_length=1)]


class CounterfactualPvOnly(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    label: Annotated[str, Field(min_length=1)]
    definition: Annotated[str, Field(min_length=1)]
    columns: list[Column]
    kpi_keys: list[KpiKey]


class ValidationChecks(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    max_power_balance_error_pu: Annotated[float, Field(ge=0.0)]
    max_p_poi_mw: float
    min_soc_pct: float
    max_soc_pct: float
    final_soc_pct: float
    all_power_flows_converged: bool


type ChaptersAdditionalProperty = Annotated[str, Field(pattern="^\\d{2}:\\d{2}$")]


class SatelliteResolutionMin(IntEnum):
    """
    Step of the satellite radiation, resampled to quarters of an hour with the same energy (ADR 0047). Absent in days made before it: hourly.
    """

    integer_10 = 10
    integer_15 = 15
    integer_60 = 60


class SatelliteResolutionFallback(StrEnum):
    """
    Why the hourly radiation was used instead of the native one.
    """

    request_failed = "request_failed"
    invalid_payload = "invalid_payload"
    unsupported_step = "unsupported_step"
    incomplete = "incomplete"
    implausible = "implausible"


class Source(BaseModel):
    """
    Where one input of the run comes from.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    provider: Annotated[str, Field(min_length=1)]
    license: Annotated[str, Field(min_length=1)]
    file: Annotated[str | None, Field(min_length=1)] = None
    """
    Path in the repository; only for the published day.
    """
    url: Annotated[str | None, Field(min_length=1)] = None
    satellite_url: Annotated[str | None, Field(min_length=1)] = None
    satellite_model: Annotated[str | None, Field(min_length=1)] = None
    forecast_url: Annotated[str | None, Field(min_length=1)] = None
    forecast_variables: Annotated[str | None, Field(min_length=1)] = None
    retrieved_utc: Annotated[
        str | None, Field(pattern="^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$")
    ] = None
    observed_until_utc: Annotated[
        str | None, Field(pattern="^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$")
    ] = None
    satellite_resolution_min: SatelliteResolutionMin | None = None
    """
    Step of the satellite radiation, resampled to quarters of an hour with the same energy (ADR 0047). Absent in days made before it: hourly.
    """
    satellite_resolution_fallback: SatelliteResolutionFallback | None = None
    """
    Why the hourly radiation was used instead of the native one.
    """


class Origin(Enum):
    """
    `d_minus_1`: published the day before. `same_day`: issued on the day itself.
    """

    d_minus_1 = "d_minus_1"
    same_day = "same_day"
    NoneType_None = None


class MissingReason(Enum):
    """
    Why there is no D-1 forecast, when there is none.
    """

    no_snapshot = "no_snapshot"
    pv_model_changed = "pv_model_changed"
    incomplete_snapshot = "incomplete_snapshot"
    NoneType_None = None


class PvForecastProvenance(BaseModel):
    """
    Which PV forecast the predictive controller used. Absent in files published before 2026-12-22.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    origin: Origin | None
    """
    `d_minus_1`: published the day before. `same_day`: issued on the day itself.
    """
    issued_utc: Annotated[str | None, Field(pattern="^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$")]
    """
    Issue the predictive controller planned with; null if the file did not record it.
    """
    first_issued_utc: Annotated[
        str | None, Field(pattern="^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$")
    ]
    """
    First issue archived for that day.
    """
    missing_reason: MissingReason | None
    """
    Why there is no D-1 forecast, when there is none.
    """


class AddedValue(BaseModel):
    """
    Signed contributions to revenue_eur minus ems.pv_only_revenue_eur; the four in EUR add up to total_eur to the cent (ADR 0042). Absent in files published before 2026-12-22.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    discharge_sale_eur: float
    """
    Energy that the battery delivers, at the price of that moment.
    """
    charge_opportunity_eur: float
    """
    What the stored energy would have earned (or cost, if bought) when it was stored. PV at a price of zero or below would not have been sold: 0.
    """
    curtailment_avoided_eur: float
    """
    PV that PV alone would have lost for lack of access, at the price of that moment. At a price of zero or below it is worth 0 until it is sold.
    """
    auxiliaries_eur: float
    """
    Consumption of the battery auxiliaries, at the price of each moment.
    """
    total_eur: float
    """
    Sum of the four. Cycling is apart, in cycle_cost_eur.
    """
    curtailment_avoided_mwh: float
    """
    PV energy used that PV alone would have curtailed, at any price.
    """
    auxiliaries_mwh: Annotated[float, Field(ge=0.0)]
    """
    Energy consumed by the battery auxiliaries.
    """


class EmsStrategy(BaseModel):
    """
    Result of one dispatch strategy over the day.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    revenue_eur: float
    """
    Gross OMIE day-ahead revenue at the EMS boundary (no grid losses).
    """
    cycle_cost_eur: Annotated[float, Field(ge=0.0)]
    """
    Discharged energy times the cycling cost of the registry.
    """
    net_after_cycle_cost_eur: float
    """
    revenue_eur minus cycle_cost_eur.
    """
    bess_charged_mwh: Annotated[float, Field(ge=0.0)]
    """
    AC energy taken from the PV plant.
    """
    bess_discharged_mwh: Annotated[float, Field(ge=0.0)]
    """
    AC energy delivered by the battery.
    """
    bess_equivalent_cycles: Annotated[float, Field(ge=0.0)]
    """
    bess_discharged_mwh over the usable energy (SoC window).
    """
    pv_curtailed_mwh: Annotated[float, Field(ge=0.0)]
    """
    Available PV energy that is neither exported nor stored.
    """
    final_soc_pct: float | None = None
    """
    State of charge at the end of the day. Absent in files published before 2026-12-22.
    """
    added_value: AddedValue | None = None


class Strategies(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    fixed_rules: EmsStrategy
    predictive_mpc: EmsStrategy | None
    """
    Null without a D-1 forecast.
    """
    perfect_foresight: EmsStrategy


class EmsComparison(BaseModel):
    """
    Shadow comparison of dispatch strategies (ADR 0024).
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    scope: Annotated[str, Field(min_length=1)]
    pv_actual_mwh: Annotated[float, Field(ge=0.0)]
    """
    Available AC PV energy of the day, before curtailment.
    """
    pv_forecast_mwh: Annotated[float | None, Field(ge=0.0)]
    """
    Forecast of the same quantity, or null.
    """
    pv_only_revenue_eur: float
    """
    Counterfactual without battery at the EMS boundary.
    """
    forecast_error_cost_eur: float | None
    """
    Gross revenue of the optimum minus that of the predictive controller.
    """
    forecast_error_net_eur: float | None = None
    """
    The same difference after each one pays its cycling. Absent in files published before 2026-12-22.
    """
    strategies: Strategies


class RunKpis(BaseModel):
    """
    Totals of the day.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    pv_available_mwh: Annotated[float, Field(ge=0.0)]
    """
    DC-limited PV energy available before inverter clipping and curtailment.
    """
    pv_ac_generated_mwh: Annotated[float, Field(ge=0.0)]
    """
    PV energy delivered to the plant network after clipping and curtailment.
    """
    pv_clipped_inverter_mwh: Annotated[float, Field(ge=0.0)]
    """
    Energy lost to the AC limit of the inverters.
    """
    pv_curtailed_market_mwh: Annotated[float, Field(ge=0.0)]
    """
    PV energy curtailed by the dispatch (price or access limit).
    """
    pv_curtailed_ppc_mwh: Annotated[float, Field(ge=0.0)]
    """
    PV energy curtailed by the plant controller at the point of connection.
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
    Discharged energy over the nominal energy. Kept for old readers.
    """
    bess_equivalent_cycles_usable: Annotated[float | None, Field(ge=0.0)] = None
    """
    Discharged energy over the usable energy: the definition of the engine. Absent in files published before 2026-12-22.
    """
    bess_avg_charge_price_eur_per_mwh: float
    """
    Energy-weighted OMIE price while charging.
    """
    bess_avg_discharge_price_eur_per_mwh: float
    """
    Energy-weighted OMIE price while discharging.
    """
    bess_captured_spread_eur_per_mwh: float
    """
    Discharge price minus charge price.
    """
    plant_aux_mwh: Annotated[float, Field(ge=0.0)]
    """
    Auxiliary consumption of the plant.
    """
    grid_losses_mwh: Annotated[float, Field(ge=0.0)]
    """
    Losses of the internal network and transformers.
    """
    poi_net_export_mwh: float
    """
    Net energy at the point of connection, positive to the grid.
    """
    hybrid_revenue_eur: float
    """
    Gross OMIE revenue of the plant with battery at the point of connection.
    """
    bess_cycle_cost_eur: Annotated[float, Field(ge=0.0)]
    """
    Discharged energy times the cycling cost of the registry.
    """
    hybrid_net_after_cycle_cost_eur: float
    """
    hybrid_revenue_eur minus bess_cycle_cost_eur.
    """
    pv_only_revenue_eur: float
    """
    Counterfactual: gross revenue with the battery stopped.
    """
    bess_added_revenue_eur: float
    """
    hybrid_revenue_eur minus pv_only_revenue_eur.
    """
    bess_added_revenue_pct: float
    """
    The same difference relative to the counterfactual.
    """
    pv_only_curtailed_mwh: Annotated[float, Field(ge=0.0)]
    """
    Counterfactual: PV energy curtailed.
    """
    pv_only_poi_net_export_mwh: float
    """
    Counterfactual: net energy at the point of connection.
    """
    curtailment_avoided_by_bess_mwh: float
    """
    pv_only_curtailed_mwh minus pv_curtailed_market_mwh.
    """
    price_min_eur_per_mwh: float
    """
    Lowest OMIE price of the day.
    """
    price_max_eur_per_mwh: float
    """
    Highest OMIE price of the day.
    """


class Sources(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    weather: Source
    market: Source


class RunManifest(BaseModel):
    """
    Metadata, provenance, checks and KPIs of one simulated day (`<name>.manifest.json`, next to its Parquet).
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    run_id: Annotated[str, Field(min_length=1)]
    date: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}$")]
    """
    Local day (Europe/Madrid).
    """
    steps: Annotated[int, Field(ge=1)]
    """
    Rows of the Parquet: 96, or 92 and 100 when the clock changes.
    """
    timestep_min: Annotated[int, Field(ge=1)]
    timezone_storage: Literal["UTC"]
    timezone_display: Annotated[str, Field(min_length=1)]
    real_day_kind: RealDayKind | None = None
    """
    Only in real days (ADR 0014 and 0015).
    """
    observed_until_utc: Annotated[
        str | None, Field(pattern="^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$")
    ] = None
    """
    Only in `today`: end of the observed irradiance (a whole hour, or a quarter since ADR 0047).
    """
    fictional_plant_disclaimer: Annotated[str, Field(min_length=1)]
    engine_version: Annotated[str, Field(min_length=1)]
    registry_hash: Annotated[str, Field(pattern="^[0-9a-f]{64}$")]
    topology_hash: Annotated[str, Field(pattern="^[0-9a-f]{64}$")]
    pv_model_hash: Annotated[str | None, Field(pattern="^[0-9a-f]{64}$")] = None
    """
    Hash of the registry parameters that shape the PV production. Real days only; absent in files published before 2026-12-22.
    """
    illustrative_parameters: list[IllustrativeParameter]
    """
    Registry keys without a source that enter this run.
    """
    sources: Sources
    assumptions: dict[str, str | float]
    """
    Stated limits of the run, in words or as a number.
    """
    counterfactual_pv_only: CounterfactualPvOnly
    pv_forecast: PvForecastProvenance | None = None
    ems: EmsComparison
    layout: dict[str, float]
    """
    Derived counts and ratings of the PV field.
    """
    validation_checks: ValidationChecks
    kpis: RunKpis
    chapters: dict[str, ChaptersAdditionalProperty]
    """
    Local time of each step of the tour.
    """
