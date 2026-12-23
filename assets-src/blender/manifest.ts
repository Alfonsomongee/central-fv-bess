/** Manifest of the Blender pieces, and a GLB reader that needs neither Blender nor a decoder. */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

export const HERE = new URL("./", import.meta.url);
export const MANIFEST = new URL("manifest.json", HERE);

export interface GlbFacts {
  readonly bytes: number;
  /** Triangles of LOD0, LOD1 and LOD2. */
  readonly triangles: readonly number[];
  /** Bounds of LOD0 in metres. */
  readonly min: readonly number[];
  readonly max: readonly number[];
  readonly materials: readonly string[];
  /** Empty nodes for the night lighting: `lamp.<n>` and `pilot.<n>`, in metres. */
  readonly markers: Readonly<Record<string, readonly number[]>>;
}

export interface PieceRecord extends GlbFacts {
  readonly sha256: string;
  readonly script_sha256: string;
  readonly shared_sha256: Readonly<Record<string, string>>;
  readonly dimensions_sha256: string;
}

export interface Manifest {
  readonly blender: string;
  readonly pieces: Readonly<Record<string, PieceRecord>>;
}

export const sha256 = (data: string | Uint8Array): string => createHash("sha256").update(data).digest("hex");

/** Hash of a text file that does not depend on the line endings of the checkout. */
export async function sha256Text(url: URL): Promise<string> {
  return sha256((await readFile(url, "utf8")).replaceAll("\r\n", "\n"));
}

interface Gltf {
  nodes: { name?: string; mesh?: number; translation?: number[]; scale?: number[]; rotation?: number[] }[];
  meshes: { primitives: { attributes: Record<string, number>; indices: number; material: number }[] }[];
  accessors: { count: number; min?: number[]; max?: number[] }[];
  materials: { name: string }[];
}

export function readGltfJson(glb: Uint8Array): Gltf {
  const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error("not a GLB");
  return JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + view.getUint32(12, true)))) as Gltf;
}

/** What the header of a GLB says: the bounds and counts of its accessors, without decoding. */
export function inspectGlb(glb: Uint8Array): GlbFacts {
  const g = readGltfJson(glb);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const triangles = [0, 1, 2].map((lod) => {
    const node = g.nodes.find((n) => n.name === `LOD${String(lod)}`);
    const mesh = node?.mesh === undefined ? undefined : g.meshes[node.mesh];
    if (!node || !mesh) throw new Error(`node LOD${String(lod)} is missing`);
    if (node.translation || node.scale || node.rotation) throw new Error(`LOD${String(lod)} must have no transform`);
    let total = 0;
    for (const prim of mesh.primitives) {
      total += (g.accessors[prim.indices]?.count ?? 0) / 3;
      const pos = g.accessors[prim.attributes["POSITION"] ?? -1];
      if (lod !== 0 || !pos?.min || !pos.max) continue;
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k] ?? 0, pos.min[k] ?? 0);
        max[k] = Math.max(max[k] ?? 0, pos.max[k] ?? 0);
      }
    }
    return total;
  });
  const markers: Record<string, readonly number[]> = {};
  for (const n of g.nodes) {
    if (n.name && /^(lamp|pilot)\.\d+$/.test(n.name)) markers[n.name] = n.translation ?? [0, 0, 0];
  }
  return { bytes: glb.byteLength, triangles, min, max, materials: g.materials.map((m) => m.name), markers };
}
