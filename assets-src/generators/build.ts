/**
 * Parametric 3D assets (ADR 0003, layer 1). Run with `pnpm assets:build`; it writes
 * apps/web/public/assets/<name>.glb. Every dimension comes from the registry or the layout.
 *
 * Axes: right-handed glTF / Three.js frame (+X west, +Y up, +Z north; 1 u = 1 m; see
 * apps/web/src/scene/frame.ts). The tracker pivots on its axis (the origin), so the
 * scene rotates it with `tracker_angle_deg` and lifts it to `pv.tracker_axis_height_m`.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { sceneMaterial } from "@vega/ui-tokens";
import { REPO_ROOT, loadInputs, type Inputs } from "./inputs.ts";
import { BoxBatch, assetDocument, material } from "./mesh.ts";

// Material response (not colour): plain physical choices for glass, steel and paint.
const GLASS = { metallic: 0, roughness: 0.15 };
const STEEL = { metallic: 0.8, roughness: 0.45 };
const PAINT = { metallic: 0, roughness: 0.7 };

export interface AssetDef {
  readonly name: string;
  readonly build: (inp: Inputs) => ReturnType<typeof assetDocument>["doc"];
  /** Bounding box the registry implies, [x, y, z] in metres (VALIDATION §2.6). */
  readonly expectedSizeM: (inp: Inputs) => readonly [number, number, number];
}

function trackerModuleCount(inp: Inputs): number {
  const n = Math.round(inp.trackerLengthM / inp.num("pv.module_width_m"));
  if (Math.abs(n * inp.num("pv.module_width_m") - inp.trackerLengthM) > 1e-6) {
    throw new Error("tracker length is not a whole number of module widths");
  }
  return n;
}

const tracker: AssetDef = {
  name: "tracker-1p",
  build: (inp) => {
    const { doc, mesh } = assetDocument("tracker-1p", inp.registryHash);
    const len = inp.trackerLengthM;
    const tube = inp.num("asset.torque_tube_side_m");
    const thick = inp.num("asset.module_thickness_m");
    const modLen = inp.num("pv.module_length_m"); // east-west in 1P portrait
    const modWid = inp.num("pv.module_width_m"); // along the axis
    const steel = new BoxBatch().add([-tube / 2, -tube / 2, -len / 2], [tube / 2, tube / 2, len / 2]);
    const glass = new BoxBatch();
    for (let k = 0; k < trackerModuleCount(inp); k++) {
      const z0 = -len / 2 + k * modWid;
      glass.add([-modLen / 2, tube / 2, z0], [modLen / 2, tube / 2 + thick, z0 + modWid]);
    }
    mesh.addPrimitive(glass.toPrimitive(doc, material(doc, "module-glass", sceneMaterial.moduleGlass, GLASS.metallic, GLASS.roughness)));
    mesh.addPrimitive(steel.toPrimitive(doc, material(doc, "galvanised-steel", sceneMaterial.galvanisedSteel, STEEL.metallic, STEEL.roughness)));
    return doc;
  },
  expectedSizeM: (inp) => [
    inp.num("pv.module_length_m"),
    inp.num("asset.torque_tube_side_m") + inp.num("asset.module_thickness_m"),
    inp.trackerLengthM,
  ],
};

const pile: AssetDef = {
  name: "tracker-pile",
  build: (inp) => {
    const { doc, mesh } = assetDocument("tracker-pile", inp.registryHash);
    const s = inp.num("asset.pile_section_m");
    const h = inp.num("pv.tracker_axis_height_m");
    const steel = new BoxBatch().add([-s / 2, 0, -s / 2], [s / 2, h, s / 2]);
    mesh.addPrimitive(steel.toPrimitive(doc, material(doc, "galvanised-steel", sceneMaterial.galvanisedSteel, STEEL.metallic, STEEL.roughness)));
    return doc;
  },
  expectedSizeM: (inp) => [
    inp.num("asset.pile_section_m"),
    inp.num("pv.tracker_axis_height_m"),
    inp.num("asset.pile_section_m"),
  ],
};

const container: AssetDef = {
  name: "bess-container",
  build: (inp) => {
    const { doc, mesh } = assetDocument("bess-container", inp.registryHash);
    const l = inp.num("bess.container_length_m"); // east-west, as in layout.json
    const w = inp.num("bess.container_width_m");
    const h = inp.num("bess.container_height_m");
    const shell = new BoxBatch().add([-l / 2, 0, -w / 2], [l / 2, h, w / 2]);
    mesh.addPrimitive(shell.toPrimitive(doc, material(doc, "container-shell", sceneMaterial.containerShell, PAINT.metallic, PAINT.roughness)));
    return doc;
  },
  expectedSizeM: (inp) => [
    inp.num("bess.container_length_m"),
    inp.num("bess.container_height_m"),
    inp.num("bess.container_width_m"),
  ],
};

export const ASSETS: readonly AssetDef[] = [tracker, pile, container];

export function assetPath(name: string): string {
  return fileURLToPath(new URL(`apps/web/public/assets/${name}.glb`, REPO_ROOT));
}

export async function buildAll(inp: Inputs): Promise<Map<string, Uint8Array>> {
  const io = new NodeIO();
  const out = new Map<string, Uint8Array>();
  for (const asset of ASSETS) out.set(asset.name, await io.writeBinary(asset.build(inp)));
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const inp = await loadInputs();
  await mkdir(fileURLToPath(new URL("apps/web/public/assets/", REPO_ROOT)), { recursive: true });
  for (const [name, glb] of await buildAll(inp)) {
    await writeFile(assetPath(name), glb);
    console.log(`${name}.glb  ${String(glb.byteLength)} bytes`);
  }
  console.log(`registry_hash: ${inp.registryHash}`);
}
