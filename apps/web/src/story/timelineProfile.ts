/**
 * Geometry of the chronological ruler (PRE_LAUNCH_AUDIT 1.1, Alternative A): pure functions that
 * turn run or event series into SVG paths in a `viewBox="0 0 (n−1) height"` coordinate system,
 * one x unit per sample. No domain values live here: every series comes from the run or event.
 */

export interface Interval {
  /** First sample index of the interval. */
  readonly start: number;
  /** Last sample index of the interval (inclusive). */
  readonly end: number;
}

function finite(v: number | undefined): number {
  return v !== undefined && Number.isFinite(v) ? v : 0;
}

/** Largest finite value of a series (0 when empty). */
export function seriesMax(values: ArrayLike<number>): number {
  let max = 0;
  for (let i = 0; i < values.length; i++) max = Math.max(max, finite(values[i]));
  return max;
}

/** Smallest and largest finite values of a series. */
export function seriesRange(values: ArrayLike<number>): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v === undefined || !Number.isFinite(v)) continue;
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  if (min === Infinity) return { min: 0, max: 0 };
  return { min, max };
}

const fmt = (v: number): string => (Math.round(v * 100) / 100).toString();

/** y for a value in [min, max] mapped to [height, 0] (SVG y grows downwards). */
function yOf(v: number, min: number, max: number, height: number): number {
  const span = max - min;
  if (span <= 0) return height;
  return height - ((v - min) / span) * height;
}

/**
 * Closed area under a non-negative series, from 0 up to `max`, as an SVG path.
 * Used for the silhouette of PV available and PV generated power.
 */
export function areaPath(values: ArrayLike<number>, max: number, height: number): string {
  const n = values.length;
  if (n === 0) return "";
  const parts = [`M0 ${fmt(height)}`];
  for (let i = 0; i < n; i++) {
    const v = Math.max(0, finite(values[i]));
    parts.push(`L${fmt(i)} ${fmt(yOf(Math.min(v, max), 0, max, height))}`);
  }
  parts.push(`L${fmt(n - 1)} ${fmt(height)}Z`);
  return parts.join("");
}

/**
 * Stepped line of a series held constant over each sample (the OMIE price is a 15-min block):
 * each sample `i` runs flat from x = i to x = i + 1, clipped at the last sample.
 */
export function stepLinePath(values: ArrayLike<number>, min: number, max: number, height: number): string {
  const n = values.length;
  if (n === 0) return "";
  const last = n - 1;
  const parts: string[] = [];
  for (let i = 0; i < n; i++) {
    const y = fmt(yOf(finite(values[i]), min, max, height));
    const x0 = fmt(i);
    const x1 = fmt(Math.min(i + 1, last));
    parts.push(i === 0 ? `M${x0} ${y}` : `L${x0} ${y}`);
    if (i < last) parts.push(`L${x1} ${y}`);
  }
  return parts.join("");
}

/** Continuous polyline of a series against a sample axis. */
export function linePath(values: ArrayLike<number>, min: number, max: number, height: number): string {
  const n = values.length;
  const parts: string[] = [];
  for (let i = 0; i < n; i++) {
    parts.push(`${i === 0 ? "M" : "L"}${fmt(i)} ${fmt(yOf(finite(values[i]), min, max, height))}`);
  }
  return parts.join("");
}

/** Runs of consecutive samples where the series is ≤ 0 (e.g. non-positive day-ahead price). */
export function nonPositiveIntervals(values: ArrayLike<number>): Interval[] {
  const out: Interval[] = [];
  let start = -1;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    const hit = v !== undefined && Number.isFinite(v) && v <= 0;
    if (hit && start < 0) start = i;
    if (!hit && start >= 0) {
      out.push({ start, end: i - 1 });
      start = -1;
    }
  }
  if (start >= 0) out.push({ start, end: values.length - 1 });
  return out;
}

/**
 * Sample indices whose local time `HH:MM` falls on a whole hour that is a multiple of `everyHours`,
 * plus the last sample so the ruler closes the day.
 */
export function hourTicks(localTime: readonly string[], everyHours: number): { index: number; label: string }[] {
  const ticks: { index: number; label: string }[] = [];
  localTime.forEach((hhmm, index) => {
    const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
    if (!m) return;
    const hour = Number(m[1]);
    if (m[2] === "00" && hour % everyHours === 0) ticks.push({ index, label: m[1] ?? "" });
  });
  const last = localTime.length - 1;
  if (last > 0 && ticks[ticks.length - 1]?.index !== last) {
    const endTime = localTime[last] ?? "";
    ticks.push({ index: last, label: endTime.startsWith("23:") ? "24" : endTime });
  }
  return ticks;
}

/** Index of the sample nearest a value in a sorted ascending series. */
export function nearestIndex(sorted: ArrayLike<number>, value: number): number {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < sorted.length; i++) {
    const d = Math.abs(finite(sorted[i]) - value);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

/** Fraction [0, 1] of a sample index along a ruler of `n` samples. */
export function fractionOf(index: number, n: number): number {
  if (n <= 1) return 0;
  return Math.min(1, Math.max(0, index / (n - 1)));
}
