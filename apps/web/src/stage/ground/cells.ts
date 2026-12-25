/**
 * What grows in each cell of the plain. A cell always holds the same, so it is worked out when it comes near
 * and kept while it stays: following the camera costs only the cells that enter.
 */

/** A number between 0 and 1 that depends only on a cell. */
export function cellHash(i: number, j: number, salt: number): number {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(salt, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Position of the tuft, its size, which one it is and its lot for the season. */
export const CELL = { x: 0, y: 1, z: 2, size: 3, which: 4, green: 5 } as const;
const FIELDS = 6;

export class Cells {
  /** The numbers of every cell kept; `at` says where those of one begin. */
  readonly values: Float32Array;
  private readonly side: number;
  private readonly owner: Int32Array;
  private readonly cellM: number;
  private readonly salt: number;
  private readonly height: (x: number, z: number) => number;
  private readonly blocked: (x: number, z: number) => boolean;

  /** `reach`: cells that are asked for at each side of the camera. */
  constructor(o: { readonly cellM: number; readonly salt: number; readonly reach: number; readonly height: (x: number, z: number) => number; readonly blocked: (x: number, z: number) => boolean }) {
    this.cellM = o.cellM;
    this.salt = o.salt;
    this.height = o.height;
    this.blocked = o.blocked;
    this.side = 2 ** Math.ceil(Math.log2(2 * o.reach + 1));
    this.values = new Float32Array(this.side ** 2 * FIELDS);
    this.owner = new Int32Array(this.side ** 2 * 2).fill(0x7fffffff);
  }

  /** Where the numbers of a cell begin, or -1 if nothing grows in it. */
  at(i: number, j: number): number {
    const mask = this.side - 1;
    const slot = (i & mask) * this.side + (j & mask);
    const o = slot * FIELDS;
    if (this.owner[slot * 2] !== i || this.owner[slot * 2 + 1] !== j) {
      this.owner[slot * 2] = i;
      this.owner[slot * 2 + 1] = j;
      this.grow(i, j, o);
    }
    return this.values[o + CELL.size] === 0 ? -1 : o;
  }

  private grow(i: number, j: number, o: number): void {
    const { values, salt } = this;
    const x = (i + cellHash(i, j, salt) - 0.5) * this.cellM;
    const z = (j + cellHash(i, j, salt + 1) - 0.5) * this.cellM;
    if (this.blocked(x, z)) {
      values[o + CELL.size] = 0;
      return;
    }
    values[o + CELL.x] = x;
    values[o + CELL.y] = this.height(x, z);
    values[o + CELL.z] = z;
    values[o + CELL.size] = 0.4 + 0.95 * cellHash(i, j, salt + 3) ** 2;
    values[o + CELL.which] = cellHash(i, j, salt + 2);
    values[o + CELL.green] = cellHash(i, j, salt + 4);
  }
}
