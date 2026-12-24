import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { parseEquipment } from "../data/equipment";
import { parseLayout } from "../data/layout";
import { parseRegistry, registryNumber } from "../data/registry";
import { equipmentRects } from "../equipment/sheet";
import { buildFilm } from "../stage/camera/film";
import { cutawayCameraPose, equipmentCameraPose, type Vec3 } from "./cameras";
import { clampPanTarget, panLimits } from "./panLimits";
import { substationPlan } from "./substationLayout";

const pub = new URL("../../public/", import.meta.url);
const read = async (p: string) => JSON.parse(await readFile(new URL(p, pub), "utf8")) as unknown;
const layout = parseLayout(await read("layout/layout.json"));
const registry = parseRegistry(await read("registry/registry.json"));
const catalogue = parseEquipment(await read("equipment/equipment.json"));
const limits = panLimits(layout.fence);

describe("pan limits", () => {
  it("leaves a target inside the area untouched", () => {
    const inside: Vec3 = [(limits.minX + limits.maxX) / 2, 3, (limits.minZ + limits.maxZ) / 2];
    expect(clampPanTarget(inside, limits)).toEqual([...inside]);
  });

  it("keeps the target above the ground and below the cap", () => {
    expect(clampPanTarget([limits.minX, -5, limits.minZ], limits)[1]).toBe(0);
    expect(clampPanTarget([limits.minX, 999, limits.minZ], limits)[1]).toBe(limits.maxHeightM);
  });

  it("keeps the target within the fenced area plus a margin", () => {
    const [x, , z] = clampPanTarget([9e6, 0, -9e6], limits);
    expect(x).toBe(limits.maxX);
    expect(z).toBe(limits.minZ);
  });

  // The tour and the directory set the orbit target; the pan clamp runs on every change of the
  // controls, so a target outside the box would be pulled aside and the step would look past its subject.
  it("never moves the target of a shot of the film", () => {
    for (const shot of Object.values(buildFilm(layout, substationPlan(layout, registry), registryNumber(registry, "pv.tracker_axis_height_m")).chapters).flat()) {
      for (const { target } of [shot.from, shot.to ?? shot.from]) expect(clampPanTarget(target, limits), shot.name).toEqual([...target]);
    }
  });

  it("never moves the target of an equipment framing or a BESS cutaway", () => {
    for (const item of catalogue.byId.values()) {
      const pose = equipmentCameraPose(equipmentRects(item.id, catalogue, layout, registry));
      if (!pose) continue;
      expect(clampPanTarget(pose.target, limits), item.id).toEqual([...pose.target]);
    }
    for (const block of layout.bessBlocks) {
      const { target } = cutawayCameraPose(block);
      expect(clampPanTarget(target, limits), block.id).toEqual([...target]);
    }
  });
});
