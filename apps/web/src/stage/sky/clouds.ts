/** State of the clouds: how much of each layer there is, where the wind has taken it, and its light. */
import { Vector2, Vector3 } from "three/webgpu";
import { uniform, type U } from "../tsl";

export const LAYER_NAMES = ["high", "mid", "low"] as const;
export type LayerName = (typeof LAYER_NAMES)[number];

interface Layer {
  readonly name: LayerName;
  /** Covered fraction, 0 to 1. */
  readonly cover: U<number>;
  /** Kilometres to add to a position to find its cloud. */
  readonly drift: U<Vector2>;
  readonly light: U<Vector3>;
}

export class Clouds {
  readonly layers: readonly Layer[] = LAYER_NAMES.map((name) => ({ name, cover: uniform(0), drift: uniform(new Vector2()), light: uniform(new Vector3()) }));
  /** Irradiance of the sky. */
  readonly ambient = uniform(new Vector3());
  /** Light that the ground sends back up: it warms the bases. */
  readonly bounce = uniform(new Vector3());
  /** Extinction of the air per kilometre at the height of the clouds. */
  readonly air = uniform(0.02);
  /** Direction towards the source of light, sun or moon. */
  readonly source = uniform(new Vector3(0, 1, 0));

  layer(name: LayerName): Layer {
    const found = this.layers.find((l) => l.name === name);
    if (!found) throw new Error(`Unknown cloud layer ${name}`);
    return found;
  }
}
