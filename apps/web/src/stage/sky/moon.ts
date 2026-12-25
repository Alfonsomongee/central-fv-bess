/**
 * Moon, Sun and star field for an observer on the ground. No dependencies.
 *
 * Algorithms: J. Meeus, Astronomical Algorithms, 2nd ed. (Willmann-Bell, 1998): chapter 12
 * (sidereal time), 21 (precession), 22 (nutation, main terms), 25 (Sun, low accuracy), 40
 * (parallax), 47 (Moon, periodic terms of the ELP-2000/82 theory) and 48 (illuminated disk).
 * Checked against JPL Horizons in moon.test.ts, where the measured error is asserted.
 *
 * Angles in degrees. Azimuth clockwise from true north. Altitudes are airless; `refractionDeg`
 * gives the lift by the atmosphere. Position angles run from celestial north through east.
 */

const D = Math.PI / 180;
const EARTH_RADIUS_KM = 6378.137; // check-no-domain-literals: allow (constante astronómica)
const EARTH_FLATTENING = 1 / 298.257223563;
const MOON_RADIUS_KM = 1737.4; // check-no-domain-literals: allow (constante astronómica)
const AU_KM = 149597870.7; // check-no-domain-literals: allow (constante astronómica)
/** TT - UTC, seconds: 32.184 + 37 leap seconds (constant since 2017; 0.1 s moves the Moon 0.05"). */
const TT_MINUS_UTC_S = 69.184;

const sin = (deg: number): number => Math.sin(deg * D);
const cos = (deg: number): number => Math.cos(deg * D);
const mod360 = (deg: number): number => ((deg % 360) + 360) % 360;

export type Vec3 = readonly [number, number, number];
/** Row-major 3×3. */
export type Mat3 = readonly [Vec3, Vec3, Vec3];

export interface BodyPosition {
  /** Airless topocentric altitude of the centre. */
  readonly altitudeDeg: number;
  readonly azimuthDeg: number;
  /** Topocentric apparent right ascension and declination, equinox of date. */
  readonly rightAscensionDeg: number;
  readonly declinationDeg: number;
  readonly distanceKm: number;
}

export interface MoonState extends BodyPosition {
  readonly angularDiameterDeg: number;
  /** Lit part of the disk, 0 new, 1 full. */
  readonly illuminatedFraction: number;
  /** Sun–Moon–observer angle, 0 full, 180 new. */
  readonly phaseAngleDeg: number;
  /** Middle of the bright limb, from the north point of the disk towards the east. */
  readonly brightLimbAngleDeg: number;
  /** The same angle measured from the zenith point of the disk, anticlockwise as seen in the sky. */
  readonly brightLimbFromZenithDeg: number;
  /** Rotation of the disk's north point from the zenith (positive west of the meridian). */
  readonly parallacticAngleDeg: number;
}

// Table 47.A: D, M, M', F, longitude (1e-6 deg, sine), distance (1e-3 km, cosine).
// prettier-ignore
const LR: readonly number[] = [
  0,0,1,0,6288774,-20905355, 2,0,-1,0,1274027,-3699111, 2,0,0,0,658314,-2955968,
  0,0,2,0,213618,-569925, 0,1,0,0,-185116,48888, 0,0,0,2,-114332,-3149,
  2,0,-2,0,58793,246158, 2,-1,-1,0,57066,-152138, 2,0,1,0,53322,-170733,
  2,-1,0,0,45758,-204586, 0,1,-1,0,-40923,-129620, 1,0,0,0,-34720,108743,
  0,1,1,0,-30383,104755, 2,0,0,-2,15327,10321, 0,0,1,2,-12528,0,
  0,0,1,-2,10980,79661, 4,0,-1,0,10675,-34782, 0,0,3,0,10034,-23210,
  4,0,-2,0,8548,-21636, 2,1,-1,0,-7888,24208, 2,1,0,0,-6766,30824,
  1,0,-1,0,-5163,-8379, 1,1,0,0,4987,-16675, 2,-1,1,0,4036,-12831,
  2,0,2,0,3994,-10445, 4,0,0,0,3861,-11650, 2,0,-3,0,3665,14403,
  0,1,-2,0,-2689,-7003, 2,0,-1,2,-2602,0, 2,-1,-2,0,2390,10056,
  1,0,1,0,-2348,6322, 2,-2,0,0,2236,-9884, 0,1,2,0,-2120,5751,
  0,2,0,0,-2069,0, 2,-2,-1,0,2048,-4950, 2,0,1,-2,-1773,4130,
  2,0,0,2,-1595,0, 4,-1,-1,0,1215,-3958, 0,0,2,2,-1110,0,
  3,0,-1,0,-892,3258, 2,1,1,0,-810,2616, 4,-1,-2,0,759,-1897,
  0,2,-1,0,-713,-2117, 2,2,-1,0,-700,2354, 2,1,-2,0,691,0,
  2,-1,0,-2,596,0, 4,0,1,0,549,-1423, 0,0,4,0,537,-1117,
  4,-1,0,0,520,-1571, 1,0,-2,0,-487,-1739, 2,1,0,-2,-399,0,
  0,0,2,-2,-381,-4421, 1,1,1,0,351,0, 3,0,-2,0,-340,0,
  4,0,-3,0,330,0, 2,-1,2,0,327,0, 0,2,1,0,-323,1165,
  1,1,-1,0,299,0, 2,0,3,0,294,0, 2,0,-1,-2,0,8752,
];

