/**
 * The day told in chapters (PRODUCT §6). Texts live in chapters.<lang>.json and contain no
 * numbers: every figure is a `{placeholder}` filled here from the run or the registry
 * (CLAUDE.md rule 1), and formatted with @vega/units.
 */
import { formatQuantity, type Locale, type Unit } from "@vega/units";
import type { EventData, EventKpiKey } from "../data/event";
import type { Registry } from "../data/registry";
import type { NumericSignal, RunData } from "../data/run";
import { stepFromLocalTime } from "../data/run";
import { clampStep, valueAt } from "../data/store";
import chaptersEn from "./chapters.en.json";
import chaptersEs from "./chapters.es.json";

/** Camera framings of the scene (scene/cameras.ts). */
export type CameraPreset = "overview" | "field" | "bess" | "event";

/** Where a figure of a chapter comes from. Signals are read at the chapter's own step. */
export type ValueSource =
  | { readonly kind: "signal"; readonly signal: NumericSignal; readonly negate?: boolean }
  | { readonly kind: "registry"; readonly key: string }
  | { readonly kind: "kpi"; readonly key: string }
  | { readonly kind: "eventKpi"; readonly key: EventKpiKey };

export interface ValueSpec {
  readonly source: ValueSource;
  readonly unit: Unit;
  readonly digits: number;
}

export interface ChapterSpec {
  readonly id: number;
  /** Key of `manifest.chapters` with the chapter's local time; null for intro & RMS event chapter. */
  readonly manifestKey: string | null;
  /** True for Chapter 6 (slow-motion 12 s RMS dynamic event, outside the 24 h timeline). */
  readonly isEvent?: boolean;
  readonly camera: CameraPreset;
  /**
   * Whether the 3D power-flow layer is on in this chapter (PRODUCT §3.3: the chapter switches the
   * layers it needs). Outside these chapters the layer only appears while the day is playing.
   */
  readonly showFlows?: boolean;
  /** Name of the value shown as the chapter's headline number, if any. */
  readonly headline: string | null;
  /**
   * Headline of the counterfactual reading (PRODUCT §5: comparator «Con batería / Sin batería»).
   * Only chapters that define it offer the comparator.
   */
  readonly counterfactualHeadline?: string;
  readonly values: Readonly<Record<string, ValueSpec>>;
}

export interface ChapterText {
  readonly title: string;
  readonly body: string;
  readonly headlineLabel: string;
  /** Text and headline label of the counterfactual day without BESS (chapters with a comparator). */
  readonly bodyCounterfactual?: string;
  readonly headlineLabelCounterfactual?: string;
}

const sig = (signal: NumericSignal, unit: Unit, digits = 0, negate = false): ValueSpec => ({
  source: { kind: "signal", signal, negate },
  unit,
  digits,
});
const reg = (key: string, unit: Unit, digits = 0): ValueSpec => ({ source: { kind: "registry", key }, unit, digits });
const kpi = (key: string, unit: Unit, digits = 0): ValueSpec => ({ source: { kind: "kpi", key }, unit, digits });
const evKpi = (key: EventKpiKey, unit: Unit, digits = 1): ValueSpec => ({ source: { kind: "eventKpi", key }, unit, digits });

