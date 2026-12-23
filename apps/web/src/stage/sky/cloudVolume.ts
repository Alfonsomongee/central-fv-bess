/**
 * The clouds as volumes. Marching them for every pixel of every frame is far too much for an integrated
 * GPU, but a cloud changes slowly and is far away: they are marched into a map of the whole sky, a strip
 * per frame, and into a map of their shadow on the ground. The picture, the reflections and the ground read
 * those maps, so they always agree on where the clouds are.
 */
import { ClampToEdgeWrapping, HalfFloatType, LinearFilter, NodeMaterial, QuadMesh, RGBAFormat, RedFormat, RenderTarget, RenderTarget3D, RepeatWrapping, UnsignedByteType, type Texture, type WebGPURenderer } from "three/webgpu";
import { CLOUDS } from "../look";
import { Fn, If, Loop, atan, cos, dot, exp, float, floor, fract, int, max, min, mix, mod, sin, smoothstep, sqrt, texture, texture3D, uniform, uv, vec2, vec3, vec4, vector, type N } from "../tsl";
import type { Clouds } from "./clouds";
import { PLANET_RADIUS } from "./model";

const VOLUME = 64;
/** Kilometres covered by the map of shadows, centred on the plant. */
export const SHADOW_SPAN_KM = 56; // check-no-domain-literals: allow (tamaño del mapa de sombras)

const hash3 = (p: N): N => {
  const q = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
  return fract(sin(q).mul(43758.5453));
};

function gradient3(p: N, period: number): N {
  const i = floor(p).toVar();
  const f = fract(p).toVar();
  const u = f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10)).toVar();
  const corner = (x: number, y: number, z: number): N => dot(hash3(mod(i.add(vec3(x, y, z)), period)).mul(2).sub(1), f.sub(vec3(x, y, z)));
  const face = (z: number): N => mix(mix(corner(0, 0, z), corner(1, 0, z), u.x), mix(corner(0, 1, z), corner(1, 1, z), u.x), u.y);
  return mix(face(0), face(1), u.z);
}

/** 1 at the centre of a billow, 0 at the creases between them. */
function billow3(p: N, period: number): N {
  const i = floor(p).toVar();
  const f = fract(p).toVar();
  const nearest = float(2).toVar();
  for (let z = -1; z <= 1; z++) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
    const o = vec3(x, y, z);
    const d = o.add(hash3(mod(i.add(o), period))).sub(f);
    nearest.assign(min(nearest, dot(d, d)));
  }
  return max(nearest.sqrt().oneMinus(), 0);
}

const remap = (x: N, a: N | number, b: N | number): N => x.sub(a).div(max(float(b).sub(a), 1e-3)).clamp(0, 1);

/** Seamless volume of noise: R large billows, G middle ones, B fine ones, A soft waves. */
function drawVolume(renderer: WebGPURenderer): RenderTarget3D {
  const target = new RenderTarget3D(VOLUME, VOLUME, VOLUME, { type: UnsignedByteType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, generateMipmaps: false });
  const t = target.texture;
  t.wrapS = t.wrapT = RepeatWrapping;
  (t as unknown as { wrapR: number }).wrapR = RepeatWrapping;
  const depth = uniform(0);
  const material = new NodeMaterial();
  material.fragmentNode = vector(
    Fn(() => {
      const p = vec3(uv(), depth).toVar();
      const waves = gradient3(p.mul(4), 4).add(gradient3(p.mul(8), 8).mul(0.5)).add(gradient3(p.mul(16), 16).mul(0.25)).toVar();
      const soft = waves.mul(0.62).add(0.5).clamp(0, 1).toVar();
      const w4 = billow3(p.mul(4), 4).toVar();
      const w8 = billow3(p.mul(8), 8).toVar();
      const w16 = billow3(p.mul(16), 16).toVar();
      const large = w4.mul(0.625).add(w8.mul(0.25)).add(w16.mul(0.125));
      const mid = w8.mul(0.65).add(w16.mul(0.35));
      return vec4(remap(soft, large.oneMinus().mul(0.62), 1), mid, w16, soft);
    })(),
  );
  const quad = new QuadMesh(material);
  const before = renderer.getRenderTarget();
  for (let k = 0; k < VOLUME; k++) {
    depth.value = (k + 0.5) / VOLUME;
    renderer.setRenderTarget(target, k);
    quad.render(renderer);
  }
  renderer.setRenderTarget(before);
  material.dispose();
  return target;
}

