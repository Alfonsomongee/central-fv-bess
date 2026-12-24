import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { parseLayout } from "../../data/layout";
import { cellAt, DAY_QUARTERS, yearGrid, YEAR_DAYS } from "./YearField";

const layout = parseLayout(JSON.parse(await readFile(new URL("../../../public/layout/layout.json", import.meta.url), "utf8")));

describe("the year on the field", () => {
  it("finds one tracker eighth for each quarter of the year", () => {
    const g = yearGrid(layout, YEAR_DAYS, DAY_QUARTERS);
    if (!g) throw new Error("the field does not hold the year");
    const trackers = layout.pvBlocks.reduce((s, b) => s + b.rows * b.columns, 0);
    expect(trackers * g.quartersPerTracker).toBe(YEAR_DAYS * DAY_QUARTERS);
    // The middle of each eighth of each tracker is the cell that counts it.
    const seen = new Set<number>();
    for (const b of layout.pvBlocks) {
      for (let row = 0; row < b.rows; row++) {
        for (let c = 0; c < b.columns; c++) {
          for (let k = 0; k < g.quartersPerTracker; k++) {
            const east = b.rect[0] + row * b.rowPitchM + b.trackerWidthM / 2;
            const north = b.rect[1] + c * (b.trackerLengthM + b.columnGapM) + ((k + 0.5) / g.quartersPerTracker) * b.trackerLengthM;
            const cell = cellAt(g, east, north);
            if (!cell) throw new Error(`${b.id} has a tracker outside the year`);
            seen.add(cell[0] * DAY_QUARTERS + cell[1]);
          }
        }
      }
    }
    expect(seen.size).toBe(YEAR_DAYS * DAY_QUARTERS);
  });

  it("starts the year in the west and the day in the south", () => {
    const g = yearGrid(layout, YEAR_DAYS, DAY_QUARTERS);
    if (!g) throw new Error("the field does not hold the year");
    expect(cellAt(g, g.origin[0] + 1, g.origin[1] + 1)).toEqual([0, 0]);
    expect(cellAt(g, g.origin[0] - 5, g.origin[1] + 1)).toBeNull();
    expect(cellAt(g, 0, 0)).toBeNull();
  });

  it("says so when the field has another shape", () => {
    expect(yearGrid(layout, 366, DAY_QUARTERS)).toBeNull();
    expect(yearGrid({ ...layout, pvBlocks: layout.pvBlocks.slice(1) }, YEAR_DAYS, DAY_QUARTERS)).toBeNull();
  });
});
