/**
 * Raw RGBA (fetch_textures.py) → KTX2 / Basis ETC1S with mipmaps, in WebAssembly: no .exe needed.
 *
 *   node scripts/place/encode_textures.mjs --work <folder> --tools <folder with ktx2-encoder@0.6.0>
 *
 * `ktx2-encoder` (MIT) is a build tool installed outside the repo, not one of its dependencies.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    work: { type: 'string' },
    tools: { type: 'string' },
    out: { type: 'string', default: fileURLToPath(new URL('../../apps/web/public/place/textures/', import.meta.url)) },
    size: { type: 'string', default: '1024' },
    normal: { type: 'string', default: 'etc1s' },
    'color-quality': { type: 'string', default: '160' },
    'normal-quality': { type: 'string', default: '200' },
  },
});
if (!values.work || !values.tools) throw new Error('--work and --tools are required');
const entry = join(values.tools, 'node_modules/ktx2-encoder/dist/node/index.js');
const { encodeToKTX2 } = await import(pathToFileURL(entry).href);

const size = Number(values.size);
mkdirSync(values.out, { recursive: true });
for (const file of readdirSync(values.work).filter((f) => f.endsWith('.rgba')).sort()) {
  const normal = file.includes('_normal');
  const uastc = normal && values.normal === 'uastc';
  const ktx2 = await encodeToKTX2(readFileSync(join(values.work, file)), {
    isUASTC: uastc,
    isKTX2File: true,
    generateMipmap: true,
    isSetKTX2SRGBTransferFunc: !normal,
    isPerceptual: !normal,
    isNormalMap: normal,
    qualityLevel: Number(normal ? values['normal-quality'] : values['color-quality']),
    compressionLevel: 3,
    needSupercompression: uastc,
    enableRDO: uastc,
    rdoQualityLevel: 2,
    imageDecoder: async (data) => ({ width: size, height: size, data: new Uint8Array(data) }),
  });
  const name = file.replace('.rgba', '.ktx2');
  writeFileSync(join(values.out, name), ktx2);
  process.stdout.write(`${name} ${ktx2.byteLength}\n`);
}
