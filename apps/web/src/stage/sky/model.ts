/**
 * Physical clear-sky model on the CPU: Rayleigh and Mie scattering, ozone absorption and multiple
 * scattering, after Hillaire (2020), "A Scalable and Production Ready Sky and Atmosphere Rendering
 * Technique". It yields the colour of the sun and moon light, the ambient light and the exposure, and the
 * two lookup tables that the sky shader (`skyView.ts`) integrates with. Same constants on both sides.
 *
 * It is a rendering model of the light, not the irradiance model of the engine: no figure shown to the
 * visitor comes from here.
 */
export type Vec3 = readonly [number, number, number];

/** Kilometres. */
export const PLANET_RADIUS = 6360;
export const TOP_RADIUS = 6460;
/** Height above the ground from which the sky is seen: high enough for stable tables near the horizon. */
export const VIEW_HEIGHT = 0.2;

/**
 * Coefficients per kilometre at sea level, for red, green and blue. Hillaire samples 680, 550 and 440 nm;
 * here red and blue sit at 620 and 450 nm, the dominant wavelengths of the sRGB primaries. It matters after
 * sunset: ozone absorbs most near 600 nm, and a red taken at 680 nm turns the blue hour purple.
 */
export const RAYLEIGH: Vec3 = [8.396e-3, 13.558e-3, 30.25e-3];
export const OZONE: Vec3 = [2.45e-3, 1.881e-3, 0.17e-3];
export const RAYLEIGH_SCALE_KM = 8; // check-no-domain-literals: allow (constante física de la atmósfera)
export const MIE_SCALE_KM = 1.2; // check-no-domain-literals: allow (constante física de la atmósfera)
export const MIE_ALBEDO = 0.92;
export const MIE_G = 0.78;
const GROUND_ALBEDO = 0.24;

export interface AtmosphereTables {
  /** Aerosol optical depth at 550 nm that the tables were built for. */
  readonly aod: number;
  /** Mie extinction at sea level, per kilometre. */
  readonly mieExtinction: number;
  readonly transmittance: Float32Array;
  readonly multiScattering: Float32Array;
}

export const TRANSMITTANCE_SIZE = { width: 128, height: 32 } as const;
export const MULTI_SIZE = { width: 32, height: 8 } as const;

const HORIZON_KM = Math.sqrt(TOP_RADIUS ** 2 - PLANET_RADIUS ** 2);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

function densities(heightKm: number): Vec3 {
  return [
    Math.exp(-heightKm / RAYLEIGH_SCALE_KM),
    Math.exp(-heightKm / MIE_SCALE_KM),
    Math.max(0, 1 - Math.abs(heightKm - 25) / 15),
  ];
}

function distanceToTop(r: number, mu: number): number {
  return -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + TOP_RADIUS ** 2));
}

/** Distance to the ground along the ray, or -1 when it misses the planet. */
function distanceToGround(r: number, mu: number): number {
  const disc = r * r * (mu * mu - 1) + PLANET_RADIUS ** 2;
  if (disc < 0 || mu >= 0) return -1;
  return -r * mu - Math.sqrt(disc);
}

function integrateTransmittance(r: number, mu: number, mie: number): Vec3 {
  const steps = 40;
  const length = distanceToTop(r, mu);
  let rayleigh = 0;
  let aerosol = 0;
  let ozone = 0;
  let previous = 0;
  for (let i = 0; i < steps; i++) {
    // Shorter steps near the start of the ray, where the aerosol layer is.
    const end = length * ((i + 1) / steps) ** 2;
    const dt = end - previous;
    const t = previous + dt * 0.5;
    previous = end;
    const d = densities(Math.sqrt(r * r + t * t + 2 * r * mu * t) - PLANET_RADIUS);
    rayleigh += d[0] * dt;
    aerosol += d[1] * dt;
    ozone += d[2] * dt;
  }
  const at = (k: 0 | 1 | 2) => Math.exp(-(RAYLEIGH[k] * rayleigh + mie * aerosol + OZONE[k] * ozone));
  return [at(0), at(1), at(2)];
}

function sampleTable(table: Float32Array, width: number, height: number, u: number, v: number): Vec3 {
  const x = clamp01(u) * width - 0.5;
  const y = clamp01(v) * height - 0.5;
  const x0 = Math.min(width - 1, Math.max(0, Math.floor(x)));
  const y0 = Math.min(height - 1, Math.max(0, Math.floor(y)));
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const fx = clamp01(x - x0);
  const fy = clamp01(y - y0);
  const at = (k: number) => {
    const g = (i: number, j: number) => table[(j * width + i) * 4 + k] ?? 0;
    return (g(x0, y0) * (1 - fx) + g(x1, y0) * fx) * (1 - fy) + (g(x0, y1) * (1 - fx) + g(x1, y1) * fx) * fy;
  };
  return [at(0), at(1), at(2)];
}

