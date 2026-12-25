/** Plants and stones of the place, by level of detail. They arrive after the first picture. */
import { BufferAttribute, BufferGeometry, Mesh, type Material } from "three/webgpu";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { ASSET_WAIT_MS, fetchArrayBuffer } from "../../data/http";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export interface OakLevel {
  readonly bark: BufferGeometry;
  readonly leaves: BufferGeometry;
}
export interface Oak {
  readonly levels: readonly OakLevel[];
  /** Side of the square in which its flat pictures were taken. */
  readonly sideM: number;
}
export interface Flora {
  /** Fine and coarse blades of each tuft. */
  readonly dryGrass: readonly (readonly [BufferGeometry, BufferGeometry])[];
  readonly greenGrass: readonly (readonly [BufferGeometry, BufferGeometry])[];
  readonly stones: readonly (readonly [BufferGeometry, BufferGeometry])[];
  readonly oaks: readonly Oak[];
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

function flatten(mesh: Mesh): BufferGeometry {
  mesh.updateWorldMatrix(true, false);
  const source = mesh.geometry;
  const out = new BufferGeometry();
  out.setIndex(source.getIndex());
  for (const [name, a] of Object.entries(source.attributes)) {
    const values = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) values[i * a.itemSize + k] = a.getComponent(i, k);
    out.setAttribute(name, new BufferAttribute(values, a.itemSize));
  }
  return out.applyMatrix4(mesh.matrixWorld);
}

/** Geometry of every mesh by the name of its node and its material. */
async function read(url: string): Promise<Map<string, BufferGeometry>> {
  const { scene } = await loader.parseAsync(await fetchArrayBuffer(url, { timeoutMs: ASSET_WAIT_MS }), "");
  const out = new Map<string, BufferGeometry>();
  scene.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const named = /_LOD\d$/.test(o.name) ? o.name : (o.parent?.name ?? o.name);
    const mesh = o as Mesh;
    out.set(`${named}:${(mesh.material as Material).name}`, flatten(mesh));
  });
  return out;
}

/** The flat pictures of a tree were framed so that its widest turn fits, with this much air around it. */
function pictureSide(parts: readonly BufferGeometry[]): number {
  let radius = 0;
  let top = 0;
  for (const g of parts) {
    const p = g.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      radius = Math.max(radius, Math.hypot(p.getX(i), p.getZ(i)));
      top = Math.max(top, p.getY(i));
    }
  }
  return Math.max(2 * radius, top) * 1.03;
}

export async function loadFlora(base: string): Promise<Flora> {
  const [cover, trees] = await Promise.all([read(`${base}place/flora/ground_cover.glb`), read(`${base}place/flora/oaks.glb`)]);
  const get = (from: Map<string, BufferGeometry>, name: string): BufferGeometry => {
    const g = from.get(name);
    if (!g) throw new Error(`The flora lacks ${name}`);
    return g;
  };
  const two = (name: string, material: string) => [get(cover, `${name}_LOD0:${material}`), get(cover, `${name}_LOD1:${material}`)] as const;
  return {
    dryGrass: ["a", "b", "c"].map((k) => two(`grass_dry_${k}`, "grass")),
    greenGrass: ["a", "b"].map((k) => two(`grass_green_${k}`, "grass")),
    stones: ["a", "b", "c", "d"].map((k) => two(`stone_${k}`, "stone")),
    oaks: ["a", "b", "c", "d"].map((k) => {
      const levels = [0, 1, 2].map((l) => ({ bark: get(trees, `oak_${k}_LOD${String(l)}:oak_bark`), leaves: get(trees, `oak_${k}_LOD${String(l)}:oak_leaf`) }));
      const finest = levels[0];
      return { levels, sideM: finest ? pictureSide([finest.bark, finest.leaves]) : 1 };
    }),
  };
}
