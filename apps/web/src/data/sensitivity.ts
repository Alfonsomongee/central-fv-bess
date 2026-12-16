/**
 * Battery size sensitivity, power x duration, written by `vega sensitivity` (ADR 0039). Every cell
 * is a full simulated year with the same PV, grid access and prices; nothing is computed here.
 */

export interface SensitivityCell {
  readonly pBessMw: number;
  readonly durationH: number;
  readonly eNomMwh: number;
  readonly isReference: boolean;
  readonly addedRevenueEur: number;
  readonly addedRevenuePerMwhEurYr: number;
  readonly equivalentCycles: number;
  readonly sohYear10Pct: number | null;
}

/** The reference battery dispatched with another cycling cost (A6). */
export interface CycleCostPoint {
  readonly cycleCostEurPerMwh: number;
  readonly isReference: boolean;
  readonly addedRevenueEur: number;
  readonly equivalentCycles: number;
  readonly sohYear10Pct: number | null;
  readonly addedRevenue10yEur: number | null;
}

export interface SensitivityData {
  readonly periodStart: string;
  readonly registryHash: string;
  readonly powersMw: readonly number[];
  readonly durationsH: readonly number[];
  readonly cells: readonly SensitivityCell[];
  readonly cycleCostSweep: readonly CycleCostPoint[];
}

export class SensitivityFormatError extends Error {
  override name = "SensitivityFormatError";
}

function obj(v: unknown, where: string): Record<string, unknown> {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new SensitivityFormatError(`${where} must be an object`);
  return v as Record<string, unknown>;
}

function str(v: unknown, where: string): string {
  if (typeof v !== "string" || v === "") throw new SensitivityFormatError(`${where} must be a non-empty string`);
  return v;
}

function num(v: unknown, where: string): number {
  if (typeof v !== "number" || !Number.isFinite(v)) throw new SensitivityFormatError(`${where} must be a finite number`);
  return v;
}

function nums(v: unknown, where: string): number[] {
  if (!Array.isArray(v) || v.length === 0) throw new SensitivityFormatError(`${where} missing`);
  return v.map((x, i) => num(x, `${where}[${String(i)}]`));
}

export function parseSensitivity(json: unknown): SensitivityData {
  const root = obj(json, "sensitivity");
  const mf = obj(root.manifest, "manifest");
  const powersMw = nums(root.powers_mw, "powers_mw");
  const durationsH = nums(root.durations_h, "durations_h");
  if (!Array.isArray(root.cells)) throw new SensitivityFormatError("cells missing");
  const cells = root.cells.map((raw, i): SensitivityCell => {
    const c = obj(raw, `cells[${String(i)}]`);
    const w = (k: string) => `cells[${String(i)}].${k}`;
    if (typeof c.is_reference !== "boolean") throw new SensitivityFormatError(`${w("is_reference")} must be boolean`);
    return {
      pBessMw: num(c.p_bess_mw, w("p_bess_mw")),
      durationH: num(c.duration_h, w("duration_h")),
      eNomMwh: num(c.e_nom_mwh, w("e_nom_mwh")),
      isReference: c.is_reference,
      addedRevenueEur: num(c.added_revenue_eur, w("added_revenue_eur")),
      addedRevenuePerMwhEurYr: num(c.added_revenue_per_mwh_eur_yr, w("added_revenue_per_mwh_eur_yr")),
      equivalentCycles: num(c.bess_equivalent_cycles, w("bess_equivalent_cycles")),
      sohYear10Pct: c.soh_year_10_pct === null || c.soh_year_10_pct === undefined ? null : num(c.soh_year_10_pct, w("soh_year_10_pct")),
    };
  });
  if (cells.length !== powersMw.length * durationsH.length) throw new SensitivityFormatError("cells do not fill the grid");
  for (const p of powersMw)
    for (const d of durationsH)
      if (!cells.some((c) => c.pBessMw === p && c.durationH === d))
        throw new SensitivityFormatError(`missing cell ${String(p)} MW x ${String(d)} h`);
  const optNum = (v: unknown, where: string) => (v === null || v === undefined ? null : num(v, where));
  const cycleCostSweep = Array.isArray(root.cycle_cost_sweep)
    ? root.cycle_cost_sweep.map((raw, i): CycleCostPoint => {
        const c = obj(raw, `cycle_cost_sweep[${String(i)}]`);
        const w = (k: string) => `cycle_cost_sweep[${String(i)}].${k}`;
        if (typeof c.is_reference !== "boolean") throw new SensitivityFormatError(`${w("is_reference")} must be boolean`);
        return {
          cycleCostEurPerMwh: num(c.cycle_cost_eur_per_mwh, w("cycle_cost_eur_per_mwh")),
          isReference: c.is_reference,
          addedRevenueEur: num(c.added_revenue_eur, w("added_revenue_eur")),
          equivalentCycles: num(c.bess_equivalent_cycles, w("bess_equivalent_cycles")),
          sohYear10Pct: optNum(c.soh_year_10_pct, w("soh_year_10_pct")),
          addedRevenue10yEur: optNum(c.projected_added_revenue_10yr_eur, w("projected_added_revenue_10yr_eur")),
        };
      })
    : [];
  return {
    periodStart: str(mf.period_start_local, "period_start_local"),
    registryHash: str(mf.registry_hash, "registry_hash"),
    powersMw,
    durationsH,
    cells,
    cycleCostSweep,
  };
}

export function cellAt(data: SensitivityData, pMw: number, dH: number): SensitivityCell | undefined {
  return data.cells.find((c) => c.pBessMw === pMw && c.durationH === dH);
}

export async function loadSensitivity(signal?: AbortSignal): Promise<SensitivityData> {
  const res = await fetch(`${import.meta.env.BASE_URL}runs/bess_sensitivity.json`, signal ? { signal } : {});
  if (!res.ok) throw new Error(`bess_sensitivity.json: HTTP ${String(res.status)}`);
  return parseSensitivity(await res.json());
}
