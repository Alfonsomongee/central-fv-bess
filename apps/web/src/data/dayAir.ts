/**
 * The air of a real day and its intraday auctions (ADR 0047): `<kind>.context.json` and
 * `history/context/<date>.json` of the `live-runs` branch. They come with the run and take no part in it, so a
 * day without them, or with a file that cannot be read, is still a whole day.
 */
import { fetchArrayBuffer } from "./http";
import { isIntact, type RemoteFile } from "./run";

export const AIR_SIGNALS = [
  "cloud_cover_low_pct",
  "cloud_cover_mid_pct",
  "cloud_cover_high_pct",
  "wind_speed_m_per_s",
  "wind_direction_deg",
  "visibility_m",
] as const;
export type AirSignal = (typeof AIR_SIGNALS)[number];

export interface HourlySection<K extends string> {
  /** Milliseconds since 1970, one per value. */
  readonly times: readonly number[];
  readonly values: Readonly<Record<K, readonly number[]>>;
  /** First instant that is still a forecast; before it the values come from the model too, for hours gone by. */
  readonly forecastFrom: number | null;
  readonly attribution: string;
  readonly url: string;
}

export interface IntradayAuction {
  readonly auction: number;
  /** One value per quarter of the day; null where the auction does not trade. */
  readonly price: readonly (number | null)[];
  readonly minusDayAhead: readonly (number | null)[];
}

export const AIR_BLOCKS = ["weather", "aerosol", "intraday"] as const;
export type AirBlock = (typeof AIR_BLOCKS)[number];

export interface PublishedAir {
  readonly date: string;
  /** Prices of the auctions that OMIE has still to publish: they lack, and nothing has failed. */
  readonly auctionsToCome: boolean;
  readonly weather: HourlySection<AirSignal> | null;
  /** Aerosol optical depth at 550 nm and dust at the ground. */
  readonly aerosol: HourlySection<"aerosol_optical_depth_ratio" | "dust_ug_per_m3"> | null;
  readonly intraday: { readonly auctions: readonly IntradayAuction[]; readonly attribution: string; readonly url: string } | null;
}

type Json = Record<string, unknown>;

function record(v: unknown, where: string): Json {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new Error(`day context: ${where} must be an object`);
  return v as Json;
}

function text(v: unknown, where: string): string {
  if (typeof v !== "string" || v === "") throw new Error(`day context: ${where} must be a text`);
  return v;
}

function numbers(v: unknown, length: number | null, where: string): number[] {
  if (!Array.isArray(v) || (length !== null && v.length !== length) || !v.every((x) => Number.isFinite(x))) {
    throw new Error(`day context: ${where} must be ${length === null ? "" : `${String(length)} `}numbers`);
  }
  return v as number[];
}

function instant(v: unknown, where: string): number {
  const ms = Date.parse(text(v, where));
  if (Number.isNaN(ms)) throw new Error(`day context: ${where} must be an instant`);
  return ms;
}

function hourly<K extends string>(json: unknown, keys: readonly K[], where: string): HourlySection<K> | null {
  const section = record(json, where);
  if (section.available !== true) return null;
  if (!Array.isArray(section.timestamps_utc) || section.timestamps_utc.length < 2) throw new Error(`day context: ${where} has no hours`);
  const times = section.timestamps_utc.map((x) => instant(x, `${where}.timestamps_utc`));
  const signals = record(section.signals, `${where}.signals`);
  const source = record(section.source, `${where}.source`);
  const values = Object.fromEntries(
    keys.map((key) => [key, numbers(record(signals[key], `${where}.${key}`).values, times.length, `${where}.${key}`)]),
  ) as Record<K, number[]>;
  return {
    times,
    values,
    forecastFrom: section.forecast_from_utc === null || section.forecast_from_utc === undefined ? null : instant(section.forecast_from_utc, `${where}.forecast_from_utc`),
    attribution: text(source.attribution, `${where}.attribution`),
    url: text(source.url, `${where}.url`),
  };
}

function prices(v: unknown, where: string): (number | null)[] {
  if (!Array.isArray(v) || !v.every((x) => x === null || Number.isFinite(x))) throw new Error(`day context: ${where} must be prices`);
  return v as (number | null)[];
}

function auctions(json: unknown): PublishedAir["intraday"] {
  const section = record(json, "intraday");
  if (section.available !== true) return null;
  const source = record(section.source, "intraday.source");
  if (!Array.isArray(section.auctions)) throw new Error("day context: intraday has no auctions");
  return {
    auctions: section.auctions.flatMap((item, i) => {
      const a = record(item, "intraday.auction");
      if (a.available !== true) return [];
      return {
        auction: typeof a.auction === "number" ? a.auction : i + 1,
        price: prices(a.price_es_eur_per_mwh, "intraday.price"),
        minusDayAhead: prices(a.minus_day_ahead_eur_per_mwh, "intraday.difference"),
      };
    }),
    attribution: text(source.attribution, "intraday.attribution"),
    url: text(source.url, "intraday.url"),
  };
}

/** Parses a day context (schema_version 1). Throws on anything it does not understand. */
export function parseDayAir(json: unknown): PublishedAir {
  const root = record(json, "file");
  if (root.schema_version !== 1) throw new Error("day context: unsupported schema");
  return {
    date: text(root.date_local, "date_local"),
    auctionsToCome: record(root.intraday, "intraday").reason === "not_published_yet" && root.day_kind !== "observed",
    weather: hourly(root.weather, AIR_SIGNALS, "weather"),
    aerosol: hourly(root.air_quality, ["aerosol_optical_depth_ratio", "dust_ug_per_m3"], "air_quality"),
    intraday: auctions(root.intraday),
  };
}

export async function loadDayAir(file: RemoteFile): Promise<PublishedAir> {
  const data = await fetchArrayBuffer(file.url, { timeoutMs: 6_000, retries: 1, label: "day context" });
  if (!(await isIntact(data, file.sha256))) throw new Error("day context: other contents than published");
  return parseDayAir(JSON.parse(new TextDecoder().decode(data)));
}

/** Value at an instant, straight between the hours; the ends hold beyond them. */
export function atTime(times: readonly number[], values: readonly number[], ms: number): number {
  const first = values[0] ?? 0;
  const start = times[0];
  if (start === undefined || ms <= start) return first;
  for (let i = 1; i < times.length; i++) {
    const t1 = times[i] ?? Infinity;
    if (ms > t1) continue;
    const t0 = times[i - 1] ?? t1;
    const v0 = values[i - 1] ?? first;
    return v0 + ((values[i] ?? v0) - v0) * (t1 > t0 ? (ms - t0) / (t1 - t0) : 0);
  }
  return values[values.length - 1] ?? first;
}
