/**
 * The colour of each quarter of the year: where most of the power went in it, on fresh lime, the stronger the
 * more megawatts. The same pigments as everywhere: ochre for the sun that goes to the grid, indigo for the
 * battery (pale while it stores, whole while it delivers) and red oxide for what is lost.
 */
import { color, mix } from "@vega/ui-tokens";
import type { YearRasterData } from "../data/yearRaster";

export type Destination = "grid" | "store" | "deliver" | "lost" | "rest";

export interface QuarterFlow {
  readonly destination: Destination;
  /** Megawatts of the greatest of the four. */
  readonly mw: number;
}

/** Under this share of the rating of the plant a quarter is at rest: auxiliaries and the last light. */
const REST_SHARE = 0.01;

export const DESTINATION_COLOUR: Readonly<Record<Destination, string>> = {
  grid: color.sun,
  store: mix(color.battery, color.bg, 0.5),
  deliver: color.battery,
  lost: color.lost,
  rest: color.bg,
};

export function quarterFlow(pvMw: number, bessMw: number, lostMw: number, ratedMw: number): QuarterFlow {
  const store = Math.max(0, -bessMw);
  const flows: readonly (readonly [Destination, number])[] = [
    ["lost", lostMw],
    ["deliver", Math.max(0, bessMw)],
    ["store", store],
    ["grid", Math.max(0, pvMw - store)],
  ];
  const [destination, mw] = flows.reduce((most, f) => (f[1] > most[1] ? f : most));
  return mw > ratedMw * REST_SHARE ? { destination, mw } : { destination: "rest", mw: 0 };
}

const channels = (hex: string): readonly [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

/** Pixels of the table, days across and quarters up, RGBA. An hour that did not exist stays clear. */
export function paintYear(raster: YearRasterData, ratedMw: number): Uint8Array {
  const { days, quarters, values } = raster;
  const out = new Uint8Array(days * quarters * 4);
  const lime = channels(DESTINATION_COLOUR.rest);
  const paint = Object.fromEntries(Object.entries(DESTINATION_COLOUR).map(([k, hex]) => [k, channels(hex)])) as Record<Destination, readonly [number, number, number]>;
  for (let d = 0; d < days; d++) {
    for (let q = 0; q < quarters; q++) {
      const cell = d * quarters + q;
      const pv = values.p_pv_mw[cell] ?? NaN;
      if (Number.isNaN(pv)) continue;
      const { destination, mw } = quarterFlow(pv, values.p_bess_mw[cell] ?? 0, values.p_pv_curtailed_mw[cell] ?? 0, ratedMw);
      // More than half of the pigment is there from the first megawatts: a pale stain would not say whose it is.
      const t = destination === "rest" ? 0 : 0.55 + 0.45 * Math.min(1, mw / ratedMw);
      const at = (q * days + d) * 4;
      for (let k = 0; k < 3; k++) out[at + k] = Math.round((lime[k] ?? 0) + ((paint[destination][k] ?? 0) - (lime[k] ?? 0)) * t);
      out[at + 3] = 255;
    }
  }
  return out;
}
