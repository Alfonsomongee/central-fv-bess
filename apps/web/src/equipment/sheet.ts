/**
 * Content of the equipment sheet (PRODUCT §5): name, role, 3–5 facts from the registry with
 * their source, the value now and a trend of the day from the run. Pure functions, tested in
 * sheet.test.ts; the component only lays them out.
 */
import { formatNumber, formatQuantity, THIN_NBSP, UNITS, type Locale, type Unit } from "@vega/units";
import type { Equipment, EquipmentCatalogue } from "../data/equipment";
import type { FieldLayout, Rect } from "../data/layout";
import type { Registry, RegistryParameter } from "../data/registry";
import type { NumericSignal } from "../data/run";
import { substationPlan } from "../scene/substationLayout";
import codeLabelsEn from "./codeLabels.en.json";
import codeLabelsEs from "./codeLabels.es.json";
import labelsEn from "./specLabels.en.json";
import labelsEs from "./specLabels.es.json";

/** PRODUCT §5: the sheet shows 3–5 facts. */
export const MAX_SHEET_FACTS = 5;

/** Public repository; registry files are linked from it when a value has no external source. */
export const REPO_URL = "https://github.com/Alfonsomongee/central-fv-bess";

export const specLabels: Record<Locale, Readonly<Record<string, string>>> = {
  es: labelsEs.labels,
  en: labelsEn.labels,
};

export const codeLabels: Record<Locale, Readonly<Record<string, string>>> = {
  es: codeLabelsEs.codes,
  en: codeLabelsEn.codes,
};

function isUnit(u: string): u is Unit {
  return (UNITS as readonly string[]).includes(u);
}

/** Decimals a registry number is written with (capped), so 0.72 shows as 0,72 and 120 as 120. */
function decimalsOf(v: number): number {
  const s = String(v);
  const dot = s.indexOf(".");
  return dot < 0 ? 0 : Math.min(3, s.length - dot - 1);
}

export interface FormattedValue {
  readonly text: string;
  /** Codes (vector group, BOE id…) are identifiers, shown in monospace. */
  readonly code: boolean;
  /** Underlying registry code when `text` is a human-readable localized label. */
  readonly rawCode?: string;
}

export function formatRegistryValue(
  p: RegistryParameter,
  locale: Locale,
  words: { readonly yes: string; readonly no: string },
): FormattedValue {
  if (typeof p.value === "boolean") return { text: p.value ? words.yes : words.no, code: false };
  if (typeof p.value === "string") {
    const readable = codeLabels[locale][p.value];
    if (readable !== undefined) return { text: readable, code: false, rawCode: p.value };
    return { text: p.value, code: true };
  }
  const opts = { digits: decimalsOf(p.value), locale };
  if (p.unit === "1") return { text: formatNumber(p.value, opts), code: false };
  if (isUnit(p.unit)) return { text: formatQuantity(p.value, p.unit, opts), code: false };
  return { text: `${formatNumber(p.value, opts)}${THIN_NBSP}${p.unit}`, code: false };
}

/** Where a fact can be checked: its published source, else its line of the registry in the repo. */
export function sourceHref(key: string, p: RegistryParameter): string {
  if (p.source_url) return p.source_url;
  const file = key.slice(0, key.indexOf("."));
  return `${REPO_URL}/blob/main/data/registry/${file}.yaml`;
}

export interface SheetFact {
  readonly key: string;
  readonly label: string;
  readonly value: FormattedValue;
  readonly source: string;
  readonly href: string;
  readonly illustrative: boolean;
  readonly verified: boolean;
}

export function sheetFacts(
  eq: Equipment,
  registry: Registry,
  locale: Locale,
  words: { readonly yes: string; readonly no: string },
): SheetFact[] {
  return eq.specRefs.slice(0, MAX_SHEET_FACTS).map((key) => {
    const p = registry.parameters[key];
    if (!p) throw new RangeError(`${eq.id}: registry has no ${key}`);
    const label = specLabels[locale][key];
    if (label === undefined) throw new RangeError(`no ${locale} label for ${key}`);
    return {
      key,
      label,
      value: formatRegistryValue(p, locale, words),
      source: p.source,
      href: sourceHref(key, p),
      illustrative: p.kind === "illustrative",
      verified: p.verified,
    };
  });
}

/** Run signal shown as "now" on a sheet, and whether the run resolves it per equipment. */
export interface SheetSignal {
  readonly signal: NumericSignal;
  readonly unit: Unit;
  readonly digits: number;
  /** "plant": the run models this part of the plant as one aggregate, so the value is the total. */
  readonly scope: "equipment" | "plant";
  /** Key of the i18n label of the signal. */
  readonly labelKey: "signalPoi" | "signalGhi" | "signalPv" | "signalBess";
}

/**
 * The run (launch_day) carries plant-level series only: no value is split per block or circuit.
 * Equipment whose own value is not in the run gets none, rather than an invented share.
 */
