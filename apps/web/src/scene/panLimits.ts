/**
 * Where the viewer may pan the camera's target (backlog follow-up: «moverse por el mapa»). Left-drag
 * pans along the ground; the target stays inside the fenced area plus a margin and never goes under
 * the ground or high above it, so the plant can't be lost off screen.
 */
export interface PanLimits {
  readonly halfSpanM: number;
  readonly maxHeightM: number;
}

export const PAN_MARGIN = 0.75;
export const PAN_MAX_HEIGHT_M = 40;

/** Pan limits from the fence width in scene metres. */
export function panLimits(fenceWidthM: number): PanLimits {
  return { halfSpanM: fenceWidthM * PAN_MARGIN, maxHeightM: PAN_MAX_HEIGHT_M };
}

/** Clamps a target to the limits and returns it as a new tuple (x, y, z). */
export function clampPanTarget(
  target: readonly [number, number, number],
  limits: PanLimits,
): [number, number, number] {
  const c = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  return [
    c(target[0], -limits.halfSpanM, limits.halfSpanM),
    c(target[1], 0, limits.maxHeightM),
    c(target[2], -limits.halfSpanM, limits.halfSpanM),
  ];
}