/** Transmittance from radius `r` to space towards a direction of zenith cosine `mu` that misses the ground. */
export function transmittanceAt(tables: AtmosphereTables, r: number, mu: number): Vec3 {
  const rho = Math.sqrt(Math.max(0, r * r - PLANET_RADIUS ** 2));
  const d = distanceToTop(r, mu);
  const dMin = TOP_RADIUS - r;
  const dMax = rho + HORIZON_KM;
  const { width, height } = TRANSMITTANCE_SIZE;
  return sampleTable(tables.transmittance, width, height, (d - dMin) / (dMax - dMin), rho / HORIZON_KM);
}

/** Light that reaches radius `r` from a source at zenith cosine `mu`, with a soft planet shadow. */
export function sourceVisibility(tables: AtmosphereTables, r: number, mu: number): Vec3 {
  const horizon = -Math.sqrt(Math.max(0, 1 - (PLANET_RADIUS / r) ** 2));
  const soft = clamp01((mu - horizon) / 0.009 + 0.5);
  if (soft === 0) return [0, 0, 0];
  const t = transmittanceAt(tables, r, Math.max(mu, horizon + 1e-4));
  return [t[0] * soft, t[1] * soft, t[2] * soft];
}

const rayleighPhase = (c: number) => (3 / (16 * Math.PI)) * (1 + c * c);
/** Cornette-Shanks phase function. */
export const miePhase = (c: number, g = MIE_G) =>
  ((3 / (8 * Math.PI)) * ((1 - g * g) * (1 + c * c))) / ((2 + g * g) * (1 + g * g - 2 * g * c) ** 1.5);

export function buildTables(aod: number): AtmosphereTables {
  const mieExtinction = aod / MIE_SCALE_KM;
  const { width: tw, height: th } = TRANSMITTANCE_SIZE;
  const transmittance = new Float32Array(tw * th * 4);
  for (let j = 0; j < th; j++) {
    const rho = ((j + 0.5) / th) * HORIZON_KM;
    const r = Math.sqrt(rho * rho + PLANET_RADIUS ** 2);
    const dMin = TOP_RADIUS - r;
    const dMax = rho + HORIZON_KM;
    for (let i = 0; i < tw; i++) {
      const d = dMin + ((i + 0.5) / tw) * (dMax - dMin);
      const mu = d === 0 ? 1 : (HORIZON_KM ** 2 - rho * rho - d * d) / (2 * r * d);
      transmittance.set([...integrateTransmittance(r, Math.min(1, Math.max(-1, mu)), mieExtinction), 1], (j * tw + i) * 4);
    }
  }
  const { width: mw, height: mh } = MULTI_SIZE;
  const multiScattering = new Float32Array(mw * mh * 4);
  const tables: AtmosphereTables = { aod, mieExtinction, transmittance, multiScattering };
  const directions = sphereDirections(24);
  for (let j = 0; j < mh; j++) {
    const r = PLANET_RADIUS + 0.01 + ((j + 0.5) / mh) ** 2 * (TOP_RADIUS - PLANET_RADIUS - 0.02);
    for (let i = 0; i < mw; i++) {
      const mu = multiMuFromU((i + 0.5) / mw);
      multiScattering.set([...isotropicMultiScattering(tables, r, mu, directions), 1], (j * mw + i) * 4);
    }
  }
  return tables;
}

/** Zenith cosine of the source for a column of the multiple-scattering table: denser near the horizon. */
export function multiMuFromU(u: number): number {
  const s = 2 * u - 1;
  return Math.sign(s) * s * s;
}

export function multiScatteringAt(tables: AtmosphereTables, r: number, muSource: number): Vec3 {
  const u = 0.5 + 0.5 * Math.sign(muSource) * Math.sqrt(Math.abs(muSource));
  const v = Math.sqrt(clamp01((r - PLANET_RADIUS) / (TOP_RADIUS - PLANET_RADIUS)));
  return sampleTable(tables.multiScattering, MULTI_SIZE.width, MULTI_SIZE.height, u, v);
}

function sphereDirections(n: number): readonly Vec3[] {
  const golden = Math.PI * (3 - Math.sqrt(5));
  return Array.from({ length: n }, (_, i): Vec3 => {
    const y = 1 - (2 * (i + 0.5)) / n;
    const s = Math.sqrt(1 - y * y);
    return [Math.cos(golden * i) * s, y, Math.sin(golden * i) * s];
  });
}

