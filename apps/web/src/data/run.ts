/**
 * Published simulation run (Parquet + manifest written by `vega run launch-day`).
 * Every number the UI shows comes from here or from the registry (CLAUDE.md rule 1).
 */
import { decompress as decompressZstd } from "fzstd";
import { parquetReadObjects, type AsyncBuffer, type Compressors } from "hyparquet";
import { fetchArrayBuffer, fetchJson } from "./http";
import { localDate } from "./localDate";
import { parseManifest, RunFormatError, type RunManifest } from "./runManifest";

/** Run published for the launch (docs/DAY_SELECTION.md). */
export const PUBLISHED_RUN_DATE = "2026-05-26";

/** Numeric columns of the run Parquet (units in the name, sign convention of CLAUDE.md rule 4). */
export const NUMERIC_SIGNALS = [
  "ghi_w_per_m2",
  "poa_effective_w_per_m2",
  "solar_elevation_deg",
  "solar_azimuth_deg",
  "tracker_angle_deg",
  "temp_air_c",
  "pv_temp_cell_c",
  "p_pv_available_mw",
  "p_pv_ac_available_mw",
  "p_pv_mw",
  "p_pv_clipped_mw",
  "p_pv_curtailed_market_mw",
  "p_pv_curtailed_ppc_mw",
  "p_bess_mw",
  "soc_pct",
  "bess_energy_mwh",
  "bess_temp_cell_c",
  "p_aux_mw",
  "p_losses_mw",
  "p_poi_mw",
  "q_pv_mvar",
  "q_bess_mvar",
  "q_poi_mvar",
  "v_poi_pu",
  "v_gis_30_pu",
  "max_trafo_loading_pct",
  "max_line_loading_pct",
  "price_es_eur_per_mwh",
  "revenue_step_eur",
  "revenue_cum_eur",
  // Counterfactual PV-only day (manifest `counterfactual_pv_only`): same plant, BESS offline.
  "pv_only_p_pv_mw",
  "pv_only_p_pv_curtailed_mw",
  "pv_only_p_poi_mw",
  "pv_only_revenue_cum_eur",
] as const;

/**
 * Columns that older published runs may lack (real days published before a column existed, and
 * the days of the archive). Missing → `null`.
 * - `ghi_clear_w_per_m2`: clear-sky GHI (Ineichen) for the scene's cloudiness (ADR 0017).
 */
export const OPTIONAL_NUMERIC_SIGNALS = [
  "ghi_clear_w_per_m2",
  "ems_rules_p_bess_mw",
  "ems_rules_soc_pct",
  "ems_rules_p_poi_mw",
  "ems_rules_revenue_cum_eur",
  "ems_mpc_p_bess_mw",
  "ems_mpc_soc_pct",
  "ems_mpc_p_poi_mw",
  "ems_mpc_revenue_cum_eur",
] as const;
export type OptionalNumericSignal = (typeof OPTIONAL_NUMERIC_SIGNALS)[number];

export const FLAG_SIGNALS = ["bess_thermal_alarm", "poi_limit_active"] as const;

export type NumericSignal = (typeof NUMERIC_SIGNALS)[number];
export type FlagSignal = (typeof FLAG_SIGNALS)[number];

export interface RunData {
  readonly manifest: RunManifest;
  readonly steps: number;
  readonly timeUtc: readonly Date[];
  /** Local time "HH:MM" in `manifest.timezone_display`, as written by the engine. */
  readonly localTime: readonly string[];
  readonly numeric: Readonly<Record<NumericSignal, Float64Array>>;
  readonly flags: Readonly<Record<FlagSignal, readonly boolean[]>>;
  readonly optional: Readonly<Record<OptionalNumericSignal, Float64Array | null>>;
}

