import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { localSiderealTimeDeg, moonState, refractionDeg, starFieldToScene, sunPosition, transform } from './moon';
import type { Vec3 } from './moon';

interface Reference {
  moon: {
    site: { lat: number; lon: number; height_m: number };
    rows: {
      utc: string;
      ra: number;
      dec: number;
      az: number;
      alt: number;
      last_h: number;
      illuminated_pct: number;
      diameter_arcsec: number;
      bright_limb_deg: number;
      distance_au: number;
      phase_angle_deg: number;
    }[];
  };
  sun: { rows: { utc: string; az: number; alt: number }[] };
  stars: { utc: string; rows: { name: string; j2000: [number, number]; alt: number; az: number }[] };
}

const ref = JSON.parse(
  readFileSync(new URL('./fixtures/reference-ephemeris.json', import.meta.url), 'utf8'),
) as Reference;
const { lat, lon, height_m: height } = ref.moon.site;
const D = Math.PI / 180;
const AU_KM = 149597870.7;

const direction = (alt: number, az: number): Vec3 => [
  Math.cos(alt * D) * Math.sin(az * D),
  Math.sin(alt * D),
  Math.cos(alt * D) * Math.cos(az * D),
];
function separation(a: Vec3, b: Vec3): number {
  return (2 * Math.asin(Math.min(1, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2))) / D;
}
const wrap = (d: number): number => Math.abs(((((d + 180) % 360) + 360) % 360) - 180);

describe('Moon against JPL Horizons (DE441)', () => {
  const worst = { sky: 0, phase: 0, lit: 0, limb: 0, distance: 0, lst: 0, diameter: 0 };
  for (const row of ref.moon.rows) {
    it(row.utc, () => {
      const m = moonState(new Date(row.utc), lat, lon, height);
      const sky = separation(direction(m.altitudeDeg, m.azimuthDeg), direction(row.alt, row.az));
      const lit = Math.abs(m.illuminatedFraction - row.illuminated_pct / 100);
      const phase = Math.abs(m.phaseAngleDeg - row.phase_angle_deg);
      const limb = wrap(m.brightLimbAngleDeg - row.bright_limb_deg);
      const distance = Math.abs(m.distanceKm - row.distance_au * AU_KM);
      const lst = wrap(localSiderealTimeDeg(new Date(row.utc), lon) - row.last_h * 15);
      const diameter = Math.abs(m.angularDiameterDeg * 3600 - row.diameter_arcsec);
      expect(sky).toBeLessThan(0.01);
      expect(phase).toBeLessThan(0.02);
      expect(lit).toBeLessThan(0.0002);
      // Horizons gives the light-time range: the Earth moves 38 km while the light arrives.
      expect(distance).toBeLessThan(60);
      expect(lst).toBeLessThan(0.005);
      expect(diameter).toBeLessThan(1);
      // At new and full moon the angle loses its meaning: Sun and Moon are (anti)aligned.
      if (row.phase_angle_deg > 2 && row.phase_angle_deg < 178) {
        expect(limb).toBeLessThan(0.1);
        worst.limb = Math.max(worst.limb, limb);
      }
      Object.assign(worst, {
        sky: Math.max(worst.sky, sky),
        phase: Math.max(worst.phase, phase),
        lit: Math.max(worst.lit, lit),
        distance: Math.max(worst.distance, distance),
        lst: Math.max(worst.lst, lst),
        diameter: Math.max(worst.diameter, diameter),
      });
    });
  }
  it('reports the measured error', () => {
    if (process.env['PLACE_REPORT']) process.stdout.write(`moon worst error ${JSON.stringify(worst)}\n`);
    expect(worst.sky).toBeGreaterThan(0);
  });
});

describe('Sun, refraction and stars', () => {
  it('puts the Sun within 0.02 degrees of Horizons', () => {
    for (const row of ref.sun.rows) {
      const s = sunPosition(new Date(row.utc), lat, lon, height);
      expect(separation(direction(s.altitudeDeg, s.azimuthDeg), direction(row.alt, row.az))).toBeLessThan(0.02);
    }
  });

  it('lifts the horizon by about half a degree', () => {
    expect(refractionDeg(0)).toBeCloseTo(0.48, 1);
    expect(refractionDeg(90)).toBeLessThan(0.001);
  });

  it('rotates J2000 stars onto the USNO altitudes and azimuths', () => {
    const m = starFieldToScene(new Date(ref.stars.utc), lat, lon);
    expect(ref.stars.rows.length).toBeGreaterThan(4);
    for (const s of ref.stars.rows) {
      const [ra, dec] = s.j2000;
      const v: Vec3 = [
        Math.cos(dec * D) * Math.cos(ra * D),
        Math.cos(dec * D) * Math.sin(ra * D),
        Math.sin(dec * D),
      ];
      const [west, up, north] = transform(m, v);
      // Arcturus has moved 0.017 degrees since 2000 (proper motion), which the matrix ignores.
      expect(separation([-west, up, north], direction(s.alt, s.az)), s.name).toBeLessThan(0.03);
    }
  });

  it('is a proper rotation', () => {
    const [a, b, c] = starFieldToScene(new Date('2026-05-26T22:00:00Z'), lat, lon);
    const det =
      a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    expect(det).toBeCloseTo(1, 9);
  });
});
