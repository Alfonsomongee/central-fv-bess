import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { parseLayout } from "../data/layout";
import { parseRegistry, registryNumber } from "../data/registry";
import type { RunData } from "../data/run";
import { substationPlan } from "../scene/substationLayout";
import { buildFilm } from "../stage/camera/film";
import { chapterSpec, placeholders } from "../story/story";
import captionsEn from "./captions.en.json";
import captionsEs from "./captions.es.json";
import { coverStep, cueStep, filmCues, openingCues, reelSeconds } from "./script";

const pub = new URL("../../public/", import.meta.url);
const read = async (p: string) => JSON.parse(await readFile(new URL(p, pub), "utf8")) as unknown;
const layout = parseLayout(await read("layout/layout.json"));
const registry = parseRegistry(await read("registry/registry.json"));
const film = buildFilm(layout, substationPlan(layout, registry), registryNumber(registry, "pv.tracker_axis_height_m"));

// Only what the reels read of a run: the clock, the sun and the times of the chapters.
const steps = 96;
const manifest = (await read("runs/2026-05-26.manifest.json")) as RunData["manifest"];
const localTime = Array.from({ length: steps }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`);
const run = { steps, manifest, localTime, numeric: { solar_elevation_deg: localTime.map((t) => (t >= "07:00" && t < "21:30" ? 10 : -10)) } } as unknown as RunData;

const opening = openingCues(film, run);
const whole = filmCues(film, run);

describe("reels", () => {
  it("last 15 to 25 s the opening and a minute and a half the film", () => {
    expect(reelSeconds(opening)).toBeGreaterThanOrEqual(15);
    expect(reelSeconds(opening)).toBeLessThanOrEqual(25);
    expect(reelSeconds(whole)).toBeGreaterThanOrEqual(80);
    expect(reelSeconds(whole)).toBeLessThanOrEqual(90);
  });

  it("end the opening on the shot and at the time of the cover", () => {
    expect(opening.at(-1)?.shot).toBe(film.cover);
    expect(opening.at(-1)?.time[1]).toBe(coverStep(run));
  });

  it("never turn the clock back, and stay within the day", () => {
    let now = 0;
    for (const c of whole) {
      expect(c.time[0], c.caption).toBeGreaterThanOrEqual(now);
      expect(c.time[1], c.caption).toBeGreaterThanOrEqual(c.time[0]);
      now = c.time[1];
    }
    expect(now).toBeLessThanOrEqual(steps - 1);
  });

  it("leave each flight time to look at where it lands", () => {
    for (const c of [...opening, ...whole]) expect(c.flight, c.caption).toBeLessThanOrEqual(c.seconds);
  });

  it("caption every cue in both languages with values of its chapter", () => {
    const keys = whole.map((c) => c.caption).sort();
    expect(Object.keys(captionsEs).sort()).toEqual(keys);
    expect(Object.keys(captionsEn).sort()).toEqual(keys);
    for (const c of whole) {
      const { values } = chapterSpec(c.chapter);
      expect(values[c.figure], c.caption).toBeDefined();
      expect(placeholders(captionsEs[c.caption]).sort()).toEqual(placeholders(captionsEn[c.caption]).sort());
      for (const name of placeholders(captionsEs[c.caption])) expect(values[name], `${c.caption} ${name}`).toBeDefined();
    }
  });

  it("read the clock of a cue from its start to its end", () => {
    const [dust] = opening;
    if (!dust) throw new Error("no cue");
    expect(cueStep(dust, 0)).toBe(dust.time[0]);
    expect(cueStep(dust, 1000)).toBe(dust.time[1]);
  });
});
