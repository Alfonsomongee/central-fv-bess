/** One paint per material name of the models, shared by every piece of equipment. */
import { DoubleSide, MeshStandardNodeMaterial, type Material } from "three/webgpu";
import { LAMP, PAINT, SOIL, type PaintName } from "../look";
import { PLACE } from "../instances";
import type { SkyLight } from "../sky/SkyLight";
import { attribute, float, max, mix, normalWorld, positionGeometry, positionWorld, scalar, smoothstep, texture, vec2, vec3, vector, vertexColor, type N } from "../tsl";
import type { Lamps } from "./lamps";

/** Names used by the first models, before the ones of the second contract. */
const ALIASES: Readonly<Record<string, PaintName>> = { "container-shell": "painted-steel", "transformer-tank": "painted-dark", "rack-body": "painted-dark", coolant: "copper" };

export function paintName(name: string): PaintName {
  if (name in PAINT) return name as PaintName;
  const alias = ALIASES[name];
  if (!alias) throw new Error(`The model uses an unknown material: ${name}`);
  return alias;
}

export class Paints {
  private readonly made = new Map<string, Material>();
  private readonly sky: SkyLight;
  private readonly lamps: Lamps;

  constructor(sky: SkyLight, lamps: Lamps) {
    this.sky = sky;
    this.lamps = lamps;
  }

  /** `tinted`: the geometry carries its tint and its baked occlusion in the vertex colour. */
  get(name: string, tinted: boolean): Material {
    const paint = paintName(name);
    const key = `${paint}:${String(tinted)}`;
    const found = this.made.get(key);
    if (found) return found;
    const material = this.make(paint, tinted);
    this.made.set(key, material);
    return material;
  }

  /** The same paint on a shell that rises and fades. One per opening: the caller gives its movement. */
  lifted(name: string, tinted: boolean, lift: N, ghost: N): Material {
    const paint = paintName(name);
    const key = `lifted:${paint}:${String(tinted)}`;
    this.made.get(key)?.dispose();
    const material = this.make(paint, tinted);
    material.positionNode = vector(positionGeometry.add(attribute(PLACE, "vec4").xyz).add(vec3(0, lift, 0)));
    material.opacityNode = scalar(ghost);
    material.transparent = true;
    material.depthWrite = false;
    this.made.set(key, material);
    return material;
  }

  dispose(): void {
    for (const m of this.made.values()) m.dispose();
  }

  private make(name: PaintName, tinted: boolean): MeshStandardNodeMaterial {
    const look = PAINT[name];
    const { sky, lamps } = this;
    const m = new MeshStandardNodeMaterial();
    const place = attribute(PLACE, "vec4");
    m.positionNode = vector(positionGeometry.add(place.xyz));
    const at = positionWorld;
    const vertex = tinted ? vertexColor() : null;
    const wear = texture(sky.noise, vec2(at.x.add(at.y), at.z.sub(at.y)).mul(0.23));
    const base: N = vec3(...look.colour).mul(vertex ? vertex.rgb : float(1));
    // Dust lies on what faces up and splashes the foot of everything.
    const lying = smoothstep(0.35, 0.95, normalWorld.y).mul(0.5);
    const foot = smoothstep(0.9, 0, positionGeometry.y).mul(0.32);
    const dust = max(lying, foot).mul(wear.b.mul(0.9).add(0.35)).mul(look.dust).clamp(0, 0.6).toVar();
    const colour = mix(base.mul(wear.r.mul(0.16).add(0.92)), vec3(...SOIL.earthPale), dust).toVar();
    m.colorNode = vector(colour);
    m.metalnessNode = scalar(float(look.metalness).mul(dust.oneMinus()));
    m.roughnessNode = scalar(mix(float(look.roughness), float(0.92), dust.mul(1.4).clamp(0, 1)));
    if (vertex) m.aoNode = scalar(vertex.a);
    m.receivedShadowNode = ((shadow: N) => shadow.mul(sky.shadow(at))) as never;
    const lamplight = lamps.at(at, normalWorld).mul(colour).mul(vertex ? vertex.a : float(1)).mul(1 / Math.PI);
    m.emissiveNode = vector(look.glow > 0 ? lamplight.add(vec3(...(name === "lamp" || name === "window-glass" ? LAMP.colour : look.colour)).mul(look.glow).mul(name.startsWith("pilot") ? lamps.power.mul(0.85).add(0.15) : lamps.power)) : lamplight);
    if (name === "window-glass") m.envMapIntensity = 1.4;
    m.side = DoubleSide;
    return m;
  }
}
