import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { LayoutFormatError, parseLayout, trackerCentres } from "./layout";

const raw = JSON.parse(
  await readFile(new URL("../../public/layout/layout.json", import.meta.url), "utf8"),
) as Record<string, unknown>;
const layout = parseLayout(raw);

describe("published layout", () => {
  it("places every tracker of every block inside its block", () => {
    let total = 0;
    for (const b of layout.pvBlocks) {
      const centres = trackerCentres(b);
      total += centres.length;
      expect(centres.length).toBe(b.rows * b.columns);
      for (const [x, z] of centres) {
        expect(x - b.trackerWidthM / 2).toBeGreaterThanOrEqual(b.rect[0] - 1e-9);
        expect(x + b.trackerWidthM / 2).toBeLessThanOrEqual(b.rect[2] + 1e-9);
        expect(z - b.trackerLengthM / 2).toBeGreaterThanOrEqual(b.rect[1] - 1e-9);
        expect(z + b.trackerLengthM / 2).toBeLessThanOrEqual(b.rect[3] + 1e-9);
      }
    }
    // vega.pv.layout: 4,380 trackers; read from the run manifest rather than written here.
    expect(total).toBeGreaterThan(0);
    expect(total % layout.pvBlocks.length).toBe(0);
  });

  it("keeps the POI at the origin", () => {
    expect(layout.line.at(-1)).toEqual([0, 0]);
  });

  it("rejects a document without blocks", () => {
    expect(() => parseLayout({ ...raw, pv_blocks: [] })).toThrow(LayoutFormatError);
  });
});

describe("tracker count against the run", () => {
  it("matches layout.tracker_count of the published run", async () => {
    const manifest = JSON.parse(
      await readFile(new URL("../../public/runs/2026-05-26.manifest.json", import.meta.url), "utf8"),
    ) as { layout: { tracker_count: number } };
    const total = layout.pvBlocks.reduce((n, b) => n + b.rows * b.columns, 0);
    expect(total).toBe(manifest.layout.tracker_count);
  });
});