export interface CloudMapSize {
  readonly width: number;
  readonly height: number;
  readonly strips: number;
  readonly steps: number;
}

export class CloudMaps {
  private readonly volume: RenderTarget3D;
  /** Two finished maps that the picture blends, and one being drawn. */
  private readonly maps: RenderTarget[];
  private readonly shadowMap: RenderTarget;
  private readonly quad: QuadMesh;
  private readonly shadowQuad: QuadMesh;
  private readonly from: N;
  private readonly to: N;
  private readonly shade: N;
  private readonly blend = uniform(1);
  private readonly gainFrom = uniform(1);
  private readonly gainTo = uniform(1);
  private readonly strip = uniform(0);
  private readonly turn = uniform(0);
  private readonly exposures = [1, 1, 1];
  private readonly size: CloudMapSize;
  private readonly noise: Texture;
  private readonly clouds: Clouds;
  private next = 0;
  /** Index of the map being drawn, and of the two that the picture blends. */
  private drawing = 0;
  private start = 1;
  private goal = 1;

  constructor(renderer: WebGPURenderer, clouds: Clouds, noise: Texture, size: CloudMapSize) {
    this.clouds = clouds;
    this.noise = noise;
    this.size = size;
    this.volume = drawVolume(renderer);
    const map = () => {
      const t = new RenderTarget(size.width, size.height, { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, generateMipmaps: false });
      t.texture.wrapS = RepeatWrapping;
      t.texture.wrapT = ClampToEdgeWrapping;
      return t;
    };
    this.maps = [map(), map(), map()];
    this.shadowMap = new RenderTarget(512, 512, { type: UnsignedByteType, format: RedFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, generateMipmaps: false });
    this.from = texture(this.maps[0]?.texture as Texture);
    this.to = texture(this.maps[0]?.texture as Texture);
    this.shade = texture(this.shadowMap.texture);
    const material = new NodeMaterial();
    material.fragmentNode = vector(this.march());
    this.quad = new QuadMesh(material);
    const shadows = new NodeMaterial();
    shadows.fragmentNode = vector(this.marchShadow());
    this.shadowQuad = new QuadMesh(shadows);
  }

  /** Colour of the clouds along a direction, already multiplied by what they cover, and what they let through. */
  along(dir: N): N {
    // More rows near the horizon, where the clouds pile up.
    return this.read(vec2(atan(dir.z, dir.x).div(2 * Math.PI).add(0.5), sqrt(max(dir.y, 0))));
  }

  /** The same for the picture: finer billows than the map holds, and its grain averaged out. */
  detailed(dir: N): N {
    return Fn(() => {
      const up = max(dir.y, 0.02);
      const p = dir.xz.div(up).toVar();
      const near = smoothstep(0.03, 0.2, dir.y);
      const fine = texture(this.noise, p.mul(0.33)).toVar();
      const finer = texture(this.noise, p.mul(1.1).add(0.3));
      const bend = vec2(fine.r.sub(0.5).add(finer.g.sub(0.5).mul(0.5)), fine.g.sub(0.5).add(finer.r.sub(0.5).mul(0.5)));
      const at = vec2(atan(dir.z, dir.x).div(2 * Math.PI).add(0.5), sqrt(max(dir.y, 0))).add(bend.mul(vec2(0.0042, 0.013)).mul(near)).toVar();
      const texel = vec2(0.75 / this.size.width, 0.75 / this.size.height);
      return this.read(at.add(texel.mul(vec2(1, 0.4)))).add(this.read(at.add(texel.mul(vec2(-0.4, 1))))).add(this.read(at.add(texel.mul(vec2(-1, -0.4))))).add(this.read(at.add(texel.mul(vec2(0.4, -1))))).mul(0.25);
    })();
  }

