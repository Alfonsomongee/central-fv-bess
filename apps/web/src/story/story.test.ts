import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { asyncBufferFromFile } from "hyparquet";
import { beforeAll, describe, expect, it } from "vitest";
import { parseEvent, PUBLISHED_EVENT_ID, readEventParquet, type EventData } from "../data/event";
import { parseRegistry, type Registry } from "../data/registry";
import { parseRun, PUBLISHED_RUN_DATE, readRunParquet, type RunData } from "../data/run";
import { sampleAzimuthDeg, sampleSignal, valueAt } from "../data/store";
import {
  CHAPTERS,
  chapterAtStep,
  chapterHeadline,
  chapterStep,
  chapterTexts,
  DEFAULT_CHAPTER,
  EVENT_CHAPTER,
  fillChapterText,
  flowsVisible,
  hasCounterfactual,
  formatResolved,
  placeholders,
  sunriseStep,
} from "./story";
import { advancePlayhead, CHAPTER_TRANSITION_MS, easeOut, PLAYBACK_SPEED, stepsPerMs, transitionPlayhead, transitionStep } from "./playback";
import { counterfactualActive } from "./storyStore";
import { parseStoryQuery, queryTimeFromStep, serializeStoryQuery, stepFromQueryTime } from "./urlState";

const pub = new URL("../../public/", import.meta.url);
let run: RunData;
let registry: Registry;
let eventData: EventData;

beforeAll(async () => {
  const rows = await readRunParquet(await asyncBufferFromFile(fileURLToPath(new URL(`runs/${PUBLISHED_RUN_DATE}.parquet`, pub))));
  run = parseRun(JSON.parse(await readFile(new URL(`runs/${PUBLISHED_RUN_DATE}.manifest.json`, pub), "utf8")), rows);
  registry = parseRegistry(JSON.parse(await readFile(new URL("registry/registry.json", pub), "utf8")));
  const evRows = await readEventParquet(await asyncBufferFromFile(fileURLToPath(new URL(`runs/${PUBLISHED_EVENT_ID}.parquet`, pub))));
  eventData = parseEvent(JSON.parse(await readFile(new URL(`runs/${PUBLISHED_EVENT_ID}.manifest.json`, pub), "utf8")), evRows);
});

describe("chapter texts", () => {
  it("has one text per chapter in each language", () => {
    for (const texts of Object.values(chapterTexts)) expect(texts).toHaveLength(CHAPTERS.length);
  });

  it("carries no digits: every figure comes from the run or the registry", () => {
    for (const texts of Object.values(chapterTexts)) {
      for (const t of texts) expect(`${t.title} ${t.body} ${t.headlineLabel}`).not.toMatch(/\d/);
    }
  });

  it("uses exactly the placeholders each chapter defines, the same in ES and EN", () => {
    for (const c of CHAPTERS) {
      const es = chapterTexts.es[c.id];
      const en = chapterTexts.en[c.id];
      const esBody = placeholders(es?.body ?? "").sort();
      const esCf = placeholders(es?.bodyCounterfactual ?? "").sort();
      expect(placeholders(en?.body ?? "").sort()).toEqual(esBody);
      expect(placeholders(en?.bodyCounterfactual ?? "").sort()).toEqual(esCf);
      expect([...new Set([...esBody, ...esCf])].sort()).toEqual(Object.keys(c.values).sort());
    }
  });

  it("offers the counterfactual comparator only in chapters 3 and 5, with text in both languages", () => {
    expect(CHAPTERS.filter((c) => hasCounterfactual(c.id)).map((c) => c.id)).toEqual([3, 5]);
    for (const c of CHAPTERS) {
      for (const texts of Object.values(chapterTexts)) {
        const tx = texts[c.id];
        expect(tx?.bodyCounterfactual !== undefined).toBe(hasCounterfactual(c.id));
        expect(tx?.headlineLabelCounterfactual !== undefined).toBe(hasCounterfactual(c.id));
        if (tx?.bodyCounterfactual === undefined) continue;
        const parts = fillChapterText(tx.bodyCounterfactual, c.id, run, registry, eventData);
        expect(parts.map((p) => ("text" in p ? p.text : formatResolved(p.value, "es"))).join("")).not.toMatch(/[{}]/);
      }
    }
  });

  it("shows the counterfactual only in its chapters and never while the day plays", () => {
    expect(counterfactualActive({ counterfactual: true, chapter: 3, playing: false, equipment: null })).toBe(true);
    expect(counterfactualActive({ counterfactual: true, chapter: 5, playing: false, equipment: null })).toBe(true);
    expect(counterfactualActive({ counterfactual: true, chapter: 4, playing: false, equipment: null })).toBe(false);
    expect(counterfactualActive({ counterfactual: true, chapter: 3, playing: true, equipment: null })).toBe(false);
    expect(counterfactualActive({ counterfactual: false, chapter: 3, playing: false, equipment: null })).toBe(false);
    expect(counterfactualActive({ counterfactual: true, chapter: 3, playing: false, equipment: "BESS-B01" })).toBe(false);
  });

  it("reads the counterfactual headline from the PV-only series and KPIs", () => {
    const midday = chapterHeadline(3, run, registry, null, true);
    const step = chapterStep(run, 3);
    expect(midday?.value).toBe(run.numeric.pv_only_p_pv_curtailed_mw[step]);
    expect(chapterHeadline(5, run, registry, null, true)?.value).toBe(run.manifest.kpis.pv_only_curtailed_mwh);
    // Without the comparator the chapter keeps its own headline.
    expect(chapterHeadline(4, run, registry, null, true)).toEqual(chapterHeadline(4, run, registry, null, false));
  });

  it("labels the headline only when the chapter has one", () => {
    for (const c of CHAPTERS) {
      for (const texts of Object.values(chapterTexts)) {
        expect((texts[c.id]?.headlineLabel ?? "") !== "").toBe(c.headline !== null);
      }
    }
  });

  it("fills every placeholder with a finite value from the run, event or registry", () => {
    for (const c of CHAPTERS) {
      for (const texts of Object.values(chapterTexts)) {
        const parts = fillChapterText(texts[c.id]?.body ?? "", c.id, run, registry, eventData);
        const out = parts.map((p) => ("text" in p ? p.text : formatResolved(p.value, "es"))).join("");
        expect(out).not.toMatch(/[{}]/);
        for (const p of parts) if ("value" in p) expect(Number.isFinite(p.value.value)).toBe(true);
      }
    }
  });
});

