import { formatQuantity } from "@vega/units";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { asyncBufferFromFile } from "hyparquet";
import { beforeAll, describe, expect, it } from "vitest";
import { parseEvent, PUBLISHED_EVENT_ID, readEventParquet, type EventData } from "../data/event";
import { parseRegistry, registryNumber, type Registry } from "../data/registry";
import { parseRun, PUBLISHED_RUN_DATE, readRunParquet, type RunData } from "../data/run";
import { sampleAzimuthDeg, sampleSignal, valueAt } from "../data/store";
import { parseYear, type YearData } from "../data/year";
import {
  BALANCE_CHAPTER,
  beatCount,
  beatText,
  CHAPTERS,
  chapterAtStep,
  chapterHeadline,
  chapterStep,
  headlineHour,
  chapterTexts,
  CLOSE_CHAPTER,
  counterfactualBeat,
  DEFAULT_CHAPTER,
  EVENT_CHAPTER,
  fillChapterText,
  hasCounterfactual,
  formatResolved,
  LAST_CHAPTER,
  neighbourBeat,
  nextChapterId,
  placeholders,
  previousChapterId,
  sunriseStep,
} from "./story";
import { yearIncome } from "./MoneyBands";
import { playbackMinutes, advancePlayhead, CHAPTER_TRANSITION_MS, ease, PLAYBACK_SPEED, stepsPerMs, transitionPlayhead } from "./playback";
import { counterfactualActive } from "./storyStore";
import { parseStoryQuery, queryTimeFromStep, serializeStoryQuery, stepFromQueryTime } from "./urlState";

const pub = new URL("../../public/", import.meta.url);
let run: RunData;
let registry: Registry;
let eventData: EventData;
let year: YearData;

/** A chapter's text with every placeholder filled, as the panel prints it. */
const filled = (text: string, id: number, locale: "es" | "en" = "es"): string =>
  fillChapterText(text, id, run, registry, eventData, year, locale)
    .map((p) => ("text" in p ? p.text : formatResolved(p.value, locale)))
    .join("");

beforeAll(async () => {
  const rows = await readRunParquet(await asyncBufferFromFile(fileURLToPath(new URL(`runs/${PUBLISHED_RUN_DATE}.parquet`, pub))));
  run = parseRun(JSON.parse(await readFile(new URL(`runs/${PUBLISHED_RUN_DATE}.manifest.json`, pub), "utf8")), rows);
  registry = parseRegistry(JSON.parse(await readFile(new URL("registry/registry.json", pub), "utf8")));
  const evRows = await readEventParquet(await asyncBufferFromFile(fileURLToPath(new URL(`runs/${PUBLISHED_EVENT_ID}.parquet`, pub))));
  eventData = parseEvent(JSON.parse(await readFile(new URL(`runs/${PUBLISHED_EVENT_ID}.manifest.json`, pub), "utf8")), evRows);
  year = parseYear(JSON.parse(await readFile(new URL("runs/year.json", pub), "utf8")));
});