  private read(at: N): N {
    const a = this.from.sample(at).level(0);
    const b = this.to.sample(at).level(0);
    return mix(vec4(a.rgb.mul(this.gainFrom), a.a), vec4(b.rgb.mul(this.gainTo), b.a), this.blend);
  }

  /** Share of the direct light that reaches a point of the ground, in metres. */
  shadow(positionM: N): N {
    const at = positionM.xz.div(SHADOW_SPAN_KM * 1000).add(0.5);
    return this.shade.sample(at).level(0).r;
  }

  /** Draws the whole sky at once: for the first frame, and for a cut to another moment. */
  drawAll(renderer: WebGPURenderer, exposure: number): void {
    this.next = 0;
    for (let i = 0; i < this.size.strips; i++) this.step(renderer, exposure);
    this.start = this.goal;
    this.show();
  }

  /** Strips left until the picture is only what the clouds are now: what is half drawn, a whole map, and its blend. */
  get stripsToSettle(): number {
    const { strips } = this.size;
    return ((strips - this.next) % strips) + 2 * strips;
  }

  /** Draws one strip of the next map. Returns whether a map was completed. */
  step(renderer: WebGPURenderer, exposure: number): boolean {
    const target = this.maps[this.drawing];
    if (!target) return false;
    const { width, height, strips } = this.size;
    const rows = height / strips;
    if (this.next === 0) {
      this.exposures[this.drawing] = exposure;
      this.turn.value = (this.turn.value + 0.618) % 1;
      this.drawShadow(renderer);
    }
    const before = renderer.getRenderTarget();
    const clear = renderer.autoClear;
    renderer.autoClear = false;
    this.strip.value = this.next / strips;
    target.viewport.set(0, this.next * rows, width, rows);
    target.scissor.set(0, this.next * rows, width, rows);
    target.scissorTest = true;
    renderer.setRenderTarget(target);
    this.quad.render(renderer);
    renderer.setRenderTarget(before);
    renderer.autoClear = clear;
    this.next += 1;
    this.blend.value = Math.min(1, this.next / strips);
    if (this.next < strips) return false;
    this.next = 0;
    // The map just drawn becomes the goal of the blend; the one that was the goal, its start.
    this.start = this.goal;
    this.goal = this.drawing;
    this.drawing = [0, 1, 2].find((i) => i !== this.start && i !== this.goal) ?? 0;
    this.show();
    return true;
  }

  private show(): void {
    (this.from as unknown as { value: Texture }).value = this.maps[this.start]?.texture as Texture;
    (this.to as unknown as { value: Texture }).value = this.maps[this.goal]?.texture as Texture;
    this.blend.value = 0;
  }

  /** Colours keep the exposure they were drawn with; the picture asks for the one of now. */
  expose(exposure: number): void {
    this.gainFrom.value = exposure / (this.exposures[this.start] ?? exposure);
    this.gainTo.value = exposure / (this.exposures[this.goal] ?? exposure);
  }

  dispose(): void {
    this.volume.dispose();
    for (const m of this.maps) m.dispose();
    this.shadowMap.dispose();
    (this.quad.material as NodeMaterial).dispose();
    (this.shadowQuad.material as NodeMaterial).dispose();
  }

  private drawShadow(renderer: WebGPURenderer): void {
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(this.shadowMap);
    this.shadowQuad.render(renderer);
    renderer.setRenderTarget(before);
  }