describe("chapter times and headlines", () => {
  it("tells chapters 1–5 in time order at the manifest's local times", () => {
    const steps = CHAPTERS.filter((c) => c.manifestKey !== null).map((c) => chapterStep(run, c.id));
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    for (const c of CHAPTERS) {
      if (c.manifestKey === null) continue;
      expect(run.localTime[chapterStep(run, c.id)]).toBe(run.manifest.chapters[c.manifestKey]);
    }
  });

  it("opens the intro at the first quarter with the sun up", () => {
    const s = sunriseStep(run);
    expect(valueAt(run, "solar_elevation_deg", s)).toBeGreaterThan(0);
    expect(valueAt(run, "solar_elevation_deg", s - 1)).toBeLessThanOrEqual(0);
  });

  it("maps a time step to the last day chapter (1–5) that has started", () => {
    expect(chapterAtStep(run, 0)).toBe(DEFAULT_CHAPTER);
    const timed = CHAPTERS.filter((c) => c.manifestKey !== null);
    for (const c of timed) {
      expect(chapterAtStep(run, chapterStep(run, c.id))).toBe(c.id);
    }
    expect(chapterAtStep(run, run.steps - 1)).toBe(timed.at(-1)?.id);
  });

  it("takes the midday headline from the run: the battery charges (p_bess_mw < 0)", () => {
    const h = chapterHeadline(3, run, registry);
    expect(h?.value).toBeCloseTo(-valueAt(run, "p_bess_mw", chapterStep(run, 3)), 9);
    expect(h?.value ?? 0).toBeGreaterThan(0);
  });

  it("takes the balance and event headlines from their manifests (event marked illustrative)", () => {
    expect(chapterHeadline(5, run, registry)?.value).toBe(run.manifest.kpis.bess_discharged_mwh);
    const evH = chapterHeadline(EVENT_CHAPTER, run, registry, eventData);
    expect(evH?.value).toBe(eventData.manifest.kpis.p_bess_gfm_delta_mw);
    expect(evH?.illustrative).toBe(true);
    expect(chapterHeadline(0, run, registry)).toBeNull();
  });

  it("never prints a negative zero", () => {
    const tiny = { value: -0.39, unit: "€/MWh", digits: 0, illustrative: false } as const;
    expect(formatResolved(tiny, "es")).toBe(formatResolved({ ...tiny, value: 0 }, "es"));
  });
});

