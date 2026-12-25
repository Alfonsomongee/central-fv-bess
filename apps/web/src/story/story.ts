/**
 * The tour: a question answered in four steps of one day, a closing on the year and an annex
 * (PRODUCT §6, ADR 0032). Texts live in chapters.<lang>.json and contain no numbers: every
 * figure is a `{placeholder}` filled here from the run, the year or the registry (CLAUDE.md
 * rule 1), and formatted with @vega/units.
 */
import { formatQuantity, type Locale, type Unit } from "@vega/units";
import type { EventData, EventKpiKey } from "../data/event";
import type { Registry } from "../data/registry";
import type { NumericSignal, RunData } from "../data/run";
import { stepFromLocalTime } from "../data/run";
import { clampStep, valueAt } from "../data/store";
import type { YearData, YearKpi } from "../data/year";
import chaptersEn from "./chapters.en.json";
import chaptersEs from "./chapters.es.json";

/** Where a figure of a chapter comes from. Signals are read at the chapter's own step. */
export type ValueSource =
  | {
      readonly kind: "signal";
      readonly signal: NumericSignal;
      readonly negate?: boolean;
      /** The figure is a size: its direction is said in words. */
      readonly size?: boolean;
      /** Key of `manifest.chapters` to read at, instead of the chapter's own time. */
      readonly atKey?: string;
    }
  | { readonly kind: "registry"; readonly key: string }
  | { readonly kind: "kpi"; readonly key: string }
  /** Difference of two manifest KPIs (what the battery adds to the day). */
  | { readonly kind: "kpiDiff"; readonly plus: string; readonly minus: string }
  | { readonly kind: "yearKpi"; readonly key: YearKpi }
  | { readonly kind: "eventKpi"; readonly key: EventKpiKey };

export interface ValueSpec {
  readonly source: ValueSource;
  readonly unit: Unit;
  readonly digits: number;
}

export interface ChapterSpec {
  readonly id: number;
  /** Name in code and tests: «intro», the steps of the day, «close» and the «annex». */
  readonly slug: string;
  /** Key of `manifest.chapters` with the chapter's local time; null for intro, closing and annex. */
  readonly manifestKey: string | null;
  /** The closing and the annex keep the scene at the time of this other chapter. */
  readonly sameStepAs?: number;
  /** True for the annex (slow-motion RMS dynamic event, outside the 24 h timeline). */
  readonly isEvent?: boolean;
  /** Name of the value painted on the plinth in the chapter's first beat, if any. */
  readonly headline: string | null;
  /** The same for the beats that follow; the film has one shot for each (stage/camera/film.ts). */
  readonly beats?: readonly string[];
  /**
   * Headline of the counterfactual reading (PRODUCT §5: comparator «Con batería / Sin batería»). Only the
   * last beat of the chapters that define it offers the comparator.
   */
  readonly counterfactualHeadline?: string;
  readonly values: Readonly<Record<string, ValueSpec>>;
  /** Names of `values` shown outside the text: the bars of the balance, or a caption of the film. */
  readonly extra?: readonly string[];
  /** `{placeholders}` that are dates of the year's period, written in words. */
  readonly dates?: Readonly<Record<string, "start" | "end">>;
}

export interface BeatText {
  readonly title: string;
  readonly body: string;
  readonly headlineLabel: string;
}

export interface ChapterText extends BeatText {
  /** The beats after the first one. */
  readonly beats?: readonly BeatText[];
  /** Text and headline label of the counterfactual day without BESS, told in the last beat. */
  readonly bodyCounterfactual?: string;
  readonly headlineLabelCounterfactual?: string;
  /** The line of the cover that says what the plant is. */
  readonly points?: readonly string[];
}

const sig = (signal: NumericSignal, unit: Unit, digits = 0, negate = false): ValueSpec => ({
  source: { kind: "signal", signal, negate },
  unit,
  digits,
});
const sigAt = (signal: NumericSignal, unit: Unit, atKey: string, digits = 0): ValueSpec => ({
  source: { kind: "signal", signal, atKey },
  unit,
  digits,
});
const size = (signal: NumericSignal, unit: Unit, digits = 0): ValueSpec => ({
  source: { kind: "signal", signal, size: true },
  unit,
  digits,
});
const diff = (plus: string, minus: string, unit: Unit, digits = 0): ValueSpec => ({
  source: { kind: "kpiDiff", plus, minus },
  unit,
  digits,
});
const yr = (key: YearKpi, unit: Unit, digits = 0): ValueSpec => ({ source: { kind: "yearKpi", key }, unit, digits });
const reg = (key: string, unit: Unit, digits = 0): ValueSpec => ({ source: { kind: "registry", key }, unit, digits });
const kpi = (key: string, unit: Unit, digits = 0): ValueSpec => ({ source: { kind: "kpi", key }, unit, digits });
const evKpi = (key: EventKpiKey, unit: Unit, digits = 1): ValueSpec => ({ source: { kind: "eventKpi", key }, unit, digits });

