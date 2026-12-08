/**
 * Scene frame (.claude/rules/web.md): 1 u = 1 m, y up, +Z north, origin at the POI.
 *
 * three.js is right-handed, so with y up and +Z north, +X points WEST. The engine writes
 * layout.json with x east; `toScene` flips it. The parametric assets are symmetric east-west,
 * so the flip does not mirror them.
 */

const DEG = Math.PI / 180;

/** (x east, z north) in metres → scene (x, z). */
export function toScene(xEastM: number, zNorthM: number): [number, number] {
  return [-xEastM, zNorthM];
}

/**
 * Rotation about the scene z axis (the N–S tracker axis) for a pvlib tracker angle.
 * pvlib: positive turns the modules to face west (afternoon), negative east (morning).
 * A positive rotation about scene +Z (north) lifts the normal towards -X, which is east, so the
 * sign flips.
 */
export function trackerRotationZ(trackerAngleDeg: number): number {
  return -trackerAngleDeg * DEG;
}

/** Unit vector towards the sun in scene coordinates. Azimuth clockwise from north. */
export function sunDirection(azimuthDeg: number, elevationDeg: number): [number, number, number] {
  const a = azimuthDeg * DEG;
  const e = elevationDeg * DEG;
  const east = Math.sin(a) * Math.cos(e);
  const north = Math.cos(a) * Math.cos(e);
  return [-east, Math.sin(e), north];
}

/** Scene (x, z) → plan (x east, z north) in metres; inverse of `toScene`. */
export function fromScene(x: number, z: number): [number, number] {
  return [-x, z];
}
