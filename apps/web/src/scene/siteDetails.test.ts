import { describe, expect, it } from "vitest";
import type { FieldLayout, Rect } from "../data/layout";
import { bessPadRect, CURB, curbPieces, GROUNDING, groundingPositions, handholePositions, POLE, polePositions } from "./siteDetails";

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

describe("groundingPositions", () => {
  it("places earth pits inside substation corners and adjacent to BESS skids without overlapping handholes", () => {
    const layout = {
      substation: [0, 0, 40, 30] as Rect,
      pvBlocks: [],
      bessBlocks: [
        { id: "BESS-B01", rect: [100, 10, 120, 30] as Rect, skid: [110, 20] as [number, number] },
        { id: "BESS-B02", rect: [130, 10, 150, 30] as Rect, skid: [140, 20] as [number, number] },
      ],
    } as unknown as FieldLayout;

    const pts = groundingPositions(layout);
    expect(pts).toHaveLength(4 + layout.bessBlocks.length);

    for (const [x, z] of pts.slice(0, 4)) {
      expect(x).toBeGreaterThanOrEqual(GROUNDING.substationInsetM);
      expect(x).toBeLessThanOrEqual(40 - GROUNDING.substationInsetM);
      expect(z).toBeGreaterThanOrEqual(GROUNDING.substationInsetM);
      expect(z).toBeLessThanOrEqual(30 - GROUNDING.substationInsetM);
    }

    const bessPad = bessPadRect(layout, 4);
    expect(bessPad).not.toBeNull();
    if (!bessPad) throw new Error("expected bessPad");
    const handholes = handholePositions(layout);
    for (const [x, z] of pts.slice(4)) {
      expect(x).toBeGreaterThan(bessPad[0]);
      expect(x).toBeLessThan(bessPad[2]);
      expect(z).toBeGreaterThan(bessPad[1]);
      expect(z).toBeLessThan(bessPad[3]);
      for (const [hx, hz] of handholes) {
        expect(Math.hypot(x - hx, z - hz)).toBeGreaterThan(1.5);
      }
    }
  });
});
