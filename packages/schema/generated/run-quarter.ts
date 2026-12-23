/* Generated from run-quarter.schema.json by json-schema-to-typescript. Do not edit: run pnpm schema:gen. */

/**
 * One row of the Parquet of a simulated day (`<name>.parquet` and the archive of `history/`): a quarter hour. Columns keep this order.
 */
export interface RunQuarter {
  /**
   * Start of the quarter hour, UTC. It is the index of the file, stored as a timestamp.
   */
  timestamp_utc: string;
  /**
   * The same instant on the clock of Europe/Madrid. It repeats on the day of 25 hours.
   */
  local_time: string;
  /**
   * Global horizontal irradiance.
   */
  ghi_w_per_m2: number;
  /**
   * Global horizontal irradiance of a clear sky (Ineichen).
   */
  ghi_clear_w_per_m2: number;
  /**
   * Irradiance in the plane of the modules after reflection losses, front plus the useful part of the rear.
   */
  poa_effective_w_per_m2: number;
  /**
   * Apparent elevation of the sun at the middle of the quarter. Negative below the horizon.
   */
  solar_elevation_deg: number;
  /**
   * Azimuth of the sun, clockwise from north.
   */
  solar_azimuth_deg: number;
  /**
   * Rotation of the trackers: 0 is horizontal, negative faces east and positive faces west.
   */
  tracker_angle_deg: number;
  /**
   * Air temperature.
   */
  temp_air_c: number;
  /**
   * Cell temperature of the PV modules.
   */
  pv_temp_cell_c: number;
  /**
   * PV power before the limit of the inverters and any curtailment.
   */
  p_pv_available_mw: number;
  /**
   * PV power after the limit of the inverters and before curtailment.
   */
  p_pv_ac_available_mw: number;
  /**
   * PV power delivered to the plant network, after curtailment.
   */
  p_pv_mw: number;
  /**
   * PV power lost to the limit of the inverters.
   */
  p_pv_clipped_mw: number;
  /**
   * PV power curtailed by the dispatch (price or access limit).
   */
  p_pv_curtailed_market_mw: number;
  /**
   * PV power curtailed by the plant controller to keep the access limit.
   */
  p_pv_curtailed_ppc_mw: number;
  /**
   * Battery power on the AC side: positive discharges, negative charges.
   */
  p_bess_mw: number;
  /**
   * State of charge at the end of the quarter, over the nominal energy.
   */
  soc_pct: number;
  /**
   * Energy stored at the end of the quarter.
   */
  bess_energy_mwh: number;
  /**
   * Mean cell temperature of the battery at the end of the quarter.
   */
  bess_temp_cell_c: number;
  /**
   * The battery limits its power because of its temperature.
   */
  bess_thermal_alarm: boolean;
  /**
   * Auxiliary consumption of the plant.
   */
  p_aux_mw: number;
  /**
   * Losses of the internal network and transformers.
   */
  p_losses_mw: number;
  /**
   * Active power at the point of connection: positive to the grid.
   */
  p_poi_mw: number;
  /**
   * Reactive power of the PV inverters: positive injects.
   */
  q_pv_mvar: number;
  /**
   * Reactive power of the battery inverters: positive injects.
   */
  q_bess_mvar: number;
  /**
   * Reactive power at the point of connection: positive to the grid.
   */
  q_poi_mvar: number;
  /**
   * Voltage at the point of connection, over its nominal voltage.
   */
  v_poi_pu: number;
  /**
   * Voltage at the 30 kV busbar A, over its nominal voltage.
   */
  v_gis_30_pu: number;
  /**
   * Loading of the most loaded transformer.
   */
  max_trafo_loading_pct: number;
  /**
   * Loading of the most loaded line.
   */
  max_line_loading_pct: number;
  /**
   * The plant controller is holding the access limit.
   */
  poi_limit_active: boolean;
  /**
   * OMIE day-ahead price of the Spanish zone.
   */
  price_es_eur_per_mwh: number;
  /**
   * Gross revenue of the quarter: price times energy at the point of connection.
   */
  revenue_step_eur: number;
  /**
   * Sum of revenue_step_eur from the start of the day.
   */
  revenue_cum_eur: number;
  /**
   * PV power of the same plant without battery.
   */
  pv_only_p_pv_mw: number;
  /**
   * PV power curtailed in the plant without battery.
   */
  pv_only_p_pv_curtailed_mw: number;
  /**
   * Active power at the point of connection of the plant without battery.
   */
  pv_only_p_poi_mw: number;
  /**
   * Gross revenue of the plant without battery from the start of the day.
   */
  pv_only_revenue_cum_eur: number;
  /**
   * Battery power of the fixed rules: positive discharges.
   */
  ems_rules_p_bess_mw: number;
  /**
   * State of charge of the fixed rules at the end of the quarter.
   */
  ems_rules_soc_pct: number;
  /**
   * Active power at the EMS boundary with the fixed rules (without the losses of the network).
   */
  ems_rules_p_poi_mw: number;
  /**
   * Gross revenue of the fixed rules from the start of the day, at the EMS boundary.
   */
  ems_rules_revenue_cum_eur: number;
  /**
   * Battery power of the predictive controller: positive discharges. Absent on days without a day-ahead forecast.
   */
  ems_mpc_p_bess_mw?: number;
  /**
   * State of charge of the predictive controller at the end of the quarter. Absent on days without a day-ahead forecast.
   */
  ems_mpc_soc_pct?: number;
  /**
   * Active power at the EMS boundary with the predictive controller (without the losses of the network). Absent on days without a day-ahead forecast.
   */
  ems_mpc_p_poi_mw?: number;
  /**
   * Gross revenue of the predictive controller from the start of the day, at the EMS boundary. Absent on days without a day-ahead forecast.
   */
  ems_mpc_revenue_cum_eur?: number;
}
