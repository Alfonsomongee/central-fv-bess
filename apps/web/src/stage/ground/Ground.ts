/**
 * Ground of the site and of the plain around it: one sheet of rings, dense where the plant is. Its colour
 * is earth, pasture and gravel mixed by noise at several scales, plus the light that the rows take away.
 */
import { BufferAttribute, BufferGeometry, CanvasTexture, LinearMipmapLinearFilter, Mesh, MeshStandardNodeMaterial } from "three/webgpu";
import { toScene } from "../../scene/frame";
import type { FieldLayout, Rect } from "../../data/layout";
import type { RowLight } from "../field/rows";
import { SOIL } from "../look";
import type { SkyLight } from "../sky/SkyLight";
import { Fn, abs, cameraPosition, float, mix, normalize, positionWorld, scalar, smoothstep, texture, uniform, vec2, vec3, vector, type N } from "../tsl";
import type { Relief } from "./relief";

const SECTORS = 288;

function rings(farM: number): number[] {
  const out: number[] = [];
  let r = 0;
  while (r < farM) {
    out.push(r);
    r += r < 1500 ? 9 : r * 0.028;
  }
  out.push(farM);
  return out;
}

export function groundGeometry(relief: Relief, centre: readonly [number, number], farM: number): BufferGeometry {
  const radii = rings(farM);
  const position = new Float32Array(radii.length * (SECTORS + 1) * 3);
  let o = 0;
  for (const r of radii) {
    for (let s = 0; s <= SECTORS; s++) {
      const a = (s / SECTORS) * 2 * Math.PI;
      const x = centre[0] + Math.cos(a) * r;
      const z = centre[1] + Math.sin(a) * r;
      position[o++] = x;
      position[o++] = relief(x, z);
      position[o++] = z;
    }
  }
  const index = new Uint32Array((radii.length - 1) * SECTORS * 6);
  o = 0;
  for (let i = 0; i < radii.length - 1; i++) {
    for (let s = 0; s < SECTORS; s++) {
      const a = i * (SECTORS + 1) + s;
      const b = a + SECTORS + 1;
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
  readonly mesh: Mesh;
  /** 0 in high summer, 1 after the winter rains. */
  readonly green = uniform(0.35);
  private readonly works: CanvasTexture;
  private readonly material: MeshStandardNodeMaterial;

  constructor(layout: FieldLayout, relief: Relief, rows: RowLight, sky: SkyLight, farM: number) {
    const f = layout.fence;
    const area: Rect = [f[0] - MARGIN, layout.substation[1] - 90, f[2] + MARGIN, f[3] + MARGIN];
    this.works = paintWorks(layout, area);
    const centre = toScene((f[0] + f[2]) / 2, (f[1] + f[3]) / 2);
    const material = new MeshStandardNodeMaterial({ metalness: 0 });
    this.material = material;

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

    const surface = Fn(() => {
      const near = smoothstep(90, 12, far).toVar();
      const mid = smoothstep(700, 120, far).toVar();
      const broad = n(1900, 0.4).toVar();
      const field = n(310, 1.1).toVar();
      const patch = n(47, 0.2).toVar();
      const tuft = n(7.3, 0.9).toVar();
      const grain = n(1.15, 0.5).toVar();
      const works = texture(this.works, world).rgb.mul(insideArea).toVar();

      const wild = smoothstep(0.36, 0.64, field.r.mul(0.55).add(patch.r.mul(0.45)));
      const grassCover = mix(wild, wild.mul(0.75), light.inside).toVar();
      const dry = vec3(...SOIL.dryGrass).mul(mix(float(1), tuft.a.mul(0.75).add(0.55), mid));
      const fresh = vec3(...SOIL.greenGrass).mul(tuft.g.mul(0.8).add(0.65));
      const damp = this.green.mul(1.25).sub(broad.r.mul(0.5)).add(patch.g.mul(0.3)).sub(0.05).clamp(0, 1);
      const grass = mix(dry, fresh, damp);
      const earth = mix(vec3(...SOIL.earth), vec3(...SOIL.earthPale), patch.b.mul(0.5).add(field.g.mul(0.5)));
      const base = mix(earth, grass, grassCover.mul(0.92)).toVar();

      // Open country: dark dots of scrub and oak that merge into texture with the distance.
      const wood = smoothstep(0.58, 0.72, n(620, 2).r).mul(smoothstep(0.5, 0.75, n(95, 0.7).g)).mul(insideArea.oneMinus());
      base.assign(mix(base, vec3(...SOIL.scrub), wood.mul(smoothstep(500, 2200, far)).mul(0.8)));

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
      return base.mul(mix(float(1), grain.b.mul(0.9).add(0.55), near.mul(0.85))).mul(broad.r.mul(0.45).add(0.78));
    })().toVar();

    const direct = light.direct.oneMinus().mul(sky.shadow(at));
    const open = light.sky.oneMinus();
    // The light of the sun that rows and clouds take away is removed from the direct light alone.
    material.colorNode = vector(surface);
    material.receivedShadowNode = ((shadow: N) => shadow.mul(direct)) as never;
    material.aoNode = scalar(open);
    material.roughness = 0.96;
    const bumps = Fn(() => {
      const slope = (period: number, height: number): N => {
        const e = 0.004;
        const uvAt = at.xz.div(period);
        const h = texture(sky.noise, uvAt).g;
        return vec2(texture(sky.noise, uvAt.add(vec2(e, 0))).g.sub(h), texture(sky.noise, uvAt.add(vec2(0, e))).g.sub(h)).div(e * period).mul(height);
      };
      const near = smoothstep(120, 10, far);
      const d = slope(9, 0.5).mul(smoothstep(500, 60, far)).add(slope(1.3, 0.09).mul(near));
      return normalize(vec3(d.x.negate(), 1, d.y.negate())).transformDirection(sky.view);
    })();
    material.normalNode = vector(bumps);
    this.mesh = new Mesh(groundGeometry(relief, centre, farM), material);
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.works.dispose();
  }
}
