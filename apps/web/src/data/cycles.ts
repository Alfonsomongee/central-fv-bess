import { registryNumber, type Registry } from "./registry";

/** Equivalent full cycles over the usable energy of the battery, as `vega.bess.equivalent_full_cycles` counts them. */
export function usableCycles(dischargedMwh: number, registry: Registry): number {
  const windowPct = registryNumber(registry, "bess.soc_max_pct") - registryNumber(registry, "bess.soc_min_pct");
  return dischargedMwh / (registryNumber(registry, "bess.energy_mwh") * (windowPct / 100));
}

/** The same count from the totals of a run. `kpis.bess_equivalent_cycles` is over the nominal energy. */
export function runCycles(kpis: Readonly<Record<string, number>>, registry: Registry): number | null {
  const discharged = kpis.bess_discharged_mwh;
  return kpis.bess_equivalent_cycles_usable ?? (discharged === undefined ? null : usableCycles(discharged, registry));
}