export const CHAPTERS: readonly ChapterSpec[] = [
  {
    id: 0,
    slug: "intro",
    manifestKey: null,
    headline: null,
    values: {
      revenue: kpi("hybrid_revenue_eur", "€"),
      cfRevenue: kpi("pv_only_revenue_eur", "€"),
      soiling: reg("pv.dc_soiling_loss_pct", "%"),
      pvDc: reg("pv.dc_power_mwp", "MWp"),
      bessPower: reg("bess.power_mw", "MW"),
      bessEnergy: reg("bess.energy_mwh", "MWh"),
    },
    extra: ["soiling"],
  },
  {
    id: 1,
    slug: "morning",
    manifestKey: "2_sunrise_plus_2h_local",
    headline: "poiExport",
    beats: ["tilt", "mvVoltage"],
    values: {
      tilt: size("tracker_angle_deg", "°"),
      mvVoltage: reg("substation.mv_voltage_kv", "kV"),
      poiExport: sig("p_poi_mw", "MW"),
      socStart: sigAt("soc_pct", "%", "1_pre_dawn_local"),
    },
  },
  {
    id: 2,
    slug: "noon",
    manifestKey: "3_midday_charge_local",
    headline: "charge",
    beats: ["soc", "curtailed"],
    counterfactualHeadline: "cfCurtailed",
    values: {
      soc: sig("soc_pct", "%"),
      price: sig("price_es_eur_per_mwh", "€/MWh", 2),
      pvAcAvailable: sig("p_pv_ac_available_mw", "MW"),
      charge: sig("p_bess_mw", "MW", 0, true),
      curtailed: sig("p_pv_curtailed_market_mw", "MW"),
      cfCurtailed: sig("pv_only_p_pv_curtailed_mw", "MW"),
    },
    extra: ["price"],
  },
  {
    id: 3,
    slug: "night",
    manifestKey: "4_evening_discharge_local",
    headline: "discharge",
    beats: ["hvVoltage", "export"],
    extra: ["price"],
    values: {
      price: sig("price_es_eur_per_mwh", "€/MWh"),
      hvVoltage: reg("poi.voltage_kv", "kV"),
      export: sig("p_poi_mw", "MW"),
      discharge: sig("p_bess_mw", "MW"),
      sellPrice: kpi("bess_avg_discharge_price_eur_per_mwh", "€/MWh"),
      buyPrice: kpi("bess_avg_charge_price_eur_per_mwh", "€/MWh"),
    },
  },
  {
    id: 4,
    slug: "balance",
    manifestKey: "5_daily_balance_local",
    headline: "gain",
    values: {
      gain: diff("hybrid_revenue_eur", "pv_only_revenue_eur", "€"),
      discharged: kpi("bess_discharged_mwh", "MWh"),
      avoided: kpi("curtailment_avoided_by_bess_mwh", "MWh"),
      revenue: kpi("hybrid_revenue_eur", "€"),
      cfRevenue: kpi("pv_only_revenue_eur", "€"),
    },
    extra: ["revenue", "cfRevenue"],
  },
  {
    id: 5,
    slug: "close",
    manifestKey: null,
    sameStepAs: 4,
    headline: "yearGain",
    values: {
      yearGain: yr("bess_added_revenue_eur", "€"),
      yearRevenue: yr("revenue_eur", "€"),
      yearCfRevenue: yr("pv_only_revenue_eur", "€"),
    },
    extra: ["yearRevenue", "yearCfRevenue"],
    dates: { yearStart: "start", yearEnd: "end" },
  },
  {
    id: 6,
    slug: "annex",
    manifestKey: null,
    sameStepAs: 3,
    isEvent: true,
    headline: "bessSurge",
    values: {
      trip: evKpi("contingency_trip_mw", "MW", 0),
      bessSurge: evKpi("p_bess_gfm_delta_mw", "MW", 1),
      fGfm: evKpi("f_nadir_gfm_hz", "Hz", 2),
      fGfl: evKpi("f_nadir_gfl_hz", "Hz", 2),
    },
  },
];

