/** Point where a ray (origin o, direction d) meets the ground plane y = 0, or null if it points up or is parallel. */
export function groundHit(
  o: readonly [number, number, number],
  d: readonly [number, number, number],
): [number, number, number] | null {
  if (d[1] >= -1e-6) return null;
  const k = -o[1] / d[1];
  if (k <= 0) return null;
  return [o[0] + d[0] * k, 0, o[2] + d[2] * k];
}
