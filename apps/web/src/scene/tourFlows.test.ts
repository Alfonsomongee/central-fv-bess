import { describe, expect, it } from "vitest";
import { tourFlowClasses } from "./tourFlows";

describe("tour energy path (T20)", () => {
  it("follows the sun to the grid, the sun to the battery and the battery to the grid", () => {
    expect(tourFlowClasses(1)).toEqual(["pv", "link", "hv"]);
    expect(tourFlowClasses(2)).toEqual(["pv", "bess"]);
    expect(tourFlowClasses(3)).toEqual(["bess", "link", "hv"]);
  });

  it("draws nothing on the cover, the balance or the closing", () => {
    for (const chapter of [0, 4, 5, 6]) expect(tourFlowClasses(chapter)).toEqual([]);
  });

  it("never puts the PV collectors and the battery skids on the grid path at once with the same step twice", () => {
    for (const chapter of [1, 2, 3]) {
      const classes = tourFlowClasses(chapter);
      expect(new Set(classes).size).toBe(classes.length);
    }
  });
});
