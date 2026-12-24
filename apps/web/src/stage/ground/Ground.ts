/**
 * Ground of the site and of the plain around it: one sheet of rings, dense where the plant is. Its colour
 * is earth, pasture and gravel mixed by noise at several scales, plus the light that the rows take away.
 */
import { BufferAttribute, BufferGeometry, CanvasTexture, Group, LinearMipmapLinearFilter, Mesh, MeshStandardNodeMaterial } from "three/webgpu";
import { toScene } from "../../scene/frame";
import type { FieldLayout, Rect } from "../../data/layout";
import type { Registry } from "../../data/registry";
import type { RowLight } from "../field/rows";
import { SOIL, SURFACE, SWELL, YARD } from "../look";
import type { Lamps } from "../plant/lamps";
import type { SkyLight } from "../sky/SkyLight";
import { Fn, If, abs, cameraPosition, float, floor, hash, mat3, max, mix, normalWorldGeometry, normalize, positionWorld, scalar, smoothstep, step, texture, uniform, vec2, vec3, vector, type N } from "../tsl";
import type { Relief } from "./relief";
import type { Surfaces } from "./Surfaces";
import { paintYard, type YardMap } from "./yardMap";

/** The near sheet is fine enough to walk on; the far one has narrow sectors, so the sierras keep their outline. */
const NEAR = { sectors: 288, untilM: 1500, step: () => 9 } as const;
const FAR = { sectors: 1152, step: (r: number) => r * 0.024 } as const;

function ringSheet(relief: Relief, centre: readonly [number, number], radii: readonly number[], sectors: number, skirtM: number): BufferGeometry {
  const position = new Float32Array(radii.length * (sectors + 1) * 3);
  let o = 0;
  for (const [i, r] of radii.entries()) {
    for (let s = 0; s <= sectors; s++) {
      const a = (s / sectors) * 2 * Math.PI;
      const x = centre[0] + Math.cos(a) * r;
      const z = centre[1] + Math.sin(a) * r;
      position[o++] = x;
      position[o++] = relief(x, z) - (i === 0 ? skirtM : 0);
      position[o++] = z;
    }
  }
  const index = new Uint32Array((radii.length - 1) * sectors * 6);
  o = 0;
  for (let i = 0; i < radii.length - 1; i++) {
    for (let s = 0; s < sectors; s++) {
      const a = i * (sectors + 1) + s;
      const b = a + sectors + 1;
      index.set([a, a + 1, b, b, a + 1, b + 1], o);
      o += 6;
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(position, 3));
  g.setIndex(new BufferAttribute(index, 1));
  g.computeVertexNormals();
  return g;
}

function radii(fromM: number, toM: number, step: (r: number) => number): number[] {
  const out: number[] = [];
  for (let r = fromM; r < toM; r += step(r)) out.push(r);
  return [...out, toM];
}

export function groundSheets(relief: Relief, centre: readonly [number, number], farM: number, fine: boolean): BufferGeometry[] {
  return [
    ringSheet(relief, centre, radii(0, NEAR.untilM, NEAR.step), NEAR.sectors, 0),
    // It starts inside the near sheet and a little lower, so no gap can open between them.
    ringSheet(relief, centre, radii(NEAR.untilM * 0.97, farM, FAR.step), fine ? FAR.sectors : FAR.sectors / 2, 4),
  ];
}

const MARGIN = 60;

/** Roads (R), pads (G) and wheel tracks (B), painted from the layout: 1 pixel is about 1.2 m. */
function paintWorks(layout: FieldLayout, area: Rect): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No 2D canvas");
  const sx = canvas.width / (area[2] - area[0]);
  const sy = canvas.height / (area[3] - area[1]);
  const fill = (r: Rect, grow: number, style: string) => {
    ctx.fillStyle = style;
    ctx.fillRect((r[0] - grow - area[0]) * sx, canvas.height - (r[3] + grow - area[1]) * sy, (r[2] - r[0] + 2 * grow) * sx, (r[3] - r[1] + 2 * grow) * sy);
  };
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = "lighter";
  const f = layout.fence;
  const road = "#f00000";
  const w = 5;
  for (const r of [[f[0], f[1], f[2], f[1] + w], [f[0], f[3] - w, f[2], f[3]], [f[0], f[1] + w, f[0] + w, f[3] - w], [f[2] - w, f[1] + w, f[2], f[3] - w]] as const) fill(r, 0, road);
  const norths = [...new Set(layout.pvBlocks.map((b) => b.rect[3]))];
  for (const n of norths) fill([f[0] + w, n + 0.6, f[2] - w, n + 5.4], 0, "#a00000");
  const easts = [...new Set(layout.pvBlocks.map((b) => b.rect[2]))];
  for (const e of easts.slice(0, -1)) fill([e + 0.6, f[1] + w, e + 5.4, f[3] - w], 0, "#700000");
  // The way in follows the line from the grid connection.
  fill([14, area[1], 20, layout.substation[1]], 0, road);
  const s = layout.substation;
  const b = layout.bessBlocks.map((x) => x.rect);
  fill(s, 6, "#00ff00");
  fill([Math.min(...b.map((r) => r[0])), Math.min(...b.map((r) => r[1])), Math.max(...b.map((r) => r[2])), Math.max(...b.map((r) => r[3]))], 5, "#00ff00");
  for (const p of layout.pvBlocks) fill([p.station[0] - 5, p.station[1] - 3, p.station[0] + 5, p.station[1] + 3], 0, "#00c000");
  const map = new CanvasTexture(canvas);
  map.minFilter = LinearMipmapLinearFilter;
  map.anisotropy = 8;
  return map;
}

