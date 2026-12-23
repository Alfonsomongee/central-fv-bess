import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseLayout } from "../../data/layout";
import { toScene } from "../../scene/frame";
import { createRelief } from "./relief";

const layout = parseLayout(JSON.parse(readFileSync("public/layout/layout.json", "utf8")));
const relief = createRelief(layout);

describe("relief of the site", () => {
  it("is level under the substation and every battery container", () => {
    for (const r of [layout.substation, ...layout.bessBlocks.flatMap((b) => b.containers)]) {
      expect(relief(...toScene(r[0], r[1]))).toBeCloseTo(0, 9);
      expect(relief(...toScene(r[2], r[3]))).toBeCloseTo(0, 9);
    }
  });
  it("keeps the slope along the tracker axes within what a tracker can follow", () => {
    let steepest = 0;
    for (let x = -1160; x <= 1160; x += 20) for (let z = 2090; z <= 2970; z += 20) steepest = Math.max(steepest, Math.abs(relief(x, z + 72.8) - relief(x, z)) / 72.8);
    expect(steepest).toBeLessThan(0.06);
    expect(steepest).toBeGreaterThan(0.01);
  });
});
