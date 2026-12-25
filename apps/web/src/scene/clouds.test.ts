import { describe, expect, it } from "vitest";
import type { RunData } from "../data/run";
import { cloudCover, coverAt, coverFromIndex } from "./clouds";

function run(ghi: number[], clear: number[] | null): RunData {
  return {
    steps: ghi.length,
    numeric: { ghi_w_per_m2: Float64Array.from(ghi) },
    optional: { ghi_clear_w_per_m2: clear ? Float64Array.from(clear) : null },
  } as unknown as RunData;
}

describe("cloud cover from the clear-sky index", () => {
  it("is zero on a clear sky and one under thick cloud", () => {
    expect(coverFromIndex(1)).toBe(0);
    expect(coverFromIndex(0.95)).toBe(0);
    expect(coverFromIndex(0.2)).toBe(1);
    expect(coverFromIndex(0.6)).toBeGreaterThan(0);
    expect(coverFromIndex(0.6)).toBeLessThan(1);
  });

  it("is absent for a run without the clear-sky column", () => {
    expect(cloudCover(run([500], null))).toBeNull();
    expect(coverAt(null, 3)).toBe(0);
  });

  it("uses the day's mean index when the sun is low", () => {
    // Step 0: low sun (clear 20 W/m²); steps 1–2 half-cloudy (kc = 0.5).
    const c = cloudCover(run([0, 400, 300], [20, 800, 600]));
    expect(c).not.toBeNull();
    expect(c?.[0]).toBeCloseTo(coverFromIndex(0.5), 9);
    expect(c?.[1]).toBeCloseTo(coverFromIndex(0.5), 9);
  });

  it("interpolates between steps", () => {
    expect(coverAt(Float64Array.from([0, 1]), 0.25)).toBeCloseTo(0.25, 9);
  });
});
