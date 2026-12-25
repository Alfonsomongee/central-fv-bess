/**
 * Raw GLB of assets-src/blender/flora → web GLB: quantised and meshopt-compressed, geometry only.
 *
 *   node scripts/place/pack_flora.mjs --tools <folder> --in raw.glb --out web.glb [--step 1024]
 *
 * `--step`: position steps per metre. Oaks use 256 (4 mm); grass blades are 3 mm wide and need 1024.
 * `--tools` holds @gltf-transform/core|extensions|functions 4.5.1 and meshoptimizer 1.3.0.
 */
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: { tools: { type: 'string' }, in: { type: 'string' }, out: { type: 'string' }, step: { type: 'string', default: '1024' } },
});
if (!values.tools || !values.in || !values.out) throw new Error('--tools, --in and --out are required');
const load = (path) => import(pathToFileURL(join(values.tools, 'node_modules', path)).href);
const { NodeIO } = await load('@gltf-transform/core/dist/index.js');
const { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } = await load('@gltf-transform/extensions/dist/index.js');
const { dedup, prune, quantize, weld } = await load('@gltf-transform/functions/dist/index.js');
const { MeshoptDecoder, MeshoptEncoder } = await load('meshoptimizer/index.js');
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(values.in);
const count = (d) => d.getRoot().listMeshes().map((m) => m.listPrimitives().reduce((n, p) => n + p.getIndices().getCount() / 3, 0));
/** 32 steps of wind and occlusion are enough; plain numbers pack better. */
const step = Number(values.step);
const coarse = () => (d) => {
  for (const p of d.getRoot().listMeshes().flatMap((m) => m.listPrimitives())) {
    const a = p.getAttribute('TEXCOORD_1');
    a.setArray(Float32Array.from(a.getArray(), (v) => Math.round(v * 31) / 31));
    const q = p.getAttribute('POSITION');
    q.setArray(Float32Array.from(q.getArray(), (v) => Math.round(v * step) / step));
  }
};
const before = count(doc);
await doc.transform(
  dedup(),
  coarse(),
  weld(),
  // Positions stay as floats, rounded below: every node keeps the identity transform, ready to instance.
  quantize({ pattern: /^(NORMAL|TEXCOORD_\d|COLOR_0)$/, quantizeNormal: 8, quantizeTexcoord: 10, quantizeColor: 8 }),
  prune({ keepAttributes: true }),
);
doc.createExtension(KHRMeshQuantization).setRequired(true);
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({
  method: EXTMeshoptCompression.EncoderMethod.FILTER,
});
await io.write(values.out, doc);

const back = await io.read(values.out);
const after = count(back);
if (before.join() !== after.join()) throw new Error(`triangles changed: ${before} / ${after}`);
for (const node of back.getRoot().listNodes()) {
  const mesh = node.getMesh();
  if (!mesh) continue;
  const parts = mesh.listPrimitives().map((p) => `${p.getMaterial()?.getName()}:${p.getIndices().getCount() / 3}`);
  process.stdout.write(`${node.getName()} ${parts.join(' ')} [${mesh.listPrimitives()[0].listSemantics().join(' ')}]\n`);
}
