/* Generated from day-context.schema.json by json-schema-to-typescript. Do not edit: run pnpm schema:gen. */

/**
 * `<kind>.context.json` and `history/context/YYYY-MM-DD.json`: air of the day and intraday auctions. The simulation reads none of it (ADR 0047).
 */
export interface DayContext {
  schema_version: 1;
  date_local: string;
  day_kind: "observed" | "today" | "scheduled";
  timezone_display: string;
  /**
   * What this file is not.
   */
  scope: string;
  weather: WeatherSection;
  air_quality: AirQualitySection;
  intraday: IntradaySection;
}
/**
 * Air of the day from the Open-Meteo Forecast API.
 */
export interface WeatherSection {
  /**
   * If false, only `reason` and `detail` come with it.
   */
  available: boolean;
  /**
   * Only when it is not available.
   */
  reason?: "not_published_yet" | "incomplete" | "failed";
  /**
   * Only when it is not available: the same in words.
   */
  detail?: string;
  source?: ContextSource;
  /**
   * First instant that is still a forecast; null when none is. Before it, the value is what `nature` says.
   */
  forecast_from_utc?: string | null;
  /**
   * On-the-hour instants from one local midnight to the next, both included: 25 values in a day of 24 h.
   *
   * @minItems 1
   */
  timestamps_utc?: [string, ...string[]];
  signals?: {
    cloud_cover_low_pct: AirSignal;
    cloud_cover_mid_pct: AirSignal1;
    cloud_cover_high_pct: AirSignal2;
    wind_speed_m_per_s: AirSignal3;
    wind_direction_deg: AirSignal4;
    wind_gust_m_per_s: AirSignal5;
    relative_humidity_pct: AirSignal6;
    visibility_m: AirSignal7;
    precipitation_mm: AirSignal8;
  };
}
/**
 * Where a section comes from.
 */
export interface ContextSource {
  provider: string;
  license: string;
  /**
   * To show next to the data.
   */
  attribution: string;
  url: string;
  retrieved_utc: string;
}
/**
 * Low clouds, up to 3 km.
 */
export interface AirSignal {
  unit: string;
  /**
   * `model`: output of a weather model for an hour that is over. Nothing in this file is an observation today.
   */
  nature: "observation" | "model" | "forecast";
  valid_time: "instant" | "preceding_hour_max" | "preceding_hour_sum";
  /**
   * One value per instant of `timestamps_utc`.
   *
   * @minItems 1
   */
  values: [number, ...number[]];
}
/**
 * Clouds from 3 to 8 km.
 */
export interface AirSignal1 {
  unit: string;
  /**
   * `model`: output of a weather model for an hour that is over. Nothing in this file is an observation today.
   */
  nature: "observation" | "model" | "forecast";
  valid_time: "instant" | "preceding_hour_max" | "preceding_hour_sum";
  /**
   * One value per instant of `timestamps_utc`.
   *
   * @minItems 1
   */
  values: [number, ...number[]];
}
/**
 * Clouds above 8 km.
 */
export interface AirSignal2 {
  unit: string;
  /**
   * `model`: output of a weather model for an hour that is over. Nothing in this file is an observation today.
   */
  nature: "observation" | "model" | "forecast";
  valid_time: "instant" | "preceding_hour_max" | "preceding_hour_sum";
  /**
   * One value per instant of `timestamps_utc`.
   *
   * @minItems 1
   */
  values: [number, ...number[]];
}
/**
 * Wind at 10 m.
 */
export interface AirSignal3 {
  unit: string;
  /**
   * `model`: output of a weather model for an hour that is over. Nothing in this file is an observation today.
   */
  nature: "observation" | "model" | "forecast";
  valid_time: "instant" | "preceding_hour_max" | "preceding_hour_sum";
  /**
   * One value per instant of `timestamps_utc`.
   *
   * @minItems 1
   */
  values: [number, ...number[]];
}
/**
 * Direction the wind at 10 m comes from, clockwise from north. Interpolate it as an angle.
 */
export interface AirSignal4 {
  unit: string;
  /**
   * `model`: output of a weather model for an hour that is over. Nothing in this file is an observation today.
   */
  nature: "observation" | "model" | "forecast";
  valid_time: "instant" | "preceding_hour_max" | "preceding_hour_sum";
  /**
   * One value per instant of `timestamps_utc`.
   *
   * @minItems 1
   */
  values: [number, ...number[]];
}
/**
 * Highest gust at 10 m of the hour that ends there.
 */
export interface AirSignal5 {
  unit: string;
  /**
   * `model`: output of a weather model for an hour that is over. Nothing in this file is an observation today.
   */
  nature: "observation" | "model" | "forecast";
  valid_time: "instant" | "preceding_hour_max" | "preceding_hour_sum";
  /**
   * One value per instant of `timestamps_utc`.
   *
   * @minItems 1
   */
  values: [number, ...number[]];
}
/**
 * At 2 m.
 */
