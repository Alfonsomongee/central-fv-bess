/**
 * The 4.380 trackers. The tilt is one uniform turned in the vertex shader, so following the sun costs
 * nothing; each tracker leans with the ground it stands on. Three levels of detail, chosen by distance.
 */
import { DoubleSide, MeshStandardNodeMaterial, type BufferGeometry, type Camera, type Frustum, type Group, type Material } from "three/webgpu";
import { toScene } from "../../scene/frame";
import type { FieldLayout } from "../../data/layout";
import type { Energy } from "../energy/Energy";
import type { Relief } from "../ground/relief";
import { Instances, PLACE } from "../instances";
import { ENERGY, GLASS, GRIME, SOIL, YEAR_FIELD } from "../look";
import type { SkyLight } from "../sky/SkyLight";
import { Fn, If, abs, attribute, cameraPosition, cos, float, floor, fract, frontFacing, fwidth, hash, max, min, mix, normalize, positionGeometry, positionWorld, normalGeometry, sin, smoothstep, texture, uniform, varying, vec2, vec3, scalar, vector, type N } from "../tsl";
import { FAR_FIELD } from "./FarField";

export interface TrackerPart {
  readonly geometry: BufferGeometry;
  readonly material: "glass" | "frame" | "steel" | "dark" | "back";
  /** Parts fixed to the ground (piles) do not turn with the tube. */
  readonly fixed: boolean;
}
export type TrackerLevels = readonly [near: readonly TrackerPart[], middle: readonly TrackerPart[], far: readonly TrackerPart[]];

interface Size {
  readonly axisHeight: number;
  readonly moduleWidth: number;
  readonly moduleLength: number;
}

export class Trackers {
  readonly tilt = uniform(0);
  readonly instances: Instances;
  private readonly materials: Material[] = [];

  constructor(layout: FieldLayout, relief: Relief, parts: TrackerLevels, sky: SkyLight, energy: Energy, size: Size, changesM: readonly [number, number]) {
    const places: number[] = [];
    for (const b of layout.pvBlocks) {
      for (let c = 0; c < b.columns; c++) {
        const north = b.rect[1] + c * (b.trackerLengthM + b.columnGapM);
        for (let r = 0; r < b.rows; r++) {
          const [x, z] = toScene(b.rect[0] + b.trackerWidthM / 2 + r * b.rowPitchM, north + b.trackerLengthM / 2);
          const south = relief(x, z - b.trackerLengthM / 2);
          const end = relief(x, z + b.trackerLengthM / 2);
          places.push(x, (south + end) / 2 + size.axisHeight, z, (end - south) / b.trackerLengthM);
        }
      }
    }
    const reach = [...changesM, FAR_FIELD.to] as const;
    const levels = parts.map((level, i) => ({
      until: reach[i as 0 | 1 | 2],
      parts: level.map((part) => ({ geometry: part.geometry, material: this.material(part, sky, energy, size, i), castShadow: i === 0, receiveShadow: i === 0 && part.material !== "glass" })),
    }));
    // Distance to the axis, not to the centre: a tracker is 73 m long.
    this.instances = new Instances(new Float32Array(places), levels, { radius: 38, halfLengthZ: 36 });
  }

  get group(): Group {
    return this.instances.group;
  }

  update(camera: Camera, view: Frustum): void {
    this.instances.update(camera, view);
  }

  dispose(): void {
    for (const m of this.materials) m.dispose();
    this.instances.dispose();
  }

  private material(part: TrackerPart, sky: SkyLight, energy: Energy, size: Size, level: number): Material {
    const m = new MeshStandardNodeMaterial();
    this.materials.push(m);
    const at = attribute(PLACE, "vec4");
    const seed = hash(at.x.mul(3.1).add(at.z.mul(7.7)));
    const angle = part.fixed ? float(0) : this.tilt.add(seed.sub(0.5).mul(2 * GLASS.trackerTilt));
    const turn = (v: N): N => {
      const c = cos(angle);
      const s = sin(angle);
      return vec3(v.x.mul(c).sub(v.y.mul(s)), v.x.mul(s).add(v.y.mul(c)), v.z);
    };
    m.positionNode = vector(
      Fn(() => {
        const p = turn(positionGeometry).toVar();
        return vec3(p.x.add(at.x), p.y.add(at.y).add(p.z.mul(at.w)), p.z.add(at.z));
      })(),
    );
    const worldNormal = varying(normalize(turn(normalGeometry).sub(vec3(0, 0, at.w))));
    m.normalNode = vector(normalize(worldNormal.mul(frontFacing.select(1, -1)).transformDirection(sky.view)));
    if (part.material === "glass") {
      m.side = DoubleSide;
      const local = varying(positionGeometry.xz);
      this.glass(m, local, varying(seed), worldNormal, sky, energy, size, level);
    } else {
      const tone = { frame: GLASS.frame, steel: [0.4, 0.41, 0.42], dark: [0.05, 0.052, 0.056], back: GLASS.back }[part.material];
      m.colorNode = vector(vec3(...tone));
      m.metalness = part.material === "back" || part.material === "dark" ? 0 : 0.65;
      m.roughness = part.material === "dark" ? 0.6 : 0.42;
      m.receivedShadowNode = ((shadow: N) => shadow.mul(sky.shadow(positionWorld))) as never;
    }
    return m;
  }