describe("URL state", () => {
  it("reads cap, t and eq (including underscores matching equipment.schema.json)", () => {
    expect(parseStoryQuery("?cap=3&t=13:15&eq=BESS-B07")).toEqual({ cap: 3, t: "13:15", eq: "BESS-B07" });
    expect(parseStoryQuery("?eq=AUX_01")).toEqual({ cap: null, t: null, eq: "AUX_01" });
    expect(parseStoryQuery("?cap=3&cf=1")).toEqual({ cap: 3, t: null, eq: null, cf: true });
    expect(parseStoryQuery("?cap=3&cf=yes")).toEqual({ cap: 3, t: null, eq: null });
    expect(serializeStoryQuery({ cap: 5, t: "23:45", eq: null, cf: true })).toBe("cap=5&t=23:45&cf=1");
  });

  it("matches registry_hash between the published run manifest and registry.json", () => {
    expect(run.manifest.registry_hash).toBe(registry.registryHash);
  });

  it("ignores malformed or out-of-range fields instead of failing", () => {
    expect(parseStoryQuery("?cap=9&t=25:00&eq=<script>")).toEqual({ cap: null, t: null, eq: null });
    expect(parseStoryQuery("?cap=-1&t=7:5")).toEqual({ cap: null, t: null, eq: null });
    expect(parseStoryQuery("")).toEqual({ cap: null, t: null, eq: null });
  });

  it("round-trips through serialize", () => {
    const s = { cap: 4, t: "22:00", eq: "PV-B12" };
    expect(serializeStoryQuery(s)).toBe("cap=4&t=22:00&eq=PV-B12");
    expect(parseStoryQuery(`?${serializeStoryQuery(s)}`)).toEqual(s);
    expect(serializeStoryQuery({ cap: null, t: null, eq: null })).toBe("");
  });

  it("maps local time to steps and back, snapping to the nearest quarter", () => {
    const s = stepFromQueryTime(run, "13:15");
    expect(queryTimeFromStep(run, s)).toBe("13:15");
    expect(queryTimeFromStep(run, stepFromQueryTime(run, "13:22"))).toBe("13:15");
    expect(queryTimeFromStep(run, stepFromQueryTime(run, "23:59"))).toBe(run.localTime.at(-1));
  });
});

describe("playback", () => {
  it("plays a whole day in 24 h / 600 = 2.4 min", () => {
    const dayMs = (24 * 3600 * 1000) / PLAYBACK_SPEED;
    expect(dayMs).toBe(144_000);
    expect(stepsPerMs(run.manifest.timestep_min) * dayMs).toBeCloseTo(run.steps, 9);
  });

  it("advances and stops at the last step", () => {
    const quarterMs = 1 / stepsPerMs(run.manifest.timestep_min);
    expect(advancePlayhead(10, quarterMs, run.manifest.timestep_min, run.steps)).toEqual({ position: 11, ended: false });
    expect(advancePlayhead(run.steps - 1.2, quarterMs, run.manifest.timestep_min, run.steps)).toEqual({
      position: run.steps - 1,
      ended: true,
    });
    expect(advancePlayhead(5, -100, run.manifest.timestep_min, run.steps).position).toBe(5);
  });

  it("moves to a chapter within 1.5 s, without overshoot", () => {
    expect(CHAPTER_TRANSITION_MS).toBeLessThanOrEqual(1500);
    expect(transitionStep(16, 56, 0)).toBe(16);
    expect(transitionStep(16, 56, CHAPTER_TRANSITION_MS)).toBe(56);
    let prev = 16;
    for (let ms = 0; ms <= CHAPTER_TRANSITION_MS; ms += 50) {
      const s = transitionStep(16, 56, ms);
      expect(s).toBeGreaterThanOrEqual(prev);
      expect(s).toBeLessThanOrEqual(56);
      prev = s;
    }
    expect(easeOut(2)).toBe(1);
    expect(transitionPlayhead(16, 20, CHAPTER_TRANSITION_MS / 2)).toBeGreaterThan(18);
    expect(transitionPlayhead(16, 20, CHAPTER_TRANSITION_MS / 2)).toBeLessThan(20);
  });

  it("interpolates run signals and wraps solar azimuth along the shortest arc", () => {
    const s = sunriseStep(run);
    const mid = sampleSignal(run, "solar_elevation_deg", s + 0.5);
    const expected = (valueAt(run, "solar_elevation_deg", s) + valueAt(run, "solar_elevation_deg", s + 1)) / 2;
    expect(mid).toBeCloseTo(expected, 9);
    const azMid = sampleAzimuthDeg(run, s + 0.5);
    expect(azMid).toBeGreaterThanOrEqual(0);
    expect(azMid).toBeLessThan(360);
  });
});

describe("power-flow layer visibility (PRODUCT §3.3, PRE_LAUNCH_AUDIT 1.2)", () => {
  it("is on only in the chapters that need it, or while the day plays", () => {
    const withFlows = CHAPTERS.filter((c) => flowsVisible(c.id, false)).map((c) => c.id);
    expect(withFlows).toEqual([3, 4, EVENT_CHAPTER]);
    expect(CHAPTERS.every((c) => flowsVisible(c.id, true))).toBe(true);
    expect(flowsVisible(99, false)).toBe(false);
  });
});
