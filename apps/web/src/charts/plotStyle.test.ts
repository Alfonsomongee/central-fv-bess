import { describe, expect, it } from "vitest";
import { paddedRange } from "./plotStyle";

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
