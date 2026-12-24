/**
 * Holm oaks of the dehesa around the plant: whole trees near the camera and pictures of them beyond, all
 * from the same models. They keep away from the fence, the line and the way in.
 */
import { DoubleSide, Group, MeshBasicNodeMaterial, MeshStandardNodeMaterial, PlaneGeometry, Vector3, type Camera, type Frustum } from "three/webgpu";
import type { FieldLayout } from "../../data/layout";
import { toScene } from "../../scene/frame";
import { InstancePool } from "../instances";
import { FLORA } from "../look";
import type { SkyLight } from "../sky/SkyLight";
import { Fn, abs, atan, attribute, cameraPosition, cos, cross, float, floor, fract, normalGeometry, max, mix, normalize, positionGeometry, positionWorld, scalar, sin, smoothstep, step, uniform, uv, varying, vec2, vec3, vector, vertexColor, type N } from "../tsl";
import type { Flora } from "./flora";
import { cellHash } from "./Meadow";
import type { Relief } from "./relief";
import type { Surfaces } from "./Surfaces";

/** Pictures of the atlas: turns across, and for each tree one row from the side and one from above. */
const TURNS = 8;
const ROWS = 8;
/** Elevations of the camera that took them, in radians: beyond their middle the higher one is used. */
const HIGHER = Math.sin((25 * Math.PI) / 180);

/** Smooth noise on the CPU, to gather the trees in groves. */
function groves(x: number, z: number): number {
  const at = (period: number, salt: number) => {
    const i = Math.floor(x / period);
    const j = Math.floor(z / period);
    const u = x / period - i;
    const v = z / period - j;
    const s = (t: number) => t * t * (3 - 2 * t);
    const top = cellHash(i, j, salt) * (1 - s(u)) + cellHash(i + 1, j, salt) * s(u);
    const low = cellHash(i, j + 1, salt) * (1 - s(u)) + cellHash(i + 1, j + 1, salt) * s(u);
    return top * (1 - s(v)) + low * s(v);
  };
  return at(620, 5) * 0.62 + at(190, 6) * 0.38;
}

export interface OakPlace {
  readonly x: number;
  readonly z: number;
  readonly size: number;
  readonly kind: number;
}

/** Where the trees stand: the same on every visit. */
export function oakPlaces(layout: FieldLayout, kinds: number): OakPlace[] {
  const { cellM, reachM, clearM, corridorM } = FLORA.oaks;
  const f = layout.fence;
  const south = layout.substation[1];
  const [cx, cz] = toScene((f[0] + f[2]) / 2, (f[1] + f[3]) / 2);
  const n = Math.ceil(reachM / cellM);
  const out: OakPlace[] = [];
  for (let i = -n; i <= n; i++) {
    for (let j = -n; j <= n; j++) {
      const x = cx + (i + 0.8 * (cellHash(i, j, 21) - 0.5)) * cellM;
      const z = cz + (j + 0.8 * (cellHash(i, j, 22) - 0.5)) * cellM;
      if (Math.hypot(x - cx, z - cz) > reachM) continue;
      const [e, north] = toScene(x, z);
      const away = Math.hypot(Math.max(f[0] - e, 0, e - f[2]), Math.max(south - 40 - north, 0, north - f[3]));
      if (away < clearM || (north < south && Math.abs(e) < corridorM)) continue;
      // Open pasture between the groves, and a tree here and there.
      const chance = 0.08 + 0.5 * Math.min(1, Math.max(0, (groves(x, z) - 0.42) / 0.2));
      if (cellHash(i, j, 23) > chance) continue;
      out.push({ x, z, size: 0.75 + 0.5 * cellHash(i, j, 24), kind: Math.floor(cellHash(i, j, 25) * kinds) });
    }
  }
  return out;
}

export class Oaks {
  readonly group = new Group();
  private readonly places: readonly (OakPlace & { readonly y: number })[];
  private readonly trees: readonly (readonly InstancePool[])[][];
  private readonly cards: readonly InstancePool[];
  /** Share of the distances at which a tree changes model. */
  detail = 1;
  private readonly until: readonly number[];
  private readonly materials: readonly (MeshStandardNodeMaterial | MeshBasicNodeMaterial)[];
  /** Shade of each tree on the ground: where it touches it, its trunk, and beyond the shadow map also its crown. */
  private readonly shade: InstancePool;
  private readonly sky: SkyLight;
  private readonly source = uniform(new Vector3(0, 1, 0));

