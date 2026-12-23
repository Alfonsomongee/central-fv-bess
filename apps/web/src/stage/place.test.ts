/** The published files of the place, read by the same code as the scene. */
import { readFileSync, statSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { Terrain, type TerrainSpec } from "./ground/terrain";
import { decodeStars } from "./sky/stars";

const file = (name: string): Buffer => readFileSync(`public/place/${name}`);
const json = (name: string): unknown => JSON.parse(file(name).toString("utf8"));

describe("relief around the site", () => {
  const spec = json("terrain.json") as TerrainSpec & { readonly centre: { readonly flat_radius_m: number } };
  const terrain = new Terrain(spec, new Uint8Array(gunzipSync(file("terrain.bin"))));

  it("stays under 250 kB", () => {
    expect(statSync("public/place/terrain.bin").size).toBeLessThan(250_000);
  });

  it("is level where the fictional plant stands", () => {
    for (let a = 0; a < 360; a += 15) {
      const r = spec.centre.flat_radius_m * 0.9;
      expect(Math.abs(terrain.at(r * Math.sin((a * Math.PI) / 180), r * Math.cos((a * Math.PI) / 180)))).toBeLessThan(0.5);
    }
  });

  it("joins the two grids without a step", () => {
    const edge = Math.min(...spec.grids.map((g) => g.half_extent_m));
    // Two centimetres apart, so that a slope is not taken for a step.
    const near = 0.01;
    for (let s = -edge; s <= edge; s += 500) {
      expect(Math.abs(terrain.at(edge - near, s) - terrain.at(edge + near, s))).toBeLessThan(0.05);
      expect(Math.abs(terrain.at(s, near - edge) - terrain.at(s, -edge - near))).toBeLessThan(0.05);
    }
  });

  it("gives the skyline of the 25 m model for every azimuth", () => {
    const horizon = json("horizon.json") as { readonly eye_height_m: number; readonly range_m: readonly [number, number]; readonly elevation_deg: readonly number[] };
    let sum = 0;
    for (let azimuth = 0; azimuth < 360; azimuth++) {
      const a = (azimuth * Math.PI) / 180;
      let best = -90;
      for (let d = horizon.range_m[0]; d < horizon.range_m[1]; d += 50) {
        best = Math.max(best, (Math.atan2(terrain.at(-Math.sin(a) * d, Math.cos(a) * d) - horizon.eye_height_m, d) * 180) / Math.PI);
      }
      const error = best - (horizon.elevation_deg[azimuth] ?? Number.NaN);
      expect(Math.abs(error)).toBeLessThan(0.15);
      sum += error * error;
    }
    expect(Math.sqrt(sum / 360)).toBeLessThan(0.035);
  });
});

describe("stars", () => {
  const spec = json("stars.json") as Parameters<typeof decodeStars>[0];
  const raw = file("stars.bin");
  const { directions, colours } = decodeStars(spec, new Uint8Array(raw).buffer);

  it("starts with Sirius, where it belongs", () => {
    const [ra, dec] = [(101.287 * Math.PI) / 180, (-16.716 * Math.PI) / 180];
    expect(raw.byteLength).toBeLessThan(20_000);
    expect(directions).toHaveLength(spec.count * 3);
    expect(directions[0]).toBeCloseTo(Math.cos(dec) * Math.cos(ra), 3);
    expect(directions[1]).toBeCloseTo(Math.cos(dec) * Math.sin(ra), 3);
    expect(directions[2]).toBeCloseTo(Math.sin(dec), 3);
  });

  it("goes from the brightest to the faintest", () => {
    const light = Array.from({ length: spec.count }, (_, i) => 0.2126 * (colours[i * 3] ?? 0) + 0.7152 * (colours[i * 3 + 1] ?? 0) + 0.0722 * (colours[i * 3 + 2] ?? 0));
    expect(light.every((v, i) => i === 0 || v <= (light[i - 1] ?? 0) + 1e-4)).toBe(true);
  });
});
