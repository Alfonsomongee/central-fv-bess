/**
 * Movements of the camera. Every one is a quintic in time: it starts with the position, velocity and
 * acceleration that the camera has, so a move can be interrupted by another without a jolt.
 */
export type Vec3 = readonly [number, number, number];

export interface Framing {
  readonly position: Vec3;
  readonly target: Vec3;
  /** Focal length on a 36 mm wide sensor. */
  readonly focalMm: number;
}

/** Position, velocity and acceleration of one coordinate. */
export type Motion = readonly [number, number, number];

/** Coefficients of the quintic that joins two states in `seconds`. */
export function quintic([p0, v0, a0]: Motion, [p1, v1, a1]: Motion, seconds: number): readonly number[] {
  const T = seconds;
  const d = p1 - (p0 + v0 * T + (a0 * T * T) / 2);
  const dv = v1 - (v0 + a0 * T);
  const da = a1 - a0;
  return [
    p0,
    v0,
    a0 / 2,
    (10 * d) / T ** 3 - (4 * dv) / T ** 2 + da / (2 * T),
    (-15 * d) / T ** 4 + (7 * dv) / T ** 3 - da / T ** 2,
    (6 * d) / T ** 5 - (3 * dv) / T ** 4 + da / (2 * T ** 3),
  ];
}

export function evaluate(c: readonly number[], t: number): Motion {
  const [c0 = 0, c1 = 0, c2 = 0, c3 = 0, c4 = 0, c5 = 0] = c;
  return [
    c0 + t * (c1 + t * (c2 + t * (c3 + t * (c4 + t * c5)))),
    c1 + t * (2 * c2 + t * (3 * c3 + t * (4 * c4 + t * 5 * c5))),
    2 * c2 + t * (6 * c3 + t * (12 * c4 + t * 20 * c5)),
  ];
}

/** The seven numbers of a framing. */
export type Pose = readonly [number, number, number, number, number, number, number];
export const toPose = (f: Framing): Pose => [...f.position, ...f.target, Math.log(f.focalMm)];
export const HEIGHT = 1;

export class Flight {
  readonly seconds: number;
  /** Metres added in the middle of the way to clear what stands below. */
  readonly lift: number;
  private readonly curves: readonly (readonly number[])[];

  constructor(from: readonly Motion[], to: Pose, seconds: number, options: { readonly leaving?: Pose; readonly lift?: number } = {}) {
    this.seconds = seconds;
    this.lift = options.lift ?? 0;
    this.curves = from.map((m, i) => quintic(m, [to[i] ?? 0, options.leaving?.[i] ?? 0, 0], seconds));
  }

  at(t: number): readonly Motion[] {
    const T = this.seconds;
    const s = Math.min(1, Math.max(0, t / T));
    const state = this.curves.map((c) => evaluate(c, s * T));
    if (this.lift === 0) return state;
    // 64 s³(1−s)³: height, velocity and acceleration are zero at both ends.
    const w = s * (1 - s);
    const dw = 1 - 2 * s;
    const bump: Motion = [64 * w ** 3, (192 * w * w * dw) / T, (384 * w * dw * dw - 384 * w * w) / (T * T)];
    return state.map((m, i) => (i === HEIGHT ? [m[0] + this.lift * bump[0], m[1] + this.lift * bump[1], m[2] + this.lift * bump[2]] : m));
  }
}

export const still = (pose: Pose): readonly Motion[] => pose.map((v) => [v, 0, 0]);

/** The smallest lift that keeps a flight above `floor` all the way, in steps of a few metres. */
export function clearingLift(from: readonly Motion[], to: Pose, seconds: number, floor: (x: number, z: number) => number, options: { readonly leaving?: Pose } = {}): number {
  const samples = 48;
  let lift = 0;
  const plain = new Flight(from, to, seconds, options);
  for (let i = 1; i < samples; i++) {
    const s = i / samples;
    const [x, y, z] = plain.at(s * seconds).map((m) => m[0]);
    const missing = floor(x ?? 0, z ?? 0) - (y ?? 0);
    const bump = 64 * (s * (1 - s)) ** 3;
    // Near its ends a flight is where its framings are, and those are chosen by eye.
    if (missing > 0 && bump > 0.08) lift = Math.max(lift, missing / bump);
  }
  return Math.min(lift, 400);
}

/** Longer ways take longer, but not in proportion: about two seconds next door and five across the plant. */
export function flightSeconds(from: readonly Motion[], to: Pose): number {
  const gap = (o: number): number => Math.hypot(...[0, 1, 2].map((i) => (to[o + i] ?? 0) - (from[o + i]?.[0] ?? 0)));
  return Math.min(5.2, 1.5 + 0.42 * Math.log2(1 + Math.max(gap(0), gap(3)) / 12));
}