  private volumeAt(p: N): N {
    return texture3D(this.volume.texture, p).level(0);
  }

  /** Cumulus: extinction per kilometre at a point, `h` being its height inside the layer, 0 to 1. */
  private low(p: N, h: N, fine: boolean): N {
    const look = CLOUDS.low;
    const layer = this.clouds.layer("low");
    const at = p.xz.add(layer.drift);
    const wide = texture(this.noise, at.div(look.gatherKm)).level(0);
    const field = wide.r.mul(0.72).add(wide.g.mul(0.28));
    const threshold = mix(float(0.74), float(0.2), layer.cover);
    const local = smoothstep(threshold.sub(0.05), threshold.add(0.24), field).toVar();
    const top = mix(float(0.3), float(1), local);
    const profile = smoothstep(0, 0.09, h).mul(smoothstep(top, top.mul(0.42), h));
    const q = vec3(at.x, p.y, at.y).toVar();
    const shape = this.volumeAt(q.div(look.billowKm));
    const body = remap(shape.r.mul(profile), local.mul(0.86).oneMinus(), 1).toVar();
    if (!fine) return body.mul(look.extinction);
    const grain = this.volumeAt(q.div(look.billowKm * 0.21));
    const bite = grain.g.mul(0.62).add(grain.b.mul(0.38)).oneMinus();
    // Wisps at the base, cauliflower at the top.
    const edge = mix(bite.oneMinus(), bite, smoothstep(0.05, 0.3, h)).mul(0.42);
    return remap(body, edge.mul(body.oneMinus()), 1).mul(look.extinction);
  }

  /** Altocumulus: a thin sheet of small cells. */
  private mid(p: N, h: N): N {
    const look = CLOUDS.mid;
    const layer = this.clouds.layer("mid");
    const at = p.xz.add(layer.drift);
    const wide = texture(this.noise, at.div(look.gatherKm).add(0.41)).level(0);
    const threshold = mix(float(0.76), float(0.2), layer.cover);
    const local = smoothstep(threshold.sub(0.08), threshold.add(0.3), wide.r.mul(0.8).add(wide.g.mul(0.2)));
    const shape = this.volumeAt(vec3(at.x, p.y, at.y).div(look.billowKm).mul(vec3(1, 1.6, 0.72)));
    const profile = smoothstep(0, 0.25, h).mul(smoothstep(1, 0.4, h));
    return remap(shape.r.mul(0.55).add(shape.g.mul(0.45)).mul(profile), local.mul(0.9).oneMinus(), 1).mul(look.extinction);
  }

  /** Cirrus: optical thickness of fibres combed by the wind aloft, bent and gathered in patches. */
  private high(xz: N): N {
    const look = CLOUDS.high;
    const layer = this.clouds.layer("high");
    const at = xz.add(layer.drift).toVar();
    const slow = texture(this.noise, at.div(118)).level(0).toVar();
    const bent = at.add(vec2(slow.r, slow.b).sub(0.5).mul(34)).toVar();
    const along = bent.x.mul(0.82).add(bent.y.mul(0.57));
    const across = bent.y.mul(0.82).sub(bent.x.mul(0.57));
    const fibre = texture(this.noise, vec2(along.div(150), across.div(46))).level(0).a.mul(0.6).add(texture(this.noise, vec2(along.div(52), across.div(15))).level(0).a.mul(0.4));
    const patch = smoothstep(layer.cover.mul(-0.6).add(0.66), layer.cover.mul(-0.5).add(0.96), slow.g.mul(0.55).add(texture(this.noise, at.div(47)).level(0).r.mul(0.6)));
    return patch.mul(smoothstep(0.32, 0.8, fibre).mul(0.9).add(0.1)).mul(look.thickness).mul(smoothstep(0, 0.08, layer.cover));
  }

