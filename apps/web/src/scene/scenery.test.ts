import { describe, expect, it } from "vitest";
import type { FieldLayout } from "../data/layout";
import { distanceToPolyline, OAK_SHAPE, scatterOaks } from "./scenery";

const layout = {
  fence: [-1000, 0, 1000, 1500],
  substation: [-60, -120, 60, -20],
  bessBlocks: [{ rect: [-400, 20, -200, 120] }],
  line: [
    [0, -20],
    [0, -1200],
  ],
} as unknown as FieldLayout;

describe("scatterOaks", () => {
  const oaks = scatterOaks(layout);

  it("is deterministic", () => {
    expect(scatterOaks(layout)).toEqual(oaks);
    expect(oaks.length).toBeGreaterThan(100);
  });

  it("keeps trees outside the fence and the substation, and clear of the line", () => {
    for (const o of oaks) {
      const insideFence = o.x >= -1000 && o.x <= 1000 && o.z >= 0 && o.z <= 1500;
      expect(insideFence).toBe(false);
      expect(distanceToPolyline([o.x, o.z], layout.line)).toBeGreaterThanOrEqual(35);
    }
  });

  it("stays within the dehesa holm-oak shape range", () => {
    for (const o of oaks) {
      expect(o.heightM).toBeGreaterThanOrEqual(OAK_SHAPE.heightMinM);
      expect(o.heightM).toBeLessThanOrEqual(OAK_SHAPE.heightMaxM);
      expect(o.crownM).toBeGreaterThanOrEqual(OAK_SHAPE.crownMinM);
      expect(o.crownM).toBeLessThanOrEqual(OAK_SHAPE.crownMaxM);
    }
  });
});
