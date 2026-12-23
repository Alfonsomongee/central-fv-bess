/**
 * The 4.380 trackers. The tilt is one uniform turned in the vertex shader, so following the sun costs
 * nothing; each tracker leans with the ground it stands on. Three levels of detail, chosen by distance.
 */
import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Frustum, Group, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, MeshStandardNodeMaterial, Sphere, Vector3, type Camera, type Material } from "three/webgpu";
import { toScene } from "../../scene/frame";
import type { FieldLayout } from "../../data/layout";
import type { Relief } from "../ground/relief";
import { GLASS } from "../look";
import type { SkyLight } from "../sky/SkyLight";
import { Fn, abs, cameraPosition, cos, float, floor, fract, frontFacing, fwidth, hash, instancedBufferAttribute, max, min, mix, normalize, positionGeometry, positionWorld, normalGeometry, sin, smoothstep, texture, uniform, varying, vec3, scalar, vector, type N } from "../tsl";

export interface TrackerPart {
  readonly geometry: BufferGeometry;
  readonly material: "glass" | "frame" | "steel" | "dark" | "back";
  /** Parts fixed to the ground (piles) do not turn with the tube. */
  readonly fixed: boolean;
}
export type TrackerLevels = readonly [near: readonly TrackerPart[], middle: readonly TrackerPart[], far: readonly TrackerPart[]];

interface Level {
  readonly attribute: InstancedBufferAttribute;
  readonly geometries: readonly InstancedBufferGeometry[];
  readonly until: number;
}

/** Metres from the camera at which each level gives way to the next. */
const REACH = { high: [70, 420, Infinity], low: [28, 190, Infinity] } as const;

export class Trackers {
  readonly group = new Group();
  readonly tilt = uniform(0);
  private readonly positions: Float32Array;
  private readonly levels: readonly Level[];
  private readonly materials: Material[] = [];
  private readonly frustum = new Frustum();
  private readonly matrix = new Matrix4();
  private readonly sphere = new Sphere(new Vector3(), 38);
  readonly count: number;

  constructor(layout: FieldLayout, relief: Relief, parts: TrackerLevels, sky: SkyLight, size: { readonly axisHeight: number; readonly moduleWidth: number; readonly moduleLength: number }, quality: keyof typeof REACH) {
    const rows: number[] = [];
    for (const b of layout.pvBlocks) {
      for (let c = 0; c < b.columns; c++) {
        const north = b.rect[1] + c * (b.trackerLengthM + b.columnGapM);
        for (let r = 0; r < b.rows; r++) {
          const east = b.rect[0] + b.trackerWidthM / 2 + r * b.rowPitchM;
          const [x, z] = toScene(east, north + b.trackerLengthM / 2);
          const south = relief(x, z - b.trackerLengthM / 2);
          const end = relief(x, z + b.trackerLengthM / 2);
          rows.push(x, (south + end) / 2 + size.axisHeight, z, (end - south) / b.trackerLengthM);
        }
      }
    }
    this.positions = new Float32Array(rows);
    this.count = rows.length / 4;
    this.levels = parts.map((level, i) => {
      const attribute = new InstancedBufferAttribute(new Float32Array(rows.length), 4);
      attribute.setUsage(DynamicDrawUsage);
      const geometries = level.map((part) => {
        const geometry = new InstancedBufferGeometry();
        geometry.index = part.geometry.index;
        for (const [name, a] of Object.entries(part.geometry.attributes)) geometry.setAttribute(name, a as BufferAttribute);
        geometry.instanceCount = 0;
        const mesh = new Mesh(geometry, this.material(part, attribute, sky, size, i));
        mesh.frustumCulled = false;
        mesh.castShadow = i === 0;
        mesh.receiveShadow = i === 0 && part.material !== "glass";
        this.group.add(mesh);
        return geometry;
      });
      return { attribute, geometries, until: REACH[quality][i as 0 | 1 | 2] };
    });
  }