// Table 47.B: D, M, M', F, latitude (1e-6 deg, sine).
// prettier-ignore
const B: readonly number[] = [
  0,0,0,1,5128122, 0,0,1,1,280602, 0,0,1,-1,277693, 2,0,0,-1,173237,
  2,0,-1,1,55413, 2,0,-1,-1,46271, 2,0,0,1,32573, 0,0,2,1,17198,
  2,0,1,-1,9266, 0,0,2,-1,8822, 2,-1,0,-1,8216, 2,0,-2,-1,4324,
  2,0,1,1,4200, 2,1,0,-1,-3359, 2,-1,-1,1,2463, 2,-1,0,1,2211,
  2,-1,-1,-1,2065, 0,1,-1,-1,-1870, 4,0,-1,-1,1828, 0,1,0,1,-1794,
  0,0,0,3,-1749, 0,1,-1,1,-1565, 1,0,0,1,-1491, 0,1,1,1,-1475,
  0,1,1,-1,-1410, 0,1,0,-1,-1344, 1,0,0,-1,-1335, 0,0,3,1,1107,
  4,0,0,-1,1021, 4,0,-1,1,833, 0,0,1,-3,777, 4,0,-2,1,671,
  2,0,0,-3,607, 2,0,2,-1,596, 2,-1,1,-1,491, 2,0,-2,1,-451,
  0,0,3,-1,439, 2,0,2,1,422, 2,0,-3,-1,421, 2,1,-1,1,-366,
  2,1,0,1,-351, 4,0,0,1,331, 2,-1,1,1,315, 2,-2,0,-1,302,
  0,0,1,3,-283, 2,1,1,-1,-229, 1,1,0,-1,223, 1,1,0,1,223,
  0,1,-2,-1,-220, 2,1,-1,-1,-220, 1,0,1,1,-185, 2,-1,-2,-1,181,
  0,1,2,1,-177, 4,0,-2,-1,176, 4,-1,-1,-1,166, 1,0,1,-1,-164,
  4,0,1,-1,132, 1,0,-1,-1,-119, 4,-1,0,-1,115, 2,-2,0,1,107,
];

function julianDay(date: Date): number {
  return date.getTime() / 86400000 + 2440587.5;
}

/** Julian centuries of terrestrial time since J2000.0. */
function centuriesTt(date: Date): number {
  return (julianDay(date) + TT_MINUS_UTC_S / 86400 - 2451545) / 36525;
}

interface Nutation {
  readonly dPsi: number;
  readonly obliquity: number;
}

function nutation(t: number): Nutation {
  const node = 125.04452 - 1934.136261 * t;
  const l = 280.4665 + 36000.7698 * t;
  const m = 218.3165 + 481267.8813 * t;
  const dPsi = (-17.2 * sin(node) - 1.32 * sin(2 * l) - 0.23 * sin(2 * m) + 0.21 * sin(2 * node)) / 3600;
  const dEps = (9.2 * cos(node) + 0.57 * cos(2 * l) + 0.1 * cos(2 * m) - 0.09 * cos(2 * node)) / 3600;
  const eps0 = 23.4392911 - 0.0130042 * t - 1.64e-7 * t * t + 5.04e-7 * t * t * t;
  return { dPsi, obliquity: eps0 + dEps };
}

/** Local apparent sidereal time. `longitudeDeg` is positive east. UT1 is taken as UTC (< 0.9 s). */
export function localSiderealTimeDeg(date: Date, longitudeDeg: number): number {
  const d = julianDay(date) - 2451545;
  const t = d / 36525;
  const mean = 280.46061837 + 360.98564736629 * d + 0.000387933 * t * t - (t * t * t) / 38710000;
  const n = nutation(centuriesTt(date));
  return mod360(mean + n.dPsi * cos(n.obliquity) + longitudeDeg);
}

/** Ecliptic of date → equatorial of date, unit-free. */
function toEquatorial(lon: number, lat: number, r: number, eps: number): Vec3 {
  const x = r * cos(lat) * cos(lon);
  const y = r * cos(lat) * sin(lon);
  const z = r * sin(lat);
  return [x, y * cos(eps) - z * sin(eps), y * sin(eps) + z * cos(eps)];
}

