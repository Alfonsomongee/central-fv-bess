/**
 * The single energy path the tour draws (backlog T20, DESIGN §2.4): one accent stroke along the route
 * that matters in each step, not the whole electrical layer in its voltage colours. The voltage palette
 * (ADR 0009) stays for the annex, which is about the grid.
 */

/** Route classes of `EnergyFlows`: PV collectors, battery skids, GIS → transformer → POI (`link`) and the 220 kV line. */
export type FlowClass = "pv" | "bess" | "link" | "hv";

/** Step 1: the sun feeds the grid. Step 2: the sun charges the battery. Step 3: the battery feeds the grid. */
const TOUR_PATHS: Readonly<Record<number, readonly FlowClass[]>> = {
  1: ["pv", "link", "hv"],
  2: ["pv", "bess"],
  3: ["bess", "link", "hv"],
};

/** Route classes drawn in the tour at `chapter`; none for the cover, the balance and the closing. */
export function tourFlowClasses(chapter: number): readonly FlowClass[] {
  return TOUR_PATHS[chapter] ?? [];
}
