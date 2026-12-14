import { describe, expect, it } from "vitest";
import type { RunData } from "../data/run";
import { daySummary } from "./daySummary";

const run = {
  steps: 4,
  manifest: { timestep_min: 15 },
  numeric: {
    p_pv_mw: Float64Array.from([0, 40, 80, 0]),
    p_bess_mw: Float64Array.from([-60, -20, 0, 80]),
    price_es_eur_per_mwh: Float64Array.from([30, 0, -5, 120]),
  },
} as unknown as RunData;

/** A day of constant power and price, `steps` quarters long. */
const flatDay = (steps: number) =>
  ({
    steps,
    manifest: { timestep_min: 15 },
    numeric: {
      p_pv_mw: new Float64Array(steps).fill(4),
      p_bess_mw: new Float64Array(steps).fill(2),
      price_es_eur_per_mwh: new Float64Array(steps).fill(0),
    },
  }) as unknown as RunData;

describe("daySummary", () => {
  it.each([
    [92, 23],
    [100, 25],
  ])("follows the length of the local day when the clocks change (%i quarters)", (steps, hours) => {
    const s = daySummary(flatDay(steps));
    expect(s.pvMwh).toBe(4 * hours);
    expect(s.bessDischargedMwh).toBe(2 * hours);
    expect(s.nonPositivePriceHours).toBe(hours);
  });

  it("adds up the whole day, whatever the hour being shown", () => {
    expect(daySummary(run)).toEqual({
      pvMwh: 30,
      bessDischargedMwh: 20,
      priceMin: -5,
      priceMax: 120,
      nonPositivePriceHours: 0.5,
    });
  });
});