/** Builds column arrays from Parquet rows and checks them against the manifest. */
export function parseRun(manifestJson: unknown, rows: readonly Record<string, unknown>[]): RunData {
  const manifest = parseManifest(manifestJson);
  if (rows.length !== manifest.steps) {
    throw new RunFormatError(`Parquet has ${String(rows.length)} rows, manifest says ${String(manifest.steps)}`);
  }
  const n = rows.length;
  const numeric = Object.fromEntries(
    NUMERIC_SIGNALS.map((s) => [s, new Float64Array(n)]),
  ) as Record<NumericSignal, Float64Array>;
  const flags = Object.fromEntries(FLAG_SIGNALS.map((s) => [s, new Array<boolean>(n)])) as Record<
    FlagSignal,
    boolean[]
  >;
  const timeUtc = new Array<Date>(n);
  const localTime = new Array<string>(n);
  const optional = Object.fromEntries(
    OPTIONAL_NUMERIC_SIGNALS.map((s) => [
      s,
      rows.every((r) => typeof r[s] === "number" && Number.isFinite(r[s])) ? new Float64Array(n) : null,
    ]),
  ) as Record<OptionalNumericSignal, Float64Array | null>;

  rows.forEach((row, i) => {
    for (const s of NUMERIC_SIGNALS) {
      const v = row[s];
      if (typeof v !== "number" || !Number.isFinite(v)) {
        throw new RunFormatError(`row ${String(i)}: ${s} is not a finite number`);
      }
      numeric[s][i] = v;
    }
    for (const s of OPTIONAL_NUMERIC_SIGNALS) {
      const arr = optional[s];
      if (arr) arr[i] = row[s] as number;
    }
    for (const s of FLAG_SIGNALS) {
      const v = row[s];
      if (typeof v !== "boolean") throw new RunFormatError(`row ${String(i)}: ${s} is not boolean`);
      flags[s][i] = v;
    }
    const t = row.timestamp_utc;
    if (!(t instanceof Date)) throw new RunFormatError(`row ${String(i)}: timestamp_utc is not a timestamp`);
    timeUtc[i] = t;
    const lt = row.local_time;
    if (typeof lt !== "string") throw new RunFormatError(`row ${String(i)}: local_time is not a string`);
    localTime[i] = lt;
  });

  const stepMs = manifest.timestep_min * 60_000;
  for (let i = 1; i < n; i++) {
    const prev = timeUtc[i - 1];
    const cur = timeUtc[i];
    if (prev === undefined || cur === undefined || cur.getTime() - prev.getTime() !== stepMs) {
      throw new RunFormatError(`timestamps are not evenly spaced at step ${String(i)}`);
    }
  }
  return { manifest, steps: n, timeUtc, localTime, numeric, flags, optional };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Index of the step whose local time is `hhmm` ("HH:MM"), or -1. */
export function stepFromLocalTime(run: RunData, hhmm: string): number {
  return run.localTime.indexOf(hhmm);
}

/** The engine writes zstd Parquet (ARCHITECTURE §4.3); only that codec is bundled (ADR 0008). */
const compressors: Compressors = { ZSTD: (input) => decompressZstd(input) };

export async function readRunParquet(file: AsyncBuffer): Promise<Record<string, unknown>[]> {
  return (await parquetReadObjects({ file, compressors })) as Record<string, unknown>[];
}

/** Fetches and parses only `<date>.manifest.json` (skips downloading `.parquet` when only KPIs/metadata are needed). */
export async function loadRunManifest(
  date: string,
  baseUrl = `${import.meta.env.BASE_URL}runs/`,
  signal?: AbortSignal,
): Promise<RunManifest> {
  const manifestJson = await fetchJson(`${baseUrl}${date}.manifest.json`, {
    label: `manifest ${date}`,
    signal,
  });
  return parseManifest(manifestJson);
}

/** A published file and, when the publication says so, the SHA-256 it must have. */
export interface RemoteFile {
  readonly url: string;
  readonly sha256?: string;
}

const SHA256 = /^[0-9a-f]{64}$/;
/** Enough of the digest to tell two publications apart in an address. */
const VERSION_CHARS = 12;

export function isSha256(value: unknown): value is string {
  return typeof value === "string" && SHA256.test(value);
}

/** A file with its version in the address: its digest or, without one, when it was published. */
export function versionedFile(url: string, sha256: string | undefined, publishedUtc: string): RemoteFile {
  const version = encodeURIComponent(sha256?.slice(0, VERSION_CHARS) ?? publishedUtc);
  return { url: `${url}?v=${version}`, ...(sha256 === undefined ? {} : { sha256 }) };
}

/** The two files of a simulated day. */
export interface RunSource {
  /** Place of the day in the web: another version of the same slot replaces the day on screen (C6). */
  readonly slot: string;
  readonly manifest: RemoteFile;
  readonly parquet: RemoteFile;
  /** Air of the day and intraday auctions; days published before 2026-12-24 have none. */
  readonly context?: RemoteFile;
  /** Local day to take out of the files: those of the archive may hold a whole month (ADR 0037 and 0044). */
  readonly localDay?: string;
  /** When the publication was computed. The tour's day has none: it is part of the site. */
  readonly publishedUtc?: string;
}

/** The published day of the tour, part of the site itself. */
export function publishedRunSource(date = PUBLISHED_RUN_DATE): RunSource {
  const base = `${import.meta.env.BASE_URL}runs/${date}`;
  return {
    slot: `published/${date}`,
    manifest: { url: `${base}.manifest.json` },
    parquet: { url: `${base}.parquet` },
  };
}

/** The manifest and the Parquet that arrived are not those of the same publication. */
export class RunIntegrityError extends Error {
  override name = "RunIntegrityError";
}

/** Whether a file is the one that was published, where the browser can tell. */
export async function isIntact(data: ArrayBuffer, expected: string | undefined): Promise<boolean> {
  // The browser only offers `subtle` on https and localhost: elsewhere the file is taken as it came.
  const subtle = crypto.subtle as SubtleCrypto | undefined;
  if (expected === undefined || subtle === undefined) return true;
  const digest = new Uint8Array(await subtle.digest("SHA-256", data));
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("") === expected;
}

/** Both files of the same publication, or `null` when either has other contents. */
async function fetchPair(source: RunSource, cache?: RequestCache): Promise<readonly [ArrayBuffer, ArrayBuffer] | null> {
  const pair = await Promise.all([
    fetchArrayBuffer(source.manifest.url, { cache, label: `manifest ${source.slot}` }),
    fetchArrayBuffer(source.parquet.url, { cache, label: `parquet ${source.slot}` }),
  ]);
  const intact = await Promise.all([
    isIntact(pair[0], source.manifest.sha256),
    isIntact(pair[1], source.parquet.sha256),
  ]);
  return intact.every(Boolean) ? pair : null;
}

function parseJson(data: ArrayBuffer, slot: string): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(data));
  } catch {
    throw new RunFormatError(`manifest ${slot} is not JSON`);
  }
}

