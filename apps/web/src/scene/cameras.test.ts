import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { parseLayout } from "../data/layout";
import { cutawayCameraPose, equipmentCameraPose } from "./cameras";
import { toScene } from "./frame";

const layout = parseLayout(
  JSON.parse(await readFile(new URL("../../public/layout/layout.json", import.meta.url), "utf8")) as unknown,
);

describe("cameras of the equipment", () => {
  it("frames the front container of a BESS block cleanly for 3D cutaway inspection", () => {
    const first = layout.bessBlocks[0];
    if (!first) throw new Error("no BESS block");
    const pose = cutawayCameraPose(first);
    expect(pose.position[1]).toBeGreaterThan(pose.target[1]);
    expect(pose.target[1]).toBeGreaterThan(0);
  });

  it("looks at the middle of a chosen piece, from further away the larger it is", () => {
    expect(equipmentCameraPose([])).toBeNull();
    const small = equipmentCameraPose([[10, 20, 14, 26]]);
    const large = equipmentCameraPose([[10, 20, 210, 320]]);
    if (!small || !large) throw new Error("no pose");
    const [x, z] = toScene(12, 23);
    expect([small.target[0], small.target[2]]).toEqual([x, z]);
    expect(large.position[1]).toBeGreaterThan(small.position[1]);
  });
});
