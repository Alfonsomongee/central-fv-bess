/**
 * Data preparation for the four synchronized control-room trends (PRODUCT §7):
 * 1. P at POI vs access limit
 * 2. PV actual vs AC available vs DC-before-clipping available
 * 3. BESS power (MW) and state of charge (%)
 * 4. OMIE day-ahead price (€/MWh)
 */
import { registryNumber, type Registry } from "../data/registry";
import type { RunData } from "../data/run";

export interface ControlRoomTrendsData {
  /** Step index 0..steps-1 used as uPlot x-axis. */
  readonly x: number[];
  readonly poiMw: number[];
  /** POI export of the counterfactual day without BESS (labelled as such in the legend). */
  readonly poiPvOnlyMw: number[];
  readonly poiLimitMw: number[];
  readonly pvActualMw: number[];
  readonly pvAcAvailMw: number[];
  readonly pvAvailMw: number[];
  readonly bessMw: number[];
  readonly socPct: number[];
  readonly priceEurPerMwh: number[];
  readonly accessLimitMw: number;
  readonly bessPowerNomMw: number;
  readonly socMinPct: number;
  readonly socMaxPct: number;
}

export function buildTrendsData(run: RunData, registry: Registry): ControlRoomTrendsData {
  const n = run.steps;
  const x = Array.from({ length: n }, (_, i) => i);
  const accessLimitMw = registryNumber(registry, "poi.access_capacity_mw");
  const bessPowerNomMw = registryNumber(registry, "bess.power_mw");
  const socMinPct = registryNumber(registry, "bess.soc_min_pct");
  const socMaxPct = registryNumber(registry, "bess.soc_max_pct");
  return {
    x,
    poiMw: Array.from(run.numeric.p_poi_mw),
    poiPvOnlyMw: Array.from(run.numeric.pv_only_p_poi_mw),
    poiLimitMw: Array.from({ length: n }, () => accessLimitMw),
    pvActualMw: Array.from(run.numeric.p_pv_mw),
    pvAcAvailMw: Array.from(run.numeric.p_pv_ac_available_mw),
    pvAvailMw: Array.from(run.numeric.p_pv_available_mw),
    bessMw: Array.from(run.numeric.p_bess_mw),
    socPct: Array.from(run.numeric.soc_pct),
    priceEurPerMwh: Array.from(run.numeric.price_es_eur_per_mwh),
    accessLimitMw,
    bessPowerNomMw,
    socMinPct,
    socMaxPct,
  };
}
