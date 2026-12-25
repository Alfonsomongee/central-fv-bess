/** Energy of the plant while the grid event plays: only the battery and the line, from the RMS trace. */
import type { EventData } from "../data/event";
import type { EnergyState } from "./energy/Energy";
import type { PlantRatings } from "./view";

export function eventEnergy(state: { readonly event: EventData | null; readonly mode: "gfm" | "gfl"; readonly cursorIdx: number }, ratings: PlantRatings, before: EnergyState): EnergyState | null {
  const { event, mode, cursorIdx } = state;
  if (!event) return null;
  const i = Math.min(Math.max(0, cursorIdx), event.steps - 1);
  const trace = mode === "gfm" ? event.numeric.p_bess_gfm_mw : event.numeric.p_bess_gfl_mw;
  const mw = trace[i] ?? event.manifest.kpis.bess_initial_power_mw;
  return { pv: 0, curtailed: 0, bess: mw / ratings.bessMw, export: Math.min(1, Math.max(0, mw / ratings.exportMw)), soc: before.soc };
}