function moonGeocentricKm(t: number): Vec3 {
  const lp = 218.3164477 + t * (481267.88123421 + t * (-0.0015786 + t * (1 / 538841 - t / 65194000)));
  const d = 297.8501921 + t * (445267.1114034 + t * (-0.0018819 + t * (1 / 545868 - t / 113065000)));
  const m = 357.5291092 + t * (35999.0502909 + t * (-0.0001536 + t / 24490000));
  const mp = 134.9633964 + t * (477198.8675055 + t * (0.0087414 + t * (1 / 69699 - t / 14712000)));
  const f = 93.272095 + t * (483202.0175233 + t * (-0.0036539 + t * (-1 / 3526000 + t / 863310000)));
  const a1 = 119.75 + 131.849 * t;
  const a2 = 53.09 + 479264.29 * t;
  const a3 = 313.45 + 481266.484 * t;
  const e = 1 - 0.002516 * t - 0.0000074 * t * t;
  const ecc = (k: number): number => (k === 0 ? 1 : Math.abs(k) === 1 ? e : e * e);

  let sl = 3958 * sin(a1) + 1962 * sin(lp - f) + 318 * sin(a2);
  let sr = 0;
  for (let i = 0; i < LR.length; i += 6) {
    const [kd = 0, km = 0, kmp = 0, kf = 0, lon = 0, dist = 0] = LR.slice(i, i + 6);
    const arg = kd * d + km * m + kmp * mp + kf * f;
    sl += lon * ecc(km) * sin(arg);
    sr += dist * ecc(km) * cos(arg);
  }
  let sb =
    -2235 * sin(lp) + 382 * sin(a3) + 175 * sin(a1 - f) + 175 * sin(a1 + f) + 127 * sin(lp - mp) - 115 * sin(lp + mp);
  for (let i = 0; i < B.length; i += 5) {
    const [kd = 0, km = 0, kmp = 0, kf = 0, lat = 0] = B.slice(i, i + 5);
    sb += lat * ecc(km) * sin(kd * d + km * m + kmp * mp + kf * f);
  }
  const n = nutation(t);
  return toEquatorial(lp + sl / 1e6 + n.dPsi, sb / 1e6, 385000.56 + sr / 1000, n.obliquity);
}

function sunGeocentricKm(t: number): Vec3 {
  const l0 = 280.46646 + t * (36000.76983 + 0.0003032 * t);
  const m = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const c =
    (1.914602 - t * (0.004817 + 0.000014 * t)) * sin(m) + (0.019993 - 0.000101 * t) * sin(2 * m) + 0.000289 * sin(3 * m);
  const r = (1.000001018 * (1 - e * e)) / (1 + e * cos(m + c));
  const n = nutation(t);
  const aberration = 20.4898 / 3600 / r;
  return toEquatorial(l0 + c + n.dPsi - aberration, 0, r * AU_KM, n.obliquity);
}

/** Observer from the centre of the Earth, equatorial axes of date (Meeus ch. 11, WGS84). */
function observerKm(lstDeg: number, latitudeDeg: number, heightM: number): Vec3 {
  const e2 = EARTH_FLATTENING * (2 - EARTH_FLATTENING);
  const n = EARTH_RADIUS_KM / Math.sqrt(1 - e2 * sin(latitudeDeg) ** 2);
  const h = heightM / 1000;
  const rxy = (n + h) * cos(latitudeDeg);
  return [rxy * cos(lstDeg), rxy * sin(lstDeg), (n * (1 - e2) + h) * sin(latitudeDeg)];
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: Vec3): number => Math.sqrt(dot(a, a));

function toHorizontal(v: Vec3, lstDeg: number, latitudeDeg: number): BodyPosition {
  const distanceKm = norm(v);
  const rightAscensionDeg = mod360(Math.atan2(v[1], v[0]) / D);
  const declinationDeg = Math.asin(v[2] / distanceKm) / D;
  const ha = lstDeg - rightAscensionDeg;
  const east = -cos(declinationDeg) * sin(ha);
  const north =
    sin(declinationDeg) * cos(latitudeDeg) - cos(declinationDeg) * cos(ha) * sin(latitudeDeg);
  const up = sin(declinationDeg) * sin(latitudeDeg) + cos(declinationDeg) * cos(ha) * cos(latitudeDeg);
  return {
    altitudeDeg: Math.asin(Math.max(-1, Math.min(1, up))) / D,
    azimuthDeg: mod360(Math.atan2(east, north) / D),
    rightAscensionDeg,
    declinationDeg,
    distanceKm,
  };
}

/** Topocentric Sun; only as accurate as the low-accuracy series (about 0.01 degrees). */
export function sunPosition(date: Date, latitudeDeg: number, longitudeDeg: number, heightM = 0): BodyPosition {
  const lst = localSiderealTimeDeg(date, longitudeDeg);
  const sun = sub(sunGeocentricKm(centuriesTt(date)), observerKm(lst, latitudeDeg, heightM));
  return toHorizontal(sun, lst, latitudeDeg);
}

