/* Generated from forecast-skill.schema.json by json-schema-to-typescript. Do not edit: run pnpm schema:gen. */

/**
 * Mean power of each local hour, 0 to 23 h. Null for the hour that a clock change skips.
 *
 * @minItems 24
 * @maxItems 24
 */
export type HourlyPower = [
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null
];

/**
 * `history/forecast-skill.json`: the day-ahead PV forecast against what the plant could produce (ADR 0043). Available power, before curtailment.
 */
export interface ForecastSkill {
  schema_version: 1;
  updated_utc: string;
  engine_version: string;
  /**
   * Below this many days the summary is a short sample and supports no conclusion (editorial choice, ADR 0043).
   */
  min_days_count: number;
  summary: SkillSummary;
  /**
   * Every closed day of the ledger, oldest first.
   */
  days: ForecastDay[];
}
/**
 * Statistics over the compared days. Null when there is nothing to compute them from.
 */
export interface SkillSummary {
  /**
   * Days with a day-ahead forecast and observed quarters.
   */
  days_count: number;
  /**
   * Closed days left out; each one says why.
   */
  excluded_count: number;
  /**
   * Mean of forecast minus observed energy per day.
   */
  bias_mwh: number | null;
  /**
   * Mean absolute error of the energy of the day.
   */
  mae_mwh: number | null;
  /**
   * Root mean square error of the energy of the day.
   */
  rmse_mwh: number | null;
  /**
   * Sum of absolute errors over the sum of observed energy.
   */
  mae_relative_pct: number | null;
  /**
   * Compared days whose day before is archived too; the next three use only these.
   */
  persistence_days_count: number;
  /**
   * Error of the hourly mean power of the forecast, in hours with sun.
   */
  hourly_rmse_mw: number | null;
  /**
   * Same error when repeating the observed profile of the day before.
   */
  persistence_hourly_rmse_mw: number | null;
  /**
   * 1 minus the ratio of the two: 1 is perfect, 0 no better than repeating the day before, below 0 worse.
   */
  skill_vs_persistence: number | null;
  /**
   * Sum of forecast_error_net_eur of the ledger over the days that have it.
   */
  net_cost_eur: number | null;
  /**
   * Compared days with a net cost.
   */
  net_cost_days_count: number;
}
/**
 * A compared day, or an excluded one with its reason and nulls.
 */
export interface ForecastDay {
  date_local: string;
  /**
   * `pv_model_changed`: the forecast and the day cannot be shown to use the same PV parameters. `no_quarters`: the quarters of the day are not archived.
   */
  excluded_reason: ("no_snapshot" | "pv_model_changed" | "incomplete_snapshot" | "no_quarters") | null;
  /**
   * Null in forecasts archived before 2026-12-22.
   */
  forecast_issued_utc: string | null;
  forecast_mwh: number | null;
  /**
   * Available energy, before curtailment.
   */
  observed_mwh: number | null;
  /**
   * Forecast minus observed.
   */
  error_mwh: number | null;
  /**
   * forecast_error_net_eur of the ledger.
   */
  net_cost_eur: number | null;
  forecast_hourly_mw: HourlyPower | null;
  observed_hourly_mw: HourlyPower | null;
}
