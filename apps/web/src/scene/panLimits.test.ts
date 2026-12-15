import { describe, expect, it } from "vitest";
import { clampPanTarget, panLimits } from "./panLimits";

describe("pan limits", () => {
  const limits = panLimits(1000);
  it("leaves a target inside the area untouched", () => {
    expect(clampPanTarget([100, 3, -200], limits)).toEqual([100, 3, -200]);
  });
  it("keeps the target above the ground", () => {
    expect(clampPanTarget([0, -5, 0], limits)[1]).toBe(0);
  });
  it("keeps the target within the fenced area plus a margin", () => {
    const [x, , z] = clampPanTarget([9999, 0, -9999], limits);
    expect(x).toBe(limits.halfSpanM);
    expect(z).toBe(-limits.halfSpanM);
  });
});
