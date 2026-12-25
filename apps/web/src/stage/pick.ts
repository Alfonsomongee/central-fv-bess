/** What piece of the plant is under the pointer: boxes for what stands up, the plan for the rows. */
import type { FieldLayout, Rect } from "../data/layout";
import type { Registry } from "../data/registry";
import { registryNumber } from "../data/registry";
import { blockAt } from "../equipment/sheet";
import { fromScene, toScene } from "../scene/frame";
import { substationPlan } from "../scene/substationLayout";
import type { Vec3 } from "./camera/path";

export interface PickBox {
  readonly id: string;
  readonly min: Vec3;
  readonly max: Vec3;
}

/** Heights that are generous on purpose: a finger is wider than a gantry. */
const HEIGHT_M = { gantry: 16, transformer: 8, building: 7, mast: 11, station: 3.5 } as const;

function box(id: string, r: Rect, height: number, ground: (x: number, z: number) => number): PickBox {
  const [x0, z0] = toScene(r[0], r[1]);
  const [x1, z1] = toScene(r[2], r[3]);
  const floor = ground((x0 + x1) / 2, (z0 + z1) / 2);
  return { id, min: [Math.min(x0, x1), floor - 1, Math.min(z0, z1)], max: [Math.max(x0, x1), floor + height, Math.max(z0, z1)] };
}

const around = ([e, n]: readonly [number, number], half: number): Rect => [e - half, n - half, e + half, n + half];

export function pickBoxes(layout: FieldLayout, registry: Registry, ground: (x: number, z: number) => number): readonly PickBox[] {
  const plan = substationPlan(layout, registry);
  const container = registryNumber(registry, "bess.container_height_m");
  const tower = registryNumber(registry, "asset.ohl_tower_height_m");
  const last = plan.towerPoints.length - 1;
  return [
    ...layout.bessBlocks.flatMap((b) => b.containers.map((r) => box(b.id, r, container, ground))),
    ...layout.bessBlocks.map((b) => box(b.id, around(b.skid, 3), container, ground)),
    ...layout.pvBlocks.map((b) => box(b.id, around(b.station, 3.5), HEIGHT_M.station, ground)),
    box("TR-30-220", plan.trafoRect, HEIGHT_M.transformer, ground),
    box("GIS-30KV", plan.gisRect, HEIGHT_M.building, ground),
    box("MET-STATION", plan.meteoRect, HEIGHT_M.mast, ground),
    box("AIS-220KV", plan.aisRect, HEIGHT_M.gantry, ground),
    ...plan.towerPoints.map((p, i) => box(i === last ? "POI-REE" : "OHL-220KV", around(p, 5), tower, ground)),
  ];
}

/** Distance along a ray to a box, or null. */
export function hitBox(o: Vec3, d: Vec3, b: PickBox): number | null {
  let near = 0;
  let far = Infinity;
  for (const i of [0, 1, 2] as const) {
    if (Math.abs(d[i]) < 1e-9) {
      if (o[i] < b.min[i] || o[i] > b.max[i]) return null;
      continue;
    }
    const a = (b.min[i] - o[i]) / d[i];
    const c = (b.max[i] - o[i]) / d[i];
    near = Math.max(near, Math.min(a, c));
    far = Math.min(far, Math.max(a, c));
  }
  return near <= far ? near : null;
}

/** Where a ray meets the relief, by steps that grow with the height over it. */
export function hitGround(o: Vec3, d: Vec3, ground: (x: number, z: number) => number, reach = 9000): Vec3 | null {
  let t = 0;
  for (let i = 0; i < 160 && t < reach; i++) {
    const p: Vec3 = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
    const over = p[1] - ground(p[0], p[2]);
    if (over < 0.05) return p;
    if (d[1] >= 0 && over > 400) return null;
    t += Math.max(0.05, over * (d[1] < 0 ? Math.min(1, 0.9 / Math.max(0.12, -d[1])) * 0.8 : 1));
  }
  return null;
}

export function pickAt(o: Vec3, d: Vec3, boxes: readonly PickBox[], layout: FieldLayout, ground: (x: number, z: number) => number): string | null {
  let best: { id: string; t: number } | null = null;
  for (const b of boxes) {
    const t = hitBox(o, d, b);
    if (t !== null && (best === null || t < best.t)) best = { id: b.id, t };
  }
  const floor = hitGround(o, d, ground);
  const reach = floor ? Math.hypot(floor[0] - o[0], floor[1] - o[1], floor[2] - o[2]) : Infinity;
  if (best && best.t < reach + 3) return best.id;
  return floor ? blockAt(layout, ...fromScene(floor[0], floor[2])) : null;
}
