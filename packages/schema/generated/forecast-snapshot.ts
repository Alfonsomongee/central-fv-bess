/* Generated from forecast-snapshot.schema.json by json-schema-to-typescript. Do not edit: run pnpm schema:gen. */

/**
 * `history/forecasts/<date>.json`: day-ahead PV forecast of one day. The top level is the last issue.
 */
export interface ForecastSnapshot {
  date_local: string;
  /**
   * Start of each quarter hour.
   *
   * @minItems 1
   */
  timestamps_utc: [string, ...string[]];
  /**
   * When the forecast was computed. Absent in files published before 2026-12-22.
   */
  issued_utc?: string | null;
  registry_hash: string;
  /**
   * Hash of the parameters that shape the PV forecast.
   */
  pv_model_hash?: string;
  /**
   * Available AC power of the PV plant (MW) at each timestamp.
   *
   * @minItems 1
   */
  p_pv_ac_available_mw: [number, ...number[]];
  first_issue?: ForecastIssue;
}
/**
 * The first issue archived for that day. Absent in files published before 2026-12-22.
 */
export interface ForecastIssue {
  /**
   * When the forecast was computed. Absent in files published before 2026-12-22.
   */
  issued_utc: string | null;
  registry_hash: string;
  /**
   * Hash of the parameters that shape the PV forecast.
   */
  pv_model_hash?: string;
  /**
   * Available AC power of the PV plant (MW) at each timestamp.
   *
   * @minItems 1
   */
  p_pv_ac_available_mw: [number, ...number[]];
}
