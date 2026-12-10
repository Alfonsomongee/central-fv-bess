/**
 * Shareable state of the main view (PRODUCT §3.7, §4): `?cap=3&t=13:15&eq=BESS-B07&cf=1`.
 * Chapter, local time of the run and selected equipment. Anything malformed is ignored rather
 * than shown as an error: a bad link still opens the plant.
 */
import type { RunData } from "../data/run";
import { FIRST_CHAPTER, LAST_CHAPTER } from "./story";

export interface StoryQuery {
  readonly cap: number | null;
  /** Local time "HH:MM" of the run's day. */
  readonly t: string | null;
  /** Equipment id of data/assets/equipment.yaml (W2-8). */
  readonly eq: string | null;
  /** «Sin batería» side of the chapter comparator (`cf=1`, PRODUCT §5). */
  readonly cf?: boolean;
}

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
const EQUIPMENT_ID = /^[A-Z0-9][A-Z0-9_-]{0,31}$/;

export function parseStoryQuery(search: string): StoryQuery {
  const q = new URLSearchParams(search);
  const capRaw = q.get("cap");
  const cap = capRaw !== null && /^\d+$/.test(capRaw) ? Number(capRaw) : null;
  const t = q.get("t");
  const eq = q.get("eq");
  return {
    cap: cap !== null && cap >= FIRST_CHAPTER && cap <= LAST_CHAPTER ? cap : null,
    t: t !== null && HHMM.test(t) ? t : null,
    eq: eq !== null && EQUIPMENT_ID.test(eq) ? eq : null,
    ...(q.get("cf") === "1" ? { cf: true } : {}),
  };
}

/** Query string without the leading "?", keys in a fixed order; empty fields are left out. */
export function serializeStoryQuery(s: StoryQuery): string {
  const parts: string[] = [];
  if (s.cap !== null) parts.push(`cap=${String(s.cap)}`);
  if (s.t !== null) parts.push(`t=${s.t}`);
  if (s.eq !== null) parts.push(`eq=${encodeURIComponent(s.eq)}`);
  if (s.cf === true) parts.push("cf=1");
  return parts.join("&");
}

/** Step for a local time: the exact quarter if present, otherwise the nearest one of the day. */
export function stepFromQueryTime(run: RunData, hhmm: string): number {
  const exact = run.localTime.indexOf(hhmm);
  if (exact >= 0) return exact;
  const m = HHMM.exec(hhmm);
  if (!m) return -1;
  const minutes = Number(m[1]) * 60 + Number(m[2]);
  return Math.min(run.steps - 1, Math.round(minutes / run.manifest.timestep_min));
}

export function queryTimeFromStep(run: RunData, step: number): string {
  const t = run.localTime[step];
  if (t === undefined) throw new RangeError(`no step ${String(step)}`);
  return t;
}
