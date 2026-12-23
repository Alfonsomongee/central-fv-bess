/**
 * The sky on the GPU: a small table of the clear-sky radiance in every direction, integrated with the
 * tables of `model.ts` for the sun and the moon at once, and redrawn only when they move.
 */
import {
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  NodeMaterial,
  QuadMesh,
  RGBAFormat,
  RenderTarget,
  RepeatWrapping,
  Vector3,
  type WebGPURenderer,
} from "three/webgpu";
import {
  MIE_ALBEDO,
  MIE_G,
  MIE_SCALE_KM,
  MULTI_SIZE,
  OZONE,
  PLANET_RADIUS,
  RAYLEIGH,
  RAYLEIGH_SCALE_KM,
  TOP_RADIUS,
  TRANSMITTANCE_SIZE,
  VIEW_HEIGHT,
  type AtmosphereTables,
} from "./model";
import { SKY_CHROMA } from "../look";
import { Fn, If, Loop, abs, acos, atan, cos, dot, exp, float, max, mix, sign, sin, sqrt, texture, uniform, uv, vec2, vec3, vec4, vector, type N } from "../tsl";

const STEPS = 28;
const PI = Math.PI;

function halfTexture(data: Float32Array, width: number, height: number): DataTexture {
  const half = new Uint16Array(data.length);
  for (let i = 0; i < data.length; i++) half[i] = DataUtils.toHalfFloat(data[i] ?? 0);
  const map = new DataTexture(half, width, height, RGBAFormat, HalfFloatType);
  map.minFilter = LinearFilter;
  map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

/** Direction (unit vector) to table coordinates: absolute azimuth, elevation dense at the horizon. */
export const skyUv = (dir: N): N => {
  const elevation = float(PI / 2).sub(acos(dir.y.clamp(-1, 1)));
  const v = sign(elevation).mul(sqrt(abs(elevation).div(PI / 2))).mul(0.5).add(0.5);
  return vec2(atan(dir.z, dir.x).div(2 * PI).add(0.5), v);
};

export class SkyView {
  readonly target: RenderTarget;
  readonly sunDirection = uniform(new Vector3(0, 1, 0));
  readonly moonDirection = uniform(new Vector3(0, -1, 0));
  readonly sunIrradiance = uniform(new Vector3());
  readonly moonIrradiance = uniform(new Vector3());
  private readonly mieExtinction = uniform(0.08);
  private readonly quad: QuadMesh;
  private readonly material = new NodeMaterial();
  private transmittance: DataTexture;
  private multi: DataTexture;
  private readonly transmittanceNode: N & { value: DataTexture };
  private readonly multiNode: N & { value: DataTexture };

  constructor(tables: AtmosphereTables) {
    this.target = new RenderTarget(256, 160, { type: HalfFloatType, depthBuffer: false });
    this.target.texture.wrapS = RepeatWrapping;
    this.target.texture.generateMipmaps = false;
    this.transmittance = halfTexture(tables.transmittance, TRANSMITTANCE_SIZE.width, TRANSMITTANCE_SIZE.height);
    this.multi = halfTexture(tables.multiScattering, MULTI_SIZE.width, MULTI_SIZE.height);
    this.transmittanceNode = texture(this.transmittance) as N & { value: DataTexture };
    this.multiNode = texture(this.multi) as N & { value: DataTexture };
    this.mieExtinction.value = tables.mieExtinction;
    const { material } = this;
    material.depthTest = false;
    material.depthWrite = false;
    material.fragmentNode = vector(this.integrate());
    this.quad = new QuadMesh(material);
  }

  /** Radiance of the clear sky towards a unit direction node, below the horizon included (ground haze). */
  radiance(dir: N): N {
    return texture(this.target.texture, skyUv(dir)).level(0).rgb;
  }

  setTables(tables: AtmosphereTables): void {
    const swap = (old: DataTexture, node: N & { value: DataTexture }, data: Float32Array, size: { width: number; height: number }) => {
      const next = halfTexture(data, size.width, size.height);
      node.value = next;
      old.dispose();
      return next;
    };
    this.transmittance = swap(this.transmittance, this.transmittanceNode, tables.transmittance, TRANSMITTANCE_SIZE);
    this.multi = swap(this.multi, this.multiNode, tables.multiScattering, MULTI_SIZE);
    this.mieExtinction.value = tables.mieExtinction;
  }

  render(renderer: WebGPURenderer): void {
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    this.quad.render(renderer);
    renderer.setRenderTarget(previous);
  }

  dispose(): void {
    this.target.dispose();
    this.transmittance.dispose();
    this.multi.dispose();
    this.material.dispose();
  }

  private integrate(): N {
    const horizonKm = Math.sqrt(TOP_RADIUS ** 2 - PLANET_RADIUS ** 2);
    const toTop = (r: N, mu: N): N => r.negate().mul(mu).add(sqrt(max(r.mul(r).mul(mu.mul(mu).sub(1)).add(TOP_RADIUS ** 2), 0)));

    const visibility = Fn(([r, mu]: [N, N]) => {
      const horizon = sqrt(max(float(1).sub(float(PLANET_RADIUS).div(r).pow(2)), 0)).negate();
      const soft = mu.sub(horizon).div(0.009).add(0.5).clamp(0, 1);
      const m = max(mu, horizon.add(1e-4));
      const rho = sqrt(max(r.mul(r).sub(PLANET_RADIUS ** 2), 0));
      const d = toTop(r, m);
      const dMin = float(TOP_RADIUS).sub(r);
      const u = d.sub(dMin).div(rho.add(horizonKm).sub(dMin));
      return this.transmittanceNode.sample(vec2(u, rho.div(horizonKm))).level(0).rgb.mul(soft);
    });

    const multiple = Fn(([r, mu]: [N, N]) => {
      const u = sign(mu).mul(sqrt(abs(mu))).mul(0.5).add(0.5);
      const v = sqrt(r.sub(PLANET_RADIUS).div(TOP_RADIUS - PLANET_RADIUS).clamp(0, 1));
      return this.multiNode.sample(vec2(u, v)).level(0).rgb;
    });

    return Fn(() => {
      const coordinates = uv();
      const s = coordinates.y.mul(2).sub(1);
      const elevation = sign(s).mul(s.mul(s)).mul(PI / 2);
      const azimuth = coordinates.x.sub(0.5).mul(2 * PI);
      const dir = vec3(cos(elevation).mul(cos(azimuth)), sin(elevation), cos(elevation).mul(sin(azimuth))).toVar();
      const r = float(PLANET_RADIUS + VIEW_HEIGHT);
      const mu = dir.y;
      const length = toTop(r, mu).toVar();
      const disc = r.mul(r).mul(mu.mul(mu).sub(1)).add(PLANET_RADIUS ** 2);
      If(disc.greaterThan(0).and(mu.lessThan(0)), () => {
        length.assign(r.negate().mul(mu).sub(sqrt(disc)));
      });

      const phases = (cosine: N): N => {
        const rayleigh = cosine.mul(cosine).add(1).mul(3 / (16 * PI));
        const g = MIE_G;
        const mie = cosine
          .mul(cosine)
          .add(1)
          .mul((3 * (1 - g * g)) / (8 * PI * (2 + g * g)))
          .div(cosine.mul(-2 * g).add(1 + g * g).pow(1.5));
        return vec2(rayleigh, mie);
      };
      const cosSun = dot(dir, this.sunDirection).toVar();
      const cosMoon = dot(dir, this.moonDirection).toVar();
      const phaseSun = phases(cosSun).toVar();
      const phaseMoon = phases(cosMoon).toVar();
      const through = vec3(1).toVar();
      const light = vec3(0).toVar();
      const previous = float(0).toVar();
      Loop(STEPS, ({ i }) => {
        const end = length.mul(i.toFloat().add(1).div(STEPS).pow(2)).toVar();
        const dt = end.sub(previous).toVar();
        const t = previous.add(dt.mul(0.5)).toVar();
        previous.assign(end);
        const rs = sqrt(r.mul(r).add(t.mul(t)).add(r.mul(mu).mul(t).mul(2))).toVar();
        const h = rs.sub(PLANET_RADIUS);
        const scatterR = vec3(...RAYLEIGH).mul(exp(h.div(-RAYLEIGH_SCALE_KM))).toVar();
        const mie = exp(h.div(-MIE_SCALE_KM)).mul(this.mieExtinction).toVar();
        const scatterM = mie.mul(MIE_ALBEDO).toVar();
        const ozone = vec3(...OZONE).mul(max(float(1).sub(abs(h.sub(25)).div(15)), 0));
        const extinction = scatterR.add(mie).add(ozone).add(1e-9).toVar();
        const step = exp(extinction.mul(dt).negate()).toVar();
        const source = (direction: N, cosine: N, phase: N, irradiance: N): N => {
          const muS = r.mul(direction.y).add(t.mul(cosine)).div(rs);
          return visibility(rs, muS)
            .mul(scatterR.mul(phase.x).add(scatterM.mul(phase.y)))
            .add(multiple(rs, muS).mul(scatterR.add(scatterM)))
            .mul(irradiance);
        };
        const inScatter = source(this.sunDirection, cosSun, phaseSun, this.sunIrradiance).add(
          source(this.moonDirection, cosMoon, phaseMoon, this.moonIrradiance),
        );
        light.addAssign(through.mul(inScatter).mul(vec3(1).sub(step)).div(extinction));
        through.mulAssign(step);
      });
      const grey = dot(light, vec3(0.2126, 0.7152, 0.0722));
      return vec4(max(mix(vec3(grey), light, SKY_CHROMA), 0), 1);
    })();
  }
}
