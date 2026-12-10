/**
 * Real-day runs (ADR 0014): yesterday with observed weather and tomorrow as the day-ahead
 * schedule, written each day by `.github/workflows/daily-run.yml` to the `live-runs` data branch.
 * The web reads them at run time; when the index is missing, malformed or computed with another
 * registry, those days are simply not offered and the published extreme day stays.
 */
import { PUBLISHED_RUN_DATE } from "./run";

/** Where the daily workflow publishes. Overridable for local tests (`VITE_LIVE_RUNS_URL`). */
export const LIVE_RUNS_BASE_URL: string =
  (import.meta.env.VITE_LIVE_RUNS_URL as string | undefined) ??
  "https://raw.githubusercontent.com/Alfonsomongee/central-fv-bess/live-runs/";

export type RealDayKind = "observed" | "scheduled";
export type DaySource = "extreme" | RealDayKind;
export const DAY_SOURCES: readonly DaySource[] = ["extreme", "observed", "scheduled"];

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
    if ((kind !== "observed" && kind !== "scheduled") || typeof date !== "string" || !ISO_DATE.test(date)) {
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

export async function loadLiveIndex(baseUrl = LIVE_RUNS_BASE_URL): Promise<LiveIndex> {
  const res = await fetch(`${baseUrl}index.json`, { cache: "no-cache" });
  if (!res.ok) throw new Error(`live index: HTTP ${String(res.status)}`);
  return parseLiveIndex(await res.json());
}

/** `?day=observed|scheduled` of `/sala-de-control`; anything else is the extreme day. */
export function parseDaySource(search: string): DaySource {
  const d = new URLSearchParams(search).get("day");
  return d === "observed" || d === "scheduled" ? d : "extreme";
}
