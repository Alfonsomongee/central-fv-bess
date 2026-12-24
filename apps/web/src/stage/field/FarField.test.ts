import { describe, expect, it } from "vitest";
import { farFieldShare } from "./FarField";

describe("where the rows become a sheet", () => {
  it("comes nearer only from the height of a mast, and changes without a jump", () => {
    expect(farFieldShare(1.7)).toBe(1);
    expect(farFieldShare(30)).toBeCloseTo(0.55, 6);
    expect(farFieldShare(200)).toBe(1);
    for (let h = 0; h < 120; h += 0.5) expect(Math.abs(farFieldShare(h + 0.5) - farFieldShare(h)), `at ${String(h)} m`).toBeLessThan(0.05);
  });
});
