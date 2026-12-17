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
  const seen = new Set<string>();
  localTime.forEach((hhmm, index) => {
    const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
    if (!m) return;
    const hourStr = m[1] ?? "";
    const hour = Number(hourStr);
    if (m[2] === "00" && hour % everyHours === 0 && !seen.has(hourStr)) {
      seen.add(hourStr);
      ticks.push({ index, label: hourStr });
    }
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

/** Below this magnitude (MW) a battery power is read as zero (same deadband as the readings). */
const BATTERY_DEADBAND_MW = 0.05;

/** Vertical scale of the power lane: where the zero line falls and how many px one MW takes. */
export interface PowerLaneScale {
  readonly zeroY: number;
  readonly unitPx: number;
  /** MW that fit above the zero line (sun, and the battery storing). */
  readonly up: number;
  /** MW that fit below the zero line (the battery delivering). */
  readonly down: number;
}

/**
 * The power lane has the zero line inside it: the sun and the battery storing go up, the battery
 * delivering goes down (DESIGN §2.4: the side of zero gives the sense). `sunMw` is the largest of the
 * upward series, `bessMw` the battery power with the project sign (> 0 delivers).
 */
export function powerLaneScale(sunMw: ArrayLike<number>, bessMw: ArrayLike<number>, height: number): PowerLaneScale {
  let storeMax = 0;
  let deliverMax = 0;
  for (let i = 0; i < bessMw.length; i++) {
    const v = finite(bessMw[i]);
    storeMax = Math.max(storeMax, -v);
    deliverMax = Math.max(deliverMax, v);
  }
  const up = Math.max(seriesMax(sunMw), storeMax);
  const down = deliverMax;
  const total = up + down;
  if (total <= 0) return { zeroY: height, unitPx: 0, up, down };
  return { zeroY: (up / total) * height, unitPx: height / total, up, down };
}

/** Closed area between the zero line and a non-negative magnitude, going up or down from the line. */
export function bandPath(magnitudes: ArrayLike<number>, scale: PowerLaneScale, direction: "up" | "down"): string {
  const n = magnitudes.length;
  if (n === 0) return "";
  const sign = direction === "up" ? -1 : 1;
  const y = (v: number): string => fmt(scale.zeroY + sign * Math.max(0, finite(v)) * scale.unitPx);
  const parts = [`M0 ${fmt(scale.zeroY)}`];
  for (let i = 0; i < n; i++) parts.push(`L${fmt(i)} ${y(magnitudes[i] ?? 0)}`);
  parts.push(`L${fmt(n - 1)} ${fmt(scale.zeroY)}Z`);
  return parts.join("");
}

/** Open line along the top of an upward magnitude (the outline of the sun that was available). */
export function topLinePath(magnitudes: ArrayLike<number>, scale: PowerLaneScale): string {
  const parts: string[] = [];
  for (let i = 0; i < magnitudes.length; i++) {
    parts.push(`${i === 0 ? "M" : "L"}${fmt(i)} ${fmt(scale.zeroY - Math.max(0, finite(magnitudes[i])) * scale.unitPx)}`);
  }
  return parts.join("");
}

export interface ProfileSummaryInput {
  readonly localTime: readonly string[];
  readonly timestepMin: number;
  readonly price: ArrayLike<number>;
  /** Battery power, project sign: > 0 delivers, < 0 stores. */
  readonly pBessMw: ArrayLike<number>;
}

export interface ProfileSummary {
  readonly priceMin: number;
  readonly priceMax: number;
  /** Hours with price ≤ 0 and the first and last quarter of them (null when there are none). */
  readonly nonPositiveHours: number;
  readonly nonPositiveFrom: string | null;
  readonly nonPositiveTo: string | null;
  readonly storeMaxMw: number;
  readonly storeFrom: string | null;
  readonly storeTo: string | null;
  readonly deliverMaxMw: number;
  readonly deliverFrom: string | null;
  readonly deliverTo: string | null;
}

/** Facts of the day that the two lanes show, for the text alternative read by screen readers. */
export function profileSummary(input: ProfileSummaryInput): ProfileSummary {
  const { localTime, timestepMin, price, pBessMw } = input;
  const range = seriesRange(price);
  let nonPositive = 0;
  let npFirst = -1;
  let npLast = -1;
  let storeMax = 0;
  let storeFirst = -1;
  let storeLast = -1;
  let deliverMax = 0;
  let deliverFirst = -1;
  let deliverLast = -1;
  for (let i = 0; i < price.length; i++) {
    const p = price[i];
    if (p !== undefined && Number.isFinite(p) && p <= 0) {
      nonPositive += 1;
      if (npFirst < 0) npFirst = i;
      npLast = i;
    }
  }
  for (let i = 0; i < pBessMw.length; i++) {
    const v = finite(pBessMw[i]);
    if (v < -BATTERY_DEADBAND_MW) {
      storeMax = Math.max(storeMax, -v);
      if (storeFirst < 0) storeFirst = i;
      storeLast = i;
    } else if (v > BATTERY_DEADBAND_MW) {
      deliverMax = Math.max(deliverMax, v);
      if (deliverFirst < 0) deliverFirst = i;
      deliverLast = i;
    }
  }
  const at = (i: number): string | null => (i < 0 ? null : (localTime[i] ?? null));
  return {
    priceMin: range.min,
    priceMax: range.max,
    nonPositiveHours: (nonPositive * timestepMin) / 60,
    nonPositiveFrom: at(npFirst),
    nonPositiveTo: at(npLast),
    storeMaxMw: storeMax,
    storeFrom: at(storeFirst),
    storeTo: at(storeLast),
    deliverMaxMw: deliverMax,
    deliverFrom: at(deliverFirst),
    deliverTo: at(deliverLast),
  };
}

/**
 * Axis labels that do not sit under the needle's own hour label: a tick closer than `minGap` (fraction of the
 * axis) to the needle is dropped, so «23:45» never overprints «24».
 */
export function ticksClearOfNeedle<T extends { index: number }>(
  ticks: readonly T[],
  steps: number,
  needleStep: number,
  minGap: number,
): T[] {
  const needle = fractionOf(needleStep, steps);
  return ticks.filter((tick) => Math.abs(fractionOf(tick.index, steps) - needle) >= minGap);
}