/** Topocentric Moon and its lit disk. `longitudeDeg` is positive east. */
export function moonState(date: Date, latitudeDeg: number, longitudeDeg: number, heightM = 0): MoonState {
  const t = centuriesTt(date);
  const lst = localSiderealTimeDeg(date, longitudeDeg);
  const obs = observerKm(lst, latitudeDeg, heightM);
  const moon = sub(moonGeocentricKm(t), obs);
  const sun = sub(sunGeocentricKm(t), obs);
  const m = toHorizontal(moon, lst, latitudeDeg);
  const s = toHorizontal(sun, lst, latitudeDeg);

  const moonToSun = sub(sun, moon);
  const cosI = -dot(moon, moonToSun) / (m.distanceKm * norm(moonToSun));
  const phaseAngleDeg = Math.acos(Math.max(-1, Math.min(1, cosI))) / D;

  const dra = s.rightAscensionDeg - m.rightAscensionDeg;
  const brightLimbAngleDeg = mod360(
    Math.atan2(
      cos(s.declinationDeg) * sin(dra),
      sin(s.declinationDeg) * cos(m.declinationDeg) - cos(s.declinationDeg) * sin(m.declinationDeg) * cos(dra),
    ) / D,
  );
  const ha = lst - m.rightAscensionDeg;
  const parallacticAngleDeg =
    Math.atan2(sin(ha), (sin(latitudeDeg) / cos(latitudeDeg)) * cos(m.declinationDeg) - sin(m.declinationDeg) * cos(ha)) /
    D;
  return {
    ...m,
    angularDiameterDeg: (2 * Math.asin(MOON_RADIUS_KM / m.distanceKm)) / D,
    illuminatedFraction: (1 + cos(phaseAngleDeg)) / 2,
    phaseAngleDeg,
    brightLimbAngleDeg,
    brightLimbFromZenithDeg: mod360(brightLimbAngleDeg - parallacticAngleDeg),
    parallacticAngleDeg,
  };
}

/** Lift by the atmosphere for an airless altitude (Sæmundsson, in Meeus ch. 16; 1010 hPa, 10 °C). */
export function refractionDeg(airlessAltitudeDeg: number): number {
  const h = Math.max(airlessAltitudeDeg, -1);
  return 1.02 / Math.tan((h + 10.3 / (h + 5.11)) * D) / 60;
}

/** Precession from J2000.0 to the mean equator and equinox of date (Meeus ch. 21). */
function precession(t: number): Mat3 {
  const zeta = (t * (2306.2181 + t * (0.30188 + 0.017998 * t))) / 3600;
  const z = (t * (2306.2181 + t * (1.09468 + 0.018203 * t))) / 3600;
  const th = (t * (2004.3109 - t * (0.42665 + 0.041833 * t))) / 3600;
  const [ca, sa, cz, sz, ct, st] = [cos(zeta), sin(zeta), cos(z), sin(z), cos(th), sin(th)];
  return [
    [ca * ct * cz - sa * sz, -sa * ct * cz - ca * sz, -st * cz],
    [ca * ct * sz + sa * cz, -sa * ct * sz + ca * cz, -st * sz],
    [ca * st, -sa * st, ct],
  ];
}

/**
 * Rotation that takes a J2000 direction (x towards RA 0, y towards RA 90, z towards the north pole)
 * to the scene axes of `apps/web/src/scene/frame.ts`: +X west, +Y up, +Z north. Precession is
 * included; nutation and aberration of the stars (under 0.01 degrees) are not. It is a proper
 * rotation (determinant +1), so it can be one matrix for the whole star field.
 */
export function starFieldToScene(date: Date, latitudeDeg: number, longitudeDeg: number): Mat3 {
  const p = precession(centuriesTt(date));
  const th = localSiderealTimeDeg(date, longitudeDeg);
  const [sl, cl] = [sin(latitudeDeg), cos(latitudeDeg)];
  const west: Vec3 = [sin(th), -cos(th), 0];
  const up: Vec3 = [cl * cos(th), cl * sin(th), sl];
  const north: Vec3 = [-sl * cos(th), -sl * sin(th), cl];
  const row = (a: Vec3): Vec3 => [
    a[0] * p[0][0] + a[1] * p[1][0] + a[2] * p[2][0],
    a[0] * p[0][1] + a[1] * p[1][1] + a[2] * p[2][1],
    a[0] * p[0][2] + a[1] * p[1][2] + a[2] * p[2][2],
  ];
  return [row(west), row(up), row(north)];
}

export function transform(m: Mat3, v: Vec3): Vec3 {
  return [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
}
