import { describe, expect, it } from "vitest";
import type { RunData } from "../data/run";
import { airFromSunlight, energyAt, stageView, timeAt, type PlantRatings } from "./view";

const RATINGS: PlantRatings = { pvMw: 100, bessMw: 50, exportMw: 80, latitudeDeg: 38.9, longitudeDeg: -6.3 };

function run(values: Record<string, number[]>, clear: number[] | null = null): RunData {
  const steps = 2;
  return {
    steps,
    manifest: { timestep_min: 15 },
    timeUtc: [new Date("2026-05-26T12:00:00Z"), new Date("2026-05-26T12:15:00Z")],
    numeric: new Proxy({}, { get: (_t, name: string) => Float64Array.from(values[name] ?? [0, 0]) }),
    optional: { ghi_clear_w_per_m2: clear ? Float64Array.from(clear) : null },
  } as unknown as RunData;
}

describe("what the stage shows at an instant", () => {
  const day = run({ p_pv_mw: [60, 80], p_pv_ac_available_mw: [100, 100], p_pv_curtailed_market_mw: [30, 20], p_pv_curtailed_ppc_mw: [10, 0], p_bess_mw: [-50, -25], p_poi_mw: [10, 55], soc_pct: [40, 60], pv_only_p_pv_mw: [20, 20], pv_only_p_pv_curtailed_mw: [80, 80], pv_only_p_poi_mw: [20, 20], solar_elevation_deg: [30, 32], solar_azimuth_deg: [350, 10] });

  it("gives powers as fractions of the rated ones, with the sign of the run", () => {
    expect(energyAt(day, 0, RATINGS, "published")).toEqual({ pv: 0.6, curtailed: 0.4, bess: -1, export: 0.125, soc: 0.4 });
    expect(energyAt(day, 0.5, RATINGS, "published").pv).toBeCloseTo(0.7, 9);
  });

  it("takes the battery out of the counterfactual plant", () => {
    expect(energyAt(day, 0, RATINGS, "none")).toEqual({ pv: 0.2, curtailed: 0.8, bess: 0, export: 0.25, soc: null });
  });

  it("follows the battery of the visitor from the quarter in which it is handed over", () => {
    const plan = { release_step: 2, p_pv_mw: [50], p_bess_mw: [-50], p_poi_mw: [0], soc_pct: [30], revenue_eur: [0] };
    expect(energyAt(day, 1, RATINGS, { start: 1, plan })).toEqual({ pv: 0.5, curtailed: 0.5, bess: -1, export: 0, soc: 0.3 });
    expect(energyAt(day, 0, RATINGS, { start: 1, plan })).toEqual(energyAt(day, 0, RATINGS, "published"));
  });

  it("turns the sun by the short way across north and keeps the clock of the run", () => {
    const { sky } = stageView(day, 0.5, RATINGS, airFromSunlight(day));
    // Azimuth 0: straight north, so no west component.
    expect(sky.sun[0]).toBeCloseTo(0, 9);
    expect(sky.sun[2]).toBeGreaterThan(0);
    expect(timeAt(day, 0.5).toISOString()).toBe("2026-05-26T12:07:30.000Z");
  });

  it("covers the sky as the sunlight of the day says, high clouds first", () => {
    const clear = airFromSunlight(run({ ghi_w_per_m2: [800, 800] }, [800, 800])).cover(0);
    const veiled = airFromSunlight(run({ ghi_w_per_m2: [600, 600] }, [800, 800])).cover(0);
    const dull = airFromSunlight(run({ ghi_w_per_m2: [200, 200] }, [800, 800])).cover(0);
    expect(clear.low).toBe(0);
    expect(veiled.high).toBeGreaterThan(veiled.low);
    expect(dull.low).toBeGreaterThan(0.8);
  });
});
