import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { parseLayout, type Rect } from "../../data/layout";
import { parseRegistry, registryNumber } from "../../data/registry";
import { toScene } from "../../scene/frame";
import { substationPlan } from "../../scene/substationLayout";
import { filmCues } from "../../cinema/script";
import type { RunData } from "../../data/run";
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

// Only what the reels read of a run: the clock, the sun and the times of the chapters.
const localTime = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`);
const RUN = {
  steps: 96,
  manifest: await read("runs/2026-05-26.manifest.json"),
  localTime,
  numeric: { solar_elevation_deg: localTime.map((t) => (t >= "07:00" && t < "21:30" ? 10 : -10)) },
} as unknown as RunData;

/** Volumes that a camera may never be inside of: the machines, not the yard with its gantries, which has air. */
const containerH = registryNumber(registry, "bess.container_height_m");
const around = ([e, n]: readonly [number, number], half: number): Rect => [e - half, n - half, e + half, n + half];
const solids: readonly (readonly [Rect, number])[] = [
  ...layout.bessBlocks.flatMap((b) => b.containers.map((c) => [c, containerH] as const)),
  ...layout.bessBlocks.map((b) => [around(b.skid, 1.5), containerH] as const),
  ...layout.pvBlocks.map((b) => [around(b.station, 2), 3] as const),
  ...plan.towerPoints.map((p) => [around(p, 3), registryNumber(registry, "asset.ohl_tower_height_m")] as const),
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
const covers = Object.values(film.cover);
const everyShot = [...film.opening, ...covers, ...Object.values(film.chapters).flat(), film.now, film.year];

describe("shot script", () => {
  it("has one shot for each beat of the story", () => {
    for (const c of CHAPTERS) expect(film.chapters[c.id], c.slug).toHaveLength(beatCount(c.id));
  });

  it("keeps every framing over the ground and out of the equipment", () => {
    for (const s of everyShot) {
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

  it("flies between pages and along the film without crossing the equipment", () => {
    const cues = filmCues(film, RUN);
    const flown = cues.flatMap((cue, i) => {
      const before = cues[i - 1];
      return cue.flight > 0 && before ? [[before.shot, cue.shot, cue.flight] as const] : [];
    });
    // The flight of the opening was counted twice while the cover had a reel of its own.
    expect(flown.length).toBeGreaterThanOrEqual(4);
    const pages = [...covers, film.now, film.year, shotAt({ chapter: 1, beat: 0 })];
    const turned = pages.flatMap((a) => pages.filter((b) => b !== a).map((b) => [a, b, null] as const));
    for (const [a, b, asked] of [...flown, ...turned]) {
      const from = still(end(a));
      const to = toPose(b.from);
      const seconds = asked ?? flightSeconds(from, to);
      const flight = new Flight(from, to, seconds, { lift: clearingLift(from, to, seconds, floor) });
      for (let t = 0; t <= seconds; t += 0.04) expect(inside(flight.at(t).map((m) => m[0])), `${a.name} to ${b.name} at ${t.toFixed(2)}`).toBe(false);
    }
  });
});
