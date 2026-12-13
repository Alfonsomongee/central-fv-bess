/**
 * Published simulation run (Parquet + manifest written by `vega run launch-day`).
 * Every number the UI shows comes from here or from the registry (CLAUDE.md rule 1).
 */
import { decompress as decompressZstd } from "fzstd";
import { parquetReadObjects, type AsyncBuffer, type Compressors } from "hyparquet";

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
 * Columns that older published runs may lack (the hourly real days are rebuilt from `main`, so a
 * run written before a column existed can still be live for up to an hour). Missing → `null`.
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

export interface RunSourceInfo {
  readonly file: string;
  readonly provider: string;
  readonly license: string;
}

export interface RunCounterfactualInfo {
  readonly label: string;
  readonly definition: string;
  readonly kpi_keys: readonly string[];
}

export interface RunValidationChecks {
  readonly all_power_flows_converged: boolean;
  readonly final_soc_pct: number;
  readonly max_p_poi_mw: number;
  readonly max_power_balance_error_pu: number;
  readonly max_soc_pct: number;
  readonly min_soc_pct: number;
}

export interface EmsStrategyMetrics {
  readonly revenue_eur: number;
  readonly cycle_cost_eur: number;
  readonly net_after_cycle_cost_eur: number;
  readonly bess_charged_mwh: number;
  readonly bess_discharged_mwh: number;
  readonly bess_equivalent_cycles: number;
  readonly pv_curtailed_mwh: number;
}

export interface RunEmsSummary {
  readonly scope: string;
  readonly pv_actual_mwh: number;
  readonly pv_forecast_mwh: number | null;
  readonly pv_only_revenue_eur: number;
  readonly forecast_error_cost_eur: number | null;
  readonly strategies: {
    readonly fixed_rules: EmsStrategyMetrics;
    readonly predictive_mpc: EmsStrategyMetrics | null;
    readonly perfect_foresight: EmsStrategyMetrics;
  };
}

/** Fields of `<date>.manifest.json` that the web reads. */
export interface RunManifest {
  readonly run_id: string;
  readonly date: string;
  readonly steps: number;
  readonly timestep_min: number;
  readonly timezone_display: string;
  readonly engine_version: string;
  readonly registry_hash: string;
  readonly topology_hash: string;
  readonly fictional_plant_disclaimer: string;
  readonly illustrative_parameters: readonly string[];
  /** Chapter key → local time "HH:MM" (PRODUCT §6). */
  readonly chapters: Readonly<Record<string, string>>;
  readonly kpis: Readonly<Record<string, number>>;
  readonly sources?: Readonly<Record<string, RunSourceInfo>>;
  readonly assumptions?: Readonly<Record<string, string | number>>;
  readonly counterfactual_pv_only?: RunCounterfactualInfo;
  readonly validation_checks?: RunValidationChecks;
  readonly layout?: Readonly<Record<string, number>>;
  readonly real_day_kind?: string;
  readonly observed_until_utc?: string;
  readonly ems?: RunEmsSummary;
}
  readonly counterfactual_pv_only?: RunCounterfactualInfo;
  readonly validation_checks?: RunValidationChecks;
  readonly layout?: Readonly<Record<string, number>>;
  /** Real-day runs only (ADR 0014, ADR 0015): `observed`, `today` or `scheduled`. */
  readonly real_day_kind?: string;
  /** "Today" runs only (ADR 0015): end of the satellite-observed hours, ISO 8601 UTC. */
  readonly observed_until_utc?: string;
}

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

