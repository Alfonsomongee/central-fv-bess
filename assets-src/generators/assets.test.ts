/**
 * VALIDATION §2.6: every asset passes gltf-validator, its bounding box matches the registry
 * within 1 %, and the published .glb is byte-identical to a fresh build.
 */
import { readFile } from "node:fs/promises";
import { Document, NodeIO } from "@gltf-transform/core";
import { validateBytes } from "gltf-validator";
import { describe, expect, it } from "vitest";
import { ASSETS, assetPath, buildAll } from "./build.ts";
import { loadInputs } from "./inputs.ts";

const inputs = await loadInputs();
const built = await buildAll(inputs);
const io = new NodeIO();

/** Axis-aligned bounds of every POSITION accessor (assets are built without node transforms). */
function bounds(doc: Document): { min: number[]; max: number[] } {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute("POSITION");
      if (!pos) continue;
      const el = [0, 0, 0];
      for (let i = 0; i < pos.getCount(); i++) {
        pos.getElement(i, el);
        for (let k = 0; k < 3; k++) {
          min[k] = Math.min(min[k] ?? Infinity, el[k] ?? 0);
          max[k] = Math.max(max[k] ?? -Infinity, el[k] ?? 0);
        }
      }
    }
  }
  return { min, max };
}

describe.each(ASSETS.map((a) => [a.name, a] as const))("%s", (name, asset) => {
  const glb = built.get(name);
  if (!glb) throw new Error(`asset ${name} was not built`);

  it("passes gltf-validator without errors", async () => {
    const report = await validateBytes(glb);
    const errors = report.issues.messages.filter((m) => m.severity === 0);
    expect(errors).toEqual([]);
  });

  it("has the registry dimensions within 1 % (x east, y up, z north)", async () => {
    const doc = await io.readBinary(glb);
    const { min, max } = bounds(doc);
    const size = [0, 1, 2].map((k) => (max[k] ?? 0) - (min[k] ?? 0));
    const expected = asset.expectedSizeM(inputs);
    for (let k = 0; k < 3; k++) {
      expect(Math.abs((size[k] ?? 0) - (expected[k] ?? 0)) / (expected[k] ?? 1)).toBeLessThanOrEqual(0.01);
    }
  });

  it("is published byte-identical to a fresh build", async () => {
    const saved = new Uint8Array(await readFile(assetPath(name)));
    expect(Buffer.compare(Buffer.from(saved), Buffer.from(glb))).toBe(0);
  });
});
