/**
 * What makes the yards look built: kerbs, lighting poles, handholes, and the fence. None of it is equipment
 * that can be chosen, and all of it follows the layout.
 */
import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, Mesh, MeshStandardNodeMaterial } from "three/webgpu";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { FieldLayout, Point, Rect } from "../../data/layout";
import { toScene } from "../../scene/frame";
import { bessPadRect, handholePositions, HANDHOLE } from "../../scene/siteDetails";
import type { Relief } from "../ground/relief";
import { Instances, type InstanceLevel } from "../instances";
import { LAMP } from "../look";
import type { SkyLight } from "../sky/SkyLight";
import { abs, attribute, cameraPosition, float, fract, fwidth, max, mix, positionWorld, scalar, smoothstep, vec3, vector, type N } from "../tsl";
import type { LampPlace } from "./lamps";
import type { Paints } from "./materials";

const PAD_MARGIN_M = 4;

export function yards(layout: FieldLayout): Rect[] {
  const bess = bessPadRect(layout, PAD_MARGIN_M);
  return bess ? [layout.substation, bess] : [layout.substation];
}

interface Pole {
  readonly at: Point;
  /** Direction of the arm, into the yard. */
  readonly into: Point;
}

/** Lighting poles around each yard, evenly spaced, with the arm over the gravel. */
export function poles(layout: FieldLayout): Pole[] {
  const out: Pole[] = [];
  for (const [x0, z0, x1, z1] of yards(layout)) {
    const across = Math.max(1, Math.round((x1 - x0) / LAMP.everyM));
    for (let i = 0; i <= across; i++) {
      const x = x0 + 1.5 + ((x1 - x0 - 3) * i) / across;
      out.push({ at: [x, z0 + 1.2], into: [0, 1] }, { at: [x, z1 - 1.2], into: [0, -1] });
    }
  }
  // One more beside the transformer, in the middle of its yard and out of reach of those around it.
  const [x0, z0, x1, z1] = layout.substation;
  out.push({ at: [(x0 + x1) / 2 - LAMP.everyM / 2, (z0 + z1) / 2], into: [0, 1] });
  return out;
}

const ARM_M = 1.5;

export function lampPlaces(layout: FieldLayout, relief: Relief): LampPlace[] {
  return poles(layout).map(({ at, into }) => {
    const [x, z] = toScene(at[0] + into[0] * ARM_M, at[1] + into[1] * ARM_M);
    return [x, relief(x, z) + LAMP.heightM - 0.2, z];
  });
}

const places = (points: readonly (readonly [number, number, number])[], rank: (i: number) => number = () => 0) => new Float32Array(points.flatMap(([x, y, z], i) => [x, y, z, rank(i)]));

export class Dressing {
  readonly meshes: Mesh[] = [];
  readonly instances: Instances[] = [];
  private readonly mesh: MeshStandardNodeMaterial;