function isotropicMultiScattering(
  tables: AtmosphereTables,
  r: number,
  muSource: number,
  directions: readonly Vec3[],
): Vec3 {
  const steps = 14;
  const second = [0, 0, 0];
  const transfer = [0, 0, 0];
  const sx = Math.sqrt(1 - muSource * muSource);
  for (const [dx, mu] of directions) {
    const ground = distanceToGround(r, mu);
    const length = ground > 0 ? ground : distanceToTop(r, mu);
    const dt = length / steps;
    const through = [1, 1, 1];
    for (let s = 0; s < steps; s++) {
      const t = (s + 0.5) * dt;
      const rs = Math.sqrt(r * r + t * t + 2 * r * mu * t);
      const muS = (r * muSource + t * (dx * sx + mu * muSource)) / rs;
      const [dR, dM, dO] = densities(rs - PLANET_RADIUS);
      const visible = sourceVisibility(tables, rs, muS);
      for (const k of [0, 1, 2] as const) {
        const scattering = RAYLEIGH[k] * dR + tables.mieExtinction * MIE_ALBEDO * dM;
        const extinction = RAYLEIGH[k] * dR + tables.mieExtinction * dM + OZONE[k] * dO + 1e-9;
        const step = Math.exp(-extinction * dt);
        const integral = ((through[k] ?? 0) * (1 - step)) / extinction;
        second[k] = (second[k] ?? 0) + (integral * scattering * visible[k]) / (4 * Math.PI);
        transfer[k] = (transfer[k] ?? 0) + integral * scattering;
        through[k] = (through[k] ?? 0) * step;
      }
    }
    if (ground > 0) {
      const muG = (r * muSource + ground * (dx * sx + mu * muSource)) / PLANET_RADIUS;
      const visible = sourceVisibility(tables, PLANET_RADIUS + 0.001, muG);
      for (const k of [0, 1, 2] as const) {
        second[k] = (second[k] ?? 0) + ((through[k] ?? 0) * visible[k] * Math.max(0, muG) * GROUND_ALBEDO) / Math.PI;
      }
    }
  }
  const n = directions.length;
  const out = (k: 0 | 1 | 2) => (second[k] ?? 0) / n / (1 - Math.min(0.98, (transfer[k] ?? 0) / n));
  return [out(0), out(1), out(2)];
}

/** Radiance of the clear sky towards `dir` for a source of unit irradiance at `source`. */
export function skyRadiance(tables: AtmosphereTables, dir: Vec3, source: Vec3, steps = 20): Vec3 {
  const r = PLANET_RADIUS + VIEW_HEIGHT;
  const mu = dir[1];
  const ground = distanceToGround(r, mu);
  const length = ground > 0 ? ground : distanceToTop(r, mu);
  const cosine = dir[0] * source[0] + dir[1] * source[1] + dir[2] * source[2];
  const pR = rayleighPhase(cosine);
  const pM = miePhase(cosine);
  const out = [0, 0, 0];
  const through = [1, 1, 1];
  let previous = 0;
  for (let s = 0; s < steps; s++) {
    const end = length * ((s + 1) / steps) ** 2;
    const dt = end - previous;
    const t = previous + dt * 0.5;
    previous = end;
    const rs = Math.sqrt(r * r + t * t + 2 * r * mu * t);
    const muS = (r * source[1] + t * cosine) / rs;
    const [dR, dM, dO] = densities(rs - PLANET_RADIUS);
    const visible = sourceVisibility(tables, rs, muS);
    const multi = multiScatteringAt(tables, rs, muS);
    for (const k of [0, 1, 2] as const) {
      const sR = RAYLEIGH[k] * dR;
      const sM = tables.mieExtinction * MIE_ALBEDO * dM;
      const extinction = sR + tables.mieExtinction * dM + OZONE[k] * dO + 1e-9;
      const step = Math.exp(-extinction * dt);
      const inScatter = visible[k] * (sR * pR + sM * pM) + multi[k] * (sR + sM);
      out[k] = (out[k] ?? 0) + ((through[k] ?? 0) * inScatter * (1 - step)) / extinction;
      through[k] = (through[k] ?? 0) * step;
    }
  }
  return [out[0] ?? 0, out[1] ?? 0, out[2] ?? 0];
}

const HEMISPHERE = sphereDirections(48).filter((d) => d[1] > 0);

/** Irradiance of the clear sky on a horizontal surface, for a source of unit irradiance. */
export function skyIrradiance(tables: AtmosphereTables, source: Vec3): Vec3 {
  const sum = [0, 0, 0];
  for (const d of HEMISPHERE) {
    const l = skyRadiance(tables, d, source, 10);
    for (const k of [0, 1, 2] as const) sum[k] = (sum[k] ?? 0) + l[k] * d[1];
  }
  const w = (2 * Math.PI) / HEMISPHERE.length;
  return [(sum[0] ?? 0) * w, (sum[1] ?? 0) * w, (sum[2] ?? 0) * w];
}

export const luminance = (c: Vec3) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
