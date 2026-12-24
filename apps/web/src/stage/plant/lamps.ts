/**
 * Yard lighting at night. A real light per lamp would make every material of the scene pay for all of them;
 * these are added up in closed form, and only by what stands in the yards.
 */
import { Vector4 } from "three/webgpu";
import { LAMP } from "../look";
import { Fn, If, Loop, float, int, max, smoothstep, uniform, vec3, vectorList, type N } from "../tsl";

export type LampPlace = readonly [x: number, y: number, z: number];

export class Lamps {
  /** 0 off, 1 on. */
  readonly power = uniform(0);
  private readonly places: readonly Vector4[];
  private readonly list: N;
  private readonly bounds: readonly [number, number, number, number];

  constructor(places: readonly LampPlace[]) {
    this.places = places.map(([x, y, z]) => new Vector4(x, y, z, 1));
    this.list = vectorList(this.places);
    const xs = places.map((p) => p[0]);
    const zs = places.map((p) => p[2]);
    this.bounds = [Math.min(...xs) - LAMP.reachM, Math.min(...zs) - LAMP.reachM, Math.max(...xs) + LAMP.reachM, Math.max(...zs) + LAMP.reachM];
  }

  /** Light that reaches a surface, on the scale of the picture. */
  at(position: N, normal: N): N {
    return Fn(() => {
      const sum = float(0).toVar();
      const [x0, z0, x1, z1] = this.bounds;
      const near = position.x.greaterThan(x0).and(position.x.lessThan(x1)).and(position.z.greaterThan(z0)).and(position.z.lessThan(z1));
      If(this.power.greaterThan(0.001).and(near), () => {
        Loop(this.places.length, ({ i }) => {
          const to = this.list.element(int(i)).xyz.sub(position).toVar();
          // No closer than the arm: the post of the lamp would burn white.
          const d2 = max(to.dot(to), 42).toVar();
          const dir = to.div(d2.sqrt()).toVar();
          const down = max(dir.y, 0);
          // Street luminaire: wide beam cut at its edge, so each lamp draws its pool.
          const beam = smoothstep(0.24, 0.62, down);
          const fade = smoothstep(LAMP.reachM * LAMP.reachM, 0, d2);
          sum.addAssign(max(normal.dot(dir), 0).mul(0.85).add(0.15).mul(beam).mul(fade).div(d2));
        });
      });
      return vec3(...LAMP.colour).mul(sum).mul(this.power).mul(LAMP.intensity);
    })();
  }
}
