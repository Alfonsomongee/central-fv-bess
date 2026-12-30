import { describe, expect, it } from "vitest";
import type uPlot from "uplot";
import { labelRoom, paddedRange } from "./plotStyle";

describe("paddedRange (A19)", () => {
  it("leaves every point inside the axis, however far the battery degrades", () => {
    for (const lowest of [89.48, 72.3, 41]) {
      const [min, max] = paddedRange([100, 95.2, lowest]);
      expect(min).toBeLessThan(lowest);
      expect(max).toBeGreaterThan(100);
    }
  });

  it("starts and ends at whole numbers and gives a flat series some height", () => {
    expect(paddedRange([100, 89.48])).toEqual([88, 102]);
    expect(paddedRange([100])).toEqual([99, 101]);
  });
});

describe("labelRoom", () => {
  const plot = { ctx: { font: "", save: () => undefined, restore: () => undefined, measureText: (label: string) => ({ width: label.length * 8 }) } } as unknown as uPlot;

  it("keeps the least room while the labels fit, or before there are any", () => {
    expect(labelRoom(56)(plot, null)).toBe(56);
    expect(labelRoom(56)(plot, ["0", "500"])).toBe(56);
  });

  it("widens for a label that the room would cut", () => {
    expect(labelRoom(56)(plot, ["0", "1.200.000"])).toBe(9 * 8 + 16);
  });
});
