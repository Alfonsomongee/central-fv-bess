/**
 * One real year of the plant at energy level, written by `vega annual` (ADR 0020).
 * The page reads every figure from this file; nothing is computed from domain constants here.
 */

export const YEAR_COLUMNS = [
  "pv_ac_available_mwh",
  "pv_curtailed_mwh",
  "poi_export_mwh",
  "bess_charged_mwh",
  "bess_discharged_mwh",
  "soc_end_pct",
  "soc_max_pct",
  "revenue_eur",
  "pv_only_revenue_eur",
  "pv_only_curtailed_mwh",
  "price_mean_eur_per_mwh",
  "price_min_eur_per_mwh",
  "price_max_eur_per_mwh",
  "negative_price_quarters",
  "pv_recharge_possible_mwh",
] as const;

export type YearColumn = (typeof YEAR_COLUMNS)[number];

export const YEAR_KPIS = [
  "days",
  "pv_ac_available_gwh",
  "poi_export_gwh",
  "pv_curtailed_mwh",
  "pv_only_curtailed_mwh",
  "bess_discharged_gwh",
  "bess_equivalent_cycles",
  "revenue_eur",
  "pv_only_revenue_eur",
  "bess_added_revenue_eur",
  "days_pv_cannot_recharge",
  "days_with_negative_prices",
  "bess_usable_energy_mwh",
] as const;

export type YearKpi = (typeof YEAR_KPIS)[number];

export interface YearData {
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly registryHash: string;
  readonly engineVersion: string;
  readonly illustrative: readonly string[];
  readonly kpis: Readonly<Record<YearKpi, number>>;
  /** Local dates `YYYY-MM-DD`, one per row. */
  readonly dates: readonly string[];
  readonly days: Readonly<Record<YearColumn, Float64Array>>;
}

export class YearFormatError extends Error {
  override name = "YearFormatError";
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function obj(v: unknown, where: string): Record<string, unknown> {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new YearFormatError(`${where} must be an object`);
  return v as Record<string, unknown>;
}

function str(v: unknown, where: string): string {
  if (typeof v !== "string" || v === "") throw new YearFormatError(`${where} must be a non-empty string`);
  return v;
}

function num(v: unknown, where: string): number {
  if (typeof v !== "number" || !Number.isFinite(v)) throw new YearFormatError(`${where} must be a finite number`);
  return v;
}

export function parseYear(json: unknown): YearData {
  const root = obj(json, "year");
  const mf = obj(root.manifest, "manifest");
  const kpisRaw = obj(mf.kpis, "manifest.kpis");
  const kpis = Object.fromEntries(YEAR_KPIS.map((k) => [k, num(kpisRaw[k], `kpis.${k}`)])) as Record<YearKpi, number>;

  if (!Array.isArray(root.dates) || root.dates.length === 0) throw new YearFormatError("dates missing");
  const dates = root.dates.map((d, i) => {
    const s = str(d, `dates[${String(i)}]`);
    if (!ISO_DATE.test(s)) throw new YearFormatError(`dates[${String(i)}] is not YYYY-MM-DD`);
    return s;
  });
  if (dates.length !== kpis.days) throw new YearFormatError("dates and kpis.days disagree");

  const daysRaw = obj(root.days, "days");
  const days = Object.fromEntries(
    YEAR_COLUMNS.map((c) => {
      const col = daysRaw[c];
      if (!Array.isArray(col) || col.length !== dates.length) throw new YearFormatError(`days.${c} has the wrong length`);
      return [c, Float64Array.from(col, (v, i) => num(v, `days.${c}[${String(i)}]`))];
    }),
  ) as Record<YearColumn, Float64Array>;

  const illustrative = Array.isArray(mf.illustrative_parameters)
    ? mf.illustrative_parameters.map((k, i) => str(k, `illustrative_parameters[${String(i)}]`))
    : [];

  return {
    periodStart: str(mf.period_start_local, "period_start_local"),
    periodEnd: str(mf.period_end_local, "period_end_local"),
    registryHash: str(mf.registry_hash, "registry_hash"),
    engineVersion: str(mf.engine_version, "engine_version"),
    illustrative,
    kpis,
    dates,
    days,
  };
}

export async function loadYear(signal?: AbortSignal): Promise<YearData> {
  const res = await fetch(`${import.meta.env.BASE_URL}runs/year.json`, signal ? { signal } : {});
  if (!res.ok) throw new Error(`year.json: HTTP ${String(res.status)}`);
  return parseYear(await res.json());
}

/** Sum of each calendar month of a daily column: `[YYYY-MM, total]` in date order. */
export function monthlyTotals(year: YearData, column: YearColumn): [string, number][] {
  const out: [string, number][] = [];
  const col = year.days[column];
  year.dates.forEach((d, i) => {
    const month = d.slice(0, 7);
    const last = out[out.length - 1];
    const v = col[i] ?? 0;
    if (last && last[0] === month) last[1] += v;
    else out.push([month, v]);
  });
  return out;
}
