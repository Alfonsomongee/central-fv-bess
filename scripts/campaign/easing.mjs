/**
 * Centralized easing and timing utilities for Vega del Guadiana campaign plates.
 * Consistent with `motion.easing = cubic-bezier(0.2, 0, 0, 1)` in `@vega/ui-tokens`.
 */

export function clamp01(t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return t;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Normalized progress within [start, end], clamped to [0, 1]. */
export function progress(t, start, end) {
  if (end <= start) return t >= end ? 1 : 0;
  return clamp01((t - start) / (end - start));
}

/** Decelerating cubic curve — crisp arrivals without bounce. */
export function easeOutCubic(t) {
  const k = clamp01(t);
  return 1 - (1 - k) ** 3;
}

/** Symmetric quartic curve — smooth continuous pans and trace camera glides. */
export function easeInOutQuart(t) {
  const k = clamp01(t);
  return k < 0.5 ? 8 * k ** 4 : 1 - ((-2 * k + 2) ** 4) / 2;
}

/** Subtle ease-in-out sine for ambient drifts. */
export function easeInOutSine(t) {
  const k = clamp01(t);
  return -(Math.cos(Math.PI * k) - 1) / 2;
}
