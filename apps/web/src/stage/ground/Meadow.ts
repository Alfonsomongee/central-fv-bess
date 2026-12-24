/**
 * Grass and stones around the camera. The cells of the plain are filled as it moves, always in the same
 * way, so nothing repeats and nothing jumps; the shader thins the grass out where the ground is bare.
 */
import { DoubleSide, Group, MeshStandardNodeMaterial, Vector2, type BufferGeometry, type Camera, type Frustum } from "three/webgpu";
import type { FieldLayout } from "../../data/layout";
import { toScene } from "../../scene/frame";
import { InstancePool } from "../instances";
import { FLORA } from "../look";
import type { SkyLight } from "../sky/SkyLight";
import { attribute, cameraPosition, cos, mix, normalGeometry, positionGeometry, positionWorld, scalar, sin, smoothstep, texture, uniform, vec3, vector, vertexColor, type N } from "../tsl";
import type { Flora } from "./flora";
import type { Ground } from "./Ground";
import type { Relief } from "./relief";

/** A number between 0 and 1 that depends only on a cell. */
export function cellHash(i: number, j: number, salt: number): number {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(salt, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

interface Detail {
  readonly fine: InstancePool;
  readonly coarse: InstancePool;
}
interface Kind {
  readonly pools: readonly Detail[];
  /** How many of the pools are for the dry season; the rest are for the green one. */
  readonly dry: number;
  readonly cellM: number;
  readonly radiusM: number;
  readonly fineM: number;
  readonly salt: number;
}

export class Meadow {
  readonly group = new Group();
  /** Direction and strength of the wind on the blades. */
  readonly wind = uniform(new Vector2());
  /** Seconds of the wind; still when the scene rests. */
  readonly clock = uniform(0);
  /** Share of green tufts: the season. */
  green = 0;
  /** Share of its reach that the meadow keeps. */
  readonly detail = uniform(1);
  private readonly kinds: readonly Kind[];
  private readonly relief: Relief;
  private readonly blocked: (x: number, z: number) => boolean;
  private readonly materials: MeshStandardNodeMaterial[] = [];

  constructor(layout: FieldLayout, relief: Relief, flora: Flora, ground: Ground, sky: SkyLight, reach: number) {
    this.relief = relief;
    const pads = [layout.substation, ...layout.bessBlocks.map((b) => b.rect), ...layout.pvBlocks.map((b) => [b.station[0] - 5, b.station[1] - 3, b.station[0] + 5, b.station[1] + 3] as const)].map((r) => {
      const [xa, za] = toScene(r[0], r[1]);
      const [xb, zb] = toScene(r[2], r[3]);
      return [Math.min(xa, xb) - 3, Math.min(za, zb) - 3, Math.max(xa, xb) + 3, Math.max(za, zb) + 3] as const;
    });
    this.blocked = (x, z) => pads.some((r) => x > r[0] && x < r[2] && z > r[1] && z < r[3]);
    const blade = this.material(ground, sky, FLORA.grass.radiusM * reach, true);
    const rock = this.material(ground, sky, FLORA.stones.radiusM * reach, false);
    const pools = (list: Flora["stones"], material: MeshStandardNodeMaterial, max: number, shadows: boolean) =>
      list.map(([fine, coarse]) => ({ fine: this.pool(fine, material, max >> 2, shadows), coarse: this.pool(coarse, material, max, false) }));
    const cells = (k: { readonly cellM: number; readonly radiusM: number }) => Math.ceil((Math.PI * (k.radiusM * reach + 4) ** 2) / k.cellM ** 2);
    const { grass, stones } = FLORA;
    this.kinds = [
      { pools: pools([...flora.dryGrass, ...flora.greenGrass], blade, Math.ceil(cells(grass) * 0.55), false), dry: flora.dryGrass.length, cellM: grass.cellM, radiusM: grass.radiusM * reach, fineM: grass.fineM * reach, salt: 11 },
      { pools: pools(flora.stones, rock, Math.ceil(cells(stones) * 0.5), true), dry: flora.stones.length, cellM: stones.cellM, radiusM: stones.radiusM * reach, fineM: stones.fineM * reach, salt: 47 },
    ];
  }

  private pool(geometry: BufferGeometry, material: MeshStandardNodeMaterial, max: number, castShadow: boolean): InstancePool {
    const pool = new InstancePool(geometry, material, max);
    pool.mesh.receiveShadow = true;
    pool.mesh.castShadow = castShadow;
    this.group.add(pool.mesh);
    return pool;
  }

  /** `place`: foot and size of the tuft; its turn comes from where it stands. */
  private material(ground: Ground, sky: SkyLight, radius: number, grass: boolean): MeshStandardNodeMaterial {
    const m = new MeshStandardNodeMaterial({ side: DoubleSide, metalness: 0, roughness: grass ? 0.8 : 0.9 });
    const place = attribute("place", "vec4");
    const turn = place.x.mul(12.9).add(place.z.mul(7.7));
    const c = cos(turn);
    const s = sin(turn);
    const spin = (v: N): N => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
    const foot = place.xyz;
    // Grass thins out where the ground is bare, and shrinks into the ground at the edge of the meadow.
    const cover = grass ? smoothstep(0.32, 0.72, ground.pasture(foot)) : smoothstep(0.9, 0.35, ground.pasture(foot)).mul(ground.cleared(foot).oneMinus());
    const size = place.w.mul(grass ? 1 : FLORA.stones.size).mul(cover).mul(smoothstep(this.detail.mul(radius), this.detail.mul(radius * 0.72), foot.distance(cameraPosition)));
    let local = spin(positionGeometry).mul(size);
    if (grass) {
      const bend = attribute("uv1", "vec2").x;
      const gust = texture(sky.noise, foot.xz.sub(this.wind.mul(this.clock).mul(0.6)).div(38)).level(0).r;
      const sway = sin(this.clock.mul(5.2).add(turn.mul(3))).mul(0.16).add(gust.mul(1.7));
      const push = this.wind.mul(sway).mul(bend).mul(bend).mul(FLORA.grass.bendM / 5);
      local = local.add(vec3(push.x, push.dot(push).mul(-1.4), push.y));
    }
    m.positionNode = vector(foot.add(local));
    const up = spin(normalGeometry);
    // Blades take the light of the meadow and not of each leaf, which would sparkle.
    m.normalNode = vector((grass ? mix(up, vec3(0, 1, 0), 0.72).normalize() : up.normalize()).toVarying().normalize().transformDirection(sky.view));
    const tint = vertexColor();
    const patch = texture(sky.noise, foot.xz.div(23)).level(0);
    const colour = tint.rgb.mul(patch.g.toVarying().mul(0.6).add(0.7));
    m.colorNode = vector(colour);
    const light = ground.rows.at(positionWorld);
    m.receivedShadowNode = ((shadow: N) => shadow.mul(light.direct.oneMinus()).mul(sky.shadow(positionWorld))) as never;
    m.aoNode = scalar(attribute("uv1", "vec2").y.mul(light.sky.oneMinus()));
    m.emissiveNode = vector(ground.lamps.at(positionWorld, vec3(0, 1, 0)).mul(colour).mul(1 / Math.PI));
    this.materials.push(m);
    return m;
  }

  expose(): void {
    this.group.visible = true;
    for (const k of this.kinds) for (const p of k.pools) for (const pool of [p.fine, p.coarse]) pool.expose();
  }

  update(camera: Camera, view: Frustum): void {
    const { x: cx, y: cy, z: cz } = camera.position;
    const height = cy - this.relief(cx, cz);
    this.group.visible = height < FLORA.grass.ceilingM;
    if (!this.group.visible) return;
    for (const kind of this.kinds) {
      for (const p of kind.pools) {
        p.fine.clear();
        p.coarse.clear();
      }
      const { cellM, salt } = kind;
      const radiusM = kind.radiusM * this.detail.value;
      const fineM = kind.fineM * this.detail.value;
      const n = Math.ceil(radiusM / cellM);
      const ci = Math.round(cx / cellM);
      const cj = Math.round(cz / cellM);
      for (let i = ci - n; i <= ci + n; i++) {
        for (let j = cj - n; j <= cj + n; j++) {
          const x = (i + cellHash(i, j, salt) - 0.5) * cellM;
          const z = (j + cellHash(i, j, salt + 1) - 0.5) * cellM;
          const d = Math.hypot(x - cx, z - cz);
          if (d > radiusM || this.blocked(x, z)) continue;
          const y = this.relief(x, z);
          if (d > 3 && !InstancePool.seen(view, x, y, z, 1)) continue;
          const green = kind.pools.length > kind.dry && cellHash(i, j, salt + 4) < this.green;
          const which = cellHash(i, j, salt + 2);
          kind.pools[green ? kind.dry + Math.floor(which * (kind.pools.length - kind.dry)) : Math.floor(which * kind.dry)]?.[Math.hypot(d, height) < fineM ? "fine" : "coarse"].add(x, y, z, 0.4 + 0.95 * cellHash(i, j, salt + 3) ** 2);
        }
      }
      for (const p of kind.pools) {
        p.fine.commit();
        p.coarse.commit();
      }
    }
  }

  dispose(): void {
    for (const k of this.kinds) for (const p of k.pools) { p.fine.dispose(); p.coarse.dispose(); }
    for (const m of this.materials) m.dispose();
  }
}