  constructor(layout: FieldLayout, relief: Relief, paints: Paints, sky: SkyLight, fence: { readonly heightM: number; readonly spacingM: number }) {
    const ground = ([e, n]: Point): [number, number, number] => {
      const [x, z] = toScene(e, n);
      return [x, relief(x, z), z];
    };
    const single = (geometry: BufferGeometry, material: string): InstanceLevel["parts"][number] => ({ geometry, material: paints.get(material, false), castShadow: true, receiveShadow: true });

    const shaft = new CylinderGeometry(0.055, 0.085, LAMP.heightM, 10).translate(0, LAMP.heightM / 2, 0);
    const base = new BoxGeometry(0.5, 0.24, 0.5).translate(0, 0.12, 0);
    for (const direction of [1, -1]) {
      const arm = new CylinderGeometry(0.035, 0.035, ARM_M, 8).rotateX(Math.PI / 2).translate(0, LAMP.heightM - 0.06, (direction * ARM_M) / 2);
      const head = new BoxGeometry(0.24, 0.07, 0.62).translate(0, LAMP.heightM - 0.08, direction * (ARM_M + 0.1));
      const glass = new BoxGeometry(0.19, 0.02, 0.5).translate(0, LAMP.heightM - 0.125, direction * (ARM_M + 0.1));
      const own = poles(layout).filter((p) => p.into[1] === direction);
      this.instances.push(
        new Instances(places(own.map((p) => ground(p.at))), [{ until: 1600, parts: [single(mergeGeometries([shaft, arm, head]), "galvanised-steel"), single(base, "concrete"), { ...single(glass, "lamp"), castShadow: false }] }], { radius: 9 }),
      );
    }

    const lid = new BoxGeometry(HANDHOLE.sideM, HANDHOLE.heightM, HANDHOLE.sideM).translate(0, HANDHOLE.heightM / 2, 0);
    this.instances.push(new Instances(places(handholePositions(layout).map(ground)), [{ until: 500, parts: [single(lid, "concrete")] }], { radius: 2 }));

    // Fence: posts near the camera and one ribbon of mesh all around, as transparent as its wire is thin.
    const f = layout.fence;
    const corners: readonly Point[] = [[f[0], f[1]], [f[2], f[1]], [f[2], f[3]], [f[0], f[3]], [f[0], f[1]]];
    const posts: [number, number, number][] = [];
    const position: number[] = [];
    const run: number[] = [];
    const index: number[] = [];
    let arc = 0;
    corners.slice(1).forEach((b, s) => {
      const a = corners[s] ?? b;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const count = Math.max(1, Math.round(length / fence.spacingM));
      for (let i = 0; i <= count; i++) {
        const u = i / count;
        const p = ground([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
        if (i < count) {
          posts.push(p);
          const v = position.length / 3;
          index.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
        }
        position.push(p[0], p[1], p[2], p[0], p[1] + fence.heightM, p[2]);
        run.push(arc + length * u, 0, arc + length * u, fence.heightM);
      }
      arc += length;
    });
    const post = new CylinderGeometry(0.028, 0.028, fence.heightM + 0.1, 7).translate(0, fence.heightM / 2, 0);
    this.instances.push(new Instances(places(posts), [{ until: 420, parts: [single(post, "galvanised-steel")] }], { radius: 2 }));
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
    g.setAttribute("run", new BufferAttribute(new Float32Array(run), 2));
    g.setIndex(index);
    g.computeVertexNormals();
    const at = attribute("run", "vec2");
    const wire = (x: N, period: number, w: number): N => {
      const u = x.div(period);
      const px = max(fwidth(u), 1e-4);
      const d = abs(fract(u).sub(0.5)).sub(0.5).negate();
      return mix(smoothstep(px.mul(0.7).add(w / period), px.mul(0.1), d), float((2.2 * w) / period), smoothstep(0.3, 0.8, px));
    };
    this.mesh = new MeshStandardNodeMaterial({ side: DoubleSide, transparent: true, depthWrite: false, metalness: 0.7, roughness: 0.5 });
    this.mesh.colorNode = vector(vec3(0.42, 0.435, 0.45));
    const diagonal = max(wire(at.x.add(at.y), 0.071, 0.0016), wire(at.x.sub(at.y), 0.071, 0.0016));
    const rail = max(smoothstep(fence.heightM - 0.05, fence.heightM - 0.03, at.y), wire(at.y, fence.heightM / 2, 0.004));
    this.mesh.opacityNode = scalar(max(diagonal, rail.mul(0.8)).mul(smoothstep(1500, 500, positionWorld.distance(cameraPosition))));
    this.mesh.receivedShadowNode = ((shadow: N) => shadow.mul(sky.shadow(positionWorld))) as never;
    const ribbon = new Mesh(g, this.mesh);
    ribbon.renderOrder = 4;
    this.meshes.push(ribbon);
  }

  dispose(): void {
    for (const i of this.instances) i.dispose();
    for (const m of this.meshes) m.geometry.dispose();
    this.mesh.dispose();
  }
}
