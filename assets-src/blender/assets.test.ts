/**
 * VALIDATION §2.6 for the Blender pieces, without Blender: the published GLB is the one the manifest
 * describes, its script and dimensions have not changed since, and it keeps its promises to the web.
 */
import { readFile, readdir } from "node:fs/promises";
import { validateBytes } from "gltf-validator";
import { describe, expect, it } from "vitest";
import { REPO_ROOT, loadInputs } from "../inputs.ts";
import { dimensionsJson } from "./dimensions.ts";
import { HERE, MANIFEST, inspectGlb, readGltfJson, sha256, sha256Text, type Manifest } from "./manifest.ts";
import { MATERIAL_NAMES, OUT_DIR, PIECES, SHARED, TOTAL_BYTES_MAX, scriptOf } from "./pieces.ts";

const inputs = await loadInputs();
const manifest = JSON.parse(await readFile(MANIFEST, "utf8")) as Manifest;
const outDir = new URL(OUT_DIR, REPO_ROOT);

describe("Blender assets", () => {
  it("lists exactly the published files", async () => {
    const names = PIECES.map((p) => p.name).sort();
    const files = (await readdir(outDir)).filter((f) => f.endsWith(".glb")).sort();
    expect(files).toEqual(names.map((n) => `${n}.glb`));
    expect(Object.keys(manifest.pieces).sort()).toEqual(names);
  });

  it("weighs less than the limit", () => {
    const total = Object.values(manifest.pieces).reduce((sum, p) => sum + p.bytes, 0);
    expect(total).toBeLessThanOrEqual(TOTAL_BYTES_MAX);
  });

  it("was built with the dimensions of the current registry", async () => {
    const saved = (await readFile(new URL("dimensions.json", HERE), "utf8")).replaceAll("\r\n", "\n");
    expect(saved).toBe(dimensionsJson(inputs));
  });
});

describe.each(PIECES.map((p) => [p.name, p] as const))("%s", (name, piece) => {
  const record = manifest.pieces[name];
  if (!record) throw new Error(`${name} is not in the manifest: run the Blender build`);

  it("is up to date with its script, the shared code and the registry", async () => {
    expect(await sha256Text(new URL(scriptOf(name), HERE))).toBe(record.script_sha256);
    const shared: Record<string, string> = {};
    for (const file of [...SHARED, ...(piece.uses ?? [])]) shared[file] = await sha256Text(new URL(file, HERE));
    expect(record.shared_sha256).toEqual(shared);
    expect(record.dimensions_sha256).toBe(sha256(dimensionsJson(inputs)));
  });

  it("is the file the manifest describes and passes gltf-validator", async () => {
    const glb = new Uint8Array(await readFile(new URL(`${name}.glb`, outDir)));
    expect(sha256(glb)).toBe(record.sha256);
    expect(record).toMatchObject(JSON.parse(JSON.stringify(inspectGlb(glb))) as object);
    const report = await validateBytes(glb);
    expect(report.issues.messages.filter((m) => m.severity === 0)).toEqual([]);
  });

  it("keeps the triangle budget, the material names and the vertex attributes", async () => {
    piece.budget.forEach((max, lod) => {
      expect(record.triangles[lod]).toBeLessThanOrEqual(max);
    });
    expect(record.materials.filter((m) => !MATERIAL_NAMES.includes(m))).toEqual([]);
    const gltf = readGltfJson(new Uint8Array(await readFile(new URL(`${name}.glb`, outDir))));
    for (const prim of gltf.meshes.flatMap((m) => m.primitives)) {
      expect(Object.keys(prim.attributes)).toEqual(expect.arrayContaining(["POSITION", "NORMAL", "COLOR_0"]));
    }
  });

  it.skipIf(piece.expectedSizeM === null)("has the registry dimensions within 1 %", () => {
    const expected = piece.expectedSizeM?.(inputs) ?? [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const size = (record.max[k] ?? 0) - (record.min[k] ?? 0);
      expect(Math.abs(size / (expected[k] ?? 1) - 1)).toBeLessThanOrEqual(0.01);
    }
  });
});
