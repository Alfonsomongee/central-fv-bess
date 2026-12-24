/** Outline on the ground around what is selected, of the same width at any distance: light, with a dark edge, so that it reads on gravel at noon and on soil at night. */
import { DoubleSide, Group, Mesh, MeshBasicNodeMaterial } from "three/webgpu";
import type { Rect } from "../../data/layout";
import { toScene } from "../../scene/frame";
import type { Relief } from "../ground/relief";
import { SELECTION } from "../look";
import { abs, attribute, cameraPosition, float, max, mix, normalize, positionGeometry, smoothstep, vec3, vec4, vector, type N } from "../tsl";
import { ribbon } from "./Wires";

export class Selection {
  readonly group = new Group();
  private readonly material: MeshBasicNodeMaterial;
  private readonly relief: Relief;
  private mesh: Mesh | null = null;

  constructor(relief: Relief, pixel: N) {
    this.relief = relief;
    this.material = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, depthWrite: false, fog: false });
    const run = attribute("run", "vec2");
    const along = attribute("along", "vec3");
    const half = max(float(0.05), cameraPosition.distance(positionGeometry).mul(pixel).mul(SELECTION.halfPx));
    this.material.positionNode = vector(positionGeometry.add(normalize(vec3(along.z, 0, along.x.negate())).mul(run.y).mul(half)));
    this.material.outputNode = vector(vec4(mix(vec3(...SELECTION.colour), vec3(...SELECTION.edge), smoothstep(0.5, 0.66, abs(run.y))), 0.95));
  }

  set(rects: readonly Rect[]): void {
    this.clear();
    if (rects.length === 0) return;
    const paths = rects.map(([w, s, e, n]) => {
      const m = SELECTION.aroundM;
      const corners = [[w - m, s - m], [e + m, s - m], [e + m, n + m], [w - m, n + m], [w - m, s - m]] as const;
      return corners.flatMap(([x, z], i) => {
        const before = corners[i - 1];
        if (!before) return [];
        const steps = Math.max(1, Math.ceil(Math.hypot(x - before[0], z - before[1]) / 12));
        return Array.from({ length: steps + 1 }, (_, k): [number, number, number] => {
          const [sx, sz] = toScene(before[0] + ((x - before[0]) * k) / steps, before[1] + ((z - before[1]) * k) / steps);
          return [sx, this.relief(sx, sz) + SELECTION.liftM, sz];
        });
      });
    });
    const mesh = new Mesh(ribbon(paths), this.material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 7;
    this.group.add(mesh);
    this.mesh = mesh;
  }

  private clear(): void {
    this.mesh?.geometry.dispose();
    this.mesh?.removeFromParent();
    this.mesh = null;
  }

  dispose(): void {
    this.clear();
    this.material.dispose();
  }
}
