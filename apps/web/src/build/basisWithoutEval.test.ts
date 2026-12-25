import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { createContext, runInContext } from "node:vm";
import { expect, it } from "vitest";
import { basisWithoutEval } from "./basisWithoutEval";

const BASIS = dirname(createRequire(import.meta.url).resolve("three/examples/jsm/libs/basis/basis_transcoder.js"));
/** RGBA32 of the transcoder. */
const RGBA32 = 13;

interface Ktx2File {
  isValid: () => boolean;
  startTranscoding: () => number;
  getWidth: () => number;
  getHeight: () => number;
  getImageTranscodedSizeInBytes: (level: number, layer: number, face: number, format: number) => number;
  transcodeImage: (into: Uint8Array, level: number, layer: number, face: number, format: number, ...rest: number[]) => number;
}

/** Decodes a texture of the site where, as under its security policy, text cannot become code. */
async function decode(source: string): Promise<{ file: Ktx2File; bytes: Uint8Array }> {
  const wasmBinary = await readFile(join(BASIS, "basis_transcoder.wasm"));
  const texture = await readFile(new URL("../../public/place/textures/earth_color.ktx2", import.meta.url));
  const context = createContext({ wasmBinary, texture, console, TextDecoder, performance }, { codeGeneration: { strings: false, wasm: true } });
  const made = runInContext(
    `${source};BASIS({ wasmBinary }).then((module) => { module.initializeBasis(); return new module.KTX2File(new Uint8Array(texture)); }).then((file) => ({ file }))`,
    context,
  ) as Promise<{ file: Ktx2File }>;
  const { file } = await made;
  expect(file.isValid()).toBe(true);
  expect(file.startTranscoding()).toBeTruthy();
  const bytes = new Uint8Array(file.getImageTranscodedSizeInBytes(0, 0, 0, RGBA32));
  expect(file.transcodeImage(bytes, 0, 0, 0, RGBA32, 0, -1, -1)).toBeTruthy();
  return { file, bytes };
}

const original = (): Promise<string> => readFile(join(BASIS, "basis_transcoder.js"), "utf8");

it("decodes the textures of the ground without evaluating text", async () => {
  const { file, bytes } = await decode(basisWithoutEval(await original()));
  expect(bytes.length).toBe(file.getWidth() * file.getHeight() * 4);
  // A photograph of the ground, not an empty picture.
  expect(new Set(bytes.subarray(0, 4096)).size).toBeGreaterThan(16);
});

it("is needed: the transcoder of three.js does not start there", async () => {
  await expect(decode(await original())).rejects.toThrow(/Code generation from strings disallowed/);
});

it("stops the build when the transcoder is no longer the one it knows", () => {
  expect(() => basisWithoutEval("another version")).toThrow(/has changed/);
});
