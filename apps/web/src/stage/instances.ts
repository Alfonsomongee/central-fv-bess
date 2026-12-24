/**
 * Many copies of one thing, each at the level of detail that its distance asks for. The place of a copy is
 * one vec4: its position and one free number (the slope of a tracker).
 */
import { DynamicDrawUsage, Frustum, Group, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, Sphere, Vector3, type BufferGeometry, type Camera, type Material } from "three/webgpu";

export interface InstancePart {
  readonly geometry: BufferGeometry;
  readonly material: Material;
  readonly castShadow?: boolean;
  readonly receiveShadow?: boolean;
}
export interface InstanceLevel {
  readonly parts: readonly InstancePart[];
  /** Metres from the camera at which the next level takes over. */
  readonly until: number;
}

interface Level {
  readonly attribute: InstancedBufferAttribute;
  readonly meshes: readonly Mesh<InstancedBufferGeometry>[];
  readonly until: number;
}

/** Name of the attribute with the place of each copy. */
export const PLACE = "place";

const matrix = new Matrix4();
const frustum = new Frustum();

export function viewFrustum(camera: Camera): Frustum {
  matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  return frustum.setFromProjectionMatrix(matrix, camera.coordinateSystem);
}

export class Instances {
  readonly group = new Group();
  readonly count: number;
  private readonly places: Float32Array;
  private readonly levels: readonly Level[];
  private readonly halfLengthZ: number;
  private readonly sphere: Sphere;
  private readonly hidden = new Set<number>();
  /** Share of the distances at which one level gives way to the next; the last one ends at its own share. */
  detail = 1;
  reach = 1;

  constructor(places: Float32Array, levels: readonly InstanceLevel[], reach: { readonly radius: number; readonly halfLengthZ?: number }) {
    this.places = places;
    this.count = places.length / 4;
    this.halfLengthZ = reach.halfLengthZ ?? 0;
    this.sphere = new Sphere(new Vector3(), reach.radius);
    this.levels = levels.map(({ parts, until }) => {
      const attribute = new InstancedBufferAttribute(new Float32Array(places.length), 4);
      attribute.setUsage(DynamicDrawUsage);
      const meshes = parts.map((part) => {
        const geometry = new InstancedBufferGeometry();
        geometry.index = part.geometry.index;
        for (const [name, a] of Object.entries(part.geometry.attributes)) geometry.setAttribute(name, a);
        geometry.setAttribute(PLACE, attribute);
        geometry.instanceCount = 0;
        const mesh = new Mesh(geometry, part.material);
        mesh.frustumCulled = false;
        mesh.castShadow = part.castShadow ?? false;
        mesh.receiveShadow = part.receiveShadow ?? false;
        this.group.add(mesh);
        return mesh;
      });
      return { attribute, meshes, until };
    });
  }

  /** Takes one copy out of the picture, for a model that replaces it. */
  hide(index: number | null): void {
    this.hidden.clear();
    if (index !== null) this.hidden.add(index);
  }

  /** Sorts the copies into levels and drops those out of view. */
  update(camera: Camera, view: Frustum): void {
    const counts = this.levels.map(() => 0);
    const last = this.levels.length - 1;
    const { x: cx, y: cy, z: cz } = camera.position;
    for (let i = 0; i < this.count; i++) {
      if (this.hidden.has(i)) continue;
      const o = i * 4;
      const x = this.places[o] ?? 0;
      const y = this.places[o + 1] ?? 0;
      const z = this.places[o + 2] ?? 0;
      const d = Math.hypot(x - cx, y - cy, Math.max(0, Math.abs(z - cz) - this.halfLengthZ));
      const k = this.levels.findIndex((l, i) => d < l.until * (i === last ? this.reach : this.detail));
      this.sphere.center.set(x, y, z);
      // The nearest ones stay even out of view: their shadows can enter it.
      if (d > 60 && !view.intersectsSphere(this.sphere)) continue;
      const level = this.levels[k];
      const n = counts[k];
      if (!level || n === undefined) continue;
      level.attribute.array.set(this.places.subarray(o, o + 4), n * 4);
      counts[k] = n + 1;
    }
    this.levels.forEach((level, k) => {
      const n = counts[k] ?? 0;
      if (n > 0) {
        level.attribute.clearUpdateRanges();
        level.attribute.addUpdateRange(0, n * 4);
        level.attribute.needsUpdate = true;
      }
      for (const mesh of level.meshes) {
        mesh.geometry.instanceCount = n;
        mesh.visible = n > 0;
      }
    });
  }

  /** Shows every level for the time that its shaders take to compile. */
  expose(): void {
    for (const level of this.levels) {
      for (const mesh of level.meshes) {
        mesh.visible = true;
        mesh.geometry.instanceCount = 1;
      }
    }
  }

  dispose(): void {
    for (const level of this.levels) for (const mesh of level.meshes) mesh.geometry.dispose();
  }
}

const at = new Vector3();
const ball = new Sphere();

/** Copies of one geometry whose places are written anew each frame, up to a fixed number. */
export class InstancePool {
  readonly mesh: Mesh<InstancedBufferGeometry>;
  private readonly attribute: InstancedBufferAttribute;
  private readonly max: number;
  private count = 0;

  constructor(source: BufferGeometry, material: Material, max: number) {
    this.max = max;
    this.attribute = new InstancedBufferAttribute(new Float32Array(max * 4), 4);
    this.attribute.setUsage(DynamicDrawUsage);
    const geometry = new InstancedBufferGeometry();
    geometry.index = source.index;
    for (const [name, a] of Object.entries(source.attributes)) geometry.setAttribute(name, a);
    geometry.setAttribute(PLACE, this.attribute);
    geometry.instanceCount = 0;
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  static seen(view: Frustum, x: number, y: number, z: number, radius: number): boolean {
    ball.set(at.set(x, y, z), radius);
    return view.intersectsSphere(ball);
  }

  clear(): void {
    this.count = 0;
  }

  add(x: number, y: number, z: number, free: number): void {
    if (this.count >= this.max) return;
    const { array } = this.attribute;
    const o = this.count * 4;
    array[o] = x;
    array[o + 1] = y;
    array[o + 2] = z;
    array[o + 3] = free;
    this.count++;
  }

  /** Shows itself for the time that its shaders take to compile. */
  expose(): void {
    this.mesh.visible = true;
    this.mesh.geometry.instanceCount = 1;
  }

  commit(): void {
    this.mesh.visible = this.count > 0;
    this.mesh.geometry.instanceCount = this.count;
    if (this.count === 0) return;
    this.attribute.clearUpdateRanges();
    this.attribute.addUpdateRange(0, this.count * 4);
    this.attribute.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
  }
}
