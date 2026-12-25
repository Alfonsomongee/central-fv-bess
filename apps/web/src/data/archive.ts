/**
 * Archive of observed days (ADR 0037 and 0044): `history/index.json` of the `live-runs` branch says
 * in which files each day is. It is read only when somebody opens a day that has no tab.
 */
import { fetchJson } from "./http";
import { LIVE_RUNS_BASE_URL } from "./live";
import { isSha256, versionedFile, type RunSource } from "./run";

interface ArchivedDay {
  readonly parquet: string;
  readonly manifest: string | null;
  readonly context: string | null;
}

export interface ArchiveIndex {
  readonly updatedUtc: string;
  /** Oldest day of the archive, or `null` when it is empty. */
  readonly firstDate: string | null;
  readonly digests: ReadonlyMap<string, string>;
  readonly days: ReadonlyMap<string, ArchivedDay>;
}

const CONTEXT_PATH = /^context\/[0-9-]+\.json$/;
const PATH = /^(?:days|months)\/[0-9-]+\.[a-z.]+$/;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isPath(v: unknown): v is string {
  return typeof v === "string" && PATH.test(v);
}

/** Parses `history/index.json` (schema_version 1). Throws on anything it does not understand. */
export function parseArchiveIndex(json: unknown): ArchiveIndex {
  if (!isRecord(json) || json.schema_version !== 1) throw new Error("archive index: unsupported schema");
  const { updated_utc: updatedUtc, files, days } = json;
  if (typeof updatedUtc !== "string" || !isRecord(files) || !Array.isArray(days)) {
    throw new Error("archive index: malformed");
  }
  const digests = new Map<string, string>();
  for (const [path, file] of Object.entries(files)) {
    if (!isPath(path) || !isRecord(file) || !isSha256(file.sha256)) throw new Error("archive index: malformed file");
    digests.set(path, file.sha256);
  }
  // Days archived before 2026-12-24 have no air of their own.
  const contexts = isRecord(json.context_files) ? json.context_files : {};
  for (const [path, file] of Object.entries(contexts)) {
    if (CONTEXT_PATH.test(path) && isRecord(file) && isSha256(file.sha256)) digests.set(path, file.sha256);
  }
  const byDate = new Map<string, ArchivedDay>();
  let firstDate: string | null = null;
  for (const day of days) {
    if (!isRecord(day) || typeof day.date_local !== "string" || !isPath(day.parquet)) {
      throw new Error("archive index: malformed day");
    }
    if (day.manifest !== null && !isPath(day.manifest)) throw new Error("archive index: malformed day");
    byDate.set(day.date_local, {
      parquet: day.parquet,
      manifest: day.manifest,
      context: typeof day.context === "string" && digests.has(day.context) ? day.context : null,
    });
    if (firstDate === null || day.date_local < firstDate) firstDate = day.date_local;
  }
  return { updatedUtc, firstDate, digests, days: byDate };
}

export async function loadArchiveIndex(signal?: AbortSignal): Promise<ArchiveIndex> {
  const json = await fetchJson(`${LIVE_RUNS_BASE_URL}history/index.json`, {
    cache: "no-cache",
    signal,
    timeoutMs: 6_000,
    retries: 1,
    label: "archive index",
  });
  return parseArchiveIndex(json);
}

/** The files of an archived day, or why it cannot be opened. */
export function archivedRunSource(
  index: ArchiveIndex,
  date: string,
  baseUrl = LIVE_RUNS_BASE_URL,
): RunSource | "not_archived" | "no_manifest" {
  const day = index.days.get(date);
  if (day === undefined) return "not_archived";
  if (day.manifest === null) return "no_manifest";
  const file = (path: string) => versionedFile(`${baseUrl}history/${path}`, index.digests.get(path), index.updatedUtc);
  return { slot: `archive/${date}`, localDay: date, parquet: file(day.parquet), manifest: file(day.manifest), ...(day.context === null ? {} : { context: file(day.context) }) };
}
