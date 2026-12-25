/** Focal lengths are given for a 36 × 20.25 mm sensor, the 16:9 crop of a full-frame camera. */
const SENSOR_HEIGHT_MM = 20.25;
const WIDE = 16 / 9;

/** Vertical angle in degrees. Narrow windows open the lens so that a shot keeps most of its width. */
export function verticalFovDeg(focalMm: number, aspect: number): number {
  const widen = aspect < WIDE ? Math.min(2.1, (WIDE / aspect) ** 0.55) : 1;
  return (2 * Math.atan((SENSOR_HEIGHT_MM / 2 / focalMm) * widen) * 180) / Math.PI;
}
