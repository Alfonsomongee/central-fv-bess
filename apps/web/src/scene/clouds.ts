/**
 * Cloudiness of the scene from the run (ADR 0017). Real days carry observed or forecast
 * irradiance; the ratio of GHI to clear-sky GHI (clear-sky index) says how much of the sky is
 * shading the site. The stage turns it into clouds when the weather layers of the day are not published.
 */
import type { RunData } from "../data/run";

/** Below this clear-sky GHI (low sun) the index is too noisy; the day's mean is used instead. */
const MIN_CLEAR_GHI_W_PER_M2 = 80;
/** Render thresholds (not physics): clear-sky index read as clear sky / as fully overcast. */
const KC_CLEAR = 0.92;
const KC_OVERCAST = 0.3;

function smoothstep(from: number, to: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** Cover 0..1 from a clear-sky index (1 = clear). */
export function coverFromIndex(kc: number): number {
  return 1 - smoothstep(KC_OVERCAST, KC_CLEAR, kc);
}

/**
 * Cloud cover per step, or `null` when the run has no clear-sky column. Steps with the sun too
 * low take the mean index of the day's reliable steps, so dawn and dusk do not flicker.
 */
export function cloudCover(run: RunData): Float64Array | null {
  const clear = run.optional.ghi_clear_w_per_m2;
  if (!clear) return null;
  const ghi = run.numeric.ghi_w_per_m2;
  const kc = new Float64Array(run.steps);
  let sum = 0;
  let count = 0;
  for (let i = 0; i < run.steps; i++) {
    const c = clear[i] ?? 0;
    const g = ghi[i] ?? 0;
    if (c >= MIN_CLEAR_GHI_W_PER_M2) {
      kc[i] = Math.min(1.2, Math.max(0, g / c));
      sum += kc[i] ?? 0;
      count++;
    } else {
      kc[i] = Number.NaN;
    }
  }
  const mean = count > 0 ? sum / count : 1;
  const out = new Float64Array(run.steps);
  for (let i = 0; i < run.steps; i++) {
    const k = kc[i] ?? Number.NaN;
    out[i] = coverFromIndex(Number.isNaN(k) ? mean : k);
  }
  return out;
}

/** Linear interpolation of the cover at a fractional playhead. */
export function coverAt(cover: Float64Array | null, position: number): number {
  if (!cover || cover.length === 0) return 0;
  const p = Math.min(cover.length - 1, Math.max(0, position));
  const i = Math.floor(p);
  const a = cover[i] ?? 0;
  const b = cover[Math.min(cover.length - 1, i + 1)] ?? a;
  return a + (b - a) * (p - i);
}
