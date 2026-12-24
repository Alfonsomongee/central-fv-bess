/**
 * Time on the timeline (PRODUCT §5): playback at ×600 (a 24 h day in 2.4 min) and the eased
 * jump to a chapter's time.
 */

/** Simulated seconds per real second while playing. Declared on screen next to the button. */
export const PLAYBACK_SPEED = 600;

/** Time that the hours take to pass when entering a chapter: the light sweeps the field while the camera flies. */
export const CHAPTER_TRANSITION_MS = 2600;

/** Steps advanced per real millisecond for a series of `timestepMin` minutes. */
export function stepsPerMs(timestepMin: number, speed = PLAYBACK_SPEED): number {
  return speed / (timestepMin * 60_000);
}

/** Real minutes that playing a whole day takes at the playback speed (first step to the last). */
export function playbackMinutes(steps: number, timestepMin: number, speed = PLAYBACK_SPEED): number {
  return ((steps - 1) * timestepMin * 60) / speed / 60;
}

/** Next playhead (fractional step) after `dtMs`; stops at the last step. */
export function advancePlayhead(
  position: number,
  dtMs: number,
  timestepMin: number,
  steps: number,
): { position: number; ended: boolean } {
  const next = position + Math.max(0, dtMs) * stepsPerMs(timestepMin);
  const last = steps - 1;
  return next >= last ? { position: last, ended: true } : { position: next, ended: false };
}

/** From rest to rest on [0, 1], like the flight of the camera that goes with it. */
export function ease(t: number): number {
  const c = Math.min(Math.max(t, 0), 1);
  return c * c * c * (10 + c * (6 * c - 15));
}

/** Fractional playhead position `elapsedMs` into a transition from `from` to `to`. */
export function transitionPlayhead(
  from: number,
  to: number,
  elapsedMs: number,
  durationMs = CHAPTER_TRANSITION_MS,
): number {
  if (durationMs <= 0) return to;
  return from + (to - from) * ease(elapsedMs / durationMs);
}
