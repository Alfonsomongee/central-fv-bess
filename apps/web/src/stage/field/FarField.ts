/**
 * The field seen from far away. Past a kilometre a tracker is narrower than a pixel and drawing 4.380 of
 * them only gives moiré, so each block becomes one sheet at the height of the axes. How much of each pixel
 * the panels cover, seen along this very line of sight, has a closed form: the same one as their shadow.
 */
import { BufferAttribute, BufferGeometry, Mesh, MeshBasicNodeMaterial } from "three/webgpu";
import { toScene } from "../../scene/frame";
import type { FieldLayout } from "../../data/layout";
import type { Relief } from "../ground/relief";
import type { Energy } from "../energy/Energy";
import { ENERGY, GLASS } from "../look";
import type { SkyLight } from "../sky/SkyLight";
import { Fn, abs, cameraPosition, float, max, min, mix, normalize, positionWorld, smoothstep, uniform, vec3, vec4, vector } from "../tsl";
import type { RowLight } from "./rows";

/** Metres over which the sheet takes over from the trackers. */
export const FAR_FIELD = { from: 430, to: 640 } as const;

/**
 * Share of those metres for a camera at a height over the ground. From the height of a mast the rows close up
 * much nearer than from the air, and they would break into arcs; at eye level the sheet would be seen from below.
 */
export function farFieldShare(heightM: number): number {
  const ease = (from: number, to: number) => {
    const u = Math.min(1, Math.max(0, (heightM - from) / (to - from)));
    return u * u * (3 - 2 * u);
  };
  return 1 - 0.45 * ease(6, 16) * (1 - ease(45, 90));
}

/** The blocks of the field as sheets at the height of the axes, that follow the ground. */
export function fieldSheet(layout: FieldLayout, relief: Relief, axisHeight: number): BufferGeometry {
  const position: number[] = [];
  const index: number[] = [];
  const steps = 16;
  for (const b of layout.pvBlocks) {
    const first = position.length / 3;
    for (let j = 0; j <= steps; j++) {
      for (let i = 0; i <= steps; i++) {
        const [x, z] = toScene(b.rect[0] - 1 + ((b.rect[2] - b.rect[0] + 2) * i) / steps, b.rect[1] - 1 + ((b.rect[3] - b.rect[1] + 2) * j) / steps);
        position.push(x, relief(x, z) + axisHeight, z);
        if (i < steps && j < steps) {
          const a = first + j * (steps + 1) + i;
          index.push(a, a + 1, a + steps + 1, a + 1, a + steps + 2, a + steps + 1);
        }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  geometry.setIndex(index);
  return geometry;
}

export class FarField {
  readonly mesh: Mesh;
  private readonly material: MeshBasicNodeMaterial;
  readonly share = uniform(1);

  constructor(layout: FieldLayout, relief: Relief, rows: RowLight, sky: SkyLight, energy: Energy, axisHeight: number) {
    const geometry = fieldSheet(layout, relief, axisHeight);
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    material.outputNode = vector(
      Fn(() => {
        const view = normalize(positionWorld.sub(cameraPosition)).toVar();
        const normal = vec3(rows.state.w.negate(), rows.state.z, 0).toVar();
        const facing = view.dot(normal).negate().toVar();
        const cover = rows.panelsAlong(positionWorld, view).value.toVar();
        const fresnel = float(GLASS.f0).add(float(1 - GLASS.f0).mul(max(facing, 0.001).oneMinus().pow(5)));
        const mirrored = view.reflect(normal);
        const sheen = sky.reflected(normalize(vec3(mirrored.x, max(abs(mirrored.y), 0.012), mirrored.z))).mul(min(fresnel, 0.92));
        const body = vec3(...GLASS.cell).mul(0.92).add(vec3(...GLASS.frame).mul(0.21)).add(vec3(...GLASS.dust).mul(sky.dust.mul(GLASS.dustCover)));
        const { light, wasted } = energy.onRow(positionWorld, float(0.5));
        const front = mix(body, vec3(...ENERGY.lost), wasted.mul(0.92)).mul(sky.diffuse(normal)).add(sheen.mul(wasted.mul(-0.72).add(1))).add(vec3(...ENERGY.colour).mul(light).mul(ENERGY.glimmer).mul(wasted.oneMinus()));
        // The back faces the ground, which gives it part of the light that it receives; the frames shine among the cells.
        const bounced = sky.diffuse(vec3(0, 1, 0)).mul(vec3(...GLASS.dust)).mul(0.5);
        const back = mix(mix(vec3(...GLASS.back), vec3(...GLASS.frame), 0.35), vec3(...ENERGY.lost).mul(ENERGY.lostBack), wasted.mul(0.92)).mul(sky.diffuse(normal.negate()).add(bounced));
        const colour = mix(back, front, smoothstep(-0.01, 0.01, facing));
        const far = smoothstep(this.share.mul(FAR_FIELD.from), this.share.mul(FAR_FIELD.to), positionWorld.distance(cameraPosition));
        return vec4(sky.throughAir(colour, positionWorld), cover.mul(far));
      })(),
    );
    material.fog = false;
    this.material = material;
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
