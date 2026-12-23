/** Colour and strength of the light of each instant, and the exposure of the picture. Pure functions. */
import { EXPOSURE, NIGHT } from "../look";
import { PLANET_RADIUS, VIEW_HEIGHT, luminance, skyIrradiance, sourceVisibility, type AtmosphereTables, type Vec3 } from "./model";

export interface LightState {
  /** Multiplies every light of the scene, so that colours fit the half-float range from noon to moonlight. */
  readonly exposure: number;
  readonly sun: Vec3;
  readonly moon: Vec3;
  /** Irradiance of the sky on the ground. */
  readonly ambient: Vec3;
  /** Light of sun and moon at the height of a cloud layer. */
  readonly at: (heightKm: number) => Vec3;
}

const scale = (v: Vec3, s: number): Vec3 => [v[0] * s, v[1] * s, v[2] * s];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** Light of the moon over that of the full moon for an illuminated fraction: the full moon is much brighter. */
export function moonBrightness(illuminated: number): number {
  const phaseDeg = (Math.acos(Math.min(1, Math.max(-1, 2 * illuminated - 1))) * 180) / Math.PI;
  // Allen, Astrophysical Quantities: magnitude over the full moon against the phase angle.
  return 10 ** (-0.4 * (0.026 * phaseDeg + 4e-9 * phaseDeg ** 4));
}

export function lightAt(tables: AtmosphereTables, sunDir: Vec3, moonDir: Vec3, illuminated: number, cover: number): LightState {
  const eye = PLANET_RADIUS + VIEW_HEIGHT;
  const moonPower = NIGHT.fullMoon * moonBrightness(illuminated);
  const beam = (1 - cover) ** 1.4;
  const sun = scale(sourceVisibility(tables, eye, sunDir[1]), beam);
  const moon = scale(sourceVisibility(tables, eye, moonDir[1]), moonPower * beam);
  const sky = add(skyIrradiance(tables, sunDir), scale(skyIrradiance(tables, moonDir), moonPower));
  const blocked = scale(add(scale(sourceVisibility(tables, eye, sunDir[1]), Math.max(0, sunDir[1])), sky), 0.45 * cover);
  const ambient = add(add(scale(sky, 1 - 0.55 * cover), blocked), scale(NIGHT.airglow, Math.PI));
  const received = luminance(ambient) + luminance(sun) * Math.max(0.06, sunDir[1]) + luminance(moon) * Math.max(0, moonDir[1]);
  const reference = 0.95;
  const exposure = ((EXPOSURE.key * Math.PI) / 0.22 / reference) * (reference / received) ** EXPOSURE.adaptation;
  return {
    exposure,
    sun,
    moon,
    ambient,
    at: (heightKm) => {
      const r = PLANET_RADIUS + heightKm;
      return add(sourceVisibility(tables, r, sunDir[1]), scale(sourceVisibility(tables, r, moonDir[1]), moonPower));
    },
  };
}
