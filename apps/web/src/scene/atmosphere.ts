/**
 * Horizon haze shared by the sky dome and the scene fog (DESIGN §6). The sky shader and
 * `FogExp2` read the same colour so distant hills dissolve into the sky instead of standing
 * out as a band. Pure functions, no allocation: callers pass the output object.
 */
import { sceneSky } from "@vega/ui-tokens";

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

function hexToRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}

const HORIZON_NIGHT = hexToRgb(sceneSky.horizonNight);
const HORIZON_TWILIGHT = hexToRgb(sceneSky.horizonTwilight);
const HORIZON_DAY = hexToRgb(sceneSky.horizonDay);

/** GLSL `smoothstep`, so the CPU weights match the sky shader exactly. */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export interface SkyWeights {
  night: number;
  twilight: number;
  day: number;
}

/** Elevation weights used by both the sky gradient and the horizon haze. */
export function skyWeights(elevationDeg: number, out: SkyWeights): SkyWeights {
  out.day = smoothstep(-2, 22, elevationDeg);
  out.twilight = smoothstep(-13, 2, elevationDeg) * (1 - smoothstep(4, 24, elevationDeg));
  out.night = 1 - smoothstep(-12, 2, elevationDeg);
  return out;
}

const SCRATCH_WEIGHTS: SkyWeights = { night: 0, twilight: 0, day: 0 };

/**
 * Horizon colour in display (sRGB) components for a solar elevation. The weights are not
 * normalised on purpose: the shader blends them the same way, and the dip between night and
 * twilight darkens the horizon as the real sky does.
 */
export function horizonColor(elevationDeg: number, out: Rgb): Rgb {
  const w = skyWeights(elevationDeg, SCRATCH_WEIGHTS);
  out.r = HORIZON_NIGHT.r * w.night + HORIZON_TWILIGHT.r * w.twilight + HORIZON_DAY.r * w.day;
  out.g = HORIZON_NIGHT.g * w.night + HORIZON_TWILIGHT.g * w.twilight + HORIZON_DAY.g * w.day;
  out.b = HORIZON_NIGHT.b * w.night + HORIZON_TWILIGHT.b * w.twilight + HORIZON_DAY.b * w.day;
  return out;
}

/** Exponential-squared fog density (1/m): clean clarity over the plant, soft dissolution at the horizon ridge. */
export const FOG_DENSITY_NIGHT = 0.00012;
export const FOG_DENSITY_DAY = 0.000155;

export function fogDensity(elevationDeg: number): number {
  const d = smoothstep(-8, 12, elevationDeg);
  return FOG_DENSITY_NIGHT + (FOG_DENSITY_DAY - FOG_DENSITY_NIGHT) * d;
}

/** Fraction of a surface colour replaced by fog at distance `m` (three.js FogExp2). */
export function fogFactor(density: number, distanceM: number): number {
  const x = density * distanceM;
  return 1 - Math.exp(-x * x);
}