describe("chapter texts", () => {
  it("has one text per chapter in each language", () => {
    for (const texts of Object.values(chapterTexts)) expect(texts).toHaveLength(CHAPTERS.length);
  });

  it("carries no digits: every figure comes from the run or the registry", () => {
    for (const texts of Object.values(chapterTexts)) {
      for (const t of texts) {
        const all = [t.title, t.body, t.headlineLabel, t.bodyCounterfactual ?? "", ...(t.points ?? []), ...(t.beats ?? []).flatMap((b) => [b.title, b.body, b.headlineLabel])].join(" ");
        expect(all).not.toMatch(/\d/);
      }
    }
  });

  it("uses exactly the placeholders each chapter defines, the same in ES and EN", () => {
    for (const c of CHAPTERS) {
      const es = chapterTexts.es[c.id];
      const en = chapterTexts.en[c.id];
      const esBody = placeholders(es?.body ?? "").sort();
      const esCf = placeholders(es?.bodyCounterfactual ?? "").sort();
      const esPoints = placeholders([...(es?.points ?? []), ...(es?.beats ?? []).map((b) => b.body)].join(" ")).sort();
      expect(placeholders(en?.body ?? "").sort()).toEqual(esBody);
      expect(placeholders(en?.bodyCounterfactual ?? "").sort()).toEqual(esCf);
      expect(placeholders([...(en?.points ?? []), ...(en?.beats ?? []).map((b) => b.body)].join(" ")).sort()).toEqual(esPoints);
      // Every value defined is used: in the text, as the headline, or by the panel itself (`extra`).
      const headlines = [c.headline, ...(c.beats ?? []), c.counterfactualHeadline].filter((h): h is string => h !== null && h !== undefined);
      expect([...new Set([...esBody, ...esCf, ...esPoints, ...headlines, ...(c.extra ?? [])])].sort()).toEqual(
        [...Object.keys(c.values), ...Object.keys(c.dates ?? {})].sort(),
      );
    }
  });

  it("offers the counterfactual comparator only at noon, with text in both languages", () => {
    expect(CHAPTERS.filter((c) => hasCounterfactual(c.id)).map((c) => c.id)).toEqual([2]);
    for (const c of CHAPTERS) {
      for (const texts of Object.values(chapterTexts)) {
        const tx = texts[c.id];
        expect(tx?.bodyCounterfactual !== undefined).toBe(hasCounterfactual(c.id));
        expect(tx?.headlineLabelCounterfactual !== undefined).toBe(hasCounterfactual(c.id));
        if (tx?.bodyCounterfactual === undefined) continue;
        expect(filled(tx.bodyCounterfactual, c.id)).not.toMatch(/[{}]/);
      }
    }
  });

  it("shows the counterfactual only in its chapters and never while the day plays", () => {
    expect(counterfactualActive({ counterfactual: true, chapter: 2, playing: false, equipment: null })).toBe(true);
    for (const other of [1, 3, BALANCE_CHAPTER, CLOSE_CHAPTER]) {
      expect(counterfactualActive({ counterfactual: true, chapter: other, playing: false, equipment: null })).toBe(false);
    }
    expect(counterfactualActive({ counterfactual: true, chapter: 2, playing: true, equipment: null })).toBe(false);
    expect(counterfactualActive({ counterfactual: false, chapter: 2, playing: false, equipment: null })).toBe(false);
    expect(counterfactualActive({ counterfactual: true, chapter: 2, playing: false, equipment: "BESS-B01" })).toBe(false);
  });

  it("reads the counterfactual headline from the PV-only series and KPIs", () => {
    const midday = chapterHeadline(2, run, registry, null, true);
    const step = chapterStep(run, 2);
    expect(midday?.value).toBe(run.numeric.pv_only_p_pv_curtailed_mw[step]);
    // Without the comparator the chapter keeps its own headline.
    for (const id of [1, 3, BALANCE_CHAPTER]) {
      expect(chapterHeadline(id, run, registry, null, true, year)).toEqual(
        chapterHeadline(id, run, registry, null, false, year),
      );
    }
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
      for (const [locale, texts] of Object.entries(chapterTexts) as ["es" | "en", (typeof chapterTexts)["es"]][]) {
        const parts = fillChapterText(texts[c.id]?.body ?? "", c.id, run, registry, eventData, year, locale);
        expect(filled(texts[c.id]?.body ?? "", c.id, locale)).not.toMatch(/[{}]/);
        for (const p of parts) if ("value" in p) expect(Number.isFinite(p.value.value)).toBe(true);
      }
    }
  });
});

