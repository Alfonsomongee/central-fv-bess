import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { parseLayout, type Rect } from "../../data/layout";
import { parseRegistry, registryNumber } from "../../data/registry";
import { toScene } from "../../scene/frame";
import { substationPlan } from "../../scene/substationLayout";
import { beatCount, CHAPTERS, neighbourBeat, type Place } from "../../story/story";
import { buildFilm, type FilmShot } from "./film";
import { clearingLift, Flight, flightSeconds, still, toPose, type Pose } from "./path";
import { pickBoxes } from "../pick";
import { clearance } from "./clearance";

const pub = new URL("../../../public/", import.meta.url);
const read = async (p: string) => JSON.parse(await readFile(new URL(p, pub), "utf8")) as unknown;
const layout = parseLayout(await read("layout/layout.json"));
const registry = parseRegistry(await read("registry/registry.json"));
const plan = substationPlan(layout, registry);
const film = buildFilm(layout, plan, registryNumber(registry, "pv.tracker_axis_height_m"));
const flat = (): number => 0;
const floor = clearance(pickBoxes(layout, registry, flat), flat, registryNumber(registry, "pv.tracker_axis_height_m"));

/** Volumes that a camera may never be inside of. */
const containerH = registryNumber(registry, "bess.container_height_m");
const solids: readonly (readonly [Rect, number])[] = [
  ...layout.bessBlocks.flatMap((b) => b.containers.map((c) => [c, containerH] as const)),
  [plan.trafoRect, registryNumber(registry, "asset.main_trafo_height_m")],
  [plan.gisRect, registryNumber(registry, "asset.gis_building_height_m")],
];
const inside = (pose: readonly number[]): boolean =>
  solids.some(([[e0, n0, e1, n1], h]) => {
    const [xa, za] = toScene(e0, n0);
    const [xb, zb] = toScene(e1, n1);
    const [x = 0, y = 0, z = 0] = pose;
    return y < h && x > Math.min(xa, xb) && x < Math.max(xa, xb) && z > Math.min(za, zb) && z < Math.max(za, zb);
  });

const shotAt = ({ chapter, beat }: Place): FilmShot => {
  const s = film.chapters[chapter]?.[beat];
  if (!s) throw new Error(`no shot ${String(chapter)}.${String(beat)}`);
  return s;
};
const end = (s: FilmShot): Pose => toPose(s.to ?? s.from);

describe("shot script", () => {
  it("has one shot for each beat of the story", () => {
    for (const c of CHAPTERS) expect(film.chapters[c.id], c.slug).toHaveLength(beatCount(c.id));
  });

  it("keeps every framing over the ground and out of the equipment", () => {
    for (const s of Object.values(film.chapters).flat()) {
      for (const f of [s.from, s.to ?? s.from]) {
        expect(f.position[1], s.name).toBeGreaterThan(0.3);
        expect(f.focalMm, s.name).toBeGreaterThanOrEqual(18);
        expect(f.focalMm, s.name).toBeLessThanOrEqual(135);
        expect(inside(f.position), s.name).toBe(false);
      }
      const drift = new Flight(still(toPose(s.from)), end(s), 1);
      for (let t = 0; t <= 1; t += 0.05) expect(inside(drift.at(t).map((m) => m[0])), s.name).toBe(false);
    }
  });

  it("flies from each beat to the next without crossing the equipment", () => {
    for (let p: Place | null = { chapter: 1, beat: 0 }; p; p = neighbourBeat(p, 1)) {
      const next = neighbourBeat(p, 1);
      if (!next) break;
      for (const [a, b] of [[shotAt(p), shotAt(next)], [shotAt(next), shotAt(p)]] as const) {
        const from = still(end(a));
        const to = toPose(b.from);
        const seconds = flightSeconds(from, to);
        const flight = new Flight(from, to, seconds, { lift: clearingLift(from, to, seconds, floor) });
        for (let t = 0; t <= seconds; t += 0.04) expect(inside(flight.at(t).map((m) => m[0])), `${a.name} to ${b.name} at ${t.toFixed(2)}`).toBe(false);
      }
    }
  });
});
