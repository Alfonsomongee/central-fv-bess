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

describe("daySummary", () => {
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