describe("chapter times and headlines", () => {
  it("tells the four steps of the day in time order at the manifest's local times", () => {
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

  it("maps a time step to the last step of the day (1–4) that has started", () => {
    expect(chapterAtStep(run, 0)).toBe(DEFAULT_CHAPTER);
    const timed = CHAPTERS.filter((c) => c.manifestKey !== null);
    for (const c of timed) {
      expect(chapterAtStep(run, chapterStep(run, c.id))).toBe(c.id);
    }
    expect(chapterAtStep(run, run.steps - 1)).toBe(timed.at(-1)?.id);
  });

  it("takes the morning headline from the grid connection at 09:00 (P > 0 towards the grid)", () => {
    const h = chapterHeadline(1, run, registry);
    expect(h?.value).toBe(valueAt(run, "p_poi_mw", chapterStep(run, 1)));
    expect(h?.value ?? 0).toBeGreaterThan(0);
  });

  it("takes the midday headline from the run: the battery charges (p_bess_mw < 0)", () => {
    const h = chapterHeadline(2, run, registry);
    expect(h?.value).toBeCloseTo(-valueAt(run, "p_bess_mw", chapterStep(run, 2)), 9);
    expect(h?.value ?? 0).toBeGreaterThan(0);
  });

  it("takes the night headline from the run: the battery discharges (p_bess_mw > 0)", () => {
    const h = chapterHeadline(3, run, registry);
    expect(h?.value).toBe(valueAt(run, "p_bess_mw", chapterStep(run, 3)));
    expect(h?.value ?? 0).toBeGreaterThan(0);
  });

  it("knows the hour of a figure that is a reading, and none for a size or a sum", () => {
    expect(headlineHour(2, run)).toBe(run.localTime[chapterStep(run, 2)]);
    expect(headlineHour(3, run, false, 1)).toBeNull();
    expect(headlineHour(BALANCE_CHAPTER, run)).toBeNull();
  });

  it("takes the balance headline from the manifest and the closing one from the year", () => {
    const { hybrid_revenue_eur: withBess, pv_only_revenue_eur: without } = run.manifest.kpis;
    expect(chapterHeadline(BALANCE_CHAPTER, run, registry)?.value).toBeCloseTo((withBess ?? 0) - (without ?? 0), 6);
    expect(chapterHeadline(CLOSE_CHAPTER, run, registry, null, false, year)?.value).toBe(year.kpis.bess_added_revenue_eur);
    expect(() => chapterHeadline(CLOSE_CHAPTER, run, registry)).toThrow(RangeError);
  });

  it("takes the event headline from its manifest (marked illustrative)", () => {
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
  const blank = { chapter: null, t: null, eq: null };

  it("reads paso, anexo, t and eq (including underscores matching equipment.schema.json)", () => {
    expect(parseStoryQuery("?paso=2&t=13:15&eq=BESS-B07")).toEqual({ ...blank, chapter: 2, t: "13:15", eq: "BESS-B07" });
    expect(parseStoryQuery("?paso=cierre")).toEqual({ ...blank, chapter: CLOSE_CHAPTER });
    expect(parseStoryQuery("?anexo=red")).toEqual({ ...blank, chapter: EVENT_CHAPTER });
    expect(parseStoryQuery("?eq=AUX_01")).toEqual({ ...blank, eq: "AUX_01" });
    expect(parseStoryQuery("?paso=2&cf=1")).toEqual({ ...blank, chapter: 2, beat: 2, cf: true });
    expect(parseStoryQuery("?paso=2&cf=yes")).toEqual({ ...blank, chapter: 2, dirty: true });
    expect(serializeStoryQuery({ chapter: 4, t: "23:45", eq: null, cf: true })).toBe("paso=4&t=23:45&cf=1");
  });

  it("writes the closing as paso=cierre, the annex as anexo=red and the intro as nothing", () => {
    expect(serializeStoryQuery({ ...blank, chapter: CLOSE_CHAPTER })).toBe("paso=cierre");
    expect(serializeStoryQuery({ ...blank, chapter: EVENT_CHAPTER })).toBe("anexo=red");
    expect(serializeStoryQuery({ ...blank, chapter: 0 })).toBe("");
  });

  it.each([
    ["?cap=1", 1],
    ["?cap=2", 1],
    ["?cap=3", 2],
    ["?cap=4", 3],
    ["?cap=5", BALANCE_CHAPTER],
    ["?cap=6", EVENT_CHAPTER],
  ])("redirects the old link %s to its new step", (search, chapter) => {
    expect(parseStoryQuery(search)).toEqual({ ...blank, chapter, legacy: true });
  });

  it("sends the old overview (cap=0) to the intro", () => {
    expect(parseStoryQuery("?cap=0&t=10:00")).toEqual({ ...blank, toIntro: true, legacy: true });
  });

  it("keeps eq of an old link, drops its t, and keeps cf only for the old midday", () => {
    expect(parseStoryQuery("?cap=3&t=13:15&eq=BESS-B07&cf=1")).toEqual({
      ...blank,
      chapter: 2,
      beat: 2,
      eq: "BESS-B07",
      cf: true,
      legacy: true,
    });
    expect(parseStoryQuery("?cap=5&t=23:45&cf=1")).toEqual({ ...blank, chapter: BALANCE_CHAPTER, legacy: true });
    expect(parseStoryQuery("?cap=4&cf=1")).toEqual({ ...blank, chapter: 3, legacy: true });
  });

  it("prefers the new parameters over an old one", () => {
    expect(parseStoryQuery("?cap=3&paso=1")).toEqual({ ...blank, chapter: 1 });
    expect(parseStoryQuery("?cap=3&anexo=red")).toEqual({ ...blank, chapter: EVENT_CHAPTER });
  });

  it("matches registry_hash between the published run manifest and registry.json", () => {
    expect(run.manifest.registry_hash).toBe(registry.registryHash);
  });

  it("ignores malformed or out-of-range fields and flags them as dirty to clean the address bar", () => {
    expect(parseStoryQuery("?paso=9&t=25:00&eq=<script>")).toEqual({ ...blank, dirty: true });
    expect(parseStoryQuery("?paso=0&anexo=tren&t=7:5")).toEqual({ ...blank, dirty: true });
    expect(parseStoryQuery("?cap=9&cap=-1")).toEqual({ ...blank, dirty: true });
    expect(parseStoryQuery("?paso=2&cf=2")).toEqual({ ...blank, chapter: 2, dirty: true });
    expect(parseStoryQuery("?paso=2&extra=1")).toEqual({ ...blank, chapter: 2, dirty: true });
    expect(parseStoryQuery("?paso=2&quality=video")).toEqual({ ...blank, chapter: 2 });
    expect(parseStoryQuery("")).toEqual(blank);
  });

  it("reads and writes the shot of a step, and only the ones it has", () => {
    expect(parseStoryQuery("?paso=1&plano=3")).toEqual({ ...blank, chapter: 1, beat: 2 });
    expect(serializeStoryQuery({ ...blank, chapter: 1, beat: 2 })).toBe("paso=1&plano=3");
    expect(serializeStoryQuery({ ...blank, chapter: 1, beat: 0 })).toBe("paso=1");
    for (const wrong of ["?paso=4&plano=2", "?paso=1&plano=4", "?paso=1&plano=1", "?paso=1&plano=x"]) {
      const q = parseStoryQuery(wrong);
      expect(q.beat, wrong).toBeUndefined();
      expect(q.dirty, wrong).toBe(true);
    }
  });

  it("round-trips through serialize", () => {
    for (const chapter of [1, 2, 3, BALANCE_CHAPTER, CLOSE_CHAPTER, EVENT_CHAPTER]) {
      const q = { chapter, t: "22:00", eq: "PV-B12" };
      expect(parseStoryQuery(`?${serializeStoryQuery(q)}`)).toEqual(q);
    }
    expect(serializeStoryQuery(blank)).toBe("");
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

  it("moves to a chapter within 3 s, from rest to rest and without overshoot", () => {
    expect(CHAPTER_TRANSITION_MS).toBeLessThanOrEqual(3000);
    expect(transitionPlayhead(16, 56, 0)).toBe(16);
    expect(transitionPlayhead(16, 56, CHAPTER_TRANSITION_MS)).toBe(56);
    let prev = 16;
    for (let ms = 0; ms <= CHAPTER_TRANSITION_MS; ms += 50) {
      const s = transitionPlayhead(16, 56, ms);
      expect(s).toBeGreaterThanOrEqual(prev);
      expect(s).toBeLessThanOrEqual(56);
      prev = s;
    }
    expect(ease(2)).toBe(1);
    expect(ease(0.01)).toBeLessThan(1e-4);
    expect(transitionPlayhead(16, 20, CHAPTER_TRANSITION_MS / 2)).toBeCloseTo(18, 6);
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

describe("the tour is four steps, a closing and an annex (ADR 0032)", () => {
  it("numbers the steps of the day 1–4 and puts the closing after them and the annex outside", () => {
    expect(CHAPTERS.map((c) => c.slug)).toEqual(["intro", "morning", "noon", "night", "balance", "close", "annex"]);
    expect(BALANCE_CHAPTER).toBe(4);
    expect(LAST_CHAPTER).toBe(CLOSE_CHAPTER);
    expect(EVENT_CHAPTER).toBe(CLOSE_CHAPTER + 1);
  });

  it("walks the steps with next/previous and never reaches the annex by walking", () => {
    expect(nextChapterId(DEFAULT_CHAPTER)).toBe(2);
    expect(nextChapterId(BALANCE_CHAPTER)).toBe(CLOSE_CHAPTER);
    expect(nextChapterId(CLOSE_CHAPTER)).toBe(CLOSE_CHAPTER);
    expect(nextChapterId(EVENT_CHAPTER)).toBe(EVENT_CHAPTER);
    expect(previousChapterId(DEFAULT_CHAPTER)).toBe(DEFAULT_CHAPTER);
    expect(previousChapterId(CLOSE_CHAPTER)).toBe(BALANCE_CHAPTER);
    expect(previousChapterId(EVENT_CHAPTER)).toBe(CLOSE_CHAPTER);
  });

  it("tells the steps at 09:00, 14:00, 22:00 and the balance at the end of the day", () => {
    const at = (id: number) => run.localTime[chapterStep(run, id)];
    expect([at(1), at(2), at(3)]).toEqual(["09:00", "14:00", "22:00"]);
    expect(chapterStep(run, BALANCE_CHAPTER)).toBe(run.steps - 1);
    // The closing and the annex keep the scene where the day left it.
    expect(chapterStep(run, CLOSE_CHAPTER)).toBe(chapterStep(run, BALANCE_CHAPTER));
    expect(chapterStep(run, EVENT_CHAPTER)).toBe(chapterStep(run, 3));
  });

  it("never prints a figure twice: the big number is not also in the paragraph", () => {
    for (const c of CHAPTERS) {
      if (c.headline === null) continue;
      for (const texts of Object.values(chapterTexts)) {
        const tx = texts[c.id];
        expect(placeholders(tx?.body ?? ""), `${c.slug} body`).not.toContain(c.headline);
        if (c.counterfactualHeadline !== undefined) {
          expect(placeholders(tx?.bodyCounterfactual ?? ""), `${c.slug} counterfactual`).not.toContain(
            c.counterfactualHeadline,
          );
        }
      }
    }
  });

  it("states in each paragraph only what the published day shows", () => {
    const at = (id: number) => chapterStep(run, id);
    const soc = (id: number) => valueAt(run, "soc_pct", id);
    // Morning: the battery has already sold part of what it kept overnight.
    const pre = stepFromQueryTime(run, run.manifest.chapters["1_pre_dawn_local"] ?? "");
    expect(soc(at(1))).toBeLessThan(soc(pre));
    expect(valueAt(run, "p_pv_mw", at(1))).toBeGreaterThan(0);
    // Noon: price at or below zero, battery charging, part of the sun still curtailed.
    expect(valueAt(run, "price_es_eur_per_mwh", at(2))).toBeLessThanOrEqual(0);
    expect(valueAt(run, "p_bess_mw", at(2))).toBeLessThan(0);
    expect(valueAt(run, "p_pv_curtailed_market_mw", at(2))).toBeGreaterThan(0);
    // Night: no sun, battery discharging, price above what it paid on average.
    expect(valueAt(run, "p_pv_mw", at(3))).toBe(0);
    expect(valueAt(run, "p_bess_mw", at(3))).toBeGreaterThan(0);
    const k = run.manifest.kpis;
    expect(k.bess_avg_discharge_price_eur_per_mwh ?? 0).toBeGreaterThan(k.bess_avg_charge_price_eur_per_mwh ?? 0);
    // Balance and closing: the battery adds income, in the day and in the year.
    expect(k.hybrid_revenue_eur ?? 0).toBeGreaterThan(k.pv_only_revenue_eur ?? 0);
    expect(year.kpis.revenue_eur).toBeGreaterThan(year.kpis.pv_only_revenue_eur);
  });

  it("fills the closing with the year's revenue, its counterfactual and the period it covers", () => {
    const es = filled(chapterTexts.es[CLOSE_CHAPTER]?.body ?? "", CLOSE_CHAPTER);
    const income = yearIncome(run, registry, year);
    expect(income.withBattery.value).toBe(year.kpis.revenue_eur);
    expect(income.without.value).toBe(year.kpis.pv_only_revenue_eur);
    expect(income.shortPct).toBeCloseTo((year.kpis.pv_only_revenue_eur / year.kpis.revenue_eur) * 100, 9);
    expect(es).toContain("2025");
    expect(es).toContain("2026");
    const en = filled(chapterTexts.en[CLOSE_CHAPTER]?.body ?? "", CLOSE_CHAPTER, "en");
    expect(en).toMatch(/December 1, 2025|1 December 2025/);
  });

  it("tells every beat with its own figure, title and sentence, in both languages", () => {
    for (const c of CHAPTERS.filter((x) => x.id >= DEFAULT_CHAPTER)) {
      for (let beat = 0; beat < beatCount(c.id); beat++) {
        const figure = chapterHeadline(c.id, run, registry, eventData, false, year, beat);
        expect(figure, `${c.slug} ${String(beat)}`).not.toBeNull();
        for (const locale of ["es", "en"] as const) {
          const text = beatText(c.id, beat, locale);
          expect(text.title.length).toBeGreaterThan(5);
          expect(text.headlineLabel.length).toBeGreaterThan(3);
          expect(filled(text.body, c.id, locale)).not.toMatch(/[{}]/);
          const name = beat === 0 ? c.headline : c.beats?.[beat - 1];
          expect(placeholders(text.body)).not.toContain(name);
        }
      }
      expect(chapterTexts.es[c.id]?.beats?.length ?? 0).toBe(c.beats?.length ?? 0);
      expect(() => beatText(c.id, beatCount(c.id), "es")).toThrow();
    }
  });

  it("states in the beats only what the published day shows", () => {
    const at = (id: number) => chapterStep(run, id);
    // Tilted in the morning and almost flat at midday.
    expect(Math.abs(valueAt(run, "tracker_angle_deg", at(1)))).toBeGreaterThan(40);
    expect(Math.abs(valueAt(run, "tracker_angle_deg", at(2)))).toBeLessThan(6);
    // At midday the battery takes all it can: its rated power.
    expect(-valueAt(run, "p_bess_mw", at(2))).toBeCloseTo(registryNumber(registry, "bess.power_mw"), 1);
    // Without it the whole field stops.
    expect(valueAt(run, "pv_only_p_pv_curtailed_mw", at(2))).toBeCloseTo(valueAt(run, "p_pv_ac_available_mw", at(2)), 6);
    // At night less reaches the grid than what the battery delivers.
    expect(valueAt(run, "p_poi_mw", at(3))).toBeLessThan(valueAt(run, "p_bess_mw", at(3)));
  });

  it("walks beat by beat through the chapters and stops at both ends", () => {
    const seen = [];
    for (let p: ReturnType<typeof neighbourBeat> = { chapter: DEFAULT_CHAPTER, beat: 0 }; p; p = neighbourBeat(p, 1)) seen.push(`${String(p.chapter)}.${String(p.beat)}`);
    expect(seen).toEqual(["1.0", "1.1", "1.2", "2.0", "2.1", "2.2", "3.0", "3.1", "3.2", "4.0", "5.0"]);
    expect(neighbourBeat({ chapter: 2, beat: 0 }, -1)).toEqual({ chapter: 1, beat: 2 });
    expect(neighbourBeat({ chapter: DEFAULT_CHAPTER, beat: 0 }, -1)).toBeNull();
    expect(counterfactualBeat(2)).toBe(2);
  });
});

describe("the cover (T12)", () => {
  it("answers with the day's income with and without the battery, both from the run", () => {
    for (const locale of ["es", "en"] as const) {
      const text = chapterTexts[locale][0];
      if (!text) throw new Error("no cover text");
      const body = filled(text.body, 0, locale);
      const withBattery = formatQuantity(run.manifest.kpis.hybrid_revenue_eur ?? Number.NaN, "€", { digits: 0, locale });
      const without = formatQuantity(run.manifest.kpis.pv_only_revenue_eur ?? Number.NaN, "€", { digits: 0, locale });
      expect(body, locale).toContain(withBattery);
      expect(body, locale).toContain(without);
    }
  });

  it("says in one line that the plant is fictional and the prices and weather are real", () => {
    for (const locale of ["es", "en"] as const) {
      const [plant] = chapterTexts[locale][0]?.points ?? [];
      expect(plant, locale).toBeDefined();
      const line = filled(plant ?? "", 0, locale);
      expect(line).not.toMatch(/[{}]/);
      expect(line.toLowerCase()).toMatch(locale === "es" ? /ficticia/ : /fictional/);
    }
  });
});

describe("playing a day (T14)", () => {
  it("takes the time the button announces: the day over the playback speed", () => {
    expect(playbackMinutes(run.steps, run.manifest.timestep_min)).toBeCloseTo(
      ((run.steps - 1) * run.manifest.timestep_min * 60) / PLAYBACK_SPEED / 60,
      10,
    );
    // 24 h at 600 simulated seconds per second is 2.4 minutes; the day's last quarter is not played.
    expect(playbackMinutes(97, 15)).toBeCloseTo(2.4, 6);
    expect(playbackMinutes(97, 15, 1200)).toBeCloseTo(1.2, 6);
  });
});
