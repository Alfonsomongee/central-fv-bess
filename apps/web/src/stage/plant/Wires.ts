/**
 * The 220 kV conductors and the pulses that travel along them. A wire of 6 cm is thinner than a pixel at
 * fifty metres, so each one is a ribbon that faces the camera, never narrower than a pixel but as faint as
 * its real width: it does not break into dots nor grow thick far away.
 */
import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicNodeMaterial } from "three/webgpu";
import { toScene } from "../../scene/frame";
import { sampleSpan, type ConductorSpan, type EvacuationConductors, type PlanPoint3 } from "../../scene/substationLayout";
import type { Energy } from "../energy/Energy";
import type { Relief } from "../ground/relief";
import { ENERGY } from "../look";
import type { SkyLight } from "../sky/SkyLight";
import { Fn, abs, attribute, cameraPosition, exp, float, max, min, normalize, positionGeometry, smoothstep, uniform, varying, vec3, vec4, vector, type N } from "../tsl";

export interface Path {
  readonly points: readonly PlanPoint3[];
  /** Metres that the path has already run before its first point. */
  readonly from: number;
}

/** Ribbon along paths: centre, direction, side (-1, 1) and distance run. */
export function ribbon(paths: readonly (readonly (readonly [number, number, number])[])[], from: readonly number[] = []): BufferGeometry {
  const count = paths.reduce((n, p) => n + p.length * 2, 0);
  const position = new Float32Array(count * 3);
  const along = new Float32Array(count * 3);
  const run = new Float32Array(count * 2);
  const index: number[] = [];
  let v = 0;
  paths.forEach((points, k) => {
    let arc = from[k] ?? 0;
    points.forEach((p, i) => {
      const before = points[Math.max(0, i - 1)] ?? p;
      const after = points[Math.min(points.length - 1, i + 1)] ?? p;
      if (i > 0) arc += Math.hypot(p[0] - before[0], p[1] - before[1], p[2] - before[2]);
      const d = [after[0] - before[0], after[1] - before[1], after[2] - before[2]] as const;
      const l = Math.hypot(...d) || 1;
      for (const side of [-1, 1]) {
        position.set(p, v * 3);
        along.set([d[0] / l, d[1] / l, d[2] / l], v * 3);
        run.set([arc, side], v * 2);
        v += 1;
      }
      if (i < points.length - 1) index.push(v - 2, v - 1, v, v, v - 1, v + 1);
    });
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(position, 3));
  g.setAttribute("along", new BufferAttribute(along, 3));
  g.setAttribute("run", new BufferAttribute(run, 2));
  g.setIndex(index);
  return g;
}

const length = (points: readonly (readonly [number, number, number])[]) => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - (points[i]?.[0] ?? 0), p[1] - (points[i]?.[1] ?? 0), p[2] - (points[i]?.[2] ?? 0)), 0);

export class Wires {
  readonly meshes: readonly Mesh[];
  /** Width of a pixel at one metre from the camera. */
  readonly pixel = uniform(0.001);

  constructor(wires: EvacuationConductors, relief: Relief, sky: SkyLight, energy: Energy) {
    const place = ([e, y, n]: PlanPoint3): [number, number, number] => {
      const [x, z] = toScene(e, n);
      return [x, y, z];
    };
    // The towers stand on the relief, and what hangs from them goes with them.
    const lift = (p: [number, number, number]): [number, number, number] => [p[0], p[1] + relief(p[0], p[2]), p[2]];
    const hang = (span: ConductorSpan, steps: number): [number, number, number][] => {
      const a = place(span.a);
      const b = place(span.b);
      const dy = [lift(a)[1] - a[1], lift(b)[1] - b[1]] as const;
      return sampleSpan(span, steps).map((p, i, all) => {
        const q = place(p);
        const u = i / (all.length - 1);
        return [q[0], q[1] + dy[0] + (dy[1] - dy[0]) * u, q[2]];
      });
    };
    const jumpers = wires.jumpers.map((jumper) => hang(jumper, 10));
    const lines = wires.main.map((spans, ph) => [...(wires.slack[ph] ? hang(wires.slack[ph], 12) : []), ...spans.flatMap((s) => hang(s, 40).slice(1))]);
    // In the yard the current goes through the apparatus, which is part of the model: there is only light there.
    const phases = jumpers.map((jumper, ph) => [...jumper, ...(wires.bay[ph] ?? []).map((p) => lift(place(p))), ...(lines[ph] ?? [])]);
    const earth = wires.earth.map((s) => hang(s, 28));
    const longest = Math.max(...phases.map(length));
    const conductors = ribbon([...jumpers, ...lines, ...earth]);
    const paths = ribbon(phases, phases.map((p) => longest - length(p)));

    const side = (half: (distance: N) => N) => {
      const toCamera = cameraPosition.sub(positionGeometry);
      const across = normalize(attribute("along", "vec3").cross(toCamera));
      return positionGeometry.add(across.mul(attribute("run", "vec2").y).mul(half(toCamera.length())));
    };
    const radius = 0.03;
    const run = varying(attribute("run", "vec2"));
    const metal = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true });
    metal.positionNode = vector(side((d) => max(float(radius), d.mul(this.pixel).mul(0.6))));
    metal.outputNode = vector(
      Fn(() => {
        const d = positionGeometry.distance(cameraPosition);
        const round = run.y.mul(run.y).oneMinus().max(0).sqrt();
        const lit = sky.diffuse(vec3(0, 1, 0)).mul(vec3(0.3, 0.31, 0.32)).mul(round.mul(0.7).add(0.3));
        return vec4(sky.throughAir(lit, positionGeometry), min(float(radius * 1.6).div(d.mul(this.pixel).mul(0.6)), 1));
      })(),
    );
    metal.fog = false;

    const light = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending });
    const halo = (d: N): N => max(float(0.62), d.mul(this.pixel).mul(4.5));
    light.positionNode = vector(side(halo));
    light.outputNode = vector(
      Fn(() => {
        const d = positionGeometry.distance(cameraPosition);
        const off = abs(run.y).mul(halo(d));
        const core = max(float(0.07), d.mul(this.pixel).mul(0.8));
        const shape = exp(off.div(core).pow(2).negate()).add(exp(off.div(core.mul(3.4)).pow(2).negate()).mul(0.16));
        const passing = energy.pulses(run.x, energy.export, ENERGY.spacingM.line, energy.clocks.line);
        return vec4(vec3(...ENERGY.colour).mul(shape).mul(passing).mul(energy.gain).mul(ENERGY.gain.line).mul(energy.distant(d)).mul(smoothstep(420, 220, d)), 1);
      })(),
    );
    light.fog = false;
    this.meshes = [new Mesh(conductors, metal), new Mesh(paths, light)];
    for (const [i, mesh] of this.meshes.entries()) {
      mesh.frustumCulled = false;
      mesh.renderOrder = 6 + i;
    }
  }

  dispose(): void {
    for (const mesh of this.meshes) {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicNodeMaterial).dispose();
    }
  }
}
