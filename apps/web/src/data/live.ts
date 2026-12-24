/**
 * Real-day runs (ADR 0014, ADR 0015): yesterday with observed weather, today recomputed several
 * times a day (satellite up to the last published hour, forecast after it) and tomorrow as the
 * day-ahead schedule, written by `.github/workflows/daily-run.yml` to the `live-runs` data branch.
 * It is scheduled every hour, but GitHub skips runs: what counts is the time of the publication.
 * The web reads them at run time; when the index is missing, malformed or computed with another
 * registry, those days are simply not offered and the published extreme day stays.
 */
import type { Locale } from "@vega/units";
import { fetchJson } from "./http";
import { localDate } from "./localDate";
import { isSha256, versionedFile, type RunData, type RunSource } from "./run";

/**
 * Where the daily workflow publishes. Overridable for local tests (`VITE_LIVE_RUNS_URL`); a variable
 * that is declared but empty, as in an environment template, does not count.
 */
export const LIVE_RUNS_BASE_URL: string =
  (import.meta.env.VITE_LIVE_RUNS_URL as string | undefined) ||
  "https://raw.githubusercontent.com/Alfonsomongee/central-fv-bess/live-runs/";

export type RealDayKind = "observed" | "today" | "scheduled";
export type DaySource = "extreme" | RealDayKind;

export function isRealDayKind(v: unknown): v is RealDayKind {
  return v === "observed" || v === "today" || v === "scheduled";
}

interface UnavailableRun {
  readonly kind: RealDayKind;
  readonly date: string;
  readonly available: false;
  readonly reason?: string;
}

export interface AvailableRun {
  readonly kind: RealDayKind;
  readonly date: string;
  readonly available: true;
  /** Basename of `<file>.parquet` / `<file>.manifest.json`. */
  readonly file: string;
  readonly registryHash: string;
  readonly topologyHash: string;
  /** SHA-256 of both files; absent in publications before 2026-12-22. */
  readonly digests?: { readonly parquet: string; readonly manifest: string };
  /** Name and SHA-256 of the air of the day, where it was published. */
  readonly context?: { readonly path: string; readonly sha256: string };
}

export interface LiveIndex {
  readonly generatedUtc: string;
  /** Zone of the local days of the plant. */
  readonly timeZone: string;
  readonly runs: readonly (AvailableRun | UnavailableRun)[];
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const FILE = /^[a-z][a-z0-9_-]{0,31}$/;
const CONTEXT_FILE = /^[a-z][a-z0-9_-]{0,31}\.context\.json$/;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function parseDigests(files: unknown): AvailableRun["digests"] {
  if (files === undefined) return undefined;
  const { parquet, manifest } = isRecord(files) ? files : {};
  if (!isRecord(parquet) || !isRecord(manifest) || !isSha256(parquet.sha256) || !isSha256(manifest.sha256)) {
    throw new Error("live index: malformed digests");
  }
  return { parquet: parquet.sha256, manifest: manifest.sha256 };
}

/** The day is whole without its air: what cannot be read of it is left out. */
function parseContext(files: unknown): AvailableRun["context"] {
  const context = isRecord(files) ? files.context : undefined;
  if (!isRecord(context) || typeof context.path !== "string" || !CONTEXT_FILE.test(context.path) || !isSha256(context.sha256)) return undefined;
  return { path: context.path, sha256: context.sha256 };
}

/** Parses `index.json` (schema_version 1). Throws on anything it does not understand. */
export function parseLiveIndex(json: unknown): LiveIndex {
  if (!isRecord(json) || json.schema_version !== 1) throw new Error("live index: unsupported schema");
  const { generated_utc: generatedUtc, timezone_display: timeZone, runs } = json;
  if (typeof generatedUtc !== "string" || typeof timeZone !== "string" || !Array.isArray(runs)) {
    throw new Error("live index: malformed");
  }
  const out: LiveIndex["runs"][number][] = [];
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
      const digests = parseDigests(r.files);
      const context = parseContext(r.files);
      out.push({ kind, date, available: true, file, registryHash: rh, topologyHash: th, ...(digests ? { digests } : {}), ...(context ? { context } : {}) });
    } else {
      out.push({ kind, date, available: false, ...(typeof reason === "string" ? { reason } : {}) });
    }
  }
  return { generatedUtc, timeZone, runs: out };
}

/** A real day the web can show: published and computed with the registry it has loaded. */
export function usableRealDay(
  index: LiveIndex | null,
  kind: RealDayKind,
  registryHash: string | null,
  topologyHash: string | null,
): AvailableRun | null {
  const entry = index?.runs.find((r) => r.kind === kind);
  if (!entry?.available || registryHash === null || topologyHash === null) return null;
  return entry.registryHash === registryHash && entry.topologyHash === topologyHash ? entry : null;
}

/**
 * The files of a real day. Their address carries the version of the publication, so neither the
 * browser nor the CDN can answer with those of an earlier one; with digests it is also checked.
 */
export function liveRunSource(entry: AvailableRun, index: LiveIndex, baseUrl = LIVE_RUNS_BASE_URL): RunSource {
  const file = (name: string, sha256: string | undefined) =>
    versionedFile(`${baseUrl}${name}`, sha256, index.generatedUtc);
  return {
    slot: `live/${entry.kind}`,
    publishedUtc: index.generatedUtc,
    manifest: file(`${entry.file}.manifest.json`, entry.digests?.manifest),
    parquet: file(`${entry.file}.parquet`, entry.digests?.parquet),
    ...(entry.context ? { context: file(entry.context.path, entry.context.sha256) } : {}),
  };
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

const CHECK_EVERY_MS = 10 * 60_000;
const CHECK_ON_RETURN_MS = 60_000;

/** Whether to read the index again: now and then, on coming back to the tab and when the local day changes. */
export function isCheckDue(last: Date, now: Date, returned: boolean, timeZone: string): boolean {
  const elapsed = now.getTime() - last.getTime();
  return (
    elapsed >= (returned ? CHECK_ON_RETURN_MS : CHECK_EVERY_MS) ||
    localDate(last, timeZone) !== localDate(now, timeZone)
  );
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

/** Local time of a publication, with its day unless it is today; `null` when it cannot be read. */
export function publicationTime(
  isoUtc: string,
  now: Date,
  timeZone: string,
  locale: Locale,
): { readonly time: string; readonly day: string | null } | null {
  const time = formatLocalTime(isoUtc, timeZone, locale);
  if (time === null) return null;
  const day = localDate(new Date(isoUtc), timeZone);
  const [, month = "", date = ""] = day.split("-");
  return { time, day: day === localDate(now, timeZone) ? null : `${date}/${month}` };
}
