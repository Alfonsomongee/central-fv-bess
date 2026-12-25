import { describe, expect, it } from "vitest";
import { CELL, Cells } from "./cells";

const make = (count = { heights: 0 }): Cells =>
  new Cells({
    cellM: 0.5,
    salt: 11,
    reach: 20,
    height: (x, z) => {
      count.heights += 1;
      return x + 2 * z;
    },
    blocked: (x) => x > 100 && x < 110,
  });

const read = (cells: Cells, i: number, j: number): number[] => {
  const o = cells.at(i, j);
  return o < 0 ? [] : [...cells.values.slice(o, o + 6)];
};

describe("Cells", () => {
  it("works a cell out once while it stays near", () => {
    const count = { heights: 0 };
    const cells = make(count);
    const pass = (from: number): void => {
      for (let i = from - 20; i <= from + 20; i += 1) for (let j = -20; j <= 20; j += 1) cells.at(i, j);
    };
    pass(0);
    expect(count.heights).toBe(41 * 41);
    pass(0);
    pass(1);
    expect(count.heights).toBe(41 * 42);
  });

  it("gives a cell the same after the camera has gone and come back", () => {
    const cells = make();
    const before = read(cells, -3, 7);
    for (let i = 400; i < 520; i += 1) for (let j = -60; j < 60; j += 1) cells.at(i, j);
    expect(read(cells, -3, 7)).toEqual(before);
    expect(before[CELL.y]).toBeCloseTo((before[CELL.x] ?? 0) + 2 * (before[CELL.z] ?? 0), 4);
    expect(before[CELL.size]).toBeGreaterThanOrEqual(0.4);
  });

  it("grows nothing where the ground is taken", () => {
    expect(make().at(210, 0)).toBe(-1);
  });
});