export const CHAPTERS: readonly ChapterSpec[] = [
  {
    id: 0,
    manifestKey: null,
    camera: "overview",
    headline: null,
    values: {
      pvDc: reg("pv.dc_power_mwp", "MWp"),
      bessPower: reg("bess.power_mw", "MW"),
      bessEnergy: reg("bess.energy_mwh", "MWh"),
      access: reg("poi.access_capacity_mw", "MW"),
    },
  },
  {
    id: 1,
    manifestKey: "1_pre_dawn_local",
    camera: "bess",
    headline: "soc",
    values: { soc: sig("soc_pct", "%"), price: sig("price_es_eur_per_mwh", "€/MWh") },
  },
  {
    id: 2,
    manifestKey: "2_sunrise_plus_2h_local",
    camera: "field",
    headline: "pv",
    values: { pv: sig("p_pv_mw", "MW") },
  },
  {
    id: 3,
    manifestKey: "3_midday_charge_local",
    camera: "overview",
    showFlows: true,
    headline: "charge",
    counterfactualHeadline: "cfCurtailed",
    values: {
      price: sig("price_es_eur_per_mwh", "€/MWh", 2),
      pvAcAvailable: sig("p_pv_ac_available_mw", "MW"),
      charge: sig("p_bess_mw", "MW", 0, true),
      curtailed: sig("p_pv_curtailed_market_mw", "MW"),
      cfCurtailed: sig("pv_only_p_pv_curtailed_mw", "MW"),
    },
  },
  {
    id: 4,
    manifestKey: "4_evening_discharge_local",
    camera: "bess",
    showFlows: true,
    headline: "spread",
    values: {
      price: sig("price_es_eur_per_mwh", "€/MWh"),
      discharge: sig("p_bess_mw", "MW"),
      sellPrice: kpi("bess_avg_discharge_price_eur_per_mwh", "€/MWh"),
      buyPrice: kpi("bess_avg_charge_price_eur_per_mwh", "€/MWh"),
      spread: kpi("bess_captured_spread_eur_per_mwh", "€/MWh"),
    },
  },
  {
    id: 5,
    manifestKey: "5_daily_balance_local",
    camera: "overview",
    headline: "discharged",
    counterfactualHeadline: "cfCurtailed",
    values: {
      export: kpi("poi_net_export_mwh", "MWh"),
      discharged: kpi("bess_discharged_mwh", "MWh"),
      avoided: kpi("curtailment_avoided_by_bess_mwh", "MWh"),
      revenue: kpi("hybrid_revenue_eur", "€"),
      cfExport: kpi("pv_only_poi_net_export_mwh", "MWh"),
      cfCurtailed: kpi("pv_only_curtailed_mwh", "MWh"),
      cfRevenue: kpi("pv_only_revenue_eur", "€"),
    },
  },
  {
    id: 6,
    manifestKey: null,
    isEvent: true,
    camera: "event",
    showFlows: true,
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
export const LAST_CHAPTER = CHAPTERS.length - 1;
/** Chapter 6 shows the slow-motion ANDES RMS contingency (ADR 0011). */
export const EVENT_CHAPTER = 6;
/** Chapter `/planta` opens at when the URL names none (chapter 0 is the intro at `/`). */
export const DEFAULT_CHAPTER = 1;

export const chapterTexts: Record<Locale, readonly ChapterText[]> = {
  es: chaptersEs.chapters,
  en: chaptersEn.chapters,
};

export function chapterSpec(id: number): ChapterSpec {
  const spec = CHAPTERS[id];
  if (!spec) throw new RangeError(`no chapter ${String(id)}`);
  return spec;
}

/** Whether a chapter offers the «Con batería / Sin batería» comparator (PRODUCT §5). */
export function hasCounterfactual(id: number): boolean {
  return CHAPTERS[id]?.counterfactualHeadline !== undefined;
}

/** Whether the 3D power-flow layer is shown for a chapter, given the day's playback state. */
export function flowsVisible(id: number, playing: boolean): boolean {
  return playing || CHAPTERS[id]?.showFlows === true;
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
  if (spec.isEvent) return chapterStep(run, 4);
  const key = spec.manifestKey;
  if (key === null) return sunriseStep(run);
  const hhmm = run.manifest.chapters[key];
  if (hhmm === undefined) throw new RangeError(`manifest has no chapter ${key}`);
  const step = stepFromLocalTime(run, hhmm);
  if (step < 0) throw new RangeError(`chapter ${key} at ${hhmm} is not in the run`);
  return step;
}

/** Chapter of the day (1–5) a time step belongs to: the last one that has started. */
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
): ResolvedValue {
  const s = spec.source;
  let value: number;
  let illustrative = false;
  if (s.kind === "signal") {
    value = valueAt(run, s.signal, step) * (s.negate === true ? -1 : 1);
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

/** Splits a chapter text into literal text and resolved values (so values can be marked up). */
export function fillChapterText(
  text: string,
  id: number,
  run: RunData,
  registry: Registry,
  event?: EventData | null,
): TextPart[] {
  const spec = chapterSpec(id);
  const step = clampStep(chapterStep(run, id), run.steps);
  const parts: TextPart[] = [];
  let last = 0;
  for (const m of text.matchAll(/\{(\w+)\}/g)) {
    const name = m[1] ?? "";
    const vs = spec.values[name];
    if (!vs) throw new RangeError(`chapter ${String(id)}: unknown placeholder {${name}}`);
    if (m.index > last) parts.push({ text: text.slice(last, m.index) });
    parts.push({ name, value: resolveValue(vs, run, registry, step, event) });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

export function chapterHeadline(
  id: number,
  run: RunData,
  registry: Registry,
  event?: EventData | null,
  counterfactual = false,
): ResolvedValue | null {
  const spec = chapterSpec(id);
  const name = counterfactual && spec.counterfactualHeadline !== undefined ? spec.counterfactualHeadline : spec.headline;
  if (name === null) return null;
  const vs = spec.values[name];
  if (!vs) throw new RangeError(`chapter ${String(id)}: headline ${name} is not defined`);
  return resolveValue(vs, run, registry, chapterStep(run, id), event);
}
