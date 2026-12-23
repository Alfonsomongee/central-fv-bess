/**
 * Gentle relief of the fictional site, in metres of the scene. It is invented: the plant stands on no real
 * parcel. Everything that touches the ground asks here for its height, so nothing floats.
 */
import type { FieldLayout } from "../../data/layout";
import { toScene } from "../../scene/frame";
import { RELIEF } from "../look";

export type Relief = (x: number, z: number) => number;

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function waves(x: number, z: number): number {
  return (
    0.5 * Math.sin(x * 0.0037 + 1.3 + 0.8 * Math.sin(z * 0.0021)) +
    0.36 * Math.sin(z * 0.0061 + 0.6 + 0.9 * Math.sin(x * 0.0029 + 2)) +
    0.16 * Math.sin(x * 0.0112 - z * 0.0069 + 0.4)
  );
}

/** Distance from a point to a rectangle of the scene; 0 inside. */
function outside(x: number, z: number, [x0, z0, x1, z1]: readonly [number, number, number, number]): number {
  return Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
}

export function createRelief(layout: FieldLayout): Relief {
  const flat = [layout.substation, ...layout.bessBlocks.map((b) => b.rect)].map((r) => {
    const [xa, za] = toScene(r[0], r[1]);
    const [xb, zb] = toScene(r[2], r[3]);
    return [Math.min(xa, xb), Math.min(za, zb), Math.max(xa, xb), Math.max(za, zb)] as const;
  });
  const platform = [
    Math.min(...flat.map((r) => r[0])) - 14,
    Math.min(...flat.map((r) => r[1])) - 14,
    Math.max(...flat.map((r) => r[2])) + 14,
    Math.max(...flat.map((r) => r[3])) + 6,
  ] as const;
  return (x, z) => RELIEF.amplitudeM * waves(x, z) * smooth(0, 230, outside(x, z, platform));
}