  private glass(m: MeshStandardNodeMaterial, local: N, seed: N, worldNormal: N, sky: SkyLight, energy: Energy, size: Size, level: number): void {
    /** Share of the pixel covered by a line of width `w` every `period`: exact at any distance, so no moiré. */
    const line = (x: N, period: number, w: number): N => {
      const u = x.div(period);
      const f = max(fwidth(u), 1e-5);
      const half = w / period / 2;
      const d = abs(fract(u.sub(0.5)).sub(0.5));
      const sharp = smoothstep(float(half).add(f.mul(0.5)), max(float(half).sub(f.mul(0.5)), 0), d);
      return mix(sharp, float(w / period), smoothstep(0.35, 0.9, f));
    };
    const { moduleWidth, moduleLength } = size;
    const along = local.y;
    const across = local.x.add(moduleLength / 2);
    const moduleIndex = floor(along.div(moduleWidth)).add(64);
    const h1 = hash(moduleIndex.add(seed.mul(911)));
    const h2 = hash(moduleIndex.mul(1.7).add(seed.mul(377)).add(5));
    const seam = line(along, moduleWidth, 0.05);
    const edge = smoothstep(moduleLength / 2 - 0.04, moduleLength / 2 - 0.028, abs(local.x));
    const frame = max(seam, edge);
    const cells = max(line(along, moduleWidth / 6, 0.004), line(across, moduleLength / 24, 0.004));
    const middle = line(across.add(moduleLength / 2), moduleLength, 0.022);
    const busbar = line(along, moduleWidth / 6 / 10, 0.0011).mul(0.35);
    // The side with the cells, whichever way the triangle is wound: far away the module is a closed box.
    const front = smoothstep(0.4, 0.6, varying(normalGeometry.y)).toVar();
    const face = Fn(() => {
      const cell = vec3(...GLASS.cell).mul(h1.mul(0.5).add(0.75));
      const cellFace = mix(mix(cell, vec3(...GLASS.gap), max(cells, middle)), vec3(0.2, 0.2, 0.21), busbar);
      const speck = texture(sky.noise, positionWorld.xz.mul(0.09)).b;
      const dusty = mix(cellFace, vec3(...GLASS.dust), float(GLASS.dustCover).mul(speck.mul(1.2).add(0.4)).mul(sky.dust));
      const top = mix(dusty, vec3(...GLASS.frame), frame.mul(0.85));
      const back = mix(vec3(...GLASS.back).mul(mix(float(0.55), float(1), cells)), vec3(...GLASS.frame), frame);
      return mix(back, top, front);
    })();
    /** x: dust that covers the glass, y: grain that shines. Only in the model seen from a hand away. */
    const grime = Fn(() => {
      const out = vec2(0, 0).toVar();
      if (level > 0) return out;
      If(positionWorld.distance(cameraPosition).lessThan(GRIME.reachM), () => {
        // `hash` takes whole numbers from zero up.
        const here = local.add(vec2(seed.mul(13).add(5), 100)).toVar();
        const cloudy = texture(sky.noise, here.mul(0.9)).level(0).r.toVar();
        const veil = smoothstep(0.3, 0.75, cloudy).mul(0.7).add(0.3).toVar();
        for (const [size, salt] of [[GRIME.dropM, 3], [GRIME.dropM * 0.43, 17], [GRIME.dropM * 0.2, 29]] as const) {
          const q = here.div(size);
          const id = floor(q).toVar();
          const lot = hash(id.x.mul(127.1).add(id.y.mul(311.7)).add(salt)).toVar();
          const spot = hash(lot.mul(913).add(1)).toVar();
          const off = fract(q).sub(vec2(spot.mul(0.4).add(0.3), hash(lot.mul(571).add(2)).mul(0.4).add(0.3)));
          const r = off.length().add(texture(sky.noise, q.mul(0.21)).level(0).g.sub(0.5).mul(0.09)).toVar();
          const radius = spot.mul(0.16).add(0.12);
          const soft = max(fwidth(q.x), 0.02);
          const ring = smoothstep(float(0.05).add(soft), 0, abs(r.sub(radius)));
          const washed = smoothstep(radius, radius.sub(0.06), r);
          const falls = smoothstep(0.42, 0.5, lot);
          veil.assign(mix(veil, veil.mul(0.45), washed.mul(falls)));
          veil.addAssign(ring.mul(falls).mul(lot.mul(0.9)));
        }
        const g = here.div(GRIME.grainM);
        const cell = floor(g).toVar();
        const each = hash(cell.x.mul(269.5).add(cell.y.mul(183.3)).add(7)).toVar();
        const speck = smoothstep(0.42, 0.12, fract(g).sub(0.5).length()).mul(smoothstep(0.9, 1, each));
        const near = smoothstep(GRIME.reachM, GRIME.reachM * 0.25, positionWorld.distance(cameraPosition));
        out.assign(vec2(veil.mul(near), speck.mul(smoothstep(0.9, 0.25, fwidth(g.x))).mul(near)));
      });
      return out;
    })();
    const { light, wasted } = energy.onRow(positionWorld, seed);
    const year = energy.year.at(positionWorld).toVar();
    // What the market throws away turns to red oxide: that glass gives nothing to anyone.
    m.colorNode = vector(mix(mix(mix(face, vec3(...GLASS.dust), grime.x.mul(GRIME.veil).add(grime.y.mul(0.5)).mul(front)), vec3(...ENERGY.lost), wasted.mul(front).mul(0.92)), year.rgb, year.a.mul(front)));
    m.metalness = 0;
    m.roughnessNode = scalar(mix(float(0.55), mix(mix(float(0.17), float(0.45), frame), float(0.95), wasted), front));
    m.envMapIntensity = 0.6;
    m.aoNode = scalar(mix(float(1), float(GLASS.around), front.mul(frame.oneMinus())));
    const mirror = Fn(() => {
      const view = normalize(positionWorld.sub(cameraPosition)).toVar();
      const spread = smoothstep(500, 60, positionWorld.distance(cameraPosition)).mul(level === 2 ? 0 : 1);
      const tilt = vec3(h1.sub(0.5), 0, h2.sub(0.5)).mul(2 * GLASS.moduleTilt).mul(spread);
      const n = normalize(worldNormal.add(tilt)).toVar();
      const facing = max(view.dot(n).negate(), 0.001).toVar();
      const fresnel = float(GLASS.f0).add(float(1 - GLASS.f0).mul(facing.oneMinus().pow(5)));
      const mirrored = view.reflect(n).toVar();
      const lifted = normalize(vec3(mirrored.x, max(abs(mirrored.y), 0.012), mirrored.z));
      return sky.reflected(lifted).mul(min(fresnel, 0.92)).mul(frame.mul(0.6).oneMinus()).mul(front).mul(wasted.mul(-0.9).add(1)).mul(year.a.mul(YEAR_FIELD.sheen - 1).add(1)).mul(grime.x.mul(GRIME.dull).add(grime.y.mul(0.85)).clamp(0, 0.96).oneMinus());
    })();
    // Close by, the pulse gathers on the edge of the row, because spread on the cells it would pass for dust; from afar that edge is a
    // small part of a pixel and what is left is a glimmer on the glass, the same as on the sheet of the far field.
    const close = smoothstep(190, 25, positionWorld.distance(cameraPosition));
    const gathered = edge.mul(1.3).add(frame.oneMinus().mul(0.012));
    const glow = vec3(...ENERGY.colour).mul(light).mul(mix(float(ENERGY.glimmer), gathered, close)).mul(wasted.oneMinus());
    // Dust sends most of the light onwards: against a low sun it burns.
    const against = Fn(() => {
      const view = normalize(positionWorld.sub(cameraPosition));
      const towards = max(view.dot(sky.clouds.source), 0).pow(5);
      return sky.diffuse(sky.clouds.source).mul(vec3(...GLASS.dust)).mul(towards).mul(grime.x.mul(GRIME.veil).add(grime.y)).mul(GRIME.glow);
    })();
    // The ground gives back part of the sun to the glass of the back, which is what makes these modules bifacial.
    const under = sky.diffuse(vec3(0, 1, 0)).mul(vec3(...SOIL.dryGrass)).mul(GLASS.under).mul(face).mul(front.oneMinus());
    m.emissiveNode = vector(mirror.add(glow).add(against).add(under).add(year.rgb.mul(year.a).mul(front).mul(YEAR_FIELD.lift)));
  }
}
