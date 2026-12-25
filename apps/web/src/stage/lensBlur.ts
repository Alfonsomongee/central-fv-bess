/**
 * What a lens leaves out of focus. The blur follows from the focal length, the distance in focus and an
 * f-number, so only shots taken from a hand's breadth away have any: the wide ones are sharp by themselves.
 */
import { BLUR } from "./look";
import { Fn, Loop, float, interleavedGradientNoise, max, min, perspectiveDepthToViewZ, screenCoordinate, screenUV, smoothstep, vec2, vec3, type N, type U } from "./tsl";

const SENSOR_WIDTH_M = 0.036;

/** Blur of a point at infinity, as a share of the width of the picture. */
export function blurAtInfinity(focalMm: number, focusM: number): number {
  const f = focalMm / 1000;
  return (f * f) / (BLUR.fNumber * Math.max(focusM - f, 0.01)) / SENSOR_WIDTH_M;
}

export interface Depth {
  readonly map: N;
  readonly near: U<number>;
  readonly far: number;
}

/** `most`: radius in pixels of a point at infinity; `focus`: metres in focus; `size`: pixels of the picture. */
export function lensBlur(colour: N, depth: Depth, focus: U<number>, most: U<number>, size: N): N {
  return Fn(() => {
    const radius = (at: N): N => {
      const d = perspectiveDepthToViewZ(depth.map.sample(at).r, depth.near, depth.far).negate();
      return min(d.sub(focus).abs().div(d).mul(most), BLUR.mostPx);
    };
    const own = radius(screenUV).toVar();
    const sum = colour.sample(screenUV).rgb.toVar();
    const weight = float(1).toVar();
    const turn = interleavedGradientNoise(screenCoordinate.xy).mul(6.2832).toVar();
    Loop(BLUR.taps, ({ i }) => {
      const k = i.toFloat().add(0.5);
      const r = k.div(BLUR.taps).sqrt().mul(BLUR.mostPx).toVar();
      const a = k.mul(2.39996).add(turn).toVar();
      const at = screenUV.add(vec2(a.cos(), a.sin()).mul(r).div(size)).clamp(0.001, 0.999).toVar();
      const theirs = radius(at).toVar();
      // A sharp neighbour does not spill over, and a blurred one spills as far as its own disc.
      const w = smoothstep(r.sub(1), r.add(1), max(theirs, min(own, theirs.mul(2)))).toVar();
      sum.addAssign(min(colour.sample(at).rgb, vec3(BLUR.brightest)).mul(w));
      weight.addAssign(w);
    });
    return sum.div(weight);
  })();
}
