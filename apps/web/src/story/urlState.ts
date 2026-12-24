/**
 * Shareable state of the main view (PRODUCT §3.7, §4):
 * `?paso=2&plano=3&t=13:15&eq=BESS-B07&cf=1`, `?paso=cierre` or `?anexo=red`.
 * Step, shot of the step, local time of the run and selected equipment. Anything malformed is ignored rather
 * than shown as an error: a bad link still opens the plant. Links of the six-chapter tour
 * (`?cap=`) are redirected to their new step (ADR 0032).
 */
import type { RunData } from "../data/run";
import { parseQualityOverride } from "../scene/capability";
import { BALANCE_CHAPTER, beatCount, CLOSE_CHAPTER, counterfactualBeat, DEFAULT_CHAPTER, EVENT_CHAPTER } from "./story";

export interface StoryQuery {
  /** Chapter id of the tour (story.ts): 1–4 steps, 5 closing, 6 annex; null when the link names none. */
  readonly chapter: number | null;
  /** Beat of the chapter, from 0; written as `plano=2` and up. */
  readonly beat?: number;
  /** Local time "HH:MM" of the run's day. */
  readonly t: string | null;
  /** Equipment id of data/assets/equipment.yaml (W2-8). */
  readonly eq: string | null;
  /** «Sin batería» side of the midday comparator (`cf=1`, PRODUCT §5). */
  readonly cf?: boolean;
  /** The link was an old `?cap=` one: the address bar is rewritten to the new form. */
  readonly legacy?: boolean;
  /** The old overview (`cap=0`) now lives at the intro. */
  readonly toIntro?: boolean;
  /** Unrecognized or out-of-range parameters were present and should be cleaned from the address bar. */
  readonly dirty?: boolean;
}

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
const EQUIPMENT_ID = /^[A-Z0-9][A-Z0-9_-]{0,31}$/;
const ALLOWED_KEYS = new Set(["paso", "plano", "anexo", "t", "eq", "cf", "cap", "quality", "gpu", "render"]);

/** Old chapter of `?cap=` → chapter of the tour now. The old event is the annex. */
const LEGACY_CAP: Readonly<Record<number, number>> = {
  1: DEFAULT_CHAPTER,
  2: DEFAULT_CHAPTER,
  3: 2,
  4: 3,
  5: BALANCE_CHAPTER,
  6: EVENT_CHAPTER,
};
/** Chapter of the tour with the comparator. */
const COMPARATOR_CHAPTER = 2;
/** The comparator only existed at the old midday (`cap=3`). */
const LEGACY_COMPARATOR_CAP = 3;

function isValidParamValue(key: string, val: string): boolean {
  if (key === "paso") return val === "cierre" || /^[1-4]$/.test(val);
  if (key === "plano") return /^[2-9]$/.test(val);
  if (key === "anexo") return val === "red";
  if (key === "t") return HHMM.test(val);
  if (key === "eq") return EQUIPMENT_ID.test(val);
  if (key === "cf") return val === "1";
  if (key === "cap") return /^\d+$/.test(val) && (val === "0" || LEGACY_CAP[Number(val)] !== undefined);
  if (key === "gpu") return val === "webgl";
  if (key === "quality") return parseQualityOverride(`?quality=${val}`) !== null;
  if (key === "render") return val === "clean";
  return false;
}

export function parseStoryQuery(search: string): StoryQuery {
  const q = new URLSearchParams(search);
  let dirty = false;
  for (const [k, v] of q.entries()) {
    if (!ALLOWED_KEYS.has(k) || !isValidParamValue(k, v)) {
      dirty = true;
      break;
    }
  }
  if (q.get("anexo") === "red" && q.get("paso") !== null) dirty = true;

  const eqRaw = q.get("eq");
  const eq = eqRaw !== null && EQUIPMENT_ID.test(eqRaw) ? eqRaw : null;
  const cf = q.get("cf") === "1";

  const paso = q.get("paso");
  let chapter: number | null = null;
  if (q.get("anexo") === "red") chapter = EVENT_CHAPTER;
  else if (paso === "cierre") chapter = CLOSE_CHAPTER;
  else if (paso !== null && /^[1-4]$/.test(paso)) chapter = Number(paso);
  if (chapter !== null) {
    const t = q.get("t");
    const plano = q.get("plano");
    const asked = plano !== null && /^[2-9]$/.test(plano) ? Number(plano) - 1 : 0;
    // The comparator lives in one shot of its chapter: a link with it opens that shot.
    const beat = cf && chapter === COMPARATOR_CHAPTER ? counterfactualBeat(chapter) : asked;
    if (beat >= beatCount(chapter)) dirty = true;
    return {
      chapter,
      ...(beat > 0 && beat < beatCount(chapter) ? { beat } : {}),
      t: t !== null && HHMM.test(t) ? t : null,
      eq,
      ...(cf ? { cf: true } : {}),
      ...(dirty ? { dirty: true } : {}),
    };
  }

  const capRaw = q.get("cap");
  const cap = capRaw !== null && /^\d+$/.test(capRaw) ? Number(capRaw) : null;
  if (cap === 0) return { chapter: null, t: null, eq, toIntro: true, legacy: true, ...(dirty ? { dirty: true } : {}) };
  const mapped = cap !== null ? LEGACY_CAP[cap] : undefined;
  if (mapped !== undefined) {
    // Each step has its own time, so the old `t` goes; the comparator stays only where it was.
    return {
      chapter: mapped,
      t: null,
      eq,
      ...(cf && cap === LEGACY_COMPARATOR_CAP ? { cf: true, beat: counterfactualBeat(mapped) } : {}),
      legacy: true,
      ...(dirty ? { dirty: true } : {}),
    };
  }

  const t = q.get("t");
  return {
    chapter: null,
    t: t !== null && HHMM.test(t) ? t : null,
    eq,
    ...(cf ? { cf: true } : {}),
    ...(dirty ? { dirty: true } : {}),
  };
}

/** Query string without the leading "?", keys in a fixed order; empty fields are left out. */
export function serializeStoryQuery(s: StoryQuery): string {
  const parts: string[] = [];
  if (s.chapter === EVENT_CHAPTER) parts.push("anexo=red");
  else if (s.chapter === CLOSE_CHAPTER) parts.push("paso=cierre");
  else if (s.chapter !== null && s.chapter >= DEFAULT_CHAPTER && s.chapter <= BALANCE_CHAPTER) {
    parts.push(`paso=${String(s.chapter)}`);
  }
  if (s.beat !== undefined && s.beat > 0) parts.push(`plano=${String(s.beat + 1)}`);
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
