/**
 * Real-day runs (ADR 0014, ADR 0015): yesterday with observed weather, today recomputed every
 * hour (satellite up to the last published hour, forecast after it) and tomorrow as the day-ahead
 * schedule, written by `.github/workflows/daily-run.yml` to the `live-runs` data branch.
 * The web reads them at run time; when the index is missing, malformed or computed with another
 * registry, those days are simply not offered and the published extreme day stays.
 */
import type { Locale } from "@vega/units";
import { fetchJson } from "./http";
import { PUBLISHED_RUN_DATE, type RunData } from "./run";

/** Where the daily workflow publishes. Overridable for local tests (`VITE_LIVE_RUNS_URL`). */
export const LIVE_RUNS_BASE_URL: string =
  (import.meta.env.VITE_LIVE_RUNS_URL as string | undefined) ??
  "https://raw.githubusercontent.com/Alfonsomongee/central-fv-bess/live-runs/";

export type RealDayKind = "observed" | "today" | "scheduled";
export type DaySource = "extreme" | RealDayKind;
export const DAY_SOURCES: readonly DaySource[] = ["extreme", "observed", "today", "scheduled"];

function isRealDayKind(v: unknown): v is RealDayKind {
  return v === "observed" || v === "today" || v === "scheduled";
}

export interface LiveRunEntry {
  readonly kind: RealDayKind;
  readonly date: string;
  readonly available: boolean;
  /** Basename of `<file>.parquet` / `<file>.manifest.json` when available. */
  readonly file?: string;
  readonly registryHash?: string;
  readonly topologyHash?: string;
  readonly reason?: string;
}

export interface LiveIndex {
  readonly generatedUtc: string;
  readonly runs: readonly LiveRunEntry[];
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const FILE = /^[a-z][a-z0-9_-]{0,31}$/;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Parses `index.json` (schema_version 1). Throws on anything it does not understand. */
export function parseLiveIndex(json: unknown): LiveIndex {
  if (!isRecord(json) || json.schema_version !== 1) throw new Error("live index: unsupported schema");
  const { generated_utc: generatedUtc, runs } = json;
  if (typeof generatedUtc !== "string" || !Array.isArray(runs)) throw new Error("live index: malformed");
  const out: LiveRunEntry[] = [];
  for (const r of runs) {
    if (!isRecord(r)) throw new Error("live index: malformed run");
    const { kind, date, available, file, registry_hash: rh, topology_hash: th, reason } = r;
    if (!isRealDayKind(kind) || typeof date !== "string" || !ISO_DATE.test(date)) {
      throw new Error("live index: malformed run");
    }
    if (available === true) {
      if (typeof file !== "string" || !FILE.test(file) || typeof rh !== "string" || typeof th !== "string") {
        throw new Error("live index: malformed available run");
      }
      out.push({ kind, date, available: true, file, registryHash: rh, topologyHash: th });
    } else {
      out.push({ kind, date, available: false, ...(typeof reason === "string" ? { reason } : {}) });
    }
  }
  return { generatedUtc, runs: out };
}

/** A real day the web can show: published and computed with the registry it has loaded. */
export function usableRealDay(
  index: LiveIndex | null,
  kind: RealDayKind,
  registryHash: string | null,
  topologyHash: string | null,
): LiveRunEntry | null {
  const entry = index?.runs.find((r) => r.kind === kind);
  if (!entry?.available || registryHash === null || topologyHash === null) return null;
  return entry.registryHash === registryHash && entry.topologyHash === topologyHash ? entry : null;
}

/** Run to load for a day source: `{ id, baseUrl }` as `loadRun` takes them. */
export function runLocation(
  source: DaySource,
  entry: LiveRunEntry | null,
  baseUrl = LIVE_RUNS_BASE_URL,
): { id: string; baseUrl?: string } {
  if (source === "extreme" || entry?.file === undefined) return { id: PUBLISHED_RUN_DATE };
  return { id: entry.file, baseUrl };
}

export async function loadLiveIndex(baseUrl = LIVE_RUNS_BASE_URL, signal?: AbortSignal): Promise<LiveIndex> {
  const json = await fetchJson(`${baseUrl}index.json`, {
    cache: "no-cache",
    signal,
    timeoutMs: 6_000,
    retries: 1,
    label: "live index",
  });
  return parseLiveIndex(json);
}

/** `?day=observed|today|scheduled` of `/operacion`; anything else is the extreme day. */
export function parseDaySource(search: string): DaySource {
  const d = new URLSearchParams(search).get("day");
  return isRealDayKind(d) ? d : "extreme";
}

/** Whether the query string explicitly requests a valid `?day=` value. */
export function hasExplicitDayParam(search: string): boolean {
  const d = new URLSearchParams(search).get("day");
  return d === "extreme" || isRealDayKind(d);
}

/** Preferred real day for `/operacion` when the URL has no explicit `?day=` (ADR 0026). */
export function pickPreferredRealDay(
  index: LiveIndex | null,
  registryHash: string | null,
  topologyHash: string | null,
): RealDayKind | null {
  for (const kind of ["today", "observed", "scheduled"] as const) {
    if (usableRealDay(index, kind, registryHash, topologyHash) !== null) return kind;
  }
  return null;
}

/**
 * Fractional playhead of `now` in a run (step i covers `[timeUtc[i], timeUtc[i] + 15 min)`), or
 * `null` when `now` falls outside the run's day: a stale "today" is never shown as live.
 */
export function nowPosition(run: RunData, now: Date): number | null {
  const first = run.timeUtc[0];
  const last = run.timeUtc[run.steps - 1];
  if (first === undefined || last === undefined) return null;
  const stepMs = run.steps > 1 ? (last.getTime() - first.getTime()) / (run.steps - 1) : 0;
  const t = now.getTime();
  if (stepMs <= 0 || t < first.getTime() || t >= last.getTime() + stepMs) return null;
  return Math.min(run.steps - 1, (t - first.getTime()) / stepMs);
}

/**
 * End of the satellite-observed part of a "today" run (manifest `observed_until_utc`), or `null`
 * when nothing is observed yet or the run is not a "today" run.
 */
export function observedUntil(run: RunData): Date | null {
  const raw = run.manifest.observed_until_utc;
  if (raw === undefined) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Formats a UTC ISO timestamp or Date as `HH:MM` in `timeZone`, or `null` when invalid. */
export function formatLocalTime(isoOrDate: string | Date, timeZone: string, locale: Locale): string | null {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat(locale === "es" ? "es-ES" : "en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  }).format(d);
}
