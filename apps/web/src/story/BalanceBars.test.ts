import { describe, expect, it } from "vitest";
import { barWidths } from "./BalanceBars";

describe("barWidths", () => {
  it("scales every bar from zero against the largest", () => {
    expect(barWidths([80, 100])).toEqual([80, 100]);
    expect(barWidths([50, 25])).toEqual([100, 50]);
  });

  it("draws nothing when there is nothing to compare, and never a negative bar", () => {
    expect(barWidths([0, 0])).toEqual([0, 0]);
    expect(barWidths([])).toEqual([]);
    expect(barWidths([-5, 10])).toEqual([0, 100]);
  });
});
