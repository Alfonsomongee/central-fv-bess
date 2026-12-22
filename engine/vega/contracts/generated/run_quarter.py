# Generated from packages/schema/run-quarter.schema.json by datamodel-code-generator.
# Do not edit: run pnpm schema:gen.

from __future__ import annotations

from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field


class RunQuarter(BaseModel):
    """
    One row of the Parquet of a simulated day (`<name>.parquet` and the archive of `history/`): a quarter hour. Columns keep this order.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    timestamp_utc: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$")]
    """
    Start of the quarter hour, UTC. It is the index of the file, stored as a timestamp.
    """
    local_time: Annotated[str, Field(pattern="^\\d{2}:\\d{2}$")]
    """
    The same instant on the clock of Europe/Madrid. It repeats on the day of 25 hours.
    """
    ghi_w_per_m2: Annotated[float, Field(ge=0.0)]
    """
    Global horizontal irradiance.
    """
    ghi_clear_w_per_m2: Annotated[float, Field(ge=0.0)]
    """
    Global horizontal irradiance of a clear sky (Ineichen).
    """
    poa_effective_w_per_m2: Annotated[float, Field(ge=0.0)]
    """
    Irradiance in the plane of the modules after reflection losses, front plus the useful part of the rear.
    """
    solar_elevation_deg: float
    """
    Apparent elevation of the sun at the middle of the quarter. Negative below the horizon.
    """
    solar_azimuth_deg: float
    """
    Azimuth of the sun, clockwise from north.
    """
    tracker_angle_deg: float
    """
    Rotation of the trackers: 0 is horizontal, negative faces east and positive faces west.
    """
    temp_air_c: float
    """
    Air temperature.
    """
    pv_temp_cell_c: float
    """
    Cell temperature of the PV modules.
    """
    p_pv_available_mw: Annotated[float, Field(ge=0.0)]
    """
    PV power before the limit of the inverters and any curtailment.
    """
    p_pv_ac_available_mw: Annotated[float, Field(ge=0.0)]
    """
    PV power after the limit of the inverters and before curtailment.
    """
    p_pv_mw: Annotated[float, Field(ge=0.0)]
    """
    PV power delivered to the plant network, after curtailment.
    """
    p_pv_clipped_mw: Annotated[float, Field(ge=0.0)]
    """
    PV power lost to the limit of the inverters.
    """
    p_pv_curtailed_market_mw: Annotated[float, Field(ge=0.0)]
    """
    PV power curtailed by the dispatch (price or access limit).
    """
    p_pv_curtailed_ppc_mw: Annotated[float, Field(ge=0.0)]
    """
    PV power curtailed by the plant controller to keep the access limit.
    """
    p_bess_mw: float
    """
    Battery power on the AC side: positive discharges, negative charges.
    """
    soc_pct: Annotated[float, Field(ge=0.0, le=100.0)]
    """
    State of charge at the end of the quarter, over the nominal energy.
    """
    bess_energy_mwh: Annotated[float, Field(ge=0.0)]
    """
    Energy stored at the end of the quarter.
    """
    bess_temp_cell_c: float
    """
    Mean cell temperature of the battery at the end of the quarter.
    """
    bess_thermal_alarm: bool
    """
    The battery limits its power because of its temperature.
    """
    p_aux_mw: Annotated[float, Field(ge=0.0)]
    """
    Auxiliary consumption of the plant.
    """
    p_losses_mw: float
    """
    Losses of the internal network and transformers.
    """
    p_poi_mw: float
    """
    Active power at the point of connection: positive to the grid.
    """
    q_pv_mvar: float
    """
    Reactive power of the PV inverters: positive injects.
    """
    q_bess_mvar: float
    """
    Reactive power of the battery inverters: positive injects.
    """
    q_poi_mvar: float
    """
    Reactive power at the point of connection: positive to the grid.
    """
    v_poi_pu: Annotated[float, Field(ge=0.0)]
    """
    Voltage at the point of connection, over its nominal voltage.
    """
    v_gis_30_pu: Annotated[float, Field(ge=0.0)]
    """
    Voltage at the 30 kV busbar A, over its nominal voltage.
    """
    max_trafo_loading_pct: Annotated[float, Field(ge=0.0)]
    """
    Loading of the most loaded transformer.
    """
    max_line_loading_pct: Annotated[float, Field(ge=0.0)]
    """
    Loading of the most loaded line.
    """
    poi_limit_active: bool
    """
    The plant controller is holding the access limit.
    """
    price_es_eur_per_mwh: float
    """
    OMIE day-ahead price of the Spanish zone.
    """
    revenue_step_eur: float
    """
    Gross revenue of the quarter: price times energy at the point of connection.
    """
    revenue_cum_eur: float
    """
    Sum of revenue_step_eur from the start of the day.
    """
    pv_only_p_pv_mw: Annotated[float, Field(ge=0.0)]
    """
    PV power of the same plant without battery.
    """
    pv_only_p_pv_curtailed_mw: Annotated[float, Field(ge=0.0)]
    """
    PV power curtailed in the plant without battery.
    """
    pv_only_p_poi_mw: float
    """
    Active power at the point of connection of the plant without battery.
    """
    pv_only_revenue_cum_eur: float
    """
    Gross revenue of the plant without battery from the start of the day.
    """
    ems_rules_p_bess_mw: float
    """
    Battery power of the fixed rules: positive discharges.
    """
    ems_rules_soc_pct: float
    """
    State of charge of the fixed rules at the end of the quarter.
    """
    ems_rules_p_poi_mw: float
    """
    Active power at the EMS boundary with the fixed rules (without the losses of the network).
    """
    ems_rules_revenue_cum_eur: float
    """
    Gross revenue of the fixed rules from the start of the day, at the EMS boundary.
    """
    ems_mpc_p_bess_mw: float | None = None
    """
    Battery power of the predictive controller: positive discharges. Absent on days without a day-ahead forecast.
    """
    ems_mpc_soc_pct: float | None = None
    """
    State of charge of the predictive controller at the end of the quarter. Absent on days without a day-ahead forecast.
    """
    ems_mpc_p_poi_mw: float | None = None
    """
    Active power at the EMS boundary with the predictive controller (without the losses of the network). Absent on days without a day-ahead forecast.
    """
    ems_mpc_revenue_cum_eur: float | None = None
    """
    Gross revenue of the predictive controller from the start of the day, at the EMS boundary. Absent on days without a day-ahead forecast.
    """
