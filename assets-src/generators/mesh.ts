/**
 * Parametric glTF geometry builders (ADR 0003 & ADR 0012): boxes, cylinders/frustums,
 * porcelain shed insulators and 3D lattice trusses merged per material with metric UVs.
 */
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

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function normalize(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]);
  return l > 1e-9 ? [v[0] / l, v[1] / l, v[2] / l] : [0, 1, 0];
}

/** Accumulates boxes, cylinders and struts that share one material into a single glTF primitive. */
export class MeshBatch {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly uvs: number[] = [];
  private readonly indices: number[] = [];

  /** Adds an axis-aligned box spanning `min`..`max` (metres; +X west, +Y up, +Z north) with metric UVs. */
  addBox(min: Vec3, max: Vec3): this {
    const [x0, y0, z0] = min;
    const [x1, y1, z1] = max;
    const sx = x1 - x0;
    const sy = y1 - y0;
    const sz = z1 - z0;
    if (sx <= 1e-6 || sy <= 1e-6 || sz <= 1e-6) return this;
    const faces: { n: Vec3; v: Vec3[]; uv: readonly [number, number][] }[] = [
      {
        n: [1, 0, 0],
        v: [
          [x1, y0, z1],
          [x1, y0, z0],
          [x1, y1, z0],
          [x1, y1, z1],
        ],
        uv: [
          [0, 0],
          [sz, 0],
          [sz, sy],
          [0, sy],
        ],
      },
      {
        n: [-1, 0, 0],
        v: [
          [x0, y0, z0],
          [x0, y0, z1],
          [x0, y1, z1],
          [x0, y1, z0],
        ],
        uv: [
          [0, 0],
          [sz, 0],
          [sz, sy],
          [0, sy],
        ],
      },
      {
        n: [0, 1, 0],
        v: [
          [x0, y1, z1],
          [x1, y1, z1],
          [x1, y1, z0],
          [x0, y1, z0],
        ],
        uv: [
          [0, 0],
          [sx, 0],
          [sx, sz],
          [0, sz],
        ],
      },
      {
        n: [0, -1, 0],
        v: [
          [x0, y0, z0],
          [x1, y0, z0],
          [x1, y0, z1],
          [x0, y0, z1],
        ],
        uv: [
          [0, 0],
          [sx, 0],
          [sx, sz],
          [0, sz],
        ],
      },
      {
        n: [0, 0, 1],
        v: [
          [x0, y0, z1],
          [x1, y0, z1],
          [x1, y1, z1],
          [x0, y1, z1],
        ],
        uv: [
          [0, 0],
          [sx, 0],
          [sx, sy],
          [0, sy],
        ],
      },
      {
        n: [0, 0, -1],
        v: [
          [x1, y0, z0],
          [x0, y0, z0],
          [x0, y1, z0],
          [x1, y1, z0],
        ],
        uv: [
          [0, 0],
          [sx, 0],
          [sx, sy],
          [0, sy],
        ],
      },
    ];
    for (const face of faces) {
      const base = this.positions.length / 3;
      for (let i = 0; i < 4; i++) {
        const v = face.v[i];
        const uv = face.uv[i];
        if (!v || !uv) continue;
        this.positions.push(v[0], v[1], v[2]);
        this.normals.push(face.n[0], face.n[1], face.n[2]);
        this.uvs.push(uv[0], uv[1]);
      }
      this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    return this;
  }

  /** Alias kept for ergonomics with existing box-centric definitions. */
  add(min: Vec3, max: Vec3): this {
    return this.addBox(min, max);
  }

  /**
   * Adds a capped cylinder or conical frustum between `p0` (radius `r0`) and `p1` (radius `r1`).
   * Used for transformer conservators, porcelain bushings, tubular busbars and lattice struts.
   */
  addCylinder(p0: Vec3, p1: Vec3, r0: number, r1 = r0, segments = 10, capped = true): this {
    const axis = sub(p1, p0);
    const len = Math.hypot(axis[0], axis[1], axis[2]);
    if (len < 1e-6 || (r0 < 1e-6 && r1 < 1e-6)) return this;
    const uAxis: Vec3 = [axis[0] / len, axis[1] / len, axis[2] / len];
    const ref: Vec3 = Math.abs(uAxis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const t1 = normalize(cross(ref, uAxis));
    const t2 = cross(uAxis, t1);
    const segs = Math.max(4, segments);

    const ring0: Vec3[] = [];
    const ring1: Vec3[] = [];
    const sideNormals: Vec3[] = [];
    for (let k = 0; k <= segs; k++) {
      const theta = (2 * Math.PI * (k % segs)) / segs;
      const c = Math.cos(theta);
      const s = Math.sin(theta);
      const rx = c * t1[0] + s * t2[0];
      const ry = c * t1[1] + s * t2[1];
      const rz = c * t1[2] + s * t2[2];
      ring0.push([p0[0] + r0 * rx, p0[1] + r0 * ry, p0[2] + r0 * rz]);
      ring1.push([p1[0] + r1 * rx, p1[1] + r1 * ry, p1[2] + r1 * rz]);
      const slope = r0 - r1;
      sideNormals.push(normalize([rx * len + uAxis[0] * slope, ry * len + uAxis[1] * slope, rz * len + uAxis[2] * slope]));
    }

    // Side quads
    const sideBase = this.positions.length / 3;
    for (let k = 0; k <= segs; k++) {
      const v0 = ring0[k];
      const v1 = ring1[k];
      const n = sideNormals[k];
      if (!v0 || !v1 || !n) continue;
      const u = k / segs;
      this.positions.push(v0[0], v0[1], v0[2], v1[0], v1[1], v1[2]);
      this.normals.push(n[0], n[1], n[2], n[0], n[1], n[2]);
      this.uvs.push(u, 0, u, len);
    }
    for (let k = 0; k < segs; k++) {
      const i0 = sideBase + k * 2;
      this.indices.push(i0, i0 + 2, i0 + 3, i0, i0 + 3, i0 + 1);
    }

    // Top cap (+uAxis)
    if (capped && r1 > 1e-5) {
      const cIdx = this.positions.length / 3;
      this.positions.push(p1[0], p1[1], p1[2]);
      this.normals.push(uAxis[0], uAxis[1], uAxis[2]);
      this.uvs.push(0.5, 0.5);
      for (let k = 0; k < segs; k++) {
        const v = ring1[k];
        if (!v) continue;
        this.positions.push(v[0], v[1], v[2]);
        this.normals.push(uAxis[0], uAxis[1], uAxis[2]);
        this.uvs.push(0.5, 0.5);
      }
      for (let k = 0; k < segs; k++) {
        this.indices.push(cIdx, cIdx + 1 + k, cIdx + 1 + ((k + 1) % segs));
      }
    }

    // Bottom cap (-uAxis)
    if (capped && r0 > 1e-5) {
      const cIdx = this.positions.length / 3;
      this.positions.push(p0[0], p0[1], p0[2]);
      this.normals.push(-uAxis[0], -uAxis[1], -uAxis[2]);
      this.uvs.push(0.5, 0.5);
      for (let k = 0; k < segs; k++) {
        const v = ring0[k];
        if (!v) continue;
        this.positions.push(v[0], v[1], v[2]);
        this.normals.push(-uAxis[0], -uAxis[1], -uAxis[2]);
        this.uvs.push(0.5, 0.5);
      }
      for (let k = 0; k < segs; k++) {
        this.indices.push(cIdx, cIdx + 1 + ((k + 1) % segs), cIdx + 1 + k);
      }
    }
    return this;
  }

  /** Adds a porcelain shed insulator or bushing column with alternating discs along `p0 -> p1`. */
  addInsulator(p0: Vec3, p1: Vec3, coreRadius: number, shedRadius: number, sheds: number): this {
    this.addCylinder(p0, p1, coreRadius, coreRadius * 0.85, 6);
    const axis = sub(p1, p0);
    const clampedSheds = Math.min(sheds, 6);
    for (let k = 1; k <= clampedSheds; k++) {
      const t0 = (k - 0.18) / (clampedSheds + 1);
      const t1 = (k + 0.18) / (clampedSheds + 1);
      const taper = 1 - 0.15 * t0;
      const a: Vec3 = [p0[0] + axis[0] * t0, p0[1] + axis[1] * t0, p0[2] + axis[2] * t0];
      const b: Vec3 = [p0[0] + axis[0] * t1, p0[1] + axis[1] * t1, p0[2] + axis[2] * t1];
      this.addCylinder(a, b, shedRadius * taper, shedRadius * taper * 0.85, 6);
    }
    return this;
  }

  /** Adds a 4-legged tapered lattice truss column between bottom rectangle and top rectangle. */
  addLatticeSection(
    y0: number,
    y1: number,
    hw0: number,
    hd0: number,
    hw1: number,
    hd1: number,
    cx: number,
    cz: number,
    legR: number,
    braceR: number,
  ): this {
    const b: [Vec3, Vec3, Vec3, Vec3] = [
      [cx - hw0, y0, cz - hd0],
      [cx + hw0, y0, cz - hd0],
      [cx + hw0, y0, cz + hd0],
      [cx - hw0, y0, cz + hd0],
    ];
    const t: [Vec3, Vec3, Vec3, Vec3] = [
      [cx - hw1, y1, cz - hd1],
      [cx + hw1, y1, cz - hd1],
      [cx + hw1, y1, cz + hd1],
      [cx - hw1, y1, cz + hd1],
    ];
    for (let i = 0; i < 4; i++) {
      const bi = b[i];
      const ti = t[i];
      const bj = b[(i + 1) % 4];
      const tj = t[(i + 1) % 4];
      if (!bi || !ti || !bj || !tj) continue;
      this.addCylinder(bi, ti, legR, legR, 6, false);
      this.addCylinder(ti, tj, braceR, braceR, 4, false);
      this.addCylinder(bi, tj, braceR, braceR, 4, false);
      this.addCylinder(bj, ti, braceR, braceR, 4, false);
    }
    return this;
  }

  get isEmpty(): boolean {
    return this.indices.length === 0;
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
    const uv = doc
      .createAccessor()
      .setType("VEC2")
      .setArray(new Float32Array(this.uvs))
      .setBuffer(buffer);
    const indexArray =
      this.positions.length / 3 < 65535 ? new Uint16Array(this.indices) : new Uint32Array(this.indices);
    const index = doc
      .createAccessor()
      .setType("SCALAR")
      .setArray(indexArray)
      .setBuffer(buffer);
    return doc
      .createPrimitive()
      .setAttribute("POSITION", position)
      .setAttribute("NORMAL", normal)
      .setAttribute("TEXCOORD_0", uv)
      .setIndices(index)
      .setMaterial(material);
  }
}

export { MeshBatch as BoxBatch };

/** A document with one scene, one node and one mesh named `name`, plus provenance extras. */
export function assetDocument(name: string, registryHash: string) {
  const doc = new Document();
  doc.createBuffer();
  doc.getRoot().getAsset().generator = "central-fv-bess assets-src (ADR 0003 & ADR 0012)";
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
