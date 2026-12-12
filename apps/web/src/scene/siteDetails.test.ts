import { describe, expect, it } from "vitest";
import type { Rect } from "../data/layout";
import { CURB, curbPieces, POLE, polePositions } from "./siteDetails";

describe("curbPieces", () => {
  it("frames the pad just outside its edges, closing the corners", () => {
    const rect: Rect = [0, 0, 10, 4];
    const [south, north, west, east] = curbPieces(rect);
    expect(south?.center).toEqual([5, -CURB.widthM / 2]);
    expect(north?.center).toEqual([5, 4 + CURB.widthM / 2]);
    expect(west?.center).toEqual([-CURB.widthM / 2, 2]);
    expect(east?.center).toEqual([10 + CURB.widthM / 2, 2]);
    // The long sides run past the corners by one curb width so the frame has no gaps.
    expect(south?.lengthM).toBeCloseTo(10 + 2 * CURB.widthM);
    expect(west?.lengthM).toBe(4);
  });
});

describe("polePositions", () => {
  it("puts one pole inside each corner of every yard", () => {
    const pts = polePositions([[0, 0, 20, 10]]);
    expect(pts).toHaveLength(4);
    for (const [x, z] of pts) {
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(20);
      expect(z).toBeGreaterThan(0);
      expect(z).toBeLessThan(10);
    }
    expect(pts[0]).toEqual([POLE.insetM, POLE.insetM]);
  });
});
