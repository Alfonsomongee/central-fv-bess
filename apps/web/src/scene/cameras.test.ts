import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { parseLayout } from "../data/layout";
import { CHAPTERS } from "../story/story";
import { cameraPose, cutawayCameraPose } from "./cameras";
import { toScene } from "./frame";

const layout = parseLayout(
  JSON.parse(await readFile(new URL("../../public/layout/layout.json", import.meta.url), "utf8")) as unknown,
);

describe("chapter cameras", () => {
  it("gives every chapter a pose above the ground, looking at a point on it", () => {
    for (const c of CHAPTERS) {
      const { position, target } = cameraPose(c.camera, layout);
      expect(position[1]).toBeGreaterThan(0);
      expect(target[1]).toBe(0);
      expect(position).not.toEqual(target);
    }
  });

  it("frames the BESS yard and the field where layout.json puts them", () => {
    const yard = layout.bessBlocks[0]?.rect;
    if (!yard) throw new Error("no BESS block");
    const [yx] = toScene(yard[0], yard[1]);
    const [, , bz] = cameraPose("bess", layout).target;
    const [tx] = cameraPose("bess", layout).target;
    // Same side of the POI and within the yard's north–south extent.
    expect(Math.sign(tx)).toBe(Math.sign(yx));
    expect(bz).toBeGreaterThanOrEqual(Math.min(...layout.bessBlocks.map((b) => b.rect[1])));
    expect(bz).toBeLessThanOrEqual(Math.max(...layout.bessBlocks.map((b) => b.rect[3])));
    const [fx, , fz] = cameraPose("field", layout).target;
    const inBlock = layout.pvBlocks.some((b) => {
      const [x0] = toScene(b.rect[0], 0);
      const [x1] = toScene(b.rect[2], 0);
      return fx >= Math.min(x0, x1) && fx <= Math.max(x0, x1) && fz >= b.rect[1] && fz <= b.rect[3];
    });
    expect(inBlock).toBe(true);
  });

  it("frames the front container of a BESS block cleanly for 3D cutaway inspection", () => {
    const first = layout.bessBlocks[0];
    if (!first) throw new Error("no BESS block");
    const pose = cutawayCameraPose(first);
    expect(pose.position[1]).toBeGreaterThan(pose.target[1]);
    expect(pose.target[1]).toBeGreaterThan(0);
  });
});
