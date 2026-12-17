/**
 * Annual PV benchmark against PVGIS written by `vega validation export` (VALIDATION §2.1,
 * ADR 0007). The engine test checks the same figures, and a freshness test keeps this file in
 * step with the registry, so the methodology page never shows a hand-copied number.
 */
import { UNITS, type Unit } from "@vega/units";

export type BenchmarkKey = "poa_irradiance" | "yield_without_thermal" | "yield_full";

export interface BenchmarkRow {
  readonly key: BenchmarkKey;
  readonly unit: Unit;
  readonly engine: number;
  readonly pvgis: number;
  readonly diffPct: number;
  readonly withinTolerance: boolean;
}

export interface PvgisBenchmark {
  readonly registryHash: string;
  readonly reference: string;
  readonly tolerancePct: number;
  readonly rows: readonly BenchmarkRow[];
}

export class ValidationFormatError extends Error {
  override name = "ValidationFormatError";
}

const KEYS: readonly BenchmarkKey[] = ["poa_irradiance", "yield_without_thermal", "yield_full"];

function num(v: unknown, where: string): number {
  if (typeof v !== "number" || !Number.isFinite(v)) throw new ValidationFormatError(`${where} must be a finite number`);
  return v;
}

function str(v: unknown, where: string): string {
  if (typeof v !== "string" || v === "") throw new ValidationFormatError(`${where} must be a non-empty string`);
  return v;
}

export function parsePvgisBenchmark(json: unknown): PvgisBenchmark {
  if (typeof json !== "object" || json === null) throw new ValidationFormatError("benchmark must be an object");
  const d = json as Record<string, unknown>;
  if (!Array.isArray(d.rows) || d.rows.length === 0) throw new ValidationFormatError("rows missing");
  const rows = d.rows.map((raw: unknown, i): BenchmarkRow => {
    if (typeof raw !== "object" || raw === null) throw new ValidationFormatError(`rows[${String(i)}] must be an object`);
    const r = raw as Record<string, unknown>;
    const key = str(r.key, `rows[${String(i)}].key`);
    if (!KEYS.includes(key as BenchmarkKey)) throw new ValidationFormatError(`unknown benchmark key ${key}`);
    const unit = str(r.unit, `${key}.unit`);
    if (!(UNITS as readonly string[]).includes(unit)) throw new ValidationFormatError(`${key}: unknown unit ${unit}`);
    if (typeof r.within_tolerance !== "boolean") throw new ValidationFormatError(`${key}.within_tolerance must be boolean`);
    return {
      key: key as BenchmarkKey,
      unit: unit as Unit,
      engine: num(r.engine, `${key}.engine`),
      pvgis: num(r.pvgis, `${key}.pvgis`),
      diffPct: num(r.diff_pct, `${key}.diff_pct`),
      withinTolerance: r.within_tolerance,
    };
  });
  return {
    registryHash: str(d.registry_hash, "registry_hash"),
    reference: str(d.reference, "reference"),
    tolerancePct: num(d.tolerance_pct, "tolerance_pct"),
    rows,
  };
}

export async function loadPvgisBenchmark(
  url = `${import.meta.env.BASE_URL}validation/pvgis.json`,
): Promise<PvgisBenchmark> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`validation: HTTP ${String(res.status)}`);
  return parsePvgisBenchmark(await res.json());
}

/**
 * Interannual variability from PVGIS 5.3 `seriescalc` 2005-2023, written by
 * `vega validation interannual` (B3). P90 is the yield exceeded in nine years out of ten.
 */
export interface InterannualYear {
  readonly year: number;
  readonly ghiKwhPerM2: number;
  readonly yieldKwhPerKwp: number;
}

export interface PvgisInterannual {
  readonly registryHash: string;
  readonly years: readonly InterannualYear[];
  readonly yieldP50: number;
  readonly yieldP90: number;
  readonly yieldP10: number;
  readonly yieldCvPct: number;
  readonly horizonLossPct: number;
  readonly ghiMin: number;
  readonly ghiMax: number;
  readonly referenceGhi: number;
  readonly referenceYearsBelow: number;
  readonly referenceStart: string;
  readonly referenceEnd: string;
}

function rec(v: unknown, where: string): Record<string, unknown> {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new ValidationFormatError(`${where} must be an object`);
  return v as Record<string, unknown>;
}

export function parsePvgisInterannual(json: unknown): PvgisInterannual {
  const d = rec(json, "interannual");
  const mf = rec(d.manifest, "manifest");
  const s = rec(d.stats, "stats");
  const ref = rec(d.reference_year, "reference_year");
  if (!Array.isArray(d.years) || d.years.length === 0) throw new ValidationFormatError("years missing");
  const years = d.years.map((raw: unknown, i) => {
    const y = rec(raw, `years[${String(i)}]`);
    return {
      year: num(y.year, `years[${String(i)}].year`),
      ghiKwhPerM2: num(y.ghi_kwh_per_m2, `years[${String(i)}].ghi_kwh_per_m2`),
      yieldKwhPerKwp: num(y.yield_kwh_per_kwp, `years[${String(i)}].yield_kwh_per_kwp`),
    };
  });
  return {
    registryHash: str(mf.registry_hash, "registry_hash"),
    years,
    yieldP50: num(s.yield_p50_kwh_per_kwp, "yield_p50"),
    yieldP90: num(s.yield_p90_kwh_per_kwp, "yield_p90"),
    yieldP10: num(s.yield_p10_kwh_per_kwp, "yield_p10"),
    yieldCvPct: num(s.yield_cv_pct, "yield_cv_pct"),
    horizonLossPct: num(s.horizon_loss_pct, "horizon_loss_pct"),
    ghiMin: num(s.ghi_min_kwh_per_m2, "ghi_min"),
    ghiMax: num(s.ghi_max_kwh_per_m2, "ghi_max"),
    referenceGhi: num(ref.ghi_kwh_per_m2, "reference_year.ghi_kwh_per_m2"),
    referenceYearsBelow: num(ref.pvgis_years_below, "reference_year.pvgis_years_below"),
    referenceStart: str(ref.period_start_local, "reference_year.period_start_local"),
    referenceEnd: str(ref.period_end_local, "reference_year.period_end_local"),
  };
}

export async function loadPvgisInterannual(
  url = `${import.meta.env.BASE_URL}validation/pvgis_interannual.json`,
  signal?: AbortSignal,
): Promise<PvgisInterannual> {
  const res = await fetch(url, signal ? { signal } : {});
  if (!res.ok) throw new Error(`pvgis_interannual: HTTP ${String(res.status)}`);
  return parsePvgisInterannual(await res.json());
}
