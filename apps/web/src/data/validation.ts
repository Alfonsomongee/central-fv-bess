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