export const FIRST_CHAPTER = 0;
/** Chapter `/planta` opens at when the URL names none (chapter 0 is the intro at `/`). */
export const DEFAULT_CHAPTER = 1;
/** Last numbered step of the day: «Paso 4 de 4». */
export const BALANCE_CHAPTER = 4;
/** The closing: the year, with the way out of the tour. */
export const CLOSE_CHAPTER = 5;
/** Last chapter reached by walking forward. */
export const LAST_CHAPTER = CLOSE_CHAPTER;
/** The annex shows the slow-motion ANDES RMS contingency (ADR 0011); only a link reaches it. */
export const EVENT_CHAPTER = 6;
/** Highest chapter id (the annex). */
export const MAX_CHAPTER = EVENT_CHAPTER;

/** Chapter after `id` when walking forward; the annex is not reached by walking. */
export function nextChapterId(id: number): number {
  return id >= LAST_CHAPTER ? id : id + 1;
}

/** Chapter before `id`; from the annex, back to the closing. */
export function previousChapterId(id: number): number {
  return id === EVENT_CHAPTER ? CLOSE_CHAPTER : Math.max(DEFAULT_CHAPTER, id - 1);
}

/** Beats of a chapter: how many screens it takes to tell it. */
export function beatCount(id: number): number {
  return 1 + (chapterSpec(id).beats?.length ?? 0);
}

/** Beat of the comparator «Con batería / Sin batería»: the last one, over the whole field. */
export function counterfactualBeat(id: number): number {
  return beatCount(id) - 1;
}

export interface Place {
  readonly chapter: number;
  readonly beat: number;
}

/** The beat after or before one, walking through the chapters; null at both ends of the tour. */
export function neighbourBeat({ chapter, beat }: Place, direction: 1 | -1): Place | null {
  const within = beat + direction;
  if (within >= 0 && within < beatCount(chapter)) return { chapter, beat: within };
  const next = direction > 0 ? nextChapterId(chapter) : previousChapterId(chapter);
  if (next === chapter) return null;
  return { chapter: next, beat: direction > 0 ? 0 : beatCount(next) - 1 };
}

export const chapterTexts: Record<Locale, readonly ChapterText[]> = {
  es: chaptersEs.chapters,
  en: chaptersEn.chapters,
};

export function chapterSpec(id: number): ChapterSpec {
  const spec = CHAPTERS[id];
  if (!spec) throw new RangeError(`no chapter ${String(id)}`);
  return spec;
}

/** Text of one beat of a chapter. */
export function beatText(id: number, beat: number, locale: Locale): BeatText {
  const text = chapterTexts[locale][id];
  const found = beat === 0 ? text : text?.beats?.[beat - 1];
  if (!found) throw new RangeError(`chapter ${String(id)} has no text for beat ${String(beat)}`);
  return found;
}

/** Whether a chapter offers the «Con batería / Sin batería» comparator (PRODUCT §5). */
export function hasCounterfactual(id: number): boolean {
  return CHAPTERS[id]?.counterfactualHeadline !== undefined;
}

/** First step with the sun above the horizon (the intro's "flight at sunrise"). */
export function sunriseStep(run: RunData): number {
  const el = run.numeric.solar_elevation_deg;
  for (let i = 0; i < run.steps; i++) if ((el[i] ?? -1) > 0) return i;
  return 0;
}

/** Step at which a chapter is told. */
export function chapterStep(run: RunData, id: number): number {
  const spec = chapterSpec(id);
  if (spec.sameStepAs !== undefined) return chapterStep(run, spec.sameStepAs);
  const key = spec.manifestKey;
  if (key === null) return sunriseStep(run);
  const hhmm = run.manifest.chapters[key];
  if (hhmm === undefined) throw new RangeError(`manifest has no chapter ${key}`);
  const step = stepFromLocalTime(run, hhmm);
  if (step < 0) throw new RangeError(`chapter ${key} at ${hhmm} is not in the run`);
  return step;
}

/** Step of the day (1–4) a time step belongs to: the last one that has started. */
export function chapterAtStep(run: RunData, step: number): number {
  let current = DEFAULT_CHAPTER;
  for (const c of CHAPTERS) {
    if (c.manifestKey === null) continue;
    if (chapterStep(run, c.id) <= step) current = c.id;
  }
  return current;
}

export interface ResolvedValue {
  readonly value: number;
  readonly unit: Unit;
  readonly digits: number;
  /** True when the figure rests on an illustrative registry value (.claude/rules/web.md). */
  readonly illustrative: boolean;
}

