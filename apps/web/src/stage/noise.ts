/** Seamless noise drawn once on the GPU: R soft waves, G billows, B fine grain, A fibres. */
import { LinearFilter, LinearMipmapLinearFilter, NodeMaterial, QuadMesh, RGBAFormat, RenderTarget, RepeatWrapping, UnsignedByteType, type Texture, type WebGPURenderer } from "three/webgpu";
import { Fn, abs, dot, float, floor, fract, min, mix, mod, sin, uv, vec2, vec4, vector, type N } from "./tsl";

const hash2 = Fn(([p]: [N]) => {
  const q = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(q).mul(43758.5453)).mul(2).sub(1);
});

const gradientNoise = Fn(([p, period]: [N, N]) => {
  const i = floor(p).toVar();
  const f = fract(p).toVar();
  const u = f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10));
  const corner = (x: number, y: number): N => dot(hash2(mod(i.add(vec2(x, y)), period)), f.sub(vec2(x, y)));
  return mix(mix(corner(0, 0), corner(1, 0), u.x), mix(corner(0, 1), corner(1, 1), u.x), u.y);
});

const cellNoise = Fn(([p, period]: [N, N]) => {
  const i = floor(p).toVar();
  const f = fract(p).toVar();
  const nearest = float(2).toVar();
  for (let y = -1; y <= 1; y++) {
    for (let x = -1; x <= 1; x++) {
      const o = vec2(x, y);
      const d = o.add(hash2(mod(i.add(o), period)).mul(0.5).add(0.5)).sub(f);
      nearest.assign(min(nearest, dot(d, d)));
    }
  }
  return nearest.sqrt().oneMinus();
});

function octaves(noise: (p: N, period: N) => N, p: N, base: number, count: number, gain = 0.5): N {
  let sum: N = float(0);
  let weight = 0;
  let amplitude = 1;
  for (let o = 0; o < count; o++) {
    const period = base * 2 ** o;
    sum = sum.add(noise(p.mul(period), float(period)).mul(amplitude));
    weight += amplitude;
    amplitude *= gain;
  }
  return sum.div(weight);
}

export function createNoise(renderer: WebGPURenderer, size = 512): { readonly texture: Texture; readonly dispose: () => void } {
  const target = new RenderTarget(size, size, { type: UnsignedByteType, format: RGBAFormat, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping });
  const material = new NodeMaterial();
  material.depthTest = false;
  material.fragmentNode = vector(Fn(() => {
    const p = uv().toVar();
    const waves = octaves(gradientNoise, p, 5, 6).mul(0.95).add(0.5);
    const billows = octaves(cellNoise, p, 7, 4, 0.52);
    const grain = octaves(gradientNoise, p, 48, 3, 0.7).mul(0.9).add(0.5);
    const fibres = abs(octaves(gradientNoise, p, 4, 6, 0.62)).mul(2.6).oneMinus();
    return vec4(waves, billows, grain, fibres).clamp(0, 1);
  })());
  const quad = new QuadMesh(material);
  const previous = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  quad.render(renderer);
  renderer.setRenderTarget(previous);
  material.dispose();
  target.texture.anisotropy = 4;
  return { texture: target.texture, dispose: () => { target.dispose(); } };
}
