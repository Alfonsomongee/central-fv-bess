import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseLayout } from "../../data/layout";
import { fieldGrid } from "./rows";

const layout = parseLayout(JSON.parse(readFileSync("public/layout/layout.json", "utf8")));

describe("field grid", () => {
  it("rebuilds the published rectangle of every block", () => {
    const g = fieldGrid(layout);
    expect(g.blocksE * g.blocksN).toBe(layout.pvBlocks.length);
    for (const b of layout.pvBlocks) {
      const i = Math.round((b.rect[0] - (g.originE - g.width / 2)) / g.blockStepE);
      const j = Math.round((b.rect[1] - g.originN) / g.blockStepN);
      expect(g.originE - g.width / 2 + i * g.blockStepE).toBeCloseTo(b.rect[0], 1);
      expect(g.originN + j * g.blockStepN).toBeCloseTo(b.rect[1], 1);
      expect(g.originN + j * g.blockStepN + (g.columns - 1) * g.columnStep + g.length).toBeCloseTo(b.rect[3], 1);
      expect(g.originE - g.width / 2 + i * g.blockStepE + (g.rows - 1) * g.pitch + g.width).toBeLessThanOrEqual(b.rect[2] + 5);
    }
  });
});
