/**
 * The stars of the place at the instant of the scene: a reduced open catalogue (public/place/stars.json)
 * turned by latitude and sidereal time. Brightness follows the magnitude, colour the B-V index.
 */
import { AdditiveBlending, InstancedBufferAttribute, InstancedBufferGeometry, Matrix3, Mesh, NodeMaterial, PlaneGeometry } from "three/webgpu";
import { Fn, cameraProjectionMatrix, cameraViewMatrix, exp, instancedBufferAttribute, max, normalize, positionGeometry, smoothstep, uniform, varying, vec2, vec3, vec4, vector, screenSize, type N } from "../tsl";
import type { Vec3 } from "./model";
import { starFieldToScene } from "./moon";

interface StarSpec {
  readonly file: string;
  readonly count: number;
  readonly record_bytes: number;
}

const RAD = Math.PI / 180;

/** Linear colour of a star by its B-V index, of unit luminance. */
function starColour(bv: number): Vec3 {
  const t = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
  const k = (t - 6500) / 6500;
  const c: Vec3 = [Math.max(0.5, 1 - 0.55 * k), 1, Math.max(0.35, 1 + 0.75 * k)];
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  // At night the eye hardly sees colour: half of it is left.
  return [(c[0] / l + 1) / 2, (c[1] / l + 1) / 2, (c[2] / l + 1) / 2];
}

/** What stands between the stars and the eye. */
interface Veil {
  clear: (dir: N) => N;
}

export class Stars {
  readonly mesh: Mesh;
  /** Brightness of a star of magnitude 0 on the scale of the picture. */
  readonly power = uniform(0);
  private readonly turn = uniform(new Matrix3());
  private readonly material: NodeMaterial;

  constructor(directions: Float32Array, colours: Float32Array, sky: Veil) {
    const quad = new PlaneGeometry(2, 2);
    const geometry = new InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute("position", quad.getAttribute("position"));
    geometry.instanceCount = directions.length / 3;
    const dir = instancedBufferAttribute(new InstancedBufferAttribute(directions, 3));
    const colour = varying(instancedBufferAttribute(new InstancedBufferAttribute(colours, 3)));
    const scene = varying((this.turn as unknown as N).mul(dir));
    const corner = varying(positionGeometry.xy);
    const material = new NodeMaterial();
    material.vertexNode = vector(
      Fn(() => {
        const view = cameraViewMatrix.mul(vec4(scene.mul(40000), 0));
        const clip = cameraProjectionMatrix.mul(vec4(view.xyz, 1)).toVar();
        // A small gaussian, wider for a brighter star, as the eye and any lens spread it.
        const size = vec2(colour.g.sqrt().mul(1.5).add(0.85).min(2.6)).div(screenSize).mul(2).mul(clip.w);
        return vec4(clip.xy.add(positionGeometry.xy.mul(size)), clip.w.mul(0.999999), clip.w);
      })(),
    );
    material.fragmentNode = vector(
      Fn(() => {
        const up = normalize(scene).y;
        const spot = exp(corner.dot(corner).mul(-4.2));
        // The air near the horizon dims and reddens them.
        const air = exp(vec3(0.12, 0.16, 0.2).negate().div(max(up, 0.03).add(0.02)).mul(0.92));
        return vec4(colour.mul(air).mul(spot).mul(this.power).mul(smoothstep(0, 0.03, up)).mul(sky.clear(normalize(scene))), 1);
      })(),
    );
    material.blending = AdditiveBlending;
    material.transparent = true;
    material.depthWrite = false;
    this.material = material;
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 11;
  }

  aim(date: Date, latitudeDeg: number, longitudeDeg: number): void {
    this.turn.value.set(...starFieldToScene(date, latitudeDeg, longitudeDeg).flat() as Parameters<Matrix3["set"]>);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

export function decodeStars(spec: StarSpec, data: ArrayBuffer): { readonly directions: Float32Array; readonly colours: Float32Array } {
  const view = new DataView(data);
  const directions = new Float32Array(spec.count * 3);
  const colours = new Float32Array(spec.count * 3);
  for (let i = 0; i < spec.count; i++) {
    const o = i * spec.record_bytes;
    const ra = view.getUint16(o, true) * 0.0054931640625 * RAD;
    const dec = view.getInt16(o + 2, true) * 0.0027466658528397473 * RAD;
    const magnitude = view.getUint8(o + 4) * 0.03 - 1.5;
    const index = view.getUint8(o + 5);
    directions.set([Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)], i * 3);
    // The eye sees the range of the sky compressed: 0.8 instead of the physical exponent of 1.
    const light = 10 ** (-0.4 * magnitude * 0.8);
    colours.set(starColour(index === 255 ? 0.6 : index * 0.012 - 0.4).map((c) => c * light), i * 3);
  }
  return { directions, colours };
}

export async function loadStars(base: string, sky: Veil): Promise<Stars> {
  const spec = (await (await fetch(`${base}stars.json`)).json()) as StarSpec;
  const response = await fetch(`${base}${spec.file}`);
  if (!response.ok) throw new Error(`stars: ${String(response.status)}`);
  const { directions, colours } = decodeStars(spec, await response.arrayBuffer());
  return new Stars(directions, colours, sky);
}