export interface AirSignal6 {
  unit: string;
  /**
   * `model`: output of a weather model for an hour that is over. Nothing in this file is an observation today.
   */
  nature: "observation" | "model" | "forecast";
  valid_time: "instant" | "preceding_hour_max" | "preceding_hour_sum";
  /**
   * One value per instant of `timestamps_utc`.
   *
   * @minItems 1
   */
  values: [number, ...number[]];
}
/**
 * Horizontal visibility.
 */
export interface AirSignal7 {
  unit: string;
  /**
   * `model`: output of a weather model for an hour that is over. Nothing in this file is an observation today.
   */
  nature: "observation" | "model" | "forecast";
  valid_time: "instant" | "preceding_hour_max" | "preceding_hour_sum";
  /**
   * One value per instant of `timestamps_utc`.
   *
   * @minItems 1
   */
  values: [number, ...number[]];
}
/**
 * Precipitation of the hour that ends there.
 */
export interface AirSignal8 {
  unit: string;
  /**
   * `model`: output of a weather model for an hour that is over. Nothing in this file is an observation today.
   */
  nature: "observation" | "model" | "forecast";
  valid_time: "instant" | "preceding_hour_max" | "preceding_hour_sum";
  /**
   * One value per instant of `timestamps_utc`.
   *
   * @minItems 1
   */
  values: [number, ...number[]];
}
/**
 * Dust and aerosol of the CAMS forecasts of Copernicus, by the Open-Meteo Air Quality API.
 */
export interface AirQualitySection {
  /**
   * If false, only `reason` and `detail` come with it.
   */
  available: boolean;
  /**
   * Only when it is not available.
   */
  reason?: "not_published_yet" | "incomplete" | "failed";
  /**
   * Only when it is not available: the same in words.
   */
  detail?: string;
  source?: ContextSource;
  /**
   * First instant that is still a forecast; null when none is. Before it, the value is what `nature` says.
   */
  forecast_from_utc?: string | null;
  /**
   * On-the-hour instants from one local midnight to the next, both included: 25 values in a day of 24 h.
   *
   * @minItems 1
   */
  timestamps_utc?: [string, ...string[]];
  signals?: {
    dust_ug_per_m3: AirSignal9;
    aerosol_optical_depth_ratio: AirSignal10;
  };
}
/**
 * Saharan dust near the ground.
 */
export interface AirSignal9 {
  unit: string;
  /**
   * `model`: output of a weather model for an hour that is over. Nothing in this file is an observation today.
   */
  nature: "observation" | "model" | "forecast";
  valid_time: "instant" | "preceding_hour_max" | "preceding_hour_sum";
  /**
   * One value per instant of `timestamps_utc`.
   *
   * @minItems 1
   */
  values: [number, ...number[]];
}
/**
 * Aerosol optical depth at 550 nm of the whole column.
 */
export interface AirSignal10 {
  unit: string;
  /**
   * `model`: output of a weather model for an hour that is over. Nothing in this file is an observation today.
   */
  nature: "observation" | "model" | "forecast";
  valid_time: "instant" | "preceding_hour_max" | "preceding_hour_sum";
  /**
   * One value per instant of `timestamps_utc`.
   *
   * @minItems 1
   */
  values: [number, ...number[]];
}
/**
 * Intraday auctions of OMIE, zone of Spain. Only in days that are over.
 */
export interface IntradaySection {
  /**
   * If false, only `reason` and `detail` come with it.
   */
  available: boolean;
  /**
   * Only when it is not available.
   */
  reason?: "not_published_yet" | "incomplete" | "failed";
  /**
   * Only when it is not available: the same in words.
   */
  detail?: string;
  source?: ContextSource;
  /**
   * What the prices are not.
   */
  note?: string;
  /**
   * Start of each quarter of the local day (92, 96 or 100).
   *
   * @minItems 1
   */
  timestamps_utc?: [string, ...string[]];
  /**
   * @minItems 3
   * @maxItems 3
   */
  auctions?: [IntradayAuction, IntradayAuction, IntradayAuction];
}
/**
 * One auction.
 */
export interface IntradayAuction {
  auction: 1 | 2 | 3;
  /**
   * File of OMIE.
   */
  url: string;
  /**
   * If false, only `reason` and `detail` come with it.
   */
  available: boolean;
  /**
   * Only when it is not available.
   */
  reason?: "not_published_yet" | "incomplete" | "failed";
  /**
   * Only when it is not available: the same in words.
   */
  detail?: string;
  /**
   * Price of the auction, unaltered. Null in the quarters it does not cover: the third one starts at 12:00 local time.
   *
   * @minItems 1
   */
  price_es_eur_per_mwh?: [number | null, ...(number | null)[]];
  /**
   * Calculation of this project: price of the auction less the day-ahead price.
   *
   * @minItems 1
   */
  minus_day_ahead_eur_per_mwh?: [number | null, ...(number | null)[]];
}
