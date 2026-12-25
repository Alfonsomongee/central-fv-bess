/** Reads the equipment models: geometry by level of detail and material, and where their lamps are. */
import { BufferAttribute, BufferGeometry, Matrix4, Mesh, Vector3, type Material, type Object3D } from "three/webgpu";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { ASSET_WAIT_MS, fetchArrayBuffer } from "../../data/http";
import type { LampPlace } from "./lamps";

export interface ModelPart {
  readonly geometry: BufferGeometry;
  /** Name of its material in the model. */
  readonly material: string;
  readonly tinted: boolean;
}
export interface Model {
  /** From the finest to the coarsest; at least one. */
  readonly levels: readonly (readonly ModelPart[])[];
  readonly lamps: readonly LampPlace[];
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/** Quantised attributes with a scale in their node become plain metres, ready to be instanced. */
function flatten(source: BufferGeometry, matrix: Matrix4): BufferGeometry {
  const out = new BufferGeometry();
  out.setIndex(source.getIndex());
  for (const [name, attribute] of Object.entries(source.attributes)) {
    const size = attribute.itemSize;
    const values = new Float32Array(attribute.count * size);
    for (let i = 0; i < attribute.count; i++) for (let k = 0; k < size; k++) values[i * size + k] = attribute.getComponent(i, k);
    out.setAttribute(name, new BufferAttribute(values, size));
  }
  out.applyMatrix4(matrix);
  return out;
}

export function readModel(root: Object3D): Model {
  root.updateMatrixWorld(true);
  const levels: ModelPart[][] = [];
  const lamps: LampPlace[] = [];
  const at = new Vector3();
  root.traverse((o) => {
    if (o.name.startsWith("lamp.") || /^lamp\d/.test(o.name)) {
      at.setFromMatrixPosition(o.matrixWorld);
      lamps.push([at.x, at.y, at.z]);
      return;
    }
    if (!(o instanceof Mesh)) return;
    let level = 0;
    // The name of the level is on the mesh or on any node above it.
    for (let p: Object3D | null = o; p; p = p.parent) {
      const match = /^LOD(\d)/.exec(p.name);
      if (match) {
        level = Number(match[1]);
        break;
      }
    }
    const geometry = o.geometry as BufferGeometry;
    (levels[level] ??= []).push({ geometry: flatten(geometry, o.matrixWorld), material: (o.material as Material).name, tinted: geometry.hasAttribute("color") });
  });
  const filled = levels.filter((l) => l.length > 0);
  if (filled.length === 0) throw new Error("The model has no geometry");
  return { levels: filled, lamps };
}

export async function loadModel(url: string): Promise<Model> {
  return readModel((await loader.parseAsync(await fetchArrayBuffer(url, { timeoutMs: ASSET_WAIT_MS }), "")).scene);
}
