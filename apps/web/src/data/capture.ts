/**
 * Captured price and solar cannibalization over the reference year, written by `vega capture`
 * (ADR 0038). Every figure is read from `runs/capture_prices.json`; nothing is computed here from
 * domain constants.
 */

export const CAPTURE_FIELDS = [
  "quarters",
  "quarters_le_zero",
  "baseload_eur_per_mwh",
  "pv_deliverable_mwh",
  "pv_only_exported_mwh",
  "hybrid_poi_net_mwh",
  "pv_deliverable_captured_eur_per_mwh",
  "pv_only_exported_captured_eur_per_mwh",
  "hybrid_net_captured_eur_per_mwh",
  "capture_gain_vs_pv_only_eur_per_mwh",
  "pv_only_revenue_eur",
  "hybrid_revenue_eur",
] as const;

export type CaptureField = (typeof CAPTURE_FIELDS)[number];

export interface CapturePeriod {
  /** `annual` or `YYYY-MM` in Europe/Madrid. */
  readonly period: string;
  readonly values: Readonly<Record<CaptureField, number>>;
  /** Captured price over baseload, in %; null when the baseload is not positive. */
  readonly pvCaptureRatioPct: number | null;
  readonly pvOnlyCaptureRatioPct: number | null;
  readonly hybridCaptureRatioPct: number | null;
}

export interface CaptureData {
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly registryHash: string;
  readonly engineVersion: string;
  readonly annual: CapturePeriod;
  readonly monthly: readonly CapturePeriod[];
}

export class CaptureFormatError extends Error {
  override name = "CaptureFormatError";
}

const MONTH = /^\d{4}-\d{2}$/;

function obj(v: unknown, where: string): Record<string, unknown> {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new CaptureFormatError(`${where} must be an object`);
  return v as Record<string, unknown>;
}

function str(v: unknown, where: string): string {
  if (typeof v !== "string" || v === "") throw new CaptureFormatError(`${where} must be a non-empty string`);
  return v;
}

function num(v: unknown, where: string): number {
  if (typeof v !== "number" || !Number.isFinite(v)) throw new CaptureFormatError(`${where} must be a finite number`);
  return v;
}

function optNum(v: unknown, where: string): number | null {
  return v === null || v === undefined ? null : num(v, where);
}

function parsePeriod(raw: unknown, where: string): CapturePeriod {
  const p = obj(raw, where);
  const values = Object.fromEntries(CAPTURE_FIELDS.map((f) => [f, num(p[f], `${where}.${f}`)])) as Record<
    CaptureField,
    number
  >;
  return {
    period: str(p.period, `${where}.period`),
    values,
    pvCaptureRatioPct: optNum(p.pv_capture_ratio_pct, `${where}.pv_capture_ratio_pct`),
    pvOnlyCaptureRatioPct: optNum(p.pv_only_capture_ratio_pct, `${where}.pv_only_capture_ratio_pct`),
    hybridCaptureRatioPct: optNum(p.hybrid_capture_ratio_pct, `${where}.hybrid_capture_ratio_pct`),
  };
}

export function parseCapture(json: unknown): CaptureData {
  const root = obj(json, "capture");
  const mf = obj(root.manifest, "manifest");
  const annual = parsePeriod(root.annual, "annual");
  if (!Array.isArray(root.monthly) || root.monthly.length === 0) throw new CaptureFormatError("monthly missing");
  const monthly = root.monthly.map((m, i) => {
    const period = parsePeriod(m, `monthly[${String(i)}]`);
    if (!MONTH.test(period.period)) throw new CaptureFormatError(`monthly[${String(i)}].period is not YYYY-MM`);
    return period;
  });
  return {
    periodStart: str(mf.period_start_local, "period_start_local"),
    periodEnd: str(mf.period_end_local, "period_end_local"),
    registryHash: str(mf.registry_hash, "registry_hash"),
    engineVersion: str(mf.engine_version, "engine_version"),
    annual,
    monthly,
  };
}

export async function loadCapture(signal?: AbortSignal): Promise<CaptureData> {
  const res = await fetch(`${import.meta.env.BASE_URL}runs/capture_prices.json`, signal ? { signal } : {});
  if (!res.ok) throw new Error(`capture_prices.json: HTTP ${String(res.status)}`);
  return parseCapture(await res.json());
}
