import { describe, expect, it } from "vitest";
import type { PublishedAir } from "../data/dayAir";
import type { RunData } from "../data/run";
import { airOfDay, windTowards } from "./air";
import { airFromSunlight } from "./view";

const steps = 8;
const start = Date.parse("2026-12-22T10:00:00Z");
const run = {
  steps,
  manifest: { timestep_min: 15 },
  timeUtc: Array.from({ length: steps }, (_, i) => new Date(start + i * 900_000)),
  numeric: new Proxy({}, { get: (_t, name: string) => new Float64Array(steps).fill(name === "solar_elevation_deg" ? 20 : 0) }),
  optional: { ghi_clear_w_per_m2: null },
} as unknown as RunData;

const hours = [0, 1, 2].map((h) => start + h * 3_600_000);
const section = { times: hours, forecastFrom: null, attribution: "a", url: "u" };
const AIR: PublishedAir = {
  date: "2026-12-22",
  auctionsToCome: false,
  weather: {
    ...section,
    values: {
      cloud_cover_low_pct: [0, 100, 100],
      cloud_cover_mid_pct: [20, 20, 20],
      cloud_cover_high_pct: [0, 0, 0],
      wind_speed_m_per_s: [10, 10, 10],
      wind_direction_deg: [350, 10, 10],
      visibility_m: [20000, 20000, 20000],
    },
  },
  aerosol: { ...section, values: { aerosol_optical_depth_ratio: [0.4, 0.4, 0.4], dust_ug_per_m3: [0, 0, 0] } },
  intraday: null,
};

describe("the air of a real day in the scene", () => {
  it("turns where the wind comes from into where it goes: x is west and z north", () => {
    const [x, z] = windTowards(5, 270);
    // From the west: towards the east.
    expect(x).toBeCloseTo(-5, 9);
    expect(z).toBeCloseTo(0, 9);
    expect(windTowards(5, 0)[1]).toBeCloseTo(-5, 9);
  });

  it("takes clouds, haze and wind from the weather model", () => {
    const air = airOfDay(run, AIR);
    expect(air.cover(2)).toEqual({ low: 0.5, mid: 0.2, high: 0 });
    expect(air.aod).toBe(0.4);
    // Half way from 350° to 10° it blows from the north, not from the south.
    const [x, z] = air.wind(2);
    expect(x).toBeCloseTo(0, 9);
    expect(z).toBeLessThan(-9);
    // The clouds go where the wind goes, and never jump.
    const [w0, n0] = air.drift(4);
    const [w1, n1] = air.drift(4.01);
    expect(n0).toBeLessThan(0);
    expect(Math.hypot(w1 - w0, n1 - n0)).toBeLessThan(0.3);
  });

  it("falls back to the sunlight of the run without a published air", () => {
    expect(airOfDay(run, null).cover(3)).toEqual(airFromSunlight(run).cover(3));
    expect(airOfDay(run, { ...AIR, weather: null }).aod).toBe(0.4);
  });
});