  private distanceTo(up: N, heightKm: number): N {
    return up.mul(-PLANET_RADIUS).add(sqrt(up.mul(up).mul(PLANET_RADIUS ** 2).add(2 * PLANET_RADIUS * heightKm + heightKm * heightKm)));
  }

  private march(): N {
    const { clouds } = this;
    const { source, ambient, bounce, air } = clouds;
    const lobe = (c: N, g: number): N => float((1 - g * g) / (4 * Math.PI)).div(c.mul(-2 * g).add(1 + g * g).pow(1.5));
    return Fn(() => {
      const u = uv();
      const v = u.y.div(this.size.strips).add(this.strip).toVar();
      const y = max(v.mul(v), 0.002).toVar();
      const angle = u.x.sub(0.5).mul(2 * Math.PI);
      const flat = sqrt(float(1).sub(y.mul(y)));
      const dir = vec3(cos(angle).mul(flat), y, sin(angle).mul(flat)).toVar();
      const c = dot(dir, source).toVar();
      // Light scattered many times loses its direction: wider lobes with weaker extinction.
      const phases = [lobe(c, 0.8).mul(0.62).add(lobe(c, -0.12).mul(0.38)), lobe(c, 0.42), lobe(c, 0.14)].map((p) => p.toVar());
      const scatter = (tau: N): N => phases.reduce((sum: N, p, i) => sum.add(p.mul(exp(tau.mul(-(0.36 ** i))).mul(0.6 ** i))), float(0));
      const dither = fract(fract(dot(floor(vec2(u.x.mul(this.size.width), v.mul(this.size.height))), vec2(0.06711056, 0.00583715))).mul(52.9829189).add(this.turn)).toVar();
      const colour = vec3(0).toVar();
      const through = float(1).toVar();
      const pointAt = (t: N): N => vec3(dir.x.mul(t), y.mul(t).add(t.mul(t).mul(flat.mul(flat)).div(2 * PLANET_RADIUS)), dir.z.mul(t));

      const cumulus = clouds.layer("low");
      const low = CLOUDS.low;
      If(cumulus.cover.greaterThan(0.01), () => {
        const start = this.distanceTo(y, low.baseKm).toVar();
        const end = min(this.distanceTo(y, low.topKm), start.add(low.reachKm)).toVar();
        const dt = end.sub(start).div(this.size.steps).toVar();
        const light = vec3(0).toVar();
        const seen = float(1).toVar();
        Loop(this.size.steps, ({ i }) => {
          If(seen.greaterThan(0.015), () => {
            const p = pointAt(start.add(float(int(i)).add(dither).mul(dt))).toVar();
            const h = p.y.sub(low.baseKm).div(low.topKm - low.baseKm).clamp(0, 1).toVar();
            const sigma = this.low(p, h, true).toVar();
            If(sigma.greaterThan(0.02), () => {
              const tau = float(0).toVar();
              let reach = 0.06;
              for (let k = 0; k < 4; k++) {
                const q = p.add(source.mul(reach));
                tau.addAssign(this.low(q, q.y.sub(low.baseKm).div(low.topKm - low.baseKm), false).mul(reach * 1.1));
                reach *= 2.1;
              }
              const absorbed = exp(sigma.mul(dt).negate()).oneMinus().toVar();
              const direct = cumulus.light.mul(scatter(tau)).mul(CLOUDS.multiple);
              const sky = ambient.mul(h.mul(0.6).add(0.4)).mul(exp(sigma.mul(-0.03))).mul(0.3);
              const ground = bounce.mul(h.oneMinus().pow(1.5)).mul(0.16);
              light.addAssign(direct.add(sky).add(ground).mul(absorbed).mul(seen));
              seen.mulAssign(absorbed.oneMinus());
            });
          });
        });
        const haze = exp(start.mul(air.mul(-1)));
        colour.addAssign(light.mul(haze));
        through.mulAssign(seen.oneMinus().mul(haze).oneMinus());
      });

      const cells = clouds.layer("mid");
      const mid = CLOUDS.mid;
      If(cells.cover.greaterThan(0.01), () => {
        const start = this.distanceTo(y, mid.baseKm).toVar();
        const end = min(this.distanceTo(y, mid.topKm), start.add(mid.reachKm)).toVar();
        const steps = Math.max(5, Math.round(this.size.steps / 4));
        const dt = end.sub(start).div(steps).toVar();
        const light = vec3(0).toVar();
        const seen = float(1).toVar();
        Loop(steps, ({ i }) => {
          const p = pointAt(start.add(float(int(i)).add(dither).mul(dt))).toVar();
          const h = p.y.sub(mid.baseKm).div(mid.topKm - mid.baseKm).clamp(0, 1).toVar();
          const sigma = this.mid(p, h).toVar();
          If(sigma.greaterThan(0.01), () => {
            const q = p.add(source.mul(0.16));
            const tau = this.mid(q, q.y.sub(mid.baseKm).div(mid.topKm - mid.baseKm)).mul(0.3).add(sigma.mul(0.06));
            const absorbed = exp(sigma.mul(dt).negate()).oneMinus().toVar();
            light.addAssign(cells.light.mul(scatter(tau)).mul(CLOUDS.multiple).add(ambient.mul(0.22)).add(bounce.mul(0.05)).mul(absorbed).mul(seen));
            seen.mulAssign(absorbed.oneMinus());
          });
        });
        const haze = exp(start.mul(air.mul(-0.6)));
        colour.addAssign(light.mul(haze).mul(through));
        through.mulAssign(seen.oneMinus().mul(haze).oneMinus());
      });

      const fibres = clouds.layer("high");
      const far = this.distanceTo(y, CLOUDS.high.heightKm).toVar();
      const tau = this.high(dir.xz.mul(far)).mul(min(float(1).div(y), 3)).toVar();
      const covered = exp(tau.negate()).oneMinus().mul(exp(far.mul(air.mul(-0.35))));
      const ice = lobe(c, 0.74).mul(0.7).add(lobe(c, 0.1).mul(0.6)).add(0.02);
      colour.addAssign(fibres.light.mul(ice).add(ambient.mul(0.17)).mul(covered).mul(through));
      through.mulAssign(covered.oneMinus());

      // They thin out into the haze of the horizon.
      const rise = smoothstep(0.002, 0.03, y);
      return vec4(colour.mul(rise), mix(float(1), through, rise));
    })();
  }

