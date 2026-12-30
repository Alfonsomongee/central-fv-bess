/**
 * The gesture of the cover: the day runs while the button is held and the battery stores; letting go sells
 * until midnight. A short tap never sells: it leaves the day running until the next one (ADR 0049).
 */
export type Phase = "idle" | "storing" | "paused" | "selling" | "closed";

export interface Hold {
  readonly phase: Phase;
  /** Quarter of the day, with its fraction. */
  readonly at: number;
  /** Quarter from which the battery sells; null while it has not been let go. */
  readonly release: number | null;
  /** The day goes on without the finger, after a short tap. */
  readonly latched: boolean;
  /** When the button went down, in milliseconds of the page. */
  readonly pressedAt: number;
  /** Releases of the days already closed in this visit. */
  readonly tries: readonly number[];
}

export interface Span {
  readonly start: number;
  readonly end: number;
}

/** A press shorter than this is a tap. */
export const TAP_MS = 700;
/** Quarters of an hour that pass each second: some six seconds from noon to the evening, and one to midnight. */
const STORING_PER_S = 5.8;
const SELLING_PER_S = 10.4;

export const atRest = (day: Span): Hold => ({ phase: "idle", at: day.start, release: null, latched: false, pressedAt: 0, tries: [] });

export const closedAt = (hold: Hold, day: Span, release: number): Hold => ({
  ...hold,
  phase: "closed",
  at: day.end,
  release,
  latched: false,
  tries: hold.tries.includes(release) ? hold.tries : [...hold.tries, release],
});

/** The battery sells from the next quarter: the market has no shorter ones. */
const letGo = (hold: Hold, day: Span): Hold => ({ ...hold, phase: "selling", latched: false, release: Math.min(day.end, Math.max(day.start, Math.ceil(hold.at - 1e-6))) });

export function press(hold: Hold, day: Span, now: number): Hold {
  if (hold.phase === "selling") return hold;
  if (hold.phase === "storing") {
    if (!hold.latched) return hold;
    // A double tap is the habit of one tap, not a wish to sell; if the finger stays down, it is a press.
    return now - hold.pressedAt < TAP_MS ? { ...hold, latched: false, pressedAt: now } : letGo(hold, day);
  }
  const from = hold.phase === "paused" ? hold.at : day.start;
  return { ...hold, phase: "storing", at: from, release: null, latched: false, pressedAt: now };
}

export function lift(hold: Hold, day: Span, now: number): Hold {
  if (hold.phase !== "storing" || hold.latched) return hold;
  return now - hold.pressedAt < TAP_MS ? { ...hold, latched: true } : letGo(hold, day);
}

/** One tap from whoever cannot hold: a screen reader, a switch. */
export const tap = (hold: Hold, day: Span, now: number): Hold => lift(press(hold, day, now), day, now);

/** The system took the finger away, or the page is not in sight: the day waits, and nothing is sold. */
export const interrupt = (hold: Hold): Hold => (hold.phase === "storing" ? { ...hold, phase: "paused", latched: false } : hold);

export function advance(hold: Hold, day: Span, seconds: number, calm: boolean): Hold {
  if (hold.phase === "storing") {
    const at = hold.at + seconds * STORING_PER_S;
    return at >= day.end ? closedAt(hold, day, day.end) : { ...hold, at };
  }
  if (hold.phase === "selling" && hold.release !== null) {
    const at = calm ? day.end : hold.at + seconds * SELLING_PER_S;
    return at >= day.end ? closedAt(hold, day, hold.release) : { ...hold, at };
  }
  return hold;
}

export const isRunning = (hold: Hold): boolean => hold.phase === "storing" || hold.phase === "selling";
