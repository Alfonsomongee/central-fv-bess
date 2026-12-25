/**
 * Photographed surfaces: earth, dry grass, gravel, bark and leaves. The picture does not wait for them; it
 * is drawn first with its plain colours, and the grain fades in when the files arrive.
 */
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGBAFormat, RepeatWrapping, SRGBColorSpace, UnsignedByteType, type Texture, type WebGPURenderer } from "three/webgpu";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import { ASSET_WAIT_MS, fetchArrayBuffer } from "../../data/http";
import { SURFACE } from "../look";
import { dFdx, dFdy, float, mix, smoothstep, texture, uniform, vec2, vec3, type N, type U } from "../tsl";

const GROUND = ["earth", "dry_grass", "gravel"] as const;
export type GroundSurface = (typeof GROUND)[number];
const TREE = ["bark", "oak_leaf", "oak_impostor"] as const;
export type TreeSurface = (typeof TREE)[number];
type Surface = GroundSurface | TreeSurface;

const FOLDER: Readonly<Record<Surface, string>> = { earth: "textures", dry_grass: "textures", gravel: "textures", bark: "textures", oak_leaf: "flora", oak_impostor: "flora" };

function plain(rgba: readonly [number, number, number, number], colour: boolean): DataTexture {
  const t = new DataTexture(new Uint8Array(rgba), 1, 1, RGBAFormat, UnsignedByteType);
  t.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
  t.minFilter = t.magFilter = LinearFilter;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

interface Pair {
  readonly colour: N & { value: Texture };
  readonly normal: N & { value: Texture };
}

export interface GroundSample {
  /** Colour over its own mean: 1 changes nothing. */
  readonly tint: N;
  /** Slope of the surface along x and z. */
  readonly slope: N;
  /** 0 in the hollows, 1 on what stands out. */
  readonly height: N;
}

export class Surfaces {
  /** 0 until the ground textures arrive, 1 when they are in the picture. */
  readonly ground: U<number> = uniform(0);
  /** The same for the trees. */
  readonly trees: U<number> = uniform(0);
  private readonly pairs = new Map<Surface, Pair>();
  private readonly owned: Texture[] = [];

  constructor() {
    for (const name of [...GROUND, ...TREE]) {
      const leaf = name === "oak_impostor" || name === "oak_leaf";
      const colour = plain(leaf ? [70, 80, 45, 0] : [128, 128, 128, 255], true);
      const normal = plain([128, 128, 128, 128], false);
      this.owned.push(colour, normal);
      this.pairs.set(name, { colour: texture(colour) as Pair["colour"], normal: texture(normal) as Pair["normal"] });
    }
  }

  pair(name: Surface): Pair {
    const found = this.pairs.get(name);
    if (!found) throw new Error(`No such surface: ${name}`);
    return found;
  }

  /**
   * A surface over the plane of the ground. It is laid twice, turned and at another scale, and a slow noise
   * chooses between them, so its repeat is never seen.
   */
  over(name: GroundSurface, at: N, choice: N): GroundSample {
    const { colour, normal } = this.pair(name);
    const { periodM, height } = SURFACE[name];
    const lay = (period: number, turn: number) => {
      const c = Math.cos(turn);
      const s = Math.sin(turn);
      const p = at.xz.div(period);
      const uv = vec2(p.x.mul(c).sub(p.y.mul(s)), p.x.mul(s).add(p.y.mul(c))).toVar();
      const dx = dFdx(uv).toVar();
      const dy = dFdy(uv).toVar();
      // Packed for its codec: x in the colour and y in the alpha.
      const packed = normal.sample(uv).grad(dx, dy);
      const n = vec2(packed.x, packed.w).mul(2).sub(1);
      // The green of these maps points up the picture, which is down its second coordinate.
      const v = n.y.negate();
      return { colour: colour.sample(uv).grad(dx, dy).rgb, slope: vec2(n.x.mul(c).add(v.mul(s)), n.x.mul(s).negate().add(v.mul(c))) };
    };
    const a = lay(periodM, 0.31);
    const b = lay(periodM * 1.37, 2.17);
    const mean = colour.sample(vec2(0.5, 0.5)).level(12).rgb.max(0.004).toVar();
    const lumaA = a.colour.dot(vec3(0.3, 0.59, 0.11)).toVar();
    const lumaB = b.colour.dot(vec3(0.3, 0.59, 0.11)).toVar();
    // What stands out of either layer wins, so the seam follows the stones and not a gradient.
    const w = smoothstep(0.42, 0.58, choice.add(lumaB.sub(lumaA).mul(0.6))).toVar();
    const level = mean.dot(vec3(0.3, 0.59, 0.11));
    return {
      tint: mix(a.colour, b.colour, w).div(mix(mean, vec3(level), float(0.35))).toVar(),
      slope: mix(a.slope, b.slope, w).mul(height).toVar(),
      height: mix(lumaA, lumaB, w).div(level.mul(2)).clamp(0, 1).toVar(),
    };
  }

  async load(renderer: WebGPURenderer, base: string, which: "ground" | "trees"): Promise<void> {
    const loader = new KTX2Loader().setWorkerLimit(2).detectSupport(renderer);
    const parse = (data: ArrayBuffer): Promise<Texture> =>
      new Promise((resolve, reject) => {
        // A worker that breaks says nothing: the ground goes on without its grain.
        const wait = setTimeout(reject, ASSET_WAIT_MS, new Error("The texture was not decoded"));
        loader.parse(
          data,
          (texture) => {
            clearTimeout(wait);
            resolve(texture);
          },
          reject,
        );
      });
    const anisotropy = Math.min(8, renderer.getMaxAnisotropy());
    try {
      const names: readonly Surface[] = which === "ground" ? GROUND : TREE;
      const read = async (name: string, repeat: boolean): Promise<Texture> => {
        const t = await parse(await fetchArrayBuffer(`${base}place/${name}.ktx2`, { timeoutMs: ASSET_WAIT_MS }));
        if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
        t.minFilter = LinearMipmapLinearFilter;
        t.magFilter = LinearFilter;
        t.anisotropy = repeat ? anisotropy : 1;
        this.owned.push(t);
        return t;
      };
      const all = await Promise.all(names.map(async (name) => {
        const repeat = FOLDER[name] === "textures";
        const [colour, normal] = await Promise.all([read(`${FOLDER[name]}/${name}_color`, repeat), read(`${FOLDER[name]}/${name}_normal`, repeat)]);
        return { name, colour, normal };
      }));
      for (const { name, colour, normal } of all) {
        const pair = this.pair(name);
        pair.colour.value = colour;
        pair.normal.value = normal;
      }
      this[which].value = 1;
    } finally {
      loader.dispose();
    }
  }

  dispose(): void {
    for (const t of this.owned) t.dispose();
  }
}
