import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseLayout, trackerCentres } from "../../data/layout";
import { fieldGrid } from "./rows";

const layout = parseLayout(JSON.parse(readFileSync("public/layout/layout.json", "utf8")));

describe("field grid", () => {
  it("has a row where the engine puts each tracker", () => {
    const g = fieldGrid(layout);
    expect(g.blocksE * g.blocksN).toBe(layout.pvBlocks.length);
    for (const b of layout.pvBlocks) {
      const i = Math.round((b.rect[0] + g.pitch / 2 - g.originE) / g.blockStepE);
      const j = Math.round((b.rect[1] - g.originN) / g.blockStepN);
      trackerCentres(b).forEach(([east, north], k) => {
        expect(g.originE + i * g.blockStepE + (k % g.rows) * g.pitch).toBeCloseTo(east, 1);
        expect(g.originN + j * g.blockStepN + Math.floor(k / g.rows) * g.columnStep + g.length / 2).toBeCloseTo(north, 1);
      });
    }
  });
});