export class Ground {
  readonly group = new Group();
  /** 0 in high summer, 1 after the winter rains. */
  readonly green = uniform(0.35);
  private readonly works: CanvasTexture;
  private readonly yard: YardMap;
  private readonly material: MeshStandardNodeMaterial;
  readonly rows: RowLight;
  readonly lamps: Lamps;
  /** 0 to 1: how much of the ground is under grass. The same for the colour and for the tufts that stand on it. */
  readonly pasture: (at: N) => N;
  /** 0 to 1: roads, pads and yards, where neither grass nor loose stones are left. */
  readonly cleared: (at: N) => N;

  constructor(layout: FieldLayout, registry: Registry, relief: Relief, rows: RowLight, sky: SkyLight, lamps: Lamps, surfaces: Surfaces, farM: number, fine: boolean) {
    const f = layout.fence;
    const area: Rect = [f[0] - MARGIN, layout.substation[1] - 90, f[2] + MARGIN, f[3] + MARGIN];
    this.works = paintWorks(layout, area);
    this.yard = paintYard(layout, registry);
    const centre = toScene((f[0] + f[2]) / 2, (f[1] + f[3]) / 2);
    const material = new MeshStandardNodeMaterial({ metalness: 0 });
    this.material = material;

    this.rows = rows;
    this.lamps = lamps;
    const wildness = (field: N, patch: N): N => smoothstep(0.24, 0.5, field.mul(0.55).add(patch.mul(0.45)));
    const flat = (p: N, period: number, turn: number): N => texture(sky.noise, vec2(p.x.mul(Math.cos(turn)).sub(p.z.mul(Math.sin(turn))), p.x.mul(Math.sin(turn)).add(p.z.mul(Math.cos(turn)))).div(period)).level(0);
    this.cleared = (p) => {
      const q = vec2(p.x.negate().sub(area[0]).div(area[2] - area[0]), p.z.sub(area[1]).div(area[3] - area[1])).clamp(0, 1);
      const works = texture(this.works, q).level(0);
      return smoothstep(0.12, 0.4, works.r.max(works.g));
    };
    this.pasture = (p) => wildness(flat(p, 310, 1.1).r, flat(p, 47, 0.2).r).mul(this.cleared(p).oneMinus());
    const at = positionWorld;
    const far = at.distance(cameraPosition);
    const n = (period: number, turn = 0): N => {
      const c = Math.cos(turn);
      const s = Math.sin(turn);
      return texture(sky.noise, vec2(at.x.mul(c).sub(at.z.mul(s)), at.x.mul(s).add(at.z.mul(c))).div(period));
    };
    const world = vec2(at.x.negate().sub(area[0]).div(area[2] - area[0]), at.z.sub(area[1]).div(area[3] - area[1]));
    const insideArea = smoothstep(0, 0.004, world.x).mul(smoothstep(1, 0.996, world.x)).mul(smoothstep(0, 0.004, world.y)).mul(smoothstep(1, 0.996, world.y));
    const light = rows.at(at);
    const reach = SURFACE.reachM[fine ? "high" : "low"];
    const grainNear = smoothstep(reach, reach * 0.25, far).mul(surfaces.ground).toVar();

    /** First column: colour. Second: slope of the grain along x and z, and how open its hollows are. */
    const worked = Fn(() => {
      const slopeOf = vec2(0, 0).toVar();
      const hollow = float(1).toVar();
      const near = smoothstep(90, 12, far).toVar();
      const mid = smoothstep(700, 120, far).toVar();
      const broad = n(1900, 0.4).toVar();
      const field = n(310, 1.1).toVar();
      const patch = n(47, 0.2).toVar();
      // Two scales that never meet again, so the clumps draw no pattern from above.
      const tuft = n(7.3, 0.9).add(n(11.9, 2.6)).mul(0.5).toVar();
      const grain = n(1.15, 0.5).toVar();
      const works = texture(this.works, world).rgb.mul(insideArea).toVar();

      const wild = wildness(field.r, patch.r);
      const grassCover = mix(wild, wild.mul(0.75), light.inside).toVar();
      const dry = vec3(...SOIL.dryGrass).mul(mix(float(1), tuft.a.mul(0.9).add(0.45).mul(patch.g.mul(0.5).add(0.75)), mid));
      const fresh = vec3(...SOIL.greenGrass).mul(tuft.g.mul(0.8).add(0.65));
      // The green of the spring lasts in the hollows, where the water stays.
      const hollows = smoothstep(0.36, 0.64, n(430, 2.2).b.mul(0.6).add(patch.g.mul(0.4))).toVar();
      const damp = this.green.mul(hollows.mul(1.9).add(0.25)).sub(broad.r.mul(0.25)).add(tuft.b.mul(0.12)).clamp(0, 1);
      const grass = mix(dry, fresh, damp);
      const earth = mix(vec3(...SOIL.earth), vec3(...SOIL.earthPale), patch.b.mul(0.5).add(field.g.mul(0.5)));
      const base = mix(earth, grass, grassCover.mul(0.92)).toVar();

      // Open country: tilled plots on the plain, holm oak and scrub on the slopes, bare quartzite on the crests.
      const country = insideArea.oneMinus().mul(smoothstep(900, 2600, at.distance(vec3(centre[0], 0, centre[1])))).toVar();
      const bend = vec2(field.r, n(730, 2.3).r).sub(0.5).mul(170);
      const plot = (w: number, l: number, turn: number, seed: number): N => {
        const p = at.xz.add(bend);
        const c = Math.cos(turn);
        const s = Math.sin(turn);
        const q = vec2(p.x.mul(c).sub(p.y.mul(s)).div(w), p.x.mul(s).add(p.y.mul(c)).div(l));
        const id = floor(q);
        return hash(id.x.mul(12.9898).add(id.y.mul(78.233)).add(seed));
      };
      const region = smoothstep(0.44, 0.56, n(5200, 1.3).r);
      const crop = mix(plot(210, 460, 0.5, 3), plot(360, 230, -0.25, 11), step(0.5, region)).toVar();
      const slope = normalWorldGeometry.y.oneMinus();
      const high = at.y.add(broad.r.sub(0.5).mul(90)).toVar();
      const plain = smoothstep(95, 30, high).mul(smoothstep(0.02, 0.004, slope)).toVar();
      const tilled = mix(mix(vec3(...SOIL.dryGrass), vec3(...SOIL.earth), smoothstep(0.3, 0.42, crop)), vec3(...SOIL.greenGrass).mul(1.5), smoothstep(0.7, 0.76, crop));
      base.assign(mix(base, tilled.mul(crop.mul(37).fract().mul(0.4).add(0.72)), country.mul(plain).mul(0.75)));
      const trees = smoothstep(0.34, 0.62, n(95, 0.7).g.mul(0.5).add(field.g.mul(0.5)).add(smoothstep(40, 170, high).mul(0.2))).mul(plain.mul(-0.92).add(1));
      base.assign(mix(base, vec3(...SOIL.scrub), trees.mul(country).mul(0.86)));
      base.assign(mix(base, vec3(...SOIL.rock), smoothstep(0.05, 0.16, slope).mul(smoothstep(150, 330, high)).mul(country).mul(0.6)));

      // Two wheel tracks between rows, where the cleaning tractor goes.
      const lane = abs(abs(light.across).sub(0.5));
      const wheel = smoothstep(0.045, 0.02, abs(lane.sub(0.14))).mul(light.inside).mul(patch.r.mul(0.9).add(0.25));
      base.assign(mix(base, vec3(...SOIL.earthPale).mul(0.92), wheel.mul(0.6).mul(mid.mul(0.6).add(0.4))));

      const ragged = patch.b.sub(0.5).mul(0.7).add(tuft.r.sub(0.5).mul(0.5));
      const road = smoothstep(0.32, 0.62, works.r.add(ragged.mul(0.5)));
      const pad = smoothstep(0.35, 0.6, works.g.add(ragged.mul(0.3)));
      const gravel = vec3(...SOIL.gravel).mul(grain.g.mul(0.5).add(0.72));
      base.assign(mix(base, mix(vec3(...SOIL.earthPale), gravel, 0.45), road.mul(0.85)));
      base.assign(mix(base, gravel, pad));

      // Built ground of the yards: tracks, concrete and the shade at the foot of the machines.
      const y = this.yard.area;
      const built = vec2(at.x.negate().sub(y[0]).div(y[2] - y[0]), at.z.sub(y[1]).div(y[3] - y[1]));
      const onYard = step(0, built.x).mul(step(built.x, 1)).mul(step(0, built.y)).mul(step(built.y, 1));
      const works2 = texture(this.yard.map, built).rgb.mul(onYard).toVar();
      const wheels = smoothstep(0.12, 0.75, works2.b.mul(patch.b.mul(0.7).add(0.65)));
      base.assign(mix(base, vec3(...YARD.wheel).mul(grain.g.mul(0.3).add(0.85)), wheels.mul(0.62)));
      const concrete = smoothstep(0.42, 0.58, works2.g).toVar();
      const stained = patch.r.mul(0.4).add(tuft.b.mul(0.35)).add(0.6);
      base.assign(mix(base, vec3(...YARD.concrete).mul(stained).mul(smoothstep(0.3, 0.8, works2.g).mul(0.35).add(0.65)), concrete));
      const foot = works2.r.mul(0.82).oneMinus().toVar();

      // Photographed grain where the camera can see it; its relief decides which surface shows on top.
      const plainGrain = mix(float(1), grain.b.mul(0.9).add(0.55), near.mul(0.85).mul(surfaces.ground.oneMinus()));
      const tint = vec3(plainGrain).toVar();
      If(grainNear.greaterThan(0.002), () => {
        const choice = n(9.7, 1.9).r.mul(0.6).add(patch.g.mul(0.4));
        const soil = surfaces.over("earth", at, choice);
        const turf = surfaces.over("dry_grass", at, choice);
        const stone = surfaces.over("gravel", at, choice);
        const onTop = (amount: N, height: N): N => smoothstep(0.35, 0.65, amount.mul(1.5).sub(0.25).add(height.sub(0.5).mul(0.7)));
        const g = onTop(grassCover, turf.height).toVar();
        const s = onTop(max(pad, road.mul(0.5)), stone.height).toVar();
        const rough = concrete.mul(-0.85).add(1).mul(wheels.mul(-0.5).add(1)).toVar();
        tint.assign(mix(tint, mix(mix(soil.tint, turf.tint, g), stone.tint, s), grainNear.mul(rough)));
        slopeOf.assign(mix(mix(soil.slope, turf.slope, g), stone.slope, s).mul(grainNear).mul(rough));
        hollow.assign(mix(float(1), mix(mix(soil.height, turf.height, g), stone.height, s).mul(0.9).add(0.45).clamp(0, 1), grainNear.mul(rough)));
      });
      hollow.mulAssign(foot);
      // The sun that creeps under a machine is less than the shadow map can tell.
      base.mulAssign(foot.mul(0.45).add(0.55));
      return mat3(base.mul(tint).mul(broad.r.mul(0.45).add(0.78)), vec3(slopeOf, hollow), vec3(0));
    })().toVar();
    const surface = worked.element(0);
    const grainOf = worked.element(1);

    const direct = light.direct.oneMinus().mul(sky.shadow(at));
    const open = light.sky.oneMinus().mul(grainOf.z);
    // The light of the sun that rows and clouds take away is removed from the direct light alone.
    material.colorNode = vector(surface);
    material.receivedShadowNode = ((shadow: N) => shadow.mul(direct)) as never;
    material.aoNode = scalar(open);
    material.roughness = 0.96;
    const bumps = Fn(() => {
      const e = 0.004;
      const uvAt = at.xz.div(3.1);
      const h = texture(sky.noise, uvAt).g;
      const d = vec2(texture(sky.noise, uvAt.add(vec2(e, 0))).g.sub(h), texture(sky.noise, uvAt.add(vec2(0, e))).g.sub(h)).div(e * 3.1).mul(0.05).mul(smoothstep(220, 40, far));
      const swell = vec2(0, 0).toVar();
      for (const [period, height] of SWELL) {
        const p = at.xz.div(period);
        const s = 0.02;
        const here = texture(sky.noise, p).r;
        swell.addAssign(vec2(texture(sky.noise, p.add(vec2(s, 0))).r.sub(here), texture(sky.noise, p.add(vec2(0, s))).r.sub(here)).mul(height / (s * period)));
      }
      swell.mulAssign(this.cleared(at).oneMinus());
      return normalize(normalWorldGeometry.add(vec3(d.x.negate().add(grainOf.x).sub(swell.x), 0, d.y.negate().add(grainOf.y).sub(swell.y)))).transformDirection(sky.view);
    })();
    material.normalNode = vector(bumps);
    material.emissiveNode = vector(lamps.at(at, vec3(0, 1, 0)).mul(surface).mul(1 / Math.PI));
    for (const geometry of groundSheets(relief, centre, farM, fine)) {
      const mesh = new Mesh(geometry, material);
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
  }

  dispose(): void {
    for (const mesh of this.group.children) if (mesh instanceof Mesh) (mesh.geometry as BufferGeometry).dispose();
    this.material.dispose();
    this.works.dispose();
    this.yard.map.dispose();
  }
}