export class RunFormatError extends Error {
  override name = "RunFormatError";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireString(obj: Record<string, unknown>, key: string): string {
  const v = obj[key];
  if (typeof v !== "string") throw new RunFormatError(`manifest.${key} must be a string`);
  return v;
}

function requireNumber(obj: Record<string, unknown>, key: string): number {
  const v = obj[key];
  if (typeof v !== "number" || !Number.isFinite(v)) {
    throw new RunFormatError(`manifest.${key} must be a finite number`);
  }
  return v;
}

function requireRecordOf<T>(
  obj: Record<string, unknown>,
  key: string,
  guard: (v: unknown) => v is T,
): Record<string, T> {
  const v = obj[key];
  if (!isRecord(v)) throw new RunFormatError(`manifest.${key} must be an object`);
  for (const [k, item] of Object.entries(v)) {
    if (!guard(item)) throw new RunFormatError(`manifest.${key}.${k} has the wrong type`);
  }
  return v as Record<string, T>;
}

const isString = (v: unknown): v is string => typeof v === "string";
const isFiniteNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function parseOptionalSources(raw: unknown): Record<string, RunSourceInfo> | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Record<string, RunSourceInfo> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (isRecord(v) && isString(v.file) && isString(v.provider) && isString(v.license)) {
      out[k] = { file: v.file, provider: v.provider, license: v.license };
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function parseOptionalAssumptions(raw: unknown): Record<string, string | number> | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (isString(v) || isFiniteNumber(v)) out[k] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function parseOptionalCounterfactual(raw: unknown): RunCounterfactualInfo | undefined {
  if (!isRecord(raw)) return undefined;
  if (!isString(raw.label) || !isString(raw.definition) || !Array.isArray(raw.kpi_keys) || !raw.kpi_keys.every(isString)) {
    return undefined;
  }
  return { label: raw.label, definition: raw.definition, kpi_keys: raw.kpi_keys };
}

function parseOptionalValidationChecks(raw: unknown): RunValidationChecks | undefined {
  if (!isRecord(raw)) return undefined;
  if (
    typeof raw.all_power_flows_converged !== "boolean" ||
    !isFiniteNumber(raw.final_soc_pct) ||
    !isFiniteNumber(raw.max_p_poi_mw) ||
    !isFiniteNumber(raw.max_power_balance_error_pu) ||
    !isFiniteNumber(raw.max_soc_pct) ||
    !isFiniteNumber(raw.min_soc_pct)
  ) {
    return undefined;
  }
  return {
    all_power_flows_converged: raw.all_power_flows_converged,
    final_soc_pct: raw.final_soc_pct,
    max_p_poi_mw: raw.max_p_poi_mw,
    max_power_balance_error_pu: raw.max_power_balance_error_pu,
    max_soc_pct: raw.max_soc_pct,
    min_soc_pct: raw.min_soc_pct,
  };
}

function parseOptionalNumericMap(raw: unknown): Record<string, number> | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (isFiniteNumber(v)) out[k] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function parseOptionalEmsStrategy(raw: unknown): EmsStrategyMetrics | null {
  if (!isRecord(raw)) return null;
  if (
    !isFiniteNumber(raw.revenue_eur) ||
    !isFiniteNumber(raw.cycle_cost_eur) ||
    !isFiniteNumber(raw.net_after_cycle_cost_eur) ||
    !isFiniteNumber(raw.bess_charged_mwh) ||
    !isFiniteNumber(raw.bess_discharged_mwh) ||
    !isFiniteNumber(raw.bess_equivalent_cycles) ||
    !isFiniteNumber(raw.pv_curtailed_mwh)
  ) {
    return null;
  }
  return {
    revenue_eur: raw.revenue_eur,
    cycle_cost_eur: raw.cycle_cost_eur,
    net_after_cycle_cost_eur: raw.net_after_cycle_cost_eur,
    bess_charged_mwh: raw.bess_charged_mwh,
    bess_discharged_mwh: raw.bess_discharged_mwh,
    bess_equivalent_cycles: raw.bess_equivalent_cycles,
    pv_curtailed_mwh: raw.pv_curtailed_mwh,
  };
}

function parseOptionalEms(raw: unknown): RunEmsSummary | undefined {
  if (!isRecord(raw) || !isRecord(raw.strategies)) return undefined;
  const fixedRules = parseOptionalEmsStrategy(raw.strategies.fixed_rules);
  const perfectForesight = parseOptionalEmsStrategy(raw.strategies.perfect_foresight);
  if (
    !fixedRules ||
    !perfectForesight ||
    !isString(raw.scope) ||
    !isFiniteNumber(raw.pv_actual_mwh) ||
    !isFiniteNumber(raw.pv_only_revenue_eur)
  ) {
    return undefined;
  }
  const predictiveMpc = parseOptionalEmsStrategy(raw.strategies.predictive_mpc);
  return {
    scope: raw.scope,
    pv_actual_mwh: raw.pv_actual_mwh,
    pv_forecast_mwh: isFiniteNumber(raw.pv_forecast_mwh) ? raw.pv_forecast_mwh : null,
    pv_only_revenue_eur: raw.pv_only_revenue_eur,
    forecast_error_cost_eur: isFiniteNumber(raw.forecast_error_cost_eur) ? raw.forecast_error_cost_eur : null,
    strategies: {
      fixed_rules: fixedRules,
      predictive_mpc: predictiveMpc,
      perfect_foresight: perfectForesight,
    },
  };
}

export function parseManifest(json: unknown): RunManifest {
  if (!isRecord(json)) throw new RunFormatError("manifest must be a JSON object");
  const illustrative = json.illustrative_parameters;
  if (!Array.isArray(illustrative) || !illustrative.every(isString)) {
    throw new RunFormatError("manifest.illustrative_parameters must be a list of strings");
  }
  const sources = parseOptionalSources(json.sources);
  const assumptions = parseOptionalAssumptions(json.assumptions);
  const counterfactual = parseOptionalCounterfactual(json.counterfactual_pv_only);
  const validationChecks = parseOptionalValidationChecks(json.validation_checks);
  const layout = parseOptionalNumericMap(json.layout);
  const ems = parseOptionalEms(json.ems);
  const realDayKind = json.real_day_kind;
  const observedUntil = json.observed_until_utc;
  return {
    run_id: requireString(json, "run_id"),
    date: requireString(json, "date"),
    steps: requireNumber(json, "steps"),
    timestep_min: requireNumber(json, "timestep_min"),
    timezone_display: requireString(json, "timezone_display"),
    engine_version: requireString(json, "engine_version"),
    registry_hash: requireString(json, "registry_hash"),
    topology_hash: requireString(json, "topology_hash"),
    fictional_plant_disclaimer: requireString(json, "fictional_plant_disclaimer"),
    illustrative_parameters: illustrative,
    chapters: requireRecordOf(json, "chapters", isString),
    kpis: requireRecordOf(json, "kpis", isFiniteNumber),
    ...(sources ? { sources } : {}),
    ...(assumptions ? { assumptions } : {}),
    ...(counterfactual ? { counterfactual_pv_only: counterfactual } : {}),
    ...(validationChecks ? { validation_checks: validationChecks } : {}),
    ...(layout ? { layout } : {}),
    ...(isString(realDayKind) ? { real_day_kind: realDayKind } : {}),
    ...(isString(observedUntil) ? { observed_until_utc: observedUntil } : {}),
    ...(ems ? { ems } : {}),
  };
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

/** Index of the step whose local time is `hhmm` ("HH:MM"), or -1. */
export function stepFromLocalTime(run: RunData, hhmm: string): number {
  return run.localTime.indexOf(hhmm);
}

/** The engine writes zstd Parquet (ARCHITECTURE §4.3); only that codec is bundled (ADR 0008). */
const compressors: Compressors = { ZSTD: (input) => decompressZstd(input) };

export async function readRunParquet(file: AsyncBuffer): Promise<Record<string, unknown>[]> {
  return (await parquetReadObjects({ file, compressors })) as Record<string, unknown>[];
}

/** Fetches and parses a published run from `apps/web/public/runs/`. */
export async function loadRun(date: string, baseUrl = `${import.meta.env.BASE_URL}runs/`): Promise<RunData> {
  const [manifestRes, parquetRes] = await Promise.all([
    fetch(`${baseUrl}${date}.manifest.json`),
    fetch(`${baseUrl}${date}.parquet`),
  ]);
  if (!manifestRes.ok) throw new Error(`manifest ${date}: HTTP ${String(manifestRes.status)}`);
  if (!parquetRes.ok) throw new Error(`parquet ${date}: HTTP ${String(parquetRes.status)}`);
  const [manifestJson, buffer] = await Promise.all([
    manifestRes.json() as Promise<unknown>,
    parquetRes.arrayBuffer(),
  ]);
  return parseRun(manifestJson, await readRunParquet(buffer));
}
