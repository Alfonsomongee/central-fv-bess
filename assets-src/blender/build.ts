/**
 * Builds the Blender pieces: `BLENDER_BIN=<blender> node blender/build.ts [piece ...]`.
 * Without Blender it only checks that the published models match their scripts.
 *
 * Each script writes a plain GLB to a temporary folder; this file reorders it for the GPU,
 * stores normals as bytes and compresses it with EXT_meshopt_compression, then records the
 * hashes in `manifest.json`, which CI checks without Blender (`assets.test.ts`).
 *
 * Positions stay as floats in metres, on a 0.5 mm grid (see `detail.py`): the nodes carry no
 * scale, so the web can use local coordinates in metres and instance the geometry as it comes.
 */
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO, type Accessor, type Primitive } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { MeshoptEncoder } from "meshoptimizer";
import { REPO_ROOT, loadInputs } from "../inputs.ts";
import { dimensionsJson } from "./dimensions.ts";
import { HERE, MANIFEST, inspectGlb, sha256, sha256Text, type Manifest, type PieceRecord } from "./manifest.ts";
import { OUT_DIR, PIECES, SHARED, scriptOf } from "./pieces.ts";

function permute(acc: Accessor, remap: Uint32Array, unique: number): void {
  const src = acc.getArray();
  if (!src) return;
  const n = acc.getElementSize();
  const out = src.slice(0, unique * n);
  for (let i = 0; i < remap.length; i++) {
    const to = remap[i] ?? 0xffffffff;
    if (to === 0xffffffff) continue;
    for (let k = 0; k < n; k++) out[to * n + k] = src[i * n + k] ?? 0;
  }
  acc.setArray(out);
}

/** Vertex cache and fetch order, from the meshoptimizer encoder. */
function reorder(prim: Primitive): void {
  const index = prim.getIndices();
  const src = index?.getArray();
  if (!index || !src) return;
  const ind = new Uint32Array(src);
  const [remap, unique] = MeshoptEncoder.reorderMesh(ind, true, true);
  index.setArray(unique < 65535 ? new Uint16Array(ind) : ind);
  for (const acc of prim.listAttributes()) permute(acc, remap, unique);
}

export async function compress(raw: Uint8Array): Promise<Uint8Array> {
  await MeshoptEncoder.ready;
  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ "meshopt.encoder": MeshoptEncoder });
  const doc = await io.readBinary(raw);
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      reorder(prim);
      const normal = prim.getAttribute("NORMAL");
      const src = normal?.getArray();
      if (normal && src) {
        normal.setArray(Int8Array.from(src, (v) => Math.round(v * 127))).setNormalized(true);
      }
    }
  }
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  doc
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  return io.writeBinary(doc);
}

function blender(bin: string, script: string, dims: string, out: string): void {
  const dir = fileURLToPath(HERE);
  const run = spawnSync(
    bin,
    [
      "-b",
      "--factory-startup",
      "--python-exit-code",
      "3",
      "--python-expr",
      `import sys; sys.dont_write_bytecode = True; sys.path.insert(0, ${JSON.stringify(dir)})`,
      "-P",
      join(dir, script),
      "--",
      "--dims",
      dims,
      "--out",
      out,
    ],
    { encoding: "utf8" },
  );
  if (run.status !== 0) throw new Error(`${script} failed (${String(run.status)})\n${run.stdout}\n${run.stderr}`);
}

const bin = process.env["BLENDER_BIN"];
if (!bin) {
  // A machine without Blender cannot rebuild, but it can tell whether what is published is what was built.
  const { pieces: built } = JSON.parse(await readFile(MANIFEST, "utf8")) as Manifest;
  for (const [name, record] of Object.entries(built)) {
    const glb = new Uint8Array(await readFile(new URL(`${OUT_DIR}${name}.glb`, REPO_ROOT)));
    const script = await sha256Text(new URL(scriptOf(name), HERE));
    if (sha256(glb) !== record.sha256 || script !== record.script_sha256) throw new Error(`${name} is out of date: set BLENDER_BIN and build it`);
  }
  console.log(`BLENDER_BIN is not set: ${String(Object.keys(built).length)} published models match their scripts`);
  process.exit(0);
}
const version = /Blender ([\d.]+)/.exec(spawnSync(bin, ["--version"], { encoding: "utf8" }).stdout)?.[1];
if (!version) throw new Error("BLENDER_BIN does not answer with its version");
const only = process.argv.slice(2);
const inputs = await loadInputs();
const dims = dimensionsJson(inputs);
await writeFile(new URL("dimensions.json", HERE), dims);

const old = JSON.parse(await readFile(MANIFEST, "utf8").catch(() => '{"pieces":{}}')) as Manifest;
const pieces: Record<string, PieceRecord> = {};
const outDir = new URL(OUT_DIR, REPO_ROOT);
await mkdir(outDir, { recursive: true });
const tmp = await mkdtemp(join(tmpdir(), "vega-assets-"));
try {
  for (const { name, uses = [] } of PIECES) {
    const kept = old.pieces[name];
    if (only.length > 0 && !only.includes(name)) {
      if (kept) pieces[name] = kept;
      continue;
    }
    const shared: Record<string, string> = {};
    for (const file of [...SHARED, ...uses]) shared[file] = await sha256Text(new URL(file, HERE));
    const raw = join(tmp, `${name}.glb`);
    blender(bin, scriptOf(name), fileURLToPath(new URL("dimensions.json", HERE)), raw);
    const glb = await compress(new Uint8Array(await readFile(raw)));
    await writeFile(new URL(`${name}.glb`, outDir), glb);
    pieces[name] = {
      sha256: sha256(glb),
      script_sha256: await sha256Text(new URL(scriptOf(name), HERE)),
      shared_sha256: shared,
      dimensions_sha256: sha256(dims),
      ...inspectGlb(glb),
    };
    console.log(`${name}.glb  ${String(glb.byteLength)} bytes  ${pieces[name].triangles.join(" / ")} triangles`);
  }
} finally {
  await rm(tmp, { recursive: true, force: true });
}
await writeFile(MANIFEST, `${JSON.stringify({ blender: version, pieces }, null, 2)}\n`);
