/**
 * Time on the timeline (PRODUCT §5): playback at ×600 (a 24 h day in 2.4 min) and the eased
 * jump to a chapter's time (≤ 1.5 s).
 */

/** Simulated seconds per real second while playing. Declared on screen next to the button. */
export const PLAYBACK_SPEED = 600;

/** Duration of the camera and time move when entering a chapter (PRODUCT §5: ≤ 1.5 s). */
export const CHAPTER_TRANSITION_MS = 1200;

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

/** Ease-out cubic on [0, 1]: fast start, gentle arrival (DESIGN §5: no bounce). */
export function easeOut(t: number): number {
  const c = Math.min(Math.max(t, 0), 1);
  return 1 - (1 - c) ** 3;
}

/** Fractional playhead position `elapsedMs` into a transition from `from` to `to`. */
export function transitionPlayhead(
  from: number,
  to: number,
  elapsedMs: number,
  durationMs = CHAPTER_TRANSITION_MS,
): number {
  if (durationMs <= 0) return to;
  return from + (to - from) * easeOut(elapsedMs / durationMs);
}

/** Step shown `elapsedMs` into a transition from `from` to `to`. */
export function transitionStep(from: number, to: number, elapsedMs: number, durationMs = CHAPTER_TRANSITION_MS): number {
  return Math.round(transitionPlayhead(from, to, elapsedMs, durationMs));
}
