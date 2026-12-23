/**
 * Three cloud layers at the heights of the data (low, middle, high). Each is a curved sheet with a
 * thickness: the light it lets through is measured towards the sun, which gives lit edges and grey bases
 * without the cost of a volume. The same field casts the shadows on the ground.
 */
import { Vector2, Vector3, type Texture } from "three/webgpu";
import { Fn, exp, float, max, mix, smoothstep, sqrt, texture, uniform, vec2, type N, type U } from "../tsl";
import { CLOUD_LAYERS } from "../look";
import { PLANET_RADIUS } from "./model";

export type LayerName = keyof typeof CLOUD_LAYERS;
export const LAYER_NAMES = ["high", "mid", "low"] as const satisfies readonly LayerName[];

interface Layer {
  readonly name: LayerName;
  readonly cover: U<number>;
  readonly drift: U<Vector2>;
  readonly light: U<Vector3>;
}

export class Clouds {
  readonly layers: readonly Layer[] = LAYER_NAMES.map((name) => ({ name, cover: uniform(0), drift: uniform(new Vector2()), light: uniform(new Vector3()) }));
  readonly ambient = uniform(new Vector3());
  /** Direction towards the source of light, sun or moon. */
  readonly source = uniform(new Vector3(0, 1, 0));
  private readonly noise: Texture;

  constructor(noise: Texture) {
    this.noise = noise;
  }

  layer(name: LayerName): Layer {
    const found = this.layers.find((l) => l.name === name);
    if (!found) throw new Error(`Unknown cloud layer ${name}`);
    return found;
  }

  /** Optical thickness of a layer at a point of it, in kilometres. */
  private thickness(layer: Layer, p: N, detail: boolean): N {
    const look = CLOUD_LAYERS[layer.name];
    const q = p.add(layer.drift).div(look.periodKm).mul(vec2(1, look.stretch)).toVar();
    const large = texture(this.noise, q);
    const base = layer.name === "low" ? large.r.mul(0.62).add(large.g.mul(0.38)) : layer.name === "mid" ? large.r.mul(0.5).add(texture(this.noise, q.mul(5.3)).g.mul(0.5)) : large.a.mul(0.55).add(large.r.mul(0.45));
    const fine = detail ? texture(this.noise, q.mul(6.1).add(0.37)) : undefined;
    const field = fine ? base.sub((layer.name === "high" ? fine.a : fine.g).oneMinus().mul(0.16)).add(0.05) : base;
    // The noise is roughly normal around 0.5: this maps the covered fraction to its threshold.
    const threshold = mix(float(0.86), float(0.2), layer.cover);
    return smoothstep(threshold, threshold.add(look.softness), field).mul(look.opacity).mul(smoothstep(0, 0.06, layer.cover));
  }

  /** Colour (premultiplied) and transmittance of all the layers along a direction. */
  along(dir: N, background: N, detail = true): N {
    return Fn(() => {
      const result = background.toVar();
      const up = max(dir.y, 0.004).toVar();
      const cosSource = dir.dot(this.source).toVar();
      for (const layer of this.layers) {
        const look = CLOUD_LAYERS[layer.name];
        const h = look.heightKm;
        const distance = up.mul(-PLANET_RADIUS).add(sqrt(up.mul(up).mul(PLANET_RADIUS ** 2).add(2 * PLANET_RADIUS * h + h * h))).toVar();
        const p = dir.xz.mul(distance).toVar();
        const tau = this.thickness(layer, p, detail).toVar();
        const towards = this.source.xz.div(max(this.source.y, 0.18)).mul(h * 0.055);
        const shade = this.thickness(layer, p.add(towards), false).toVar();
        const alpha = exp(tau.negate().mul(1.25)).oneMinus();
        // Light through the cloud: thin edges glow around the sun, thick cores go grey.
        const through = exp(tau.mul(0.35).add(shade.mul(0.65)).negate()).mul(0.72).add(0.2);
        const g = 0.72;
        const forward = float((1 - g * g) * 0.0796).div(cosSource.mul(-2 * g).add(1 + g * g).pow(1.5));
        const phase = forward.mul(exp(tau.mul(-0.9))).mul(0.8).add(0.16);
        const lit = layer.light.mul(through).mul(phase).add(this.ambient.mul(tau.mul(0.07).oneMinus().clamp(0.55, 1)).mul(0.24));
        const haze = exp(distance.mul(layer.name === "high" ? -0.004 : -0.011));
        const seen = alpha.mul(haze).mul(smoothstep(0.004, 0.05, dir.y));
        result.assign(mix(result, lit, seen));
      }
      return result;
    })();
  }

  /** Fraction of the direct light that reaches a point of the ground, in metres. */
  shadow(positionM: N): N {
    let light: N = float(1);
    for (const layer of this.layers) {
      const h = CLOUD_LAYERS[layer.name].heightKm;
      const p = positionM.xz.mul(0.001).add(this.source.xz.div(max(this.source.y, 0.12)).mul(h));
      light = light.mul(exp(this.thickness(layer, p, false).mul(-0.55)));
    }
    return light;
  }
}