export function resolveValue(
  spec: ValueSpec,
  run: RunData,
  registry: Registry,
  step: number,
  event?: EventData | null,
  year?: YearData | null,
): ResolvedValue {
  const s = spec.source;
  let value: number;
  let illustrative = false;
  if (s.kind === "signal") {
    let at = step;
    if (s.atKey !== undefined) {
      const hhmm = run.manifest.chapters[s.atKey];
      at = hhmm === undefined ? -1 : stepFromLocalTime(run, hhmm);
      if (at < 0) throw new RangeError(`manifest has no chapter time ${s.atKey}`);
    }
    value = valueAt(run, s.signal, at) * (s.negate === true ? -1 : 1);
    if (s.size === true) value = Math.abs(value);
  } else if (s.kind === "kpiDiff") {
    const plus = run.manifest.kpis[s.plus];
    const minus = run.manifest.kpis[s.minus];
    if (plus === undefined || minus === undefined) throw new RangeError(`manifest has no kpi ${s.plus} or ${s.minus}`);
    value = plus - minus;
  } else if (s.kind === "yearKpi") {
    if (!year) throw new RangeError(`year data required for ${s.key}`);
    value = year.kpis[s.key];
  } else if (s.kind === "registry") {
    const p = registry.parameters[s.key];
    if (typeof p?.value !== "number") throw new RangeError(`registry ${s.key} is not a number`);
    value = p.value;
    illustrative = p.kind === "illustrative";
  } else if (s.kind === "eventKpi") {
    if (!event) throw new RangeError(`event data required for ${s.key}`);
    value = event.manifest.kpis[s.key];
    // External synchronous grid equivalent and contingency are explicitly illustrative (ADR 0011).
    illustrative = true;
  } else {
    const v = run.manifest.kpis[s.key];
    if (v === undefined) throw new RangeError(`manifest has no kpi ${s.key}`);
    value = v;
  }
  return { value, unit: spec.unit, digits: spec.digits, illustrative };
}

export function formatResolved(v: ResolvedValue, locale: Locale): string {
  return formatQuantity(v.value, v.unit, { digits: v.digits, locale });
}

/** Names of the `{placeholders}` of a text, in order. */
export function placeholders(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1] ?? "");
}

export type TextPart = { readonly text: string } | { readonly value: ResolvedValue; readonly name: string };

/** A date `YYYY-MM-DD` of the year's period in words («1 de diciembre de 2025»). */
function longDate(iso: string, locale: Locale): string {
  const date = new Date(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)), 12));
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(date);
}

/** Splits a chapter text into literal text and resolved values (so values can be marked up). */
export function fillChapterText(
  text: string,
  id: number,
  run: RunData,
  registry: Registry,
  event?: EventData | null,
  year?: YearData | null,
  locale: Locale = "es",
): TextPart[] {
  const spec = chapterSpec(id);
  const step = clampStep(chapterStep(run, id), run.steps);
  const parts: TextPart[] = [];
  let last = 0;
  for (const m of text.matchAll(/\{(\w+)\}/g)) {
    const name = m[1] ?? "";
    const which = spec.dates?.[name];
    const vs = spec.values[name];
    if (!vs && which === undefined) throw new RangeError(`chapter ${String(id)}: unknown placeholder {${name}}`);
    if (m.index > last) parts.push({ text: text.slice(last, m.index) });
    if (which !== undefined) {
      if (!year) throw new RangeError(`year data required for {${name}}`);
      parts.push({ text: longDate(which === "start" ? year.periodStart : year.periodEnd, locale) });
    } else if (vs) {
      parts.push({ name, value: resolveValue(vs, run, registry, step, event, year) });
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

/** Name of the value painted in a beat. */
export function headlineName(id: number, counterfactual: boolean, beat: number): string | null {
  const spec = chapterSpec(id);
  if (counterfactual && spec.counterfactualHeadline !== undefined) return spec.counterfactualHeadline;
  return beat === 0 ? spec.headline : (spec.beats?.[beat - 1] ?? null);
}

export function chapterHeadline(
  id: number,
  run: RunData,
  registry: Registry,
  event?: EventData | null,
  counterfactual = false,
  year?: YearData | null,
  beat = 0,
): ResolvedValue | null {
  const spec = chapterSpec(id);
  const own = beat === 0 ? spec.headline : (spec.beats?.[beat - 1] ?? null);
  const name = counterfactual && spec.counterfactualHeadline !== undefined ? spec.counterfactualHeadline : own;
  if (name === null) return null;
  const vs = spec.values[name];
  if (!vs) throw new RangeError(`chapter ${String(id)}: headline ${name} is not defined`);
  return resolveValue(vs, run, registry, chapterStep(run, id), event, year);
}

/** Hour of a headline that is a reading of the day, or null when it holds for any hour (a size, a sum of the day). */
export function headlineHour(id: number, run: RunData, counterfactual = false, beat = 0): string | null {
  const name = headlineName(id, counterfactual, beat);
  const kind = name === null ? undefined : chapterSpec(id).values[name]?.source.kind;
  return kind === "signal" ? (run.localTime[chapterStep(run, id)] ?? null) : null;
}
