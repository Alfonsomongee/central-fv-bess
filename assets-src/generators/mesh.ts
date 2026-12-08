/** Minimal glTF building blocks: axis-aligned boxes merged per material (ADR 0003, layer 1). */
import { Document, type Material } from "@gltf-transform/core";

export type Vec3 = readonly [number, number, number];

/** sRGB hex → linear RGBA, as glTF baseColorFactor expects. */
export function linearColor(hex: string): [number, number, number, number] {
  const ch = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return [ch(1), ch(3), ch(5), 1];
}

/** Accumulates boxes that share one material into a single primitive. */
export class BoxBatch {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly indices: number[] = [];

  /** Adds the box spanning `min`..`max` (metres; right-handed +X west, +Y up, +Z north). */
  add(min: Vec3, max: Vec3): this {
    const [x0, y0, z0] = min;
    const [x1, y1, z1] = max;
    const faces: { n: Vec3; v: Vec3[] }[] = [
      { n: [1, 0, 0], v: [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]] },
      { n: [-1, 0, 0], v: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]] },
      { n: [0, 1, 0], v: [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]] },
      { n: [0, -1, 0], v: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]] },
      { n: [0, 0, 1], v: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]] },
      { n: [0, 0, -1], v: [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]] },
    ];
    for (const face of faces) {
      const base = this.positions.length / 3;
      for (const v of face.v) {
        this.positions.push(...v);
        this.normals.push(...face.n);
      }
      this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    return this;
  }

  /** Writes the batch as one primitive of `mesh` in `doc`. */
  toPrimitive(doc: Document, material: Material) {
    const buffer = doc.getRoot().listBuffers()[0] ?? doc.createBuffer();
    const position = doc
      .createAccessor()
      .setType("VEC3")
      .setArray(new Float32Array(this.positions))
      .setBuffer(buffer);
    const normal = doc
      .createAccessor()
      .setType("VEC3")
      .setArray(new Float32Array(this.normals))
      .setBuffer(buffer);
    const index = doc
      .createAccessor()
      .setType("SCALAR")
      .setArray(new Uint32Array(this.indices))
      .setBuffer(buffer);
    return doc
      .createPrimitive()
      .setAttribute("POSITION", position)
      .setAttribute("NORMAL", normal)
      .setIndices(index)
      .setMaterial(material);
  }
}

/** A document with one scene, one node and one mesh named `name`, plus provenance extras. */
export function assetDocument(name: string, registryHash: string) {
  const doc = new Document();
  doc.createBuffer();
  doc.getRoot().getAsset().generator = "central-fv-bess assets-src (ADR 0003)";
  doc.getRoot().setExtras({ asset: name, registry_hash: registryHash });
  const mesh = doc.createMesh(name);
  doc.createScene(name).addChild(doc.createNode(name).setMesh(mesh));
  return { doc, mesh };
}

export function material(doc: Document, name: string, hex: string, metallic: number, roughness: number) {
  return doc
    .createMaterial(name)
    .setBaseColorFactor(linearColor(hex))
    .setMetallicFactor(metallic)
    .setRoughnessFactor(roughness);
}
