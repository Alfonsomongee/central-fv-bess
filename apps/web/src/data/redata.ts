/**
 * Peninsular electricity demand from Red Eléctrica's REData API (ADR 0016).
 *
 * The plant is fictional; the system around it is not. For the real days (ADR 0014, ADR 0015) the
 * control room shows the real and forecast demand of the Spanish peninsular system for the same
 * local day, next to what the plant would deliver at the POI.
 *
 * The visitor's browser asks REE directly (the API answers with `Access-Control-Allow-Origin: *`):
 * the repository neither stores nor republishes REE data, and the page names the source and when
 * it was read, as REE's legal notice asks. Nothing here feeds the simulation.
 *
 * `demanda-tiempo-real` answers in MW at 5-minute resolution with local-time instants. Each value
 * is taken as the mean over `[t, t + 5 min)`; a run step's value is the mean of all the samples
 * inside it, and `null` when one is missing (the part of today that has not happened yet).
 */
import type { Locale } from "@vega/units";
import { fetchJson } from "./http";
import type { RunData } from "./run";

export const REDATA_DEMAND_URL = "https://apidatos.ree.es/es/datos/demanda/demanda-tiempo-real";
const SAMPLE_MS = 5 * 60 * 1000;

/** REData series type → field. "Programada total" and others are ignored. */
const SERIES = { Real: "realMw", Prevista: "forecastMw", Programada: "scheduledMw" } as const;
type SeriesField = (typeof SERIES)[keyof typeof SERIES];

export interface GridDemand {
  /** Local date (YYYY-MM-DD) the series belong to: the run's date. */
  readonly date: string;
  /** One value per run step, `null` where REE has not published every sample yet. */
  readonly realMw: readonly (number | null)[];
  readonly forecastMw: readonly (number | null)[];
  readonly scheduledMw: readonly (number | null)[];
  /** When the browser read REData. */
  readonly retrievedAt: Date;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** URL of one local day (`YYYY-MM-DD`). REE reads the bounds in Spanish local time. */
export function demandUrl(date: string): string {
  const q = new URLSearchParams({
    start_date: `${date}T00:00`,
    end_date: `${date}T23:59`,
    time_trunc: "hour",
  });
  return `${REDATA_DEMAND_URL}?${q.toString()}`;
}

/** 5-minute samples per series, keyed by instant (ms). Throws on an error answer. */
export function parseDemandSamples(json: unknown): Record<SeriesField, Map<number, number>> {
  if (!isRecord(json) || "errors" in json || !Array.isArray(json.included)) {
    throw new Error("redata: no demand in the answer");
  }
  const out: Record<SeriesField, Map<number, number>> = {
    realMw: new Map(),
    forecastMw: new Map(),
    scheduledMw: new Map(),
  };
  for (const inc of json.included) {
    if (!isRecord(inc) || typeof inc.type !== "string" || !(inc.type in SERIES)) continue;
    const field = SERIES[inc.type as keyof typeof SERIES];
    const attrs = inc.attributes;
    if (!isRecord(attrs) || !Array.isArray(attrs.values)) continue;
    for (const v of attrs.values) {
      if (!isRecord(v) || typeof v.value !== "number" || typeof v.datetime !== "string") continue;
      const ms = Date.parse(v.datetime);
      if (Number.isFinite(ms) && Number.isFinite(v.value) && v.value > 0) out[field].set(ms, v.value);
    }
  }
  if (out.realMw.size + out.forecastMw.size + out.scheduledMw.size === 0) {
    throw new Error("redata: empty demand");
  }
  return out;
}

/** Mean of the samples inside each run step; `null` unless every sample is there. */
export function alignToRun(
  samples: Map<number, number>,
  timeUtc: readonly Date[],
): (number | null)[] {
  const first = timeUtc[0];
  const second = timeUtc[1];
  if (first === undefined || second === undefined) return timeUtc.map(() => null);
  const stepMs = second.getTime() - first.getTime();
  const perStep = Math.round(stepMs / SAMPLE_MS);
  return timeUtc.map((t) => {
    let sum = 0;
    for (let k = 0; k < perStep; k++) {
      const v = samples.get(t.getTime() + k * SAMPLE_MS);
      if (v === undefined) return null;
      sum += v;
    }
    return perStep > 0 ? sum / perStep : null;
  });
}

export function parseGridDemand(json: unknown, run: RunData, retrievedAt: Date): GridDemand {
  const s = parseDemandSamples(json);
  const realMw = alignToRun(s.realMw, run.timeUtc);
  const forecastMw = alignToRun(s.forecastMw, run.timeUtc);
  const scheduledMw = alignToRun(s.scheduledMw, run.timeUtc);
  if (![...realMw, ...forecastMw].some((v) => v !== null)) {
    throw new Error("redata: no sample inside the run's day");
  }
  return { date: run.manifest.date, realMw, forecastMw, scheduledMw, retrievedAt };
}

export async function loadGridDemand(run: RunData, signal?: AbortSignal): Promise<GridDemand> {
  const json = await fetchJson(demandUrl(run.manifest.date), {
    cache: "no-cache",
    signal,
    timeoutMs: 6_000,
    retries: 1,
    label: "redata",
  });
  return parseGridDemand(json, run, new Date());
}

/** Share of the peninsular demand the plant's POI output would cover, in %, or `null`. */
export function plantShareAt(run: RunData, demand: GridDemand, step: number): number | null {
  const d = demand.realMw[step] ?? null;
  const p = run.numeric.p_poi_mw[step];
  if (d === null || p === undefined || d <= 0) return null;
  return (100 * Math.max(0, p)) / d;
}

/** Last step with real demand published, or `null`. */
export function lastRealStep(demand: GridDemand): number | null {
  for (let i = demand.realMw.length - 1; i >= 0; i--) if (demand.realMw[i] !== null) return i;
  return null;
}

/** Local date and 24-hour time when REData was queried, in `timeZone` (ADR 0016). */
export function formatRedataTimestamp(at: Date, timeZone: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "es" ? "es-ES" : "en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  }).format(at);
}