  constructor(layout: FieldLayout, relief: Relief, flora: Flora, surfaces: Surfaces, sky: SkyLight, near: number) {
    this.places = oakPlaces(layout, flora.oaks.length).map((p) => ({ ...p, y: relief(p.x, p.z) }));
    this.until = [FLORA.oaks.treesM[0] * near, FLORA.oaks.treesM[1] * near, 520 * near];
    const bark = this.solid(surfaces, sky, false);
    const leaves = this.solid(surfaces, sky, true);
    const most = [90, 260, 900];
    this.trees = flora.oaks.map(({ levels }) =>
      levels.map((l, k) => [new InstancePool(l.bark, bark, most[k] ?? 900), new InstancePool(l.leaves, leaves, most[k] ?? 900)]),
    );
    const cardMaterials = flora.oaks.map((oak, t) => this.card(surfaces, sky, t, oak.sideM));
    const plane = new PlaneGeometry(1, 1);
    this.cards = cardMaterials.map((m) => new InstancePool(plane, m, this.places.length));
    this.sky = sky;
    const patch = this.patch(sky);
    this.shade = new InstancePool(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), patch, this.places.length);
    this.shade.mesh.renderOrder = 1;
    this.group.add(this.shade.mesh);
    this.materials = [bark, leaves, patch, ...cardMaterials];
    for (const kind of this.trees) {
      kind.forEach((parts, level) => {
        for (const p of parts) {
          p.mesh.castShadow = level < 2;
          p.mesh.receiveShadow = level === 0;
          this.group.add(p.mesh);
        }
      });
    }
    for (const c of this.cards) this.group.add(c.mesh);
  }

  private solid(surfaces: Surfaces, sky: SkyLight, leaf: boolean): MeshStandardNodeMaterial {
    const m = new MeshStandardNodeMaterial({ metalness: 0, roughness: leaf ? 0.62 : 0.95, side: leaf ? DoubleSide : 0 });
    const place = attribute("place", "vec4");
    const turn = place.x.mul(3.7).add(place.z.mul(1.9));
    const c = cos(turn);
    const s = sin(turn);
    const spin = (v: N): N => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
    m.positionNode = vector(place.xyz.add(spin(positionGeometry).mul(place.w)));
    m.normalNode = vector(varying(spin(normalGeometry)).normalize().transformDirection(sky.view));
    const { colour } = surfaces.pair(leaf ? "oak_leaf" : "bark");
    const picture = colour.sample(uv());
    const tint = vertexColor().rgb;
    const albedo = picture.rgb.mul(tint).mul(leaf ? vec3(...FLORA.leaf) : 1);
    m.colorNode = vector(albedo);
    if (leaf) {
      m.opacityNode = scalar(picture.a);
      m.alphaTestNode = scalar(float(0.42));
      m.alphaToCoverage = true;
    }
    const open = attribute("uv1", "vec2").y;
    m.aoNode = scalar(open);
    m.receivedShadowNode = ((shadow: N) => shadow.mul(sky.shadow(positionWorld)).mul(leaf ? open.mul(0.75).add(0.25) : 1)) as never;
    return m;
  }

  private patch(sky: SkyLight): MeshBasicNodeMaterial {
    const m = new MeshBasicNodeMaterial({ color: 0x000000, transparent: true, depthWrite: false, fog: false });
    m.polygonOffset = true;
    m.polygonOffsetFactor = m.polygonOffsetUnits = -4;
    const place = attribute("place", "vec4");
    const { source } = this;
    // How far the crown throws its shade for each metre of height; a sun on the horizon throws none.
    const flat = source.xz.div(max(source.y, 0.09)).negate();
    const reach = flat.length().toVar();
    const along = flat.div(max(reach, 0.001));
    const crown = place.w.mul(4.6);
    const q = positionGeometry;
    const thrown = reach.mul(place.w).toVar();
    // Metres from the foot of the tree: away from the light and across.
    const s = mix(crown.negate(), crown.add(thrown.mul(5.8)), q.x.mul(0.5).add(0.5));
    const w = q.z.mul(crown);
    const p = along.mul(s).add(vec2(along.y.negate(), along.x).mul(w));
    m.positionNode = vector(place.xyz.add(vec3(p.x, 0.25, p.y)));
    const on = varying(vec2(s, w));
    const size = varying(crown);
    const reached = varying(thrown);
    const d = vec2(on.x.sub(reached.mul(3.6)).div(size.add(reached.mul(2.2))), on.y.div(size)).length();
    const foot = smoothstep(size.mul(0.75), 0, on.length()).mul(0.5);
    const trunk = smoothstep(size.mul(0.13), size.mul(0.05), abs(on.y)).mul(step(0, on.x)).mul(smoothstep(reached.mul(2.6), reached.mul(1.4), on.x));
    const far = smoothstep(sky.shadowReach.mul(0.8), sky.shadowReach, positionWorld.distance(cameraPosition));
    const lit = smoothstep(0.02, 0.12, source.y).mul(sky.shadow(positionWorld));
    m.opacityNode = scalar(max(foot, max(smoothstep(1, 0.45, d).mul(far), trunk).mul(0.5).mul(lit)));
    return m;
  }

  private card(surfaces: Surfaces, sky: SkyLight, row: number, sideM: number): MeshStandardNodeMaterial {
    const m = new MeshStandardNodeMaterial({ metalness: 0, roughness: 0.75, side: DoubleSide });
    const place = attribute("place", "vec4");
    const turn = place.x.mul(3.7).add(place.z.mul(1.9));
    const size = place.w.mul(sideM);
    const middle = place.xyz.add(vec3(0, size.mul(0.48), 0));
    const toEye = normalize(cameraPosition.sub(middle));
    const right = normalize(cross(vec3(0, 1, 0), toEye));
    const up = cross(toEye, right);
    m.positionNode = vector(middle.add(right.mul(positionGeometry.x.mul(size))).add(up.mul(positionGeometry.y.mul(size))));
    // Which of the pictures of this tree looks most like what the camera sees.
    const around = varying(atan(toEye.x, toEye.z).sub(turn).div(2 * Math.PI));
    const column = floor(fract(around.add(0.5 / TURNS)).mul(TURNS));
    const higher = varying(step(HIGHER, toEye.y));
    const at = Fn(() => {
      const q = uv();
      return vec2(column.add(q.x.mul(0.98).add(0.01)).div(TURNS), float(row * 2).add(higher).add(q.y.oneMinus().mul(0.98).add(0.01)).div(ROWS));
    })();
    const { colour, normal } = surfaces.pair("oak_impostor");
    const picture = colour.sample(at);
    m.colorNode = vector(picture.rgb.mul(vec3(...FLORA.leaf)));
    m.opacityNode = scalar(picture.a);
    m.alphaTestNode = scalar(float(0.4));
    m.alphaToCoverage = true;
    const n = normal.sample(at).xyz.mul(2).sub(1);
    const c = cos(turn);
    const s = sin(turn);
    m.normalNode = vector(normalize(vec3(n.x.mul(c).add(n.z.mul(s)), n.y, n.z.mul(c).sub(n.x.mul(s)))).transformDirection(sky.view));
    m.receivedShadowNode = ((shadow: N) => shadow.mul(sky.shadow(positionWorld))) as never;
    // Its foot sits in its own shade.
    m.aoNode = scalar(smoothstep(0, 0.55, uv().y).mul(0.6).add(0.4));
    return m;
  }

  expose(): void {
    for (const kind of this.trees) for (const parts of kind) for (const p of parts) p.expose();
    for (const c of this.cards) c.expose();
    this.shade.expose();
  }

  update(camera: Camera, view: Frustum): void {
    for (const kind of this.trees) for (const parts of kind) for (const p of parts) p.clear();
    for (const c of this.cards) c.clear();
    this.shade.clear();
    this.source.value.copy(this.sky.source);
    const { x: cx, y: cy, z: cz } = camera.position;
    for (const { x, y, z, size, kind } of this.places) {
      const d = Math.hypot(x - cx, y - cy, z - cz);
      if (d > 40 && !InstancePool.seen(view, x, y + 4, z, 9)) continue;
      if (d > 12) this.shade.add(x, y, z, size);
      const level = this.until.findIndex((u) => d < u * this.detail);
      if (level < 0) this.cards[kind]?.add(x, y, z, size);
      else for (const p of this.trees[kind]?.[level] ?? []) p.add(x, y, z, size);
    }
    for (const kind of this.trees) for (const parts of kind) for (const p of parts) p.commit();
    for (const c of this.cards) c.commit();
    this.shade.commit();
  }

  dispose(): void {
    for (const kind of this.trees) for (const parts of kind) for (const p of parts) p.dispose();
    for (const c of this.cards) c.dispose();
    this.shade.dispose();
    for (const m of this.materials) m.dispose();
  }
}