/** The manifest and the rows of one local day, in files of that day or of its whole month. */
export function takeDay(date: string, file: unknown, rows: readonly Record<string, unknown>[]) {
  const manifest = isRecord(file) && isRecord(file.days) ? file.days[date] : file;
  if (!isRecord(manifest) || manifest.date !== date || typeof manifest.timezone_display !== "string") {
    throw new RunFormatError(`the archive has no manifest of ${date}`);
  }
  const timeZone = manifest.timezone_display;
  return {
    manifest,
    rows: rows.filter((r) => r.timestamp_utc instanceof Date && localDate(r.timestamp_utc, timeZone) === date),
  };
}

/**
 * Fetches and parses the two files of a day. They are published together but the CDN may serve them
 * from different hours: with digests, a mix is asked for once more without cache and then refused.
 */
export async function loadRun(source: RunSource): Promise<RunData> {
  const pair = (await fetchPair(source)) ?? (await fetchPair(source, "reload"));
  if (pair === null) throw new RunIntegrityError(`${source.slot}: the files are not of the same publication`);
  const manifest = parseJson(pair[0], source.slot);
  const rows = await readRunParquet(pair[1]);
  if (source.localDay === undefined) return parseRun(manifest, rows);
  const day = takeDay(source.localDay, manifest, rows);
  return parseRun(day.manifest, day.rows);
}
