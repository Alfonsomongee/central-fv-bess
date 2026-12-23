/* Generated from daily-ledger.schema.json by json-schema-to-typescript. Do not edit: run pnpm schema:gen. */

/**
 * `history/daily-ledger.json`: one row per real day (ADR 0025). The CSV next to it has the same columns in the same order.
 */
export interface DailyLedger {
  schema_version: 1;
  updated_utc: string;
  /**
   * Columns of the CSV, in order.
   */
  columns: string[];
  /**
   * Ordered by date_local.
   */
  rows: LedgerRow[];
}
/**
 * One local day.
 */
export interface LedgerRow {
  /**
   * Local day (Europe/Madrid). One row per day.
   */
  date_local: string;
  /**
   * `observed`: closed day with observed weather. `today`: still partly forecast.
   */
  day_kind: "observed" | "today";
  /**
   * Available PV energy forecast for the day. Compare it with pv_available_mwh.
   */
  pv_forecast_mwh: number | null;
  /**
   * PV energy delivered after curtailment.
   */
  pv_observed_mwh: number;
  /**
   * Net energy at the point of connection, positive to the grid.
   */
  poi_export_mwh: number;
  /**
   * AC energy into the battery.
   */
  bess_charged_mwh: number;
  /**
   * AC energy out of the battery.
   */
  bess_discharged_mwh: number;
  /**
   * Discharged energy over the energy named by cycle_basis (nominal when it is null).
   */
  bess_equivalent_cycles: number;
  /**
   * Auxiliary consumption of the plant, under its first name. Same value as plant_aux_mwh.
   */
  bess_aux_mwh: number;
  /**
   * Highest mean cell temperature of the day.
   */
  bess_temp_cell_max_c: number;
  /**
   * Lowest OMIE day-ahead price.
   */
  price_min_eur_per_mwh: number;
  /**
   * Mean OMIE day-ahead price.
   */
  price_mean_eur_per_mwh: number;
  /**
   * Highest OMIE day-ahead price.
   */
  price_max_eur_per_mwh: number;
  /**
   * Gross revenue without battery, at the EMS boundary.
   */
  pv_only_revenue_eur: number;
  /**
   * Gross revenue of the fixed rules.
   */
  revenue_rules_eur: number;
  /**
   * Gross revenue of the predictive controller; null without a D-1 forecast.
   */
  revenue_mpc_eur: number | null;
  /**
   * Gross revenue of the optimum that knows the day.
   */
  revenue_perfect_eur: number;
  /**
   * Cycling cost of the optimum.
   */
  cycle_cost_eur: number;
  /**
   * Optimum minus predictive controller, both of the run in forecast_run_kind. If day_kind is observed and that run is today, neither this nor revenue_mpc_eur can be compared with the other revenues of the row.
   */
  forecast_error_eur: number | null;
  /**
   * Registry the row was computed with.
   */
  registry_hash: string;
  /**
   * Engine the row was computed with.
   */
  engine_version: string;
  /**
   * Provider of the weather data.
   */
  weather_source: string;
  /**
   * When the row was last written.
   */
  updated_utc: string;
  /**
   * `usable`: cycles over the usable energy (SoC window). Absent in files published before 2026-12-22.
   */
  cycle_basis?: "usable" | null;
  /**
   * Available PV energy before curtailment. Absent in files published before 2026-12-22.
   */
  pv_available_mwh?: number | null;
  /**
   * Auxiliary consumption of the plant. Absent in files published before 2026-12-22.
   */
  plant_aux_mwh?: number | null;
  /**
   * forecast_error_eur after each strategy pays its cycling. Absent in files published before 2026-12-22.
   */
  forecast_error_net_eur?: number | null;
  /**
   * Whether the forecast was issued the day before or on the day itself. Absent in files published before 2026-12-22.
   */
  forecast_origin?: "d_minus_1" | "same_day" | null;
  /**
   * Issue the predictive controller planned with. Absent in files published before 2026-12-22.
   */
  forecast_issued_utc?: string | null;
  /**
   * First issue archived for that day. Absent in files published before 2026-12-22.
   */
  forecast_first_issued_utc?: string | null;
  /**
   * Kind of run that measured the forecast error. Absent in files published before 2026-12-22.
   */
  forecast_run_kind?: "observed" | "today" | null;
  /**
   * When that run was computed. Absent in files published before 2026-12-22.
   */
  forecast_run_utc?: string | null;
}
