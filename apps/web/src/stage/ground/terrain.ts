/**
 * Real relief around the fictional site: two height grids derived from the MDT25 of the CNIG
 * (public/place/terrain.json has source, licence and changes). The centre is levelled on purpose: the
 * plant stands on no real parcel.
 */
interface GridSpec {
  readonly size: number;
  readonly half_extent_m: number;
  readonly spacing_m: number;
  readonly scale_m: number;
  readonly offset_m: number;
  readonly byte_offset: number;
}
export interface TerrainSpec {
  readonly file: string;
  readonly grids: readonly GridSpec[];
}
interface Grid {
  readonly spec: GridSpec;
  readonly height: Float32Array;
}

/** Undoes the row and column differences of `scripts/place/build_terrain.py`. */
export function decodeGrid(bytes: Uint8Array, spec: GridSpec): Float32Array {
  const { size, byte_offset: start } = spec;
  const n = size * size;
  const q = new Uint16Array(n);
  const height = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const z = (bytes[start + i] ?? 0) | ((bytes[start + n + i] ?? 0) << 8);
    const residual = (z >>> 1) ^ -(z & 1);
    const c = i % size;
    const west = c > 0 ? (q[i - 1] ?? 0) : 0;
    const south = i >= size ? (q[i - size] ?? 0) : 0;
    const corner = c > 0 && i >= size ? (q[i - size - 1] ?? 0) : 0;
    q[i] = residual + west + south - corner;
    height[i] = (q[i] ?? 0) * spec.scale_m + spec.offset_m;
  }
  return height;
}

export class Terrain {
  /** From the finest grid to the coarsest. */
  private readonly grids: readonly Grid[];

  constructor(spec: TerrainSpec, bytes: Uint8Array) {
    this.grids = spec.grids.map((g) => ({ spec: g, height: decodeGrid(bytes, g) })).sort((a, b) => a.spec.half_extent_m - b.spec.half_extent_m);
  }

  /** Height in metres over the plane of the plant, `x` to the west and `z` to the north. */
  at(x: number, z: number): number {
    const reach = Math.max(Math.abs(x), Math.abs(z));
    let value = 0;
    let left = 1;
    for (const [i, g] of this.grids.entries()) {
      const last = i === this.grids.length - 1;
      const edge = g.spec.half_extent_m;
      if (reach >= edge && !last) continue;
      const weight = last ? left : left * Math.min(1, (edge - reach) / (edge * 0.12));
      value += weight * bilinear(g, x, z);
      left -= weight;
      if (left <= 0) break;
    }
    return value;
  }
}

function bilinear({ spec, height }: Grid, x: number, z: number): number {
  const clamp = (v: number) => Math.min(spec.size - 1.001, Math.max(0, v));
  const c = clamp((-x + spec.half_extent_m) / spec.spacing_m);
  const r = clamp((z + spec.half_extent_m) / spec.spacing_m);
  const c0 = Math.floor(c);
  const r0 = Math.floor(r);
  const at = (rr: number, cc: number) => height[rr * spec.size + cc] ?? 0;
  const south = at(r0, c0) + (at(r0, c0 + 1) - at(r0, c0)) * (c - c0);
  const north = at(r0 + 1, c0) + (at(r0 + 1, c0 + 1) - at(r0 + 1, c0)) * (c - c0);
  return south + (north - south) * (r - r0);
}

async function gunzip(data: ArrayBuffer): Promise<Uint8Array> {
  const head = new Uint8Array(data, 0, 2);
  // Some servers undo the compression on their own.
  if (head[0] !== 0x1f || head[1] !== 0x8b) return new Uint8Array(data);
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function loadTerrain(base: string): Promise<Terrain> {
  const spec = (await (await fetch(`${base}terrain.json`)).json()) as TerrainSpec;
  const response = await fetch(`${base}${spec.file}`);
  if (!response.ok) throw new Error(`terrain: ${String(response.status)}`);
  return new Terrain(spec, await gunzip(await response.arrayBuffer()));
}
