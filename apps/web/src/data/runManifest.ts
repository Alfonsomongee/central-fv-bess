/**
 * What the web reads of `<day>.manifest.json`: metadata, provenance and totals of one simulated day.
 * The EMS part follows the published contract (`packages/schema/run-manifest.schema.json`), whose
 * newer fields are optional: files published before they existed still parse.
 */
import type { AddedValue, EmsComparison, EmsStrategy, PvForecastProvenance } from "@vega/schema/run-manifest";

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
  /** "Today" runs only (ADR 0015): end of the satellite-observed hours, ISO 8601 UTC. */
  readonly observed_until_utc?: string;
  readonly pv_forecast?: PvForecastProvenance;
  readonly ems?: EmsComparison;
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

const ADDED_VALUE_FIELDS = [
  "discharge_sale_eur",
  "charge_opportunity_eur",
  "curtailment_avoided_eur",
  "auxiliaries_eur",
  "total_eur",
  "curtailment_avoided_mwh",
  "auxiliaries_mwh",
] as const satisfies readonly (keyof AddedValue)[];

/** The breakdown adds up only when it is whole: with a figure missing it is left out (ADR 0042). */
function parseAddedValue(raw: unknown): AddedValue | null {
  if (!isRecord(raw) || !ADDED_VALUE_FIELDS.every((f) => isFiniteNumber(raw[f]))) return null;
  return Object.fromEntries(ADDED_VALUE_FIELDS.map((f) => [f, raw[f]])) as unknown as AddedValue;
}

function parseEmsStrategy(raw: unknown): EmsStrategy | null {
  if (
    !isRecord(raw) ||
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
  const addedValue = parseAddedValue(raw.added_value);
  return {
    revenue_eur: raw.revenue_eur,
    cycle_cost_eur: raw.cycle_cost_eur,
    net_after_cycle_cost_eur: raw.net_after_cycle_cost_eur,
    bess_charged_mwh: raw.bess_charged_mwh,
    bess_discharged_mwh: raw.bess_discharged_mwh,
    bess_equivalent_cycles: raw.bess_equivalent_cycles,
    pv_curtailed_mwh: raw.pv_curtailed_mwh,
    ...(isFiniteNumber(raw.final_soc_pct) ? { final_soc_pct: raw.final_soc_pct } : {}),
    ...(addedValue ? { added_value: addedValue } : {}),
  };
}

function parseEms(raw: unknown): EmsComparison | undefined {
  if (!isRecord(raw) || !isRecord(raw.strategies)) return undefined;
  const fixedRules = parseEmsStrategy(raw.strategies.fixed_rules);
  const perfectForesight = parseEmsStrategy(raw.strategies.perfect_foresight);
  if (
    !fixedRules ||
    !perfectForesight ||
    !isString(raw.scope) ||
    !isFiniteNumber(raw.pv_actual_mwh) ||
    !isFiniteNumber(raw.pv_only_revenue_eur)
  ) {
    return undefined;
  }
  const net = raw.forecast_error_net_eur;
  return {
    scope: raw.scope,
    pv_actual_mwh: raw.pv_actual_mwh,
    pv_forecast_mwh: isFiniteNumber(raw.pv_forecast_mwh) ? raw.pv_forecast_mwh : null,
    pv_only_revenue_eur: raw.pv_only_revenue_eur,
    forecast_error_cost_eur: isFiniteNumber(raw.forecast_error_cost_eur) ? raw.forecast_error_cost_eur : null,
    ...(net === null || isFiniteNumber(net) ? { forecast_error_net_eur: net } : {}),
    strategies: {
      fixed_rules: fixedRules,
      predictive_mpc: parseEmsStrategy(raw.strategies.predictive_mpc),
      perfect_foresight: perfectForesight,
    },
  };
}

const FORECAST_ORIGINS: readonly unknown[] = ["d_minus_1", "same_day", null];
const FORECAST_GAPS: readonly unknown[] = ["no_snapshot", "pv_model_changed", "incomplete_snapshot", null];

function parsePvForecast(raw: unknown): PvForecastProvenance | undefined {
  if (!isRecord(raw)) return undefined;
  const { origin, issued_utc: issued, first_issued_utc: first, missing_reason: gap } = raw;
  if (!FORECAST_ORIGINS.includes(origin) || !FORECAST_GAPS.includes(gap)) return undefined;
  return {
    origin: origin as PvForecastProvenance["origin"],
    issued_utc: isString(issued) ? issued : null,
    first_issued_utc: isString(first) ? first : null,
    missing_reason: gap as PvForecastProvenance["missing_reason"],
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
  const ems = parseEms(json.ems);
  const pvForecast = parsePvForecast(json.pv_forecast);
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
    ...(pvForecast ? { pv_forecast: pvForecast } : {}),
    ...(ems ? { ems } : {}),
  };
}