  /** Sorts the trackers into levels and drops those out of the picture. */
  update(camera: Camera): void {
    this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.matrix, camera.coordinateSystem);
    const counts = this.levels.map(() => 0);
    const { x: cx, y: cy, z: cz } = camera.position;
    for (let i = 0; i < this.count; i++) {
      const o = i * 4;
      const x = this.positions[o] ?? 0;
      const y = this.positions[o + 1] ?? 0;
      const z = this.positions[o + 2] ?? 0;
      this.sphere.center.set(x, y, z);
      // Distance to the axis, not to the centre: a tracker is 73 m long.
      const dz = Math.max(0, Math.abs(z - cz) - 36);
      const d = Math.hypot(x - cx, y - cy, dz);
      const k = this.levels.findIndex((l) => d < l.until);
      if (k !== 0 && !this.frustum.intersectsSphere(this.sphere)) continue;
      const level = this.levels[k];
      const n = counts[k];
      if (!level || n === undefined) continue;
      level.attribute.array.set(this.positions.subarray(o, o + 4), n * 4);
      counts[k] = n + 1;
    }
    this.levels.forEach((level, k) => {
      const n = counts[k] ?? 0;
      level.attribute.needsUpdate = true;
      for (const g of level.geometries) g.instanceCount = n;
      this.group.children.forEach((child) => {
        if (child instanceof Mesh && level.geometries.includes(child.geometry as InstancedBufferGeometry)) child.visible = n > 0;
      });
    });
  }

  dispose(): void {
    for (const m of this.materials) m.dispose();
    for (const l of this.levels) for (const g of l.geometries) g.dispose();
  }

  private material(part: TrackerPart, attribute: InstancedBufferAttribute, sky: SkyLight, size: { readonly moduleWidth: number; readonly moduleLength: number }, level: number): Material {
    const m = new MeshStandardNodeMaterial();
    this.materials.push(m);
    const at = instancedBufferAttribute(attribute);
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
      this.glass(m, local, varying(seed), worldNormal, sky, size, level);
    } else {
      const tone = { frame: GLASS.frame, steel: [0.4, 0.41, 0.42], dark: [0.05, 0.052, 0.056], back: GLASS.back }[part.material];
      m.colorNode = vector(vec3(...tone));
      m.metalness = part.material === "back" || part.material === "dark" ? 0 : 0.65;
      m.roughness = part.material === "dark" ? 0.6 : 0.42;
    }
    return m;
  }

  private glass(m: MeshStandardNodeMaterial, local: N, seed: N, worldNormal: N, sky: SkyLight, size: { readonly moduleWidth: number; readonly moduleLength: number }, level: number): void {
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
    const moduleIndex = floor(along.div(moduleWidth));
    const h1 = hash(moduleIndex.add(seed.mul(911)));
    const h2 = hash(moduleIndex.mul(1.7).add(seed.mul(377)).add(5));
    const seam = line(along, moduleWidth, 0.05);
    const edge = smoothstep(moduleLength / 2 - 0.04, moduleLength / 2 - 0.028, abs(local.x));
    const frame = max(seam, edge);
    const cells = max(line(along, moduleWidth / 6, 0.004), line(across, moduleLength / 24, 0.004));
    const middle = line(across.add(moduleLength / 2), moduleLength, 0.022);
    const busbar = line(along, moduleWidth / 6 / 10, 0.0011).mul(0.35);
    const front = frontFacing.select(1, 0).toFloat();
    const face = Fn(() => {
      const cell = vec3(...GLASS.cell).mul(h1.mul(0.5).add(0.75));
      const cellFace = mix(mix(cell, vec3(...GLASS.gap), max(cells, middle)), vec3(0.2, 0.2, 0.21), busbar);
      const speck = texture(sky.noise, positionWorld.xz.mul(0.09)).b;
      const dusty = mix(cellFace, vec3(...GLASS.dust), float(GLASS.dustCover).mul(speck.mul(1.2).add(0.4)).mul(sky.dust));
      const top = mix(dusty, vec3(...GLASS.frame), frame.mul(0.85));
      const back = mix(vec3(...GLASS.back).mul(mix(float(0.55), float(1), cells)), vec3(...GLASS.frame), frame);
      return mix(back, top, front);
    })();
    m.colorNode = vector(face);
    m.metalness = 0;
    m.roughnessNode = scalar(mix(float(0.55), mix(float(0.17), float(0.45), frame), front));
    m.envMapIntensity = 0.6;
    const mirror = Fn(() => {
      const view = normalize(positionWorld.sub(cameraPosition)).toVar();
      const spread = smoothstep(500, 60, positionWorld.distance(cameraPosition)).mul(level === 2 ? 0 : 1);
      const tilt = vec3(h1.sub(0.5), 0, h2.sub(0.5)).mul(2 * GLASS.moduleTilt).mul(spread);
      const n = normalize(worldNormal.add(tilt)).toVar();
      const facing = max(view.dot(n).negate(), 0.001).toVar();
      const fresnel = float(GLASS.f0).add(float(1 - GLASS.f0).mul(facing.oneMinus().pow(5)));
      const mirrored = view.reflect(n).toVar();
      const lifted = normalize(vec3(mirrored.x, max(abs(mirrored.y), 0.012), mirrored.z));
      return sky.reflected(lifted).mul(min(fresnel, 0.92)).mul(frame.mul(0.6).oneMinus()).mul(front);
    })();
    m.emissiveNode = vector(mirror);
  }
}
