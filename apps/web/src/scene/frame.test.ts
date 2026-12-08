import { Euler, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { sunDirection, toScene, trackerRotationZ, fromScene } from "./frame";

/** Scene → (east, north, up), the inverse of toScene. */
const eastOf = (v: Vector3) => -v.x;

describe("scene frame (+Z north, y up, right-handed)", () => {
  it("is right-handed: east × north = up", () => {
    const [ex, ez] = toScene(1, 0);
    const [nx, nz] = toScene(0, 1);
    const east = new Vector3(ex, 0, ez);
    const north = new Vector3(nx, 0, nz);
    const up = new Vector3().crossVectors(east, north);
    expect(up.y).toBeCloseTo(1);
    expect(north.z).toBe(1);
  });

  it("tilts the modules west for a positive pvlib tracker angle", () => {
    const normal = new Vector3(0, 1, 0).applyEuler(new Euler(0, 0, trackerRotationZ(30)));
    expect(eastOf(normal)).toBeLessThan(0);
    expect(normal.y).toBeCloseTo(Math.cos(Math.PI / 6));
    const morning = new Vector3(0, 1, 0).applyEuler(new Euler(0, 0, trackerRotationZ(-30)));
    expect(eastOf(morning)).toBeGreaterThan(0);
  });

  it("puts the sun east in the morning and south at noon", () => {
    const [x, y, z] = sunDirection(90, 20);
    expect(eastOf(new Vector3(x, y, z))).toBeGreaterThan(0.9);
    const noon = sunDirection(180, 70);
    expect(noon[2]).toBeLessThan(0);
    expect(noon[1]).toBeCloseTo(Math.sin((70 * Math.PI) / 180));
    expect(Math.hypot(...noon)).toBeCloseTo(1);
  });

  it("points the modules at the sun at 09:00 of the published run", async () => {
    const { readRunParquet, parseRun, stepFromLocalTime } = await import("../data/run");
    const { asyncBufferFromFile } = await import("hyparquet");
    const { readFile } = await import("node:fs/promises");
    const { fileURLToPath } = await import("node:url");
    const dir = new URL("../../public/runs/", import.meta.url);
    const rows = await readRunParquet(await asyncBufferFromFile(fileURLToPath(new URL("2026-05-26.parquet", dir))));
    const manifest = JSON.parse(await readFile(new URL("2026-05-26.manifest.json", dir), "utf8")) as unknown;
    const run = parseRun(manifest, rows);
    const step = stepFromLocalTime(run, "09:00");
    const angle = run.numeric.tracker_angle_deg[step] ?? Number.NaN;
    const normal = new Vector3(0, 1, 0).applyEuler(new Euler(0, 0, trackerRotationZ(angle)));
    const sun = new Vector3(
      ...sunDirection(run.numeric.solar_azimuth_deg[step] ?? Number.NaN, run.numeric.solar_elevation_deg[step] ?? Number.NaN),
    );
    // A tracker follows the sun's east-west motion, so the incidence angle is small.
    expect(normal.dot(sun)).toBeGreaterThan(0.9);
  });
});

describe("fromScene", () => {
  it("inverts toScene", () => {
    for (const [e, n] of [[0, 0], [123.4, -56.7], [-3, 2000]] as const) {
      expect(fromScene(...toScene(e, n))).toEqual([e, n]);
    }
  });
});
