/** Focal lengths are given for a 36 × 20.25 mm sensor, the 16:9 crop of a full-frame camera. */
const SENSOR_HEIGHT_MM = 20.25;
const WIDE = 16 / 9;

/** Narrow windows open the lens so that a shot keeps most of its width. */
const widen = (aspect: number): number => (aspect < WIDE ? Math.min(2.1, (WIDE / aspect) ** 0.55) : 1);

/** Vertical angle in degrees. */
export function verticalFovDeg(focalMm: number, aspect: number): number {
  return (2 * Math.atan((SENSOR_HEIGHT_MM / 2 / focalMm) * widen(aspect)) * 180) / Math.PI;
}

/**
 * Focal length with which a window of `aspect` shows what a picture taken at `focalMm` and `pictureAspect` shows
 * when it covers that window (`object-fit: cover`): one can take the place of the other.
 */
export function focalLikePicture(focalMm: number, pictureAspect: number, aspect: number): number {
  return ((focalMm * widen(aspect)) / widen(pictureAspect)) * Math.max(1, aspect / pictureAspect);
}
