/**
 * Where the viewer may pan the camera's target (backlog follow-up: «moverse por el mapa»). Left-drag
 * pans along the ground; the target stays inside the fenced area plus a margin and never goes under
 * the ground or high above it, so the plant can't be lost off screen.
 *
 * The box is built around the fence and the POI, in scene coordinates. The scene origin is the POI, which
 * lies outside the fence, so a box centred on the origin would cut off the framings of the tour and
 * pull the camera's target away from the equipment a step looks at; a box around the fence alone would
 * do the same to the POI when it is picked in the single-line diagram.
 */
import type { Rect } from "../data/layout";
import { toScene } from "./frame";

export interface PanLimits {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly maxHeightM: number;
}

/** Margin around the fence, as a share of its longer side. */
export const PAN_MARGIN = 0.25;
export const PAN_MAX_HEIGHT_M = 40;

/** Pan limits from the fence rectangle in plan metres (x east, z north), widened to take in the POI (origin). */
export function panLimits(fence: Rect): PanLimits {
  const [x0, z0] = toScene(fence[0], fence[1]);
  const [x1, z1] = toScene(fence[2], fence[3]);
  const margin = PAN_MARGIN * Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0));
  return {
    minX: Math.min(x0, x1, 0) - margin,
    maxX: Math.max(x0, x1, 0) + margin,
    minZ: Math.min(z0, z1, 0) - margin,
    maxZ: Math.max(z0, z1, 0) + margin,
    maxHeightM: PAN_MAX_HEIGHT_M,
  };
}

/** Clamps a target to the limits and returns it as a new tuple (x, y, z). */
export function clampPanTarget(
  target: readonly [number, number, number],
  limits: PanLimits,
): [number, number, number] {
  const c = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  return [
    c(target[0], limits.minX, limits.maxX),
    c(target[1], 0, limits.maxHeightM),
    c(target[2], limits.minZ, limits.maxZ),
  ];
}
