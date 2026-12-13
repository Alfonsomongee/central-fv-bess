/**
 * Landscape dressing outside the plant: scattered holm oaks of the surrounding dehesa
 * (DESIGN §2.3, PRE_LAUNCH_AUDIT 2.1).
 *
 * Like the horizon ridges in `HorizonRing`, this is scenery, not plant: no tree is selectable and
 * no size reaches the user as a figure, so the shapes live here instead of in the registry
 * (ADR 0012 covers plant equipment). Placement is deterministic (seeded) so visual snapshots are
 * stable, and it never falls inside the fence, on the substation, or under the 220 kV line.
 */
import type { FieldLayout, Point, Rect } from "../data/layout";

export interface OakInstance {
  /** Layout coordinates (x east, z north), metres. */
  readonly x: number;
  readonly z: number;
  /** Canopy height above ground, metres. */
  readonly heightM: number;
  /** Canopy diameter, metres. */
  readonly crownM: number;
  readonly rotY: number;
}

/** Dehesa holm oak: broad, flattened crown on a short trunk. */
export const OAK_SHAPE = {
  heightMinM: 5.5,
  heightMaxM: 8.5,
  crownMinM: 7,
  crownMaxM: 12,
  trunkRatio: 0.38,
} as const;

const SCATTER = {
  seed: 20260526,
  /** Trees kept clear of the fence (maintenance track and firebreak). */
  fenceClearanceM: 25,
  /** Outer edge of the scattered belt, kept near the dehesa edges so distant terrain stays clean. */
  belt: 500,
  /** Clearance either side of the overhead line axis. */
  lineCorridorM: 35,
  minSpacingM: 28,
  attempts: 7000,
  target: 200,
} as const;

/** mulberry32: small deterministic PRNG. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function inRect(r: Rect, x: number, z: number, pad: number): boolean {
  return x >= r[0] - pad && x <= r[2] + pad && z >= r[1] - pad && z <= r[3] + pad;
}

function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len2 = dx * dx + dz * dz;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / len2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dz));
}

export function distanceToPolyline(p: Point, line: readonly Point[]): number {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i];
    const b = line[i + 1];
    if (a && b) best = Math.min(best, distToSegment(p, a, b));
  }
  return best;
}

/** Deterministic scatter of holm oaks in a belt around the fence. */
export function scatterOaks(layout: FieldLayout): OakInstance[] {
  const rand = rng(SCATTER.seed);
  const [fx0, fz0, fx1, fz1] = layout.fence;
  const outer: Rect = [fx0 - SCATTER.belt, fz0 - SCATTER.belt, fx1 + SCATTER.belt, fz1 + SCATTER.belt];
  const keepOut: Rect[] = [layout.fence, layout.substation, ...layout.bessBlocks.map((b) => b.rect)];
  const cellM = SCATTER.minSpacingM;
  const grid = new Map<string, Point[]>();
  const key = (x: number, z: number) => `${String(Math.floor(x / cellM))},${String(Math.floor(z / cellM))}`;
  const tooClose = (x: number, z: number): boolean => {
    const cx = Math.floor(x / cellM);
    const cz = Math.floor(z / cellM);
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        for (const q of grid.get(`${String(cx + i)},${String(cz + j)}`) ?? []) {
          if (Math.hypot(q[0] - x, q[1] - z) < SCATTER.minSpacingM) return true;
        }
      }
    }
    return false;
  };

  const oaks: OakInstance[] = [];
  for (let n = 0; n < SCATTER.attempts && oaks.length < SCATTER.target; n++) {
    const x = outer[0] + rand() * (outer[2] - outer[0]);
    const z = outer[1] + rand() * (outer[3] - outer[1]);
    const h = rand();
    const c = rand();
    const r = rand();
    if (keepOut.some((k) => inRect(k, x, z, SCATTER.fenceClearanceM))) continue;
    if (distanceToPolyline([x, z], layout.line) < SCATTER.lineCorridorM) continue;
    if (tooClose(x, z)) continue;
    const k = key(x, z);
    grid.set(k, [...(grid.get(k) ?? []), [x, z]]);
    oaks.push({
      x,
      z,
      heightM: OAK_SHAPE.heightMinM + h * (OAK_SHAPE.heightMaxM - OAK_SHAPE.heightMinM),
      crownM: OAK_SHAPE.crownMinM + c * (OAK_SHAPE.crownMaxM - OAK_SHAPE.crownMinM),
      rotY: r * Math.PI * 2,
    });
  }
  return oaks;
}