export function sheetSignal(eq: Equipment): SheetSignal | null {
  if (eq.id === "POI-REE") return { signal: "p_poi_mw", unit: "MW", digits: 1, scope: "equipment", labelKey: "signalPoi" };
  if (eq.id === "MET-STATION") {
    return { signal: "ghi_w_per_m2", unit: "W/m²", digits: 0, scope: "equipment", labelKey: "signalGhi" };
  }
  const area = eq.category === "collector_mv" ? eq.id.split("-")[0] : eq.category;
  if (area === "pv" || area === "PV") return { signal: "p_pv_mw", unit: "MW", digits: 1, scope: "plant", labelKey: "signalPv" };
  if (area === "bess" || area === "BESS") {
    return { signal: "p_bess_mw", unit: "MW", digits: 1, scope: "plant", labelKey: "signalBess" };
  }
  return null;
}

/** Blocks or substation footprints outlined in the scene for the selected equipment. */
export function equipmentRects(
  id: string,
  catalogue: EquipmentCatalogue,
  layout: FieldLayout,
  registry?: Registry,
): Rect[] {
  const blocks = [...layout.pvBlocks, ...layout.bessBlocks];
  const matched = blocks.filter((b) => b.id === id || catalogue.byId.get(b.id)?.parent === id).map((b) => b.rect);
  if (matched.length > 0 || !registry) return matched;
  const plan = substationPlan(layout, registry);
  if (id === "TR-30-220") return [plan.trafoRect];
  if (id === "AIS-220KV") return [plan.aisRect];
  if (id === "GIS-30KV") return [plan.gisRect];
  if (id === "MET-STATION") return [plan.meteoRect];
  if (id === "POI-REE") return [plan.poiRect];
  if (id === "OHL-220KV") return [plan.ohlRect];
  return [];
}

/**
 * Block whose plan rectangle contains a ground point (x east, z north). Rows cover well under
 * half the ground (GCR), so a tap between rows still selects the block it lands in.
 */
export function blockAt(layout: FieldLayout, xEastM: number, zNorthM: number): string | null {
  for (const b of [...layout.pvBlocks, ...layout.bessBlocks]) {
    const [x0, z0, x1, z1] = b.rect;
    if (xEastM >= x0 && xEastM <= x1 && zNorthM >= z0 && zNorthM <= z1) return b.id;
  }
  return null;
}

/** Owner block of instance `index` when instances are laid out block after block. */
export function blockOfInstance(blockIds: readonly string[], counts: readonly number[], index: number): string | null {
  let end = 0;
  for (let b = 0; b < counts.length; b++) {
    end += counts[b] ?? 0;
    if (index < end) return blockIds[b] ?? null;
  }
  return null;
}

/** SVG polyline points of a day series in a `width` × `height` box (y up = larger value). */
export function sparklinePoints(values: ArrayLike<number>, width: number, height: number): string {
  const n = values.length;
  if (n === 0) return "";
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < n; i++) {
    const v = values[i] ?? 0;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const span = max - min || 1;
  const pts: string[] = [];
  for (let i = 0; i < n; i++) {
    const x = n === 1 ? 0 : (i / (n - 1)) * width;
    const y = height - (((values[i] ?? 0) - min) / span) * height;
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(" ");
}

/** Height of zero in the same box, if the series crosses it (BESS charge/discharge). */
export function sparklineZero(values: ArrayLike<number>, height: number): number | null {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < values.length; i++) {
    const v = values[i] ?? 0;
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  if (!(min < 0 && max > 0)) return null;
  return height - ((0 - min) / (max - min)) * height;
}

/** Exact (x, y) point of sample `index` in the sparkline box for the live cursor marker. */
export function sparklinePointAt(
  values: ArrayLike<number>,
  index: number,
  width: number,
  height: number,
): { readonly x: number; readonly y: number } | null {
  const n = values.length;
  if (n === 0) return null;
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < n; i++) {
    const v = values[i] ?? 0;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const clamped = Math.min(n - 1, Math.max(0, index));
  const span = max - min || 1;
  const x = n === 1 ? 0 : (clamped / (n - 1)) * width;
  const y = height - (((values[clamped] ?? 0) - min) / span) * height;
  return { x, y };
}

/** Closed SVG path filling softly between the sparkline curve and its baseline (zero or bottom). */
export function sparklineAreaPath(values: ArrayLike<number>, width: number, height: number): string {
  const n = values.length;
  if (n === 0) return "";
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < n; i++) {
    const v = values[i] ?? 0;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const span = max - min || 1;
  const baseY = min < 0 && max > 0 ? height - ((0 - min) / span) * height : height;
  const parts: string[] = [`M0,${baseY.toFixed(1)}`];
  for (let i = 0; i < n; i++) {
    const x = n === 1 ? 0 : (i / (n - 1)) * width;
    const y = height - (((values[i] ?? 0) - min) / span) * height;
    parts.push(`L${x.toFixed(1)},${y.toFixed(1)}`);
  }
  parts.push(`L${width.toFixed(1)},${baseY.toFixed(1)}Z`);
  return parts.join(" ");
}