  private marchShadow(): N {
    const { clouds } = this;
    return Fn(() => {
      const ground = uv().sub(0.5).mul(SHADOW_SPAN_KM).toVar();
      const up = max(clouds.source.y, 0.1);
      const slope = clouds.source.xz.div(up).toVar();
      const stretch = float(1).div(up).min(4);
      const point = (h: N): N => vec3(ground.x.add(slope.x.mul(h)), h, ground.y.add(slope.y.mul(h)));
      const tau = float(0).toVar();
      const { baseKm, topKm } = CLOUDS.low;
      const steps = 8;
      Loop(steps, ({ i }) => {
        const h = float(int(i)).add(0.5).div(steps);
        tau.addAssign(this.low(point(h.mul(topKm - baseKm).add(baseKm)), h, false).mul((topKm - baseKm) / steps).mul(stretch));
      });
      const mid = CLOUDS.mid;
      const thin = this.mid(point(float((mid.baseKm + mid.topKm) / 2)), float(0.45)).mul(mid.topKm - mid.baseKm).mul(stretch).mul(0.5);
      const ice = this.high(point(float(CLOUDS.high.heightKm)).xz).mul(0.6);
      // What a cloud scatters forward still arrives from the side of the sun.
      return vec4(exp(tau.mul(-0.22)).mul(exp(thin.mul(-0.5))).mul(exp(ice.negate())), 0, 0, 1);
    })();
  }
}

