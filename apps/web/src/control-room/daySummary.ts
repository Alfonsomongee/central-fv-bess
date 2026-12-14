import type { RunData } from "../data/run";

/** Figures of the whole day of a run, independent of the instant shown below them. */
export interface DaySummary {
  readonly pvMwh: number;
  readonly bessDischargedMwh: number;
  readonly priceMin: number;
  readonly priceMax: number;
  readonly nonPositivePriceHours: number;
}

export function daySummary(run: RunData): DaySummary {
  const hours = run.manifest.timestep_min / 60;
  const { p_pv_mw: pv, p_bess_mw: bess, price_es_eur_per_mwh: price } = run.numeric;
  const energyMwh = (power: Float64Array) => power.reduce((sum, p) => sum + Math.max(0, p), 0) * hours;
  return {
    pvMwh: energyMwh(pv),
    // p_bess_mw > 0 discharges (CLAUDE.md rule 4).
    bessDischargedMwh: energyMwh(bess),
    priceMin: price.reduce((a, b) => Math.min(a, b), Infinity),
    priceMax: price.reduce((a, b) => Math.max(a, b), -Infinity),
    nonPositivePriceHours: price.reduce((n, p) => n + (p <= 0 ? 1 : 0), 0) * hours,
  };
}
