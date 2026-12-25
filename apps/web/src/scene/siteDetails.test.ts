import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { parseLayout } from "../data/layout";
import { bessPadRect, handholePositions } from "./siteDetails";

const layout = parseLayout(
  JSON.parse(await readFile(new URL("../../public/layout/layout.json", import.meta.url), "utf8")) as unknown,
);

describe("site details", () => {
  it("puts one handhole beside each station and each skid", () => {
    expect(handholePositions(layout)).toHaveLength(layout.pvBlocks.length + layout.bessBlocks.length);
  });

  it("covers every battery block with the pad, and draws none without a battery", () => {
    const pad = bessPadRect(layout, 4);
    if (!pad) throw new Error("no pad");
    for (const b of layout.bessBlocks) {
      expect(b.rect[0] - pad[0]).toBeGreaterThanOrEqual(4);
      expect(pad[3] - b.rect[3]).toBeGreaterThanOrEqual(4);
    }
    expect(bessPadRect({ ...layout, bessBlocks: [] }, 4)).toBeNull();
  });
});
