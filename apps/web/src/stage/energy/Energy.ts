/**
 * The visual language of the energy: sunlight that has been stored. Pulses of the same light leave the
 * modules, run under the ground to the substation and leave along the line. Each path has fixed slots and
 * the power decides how many of them carry a pulse, so what the eye reads as «more» is more megawatts.
 * It is a representation, and the interface says so.
 */
import { AdditiveBlending, DoubleSide, Mesh, MeshBasicNodeMaterial } from "three/webgpu";
import { toScene } from "../../scene/frame";
import type { FlowRoutes } from "../../scene/flowRoutes";
import type { PlanPoint3 } from "../../scene/substationLayout";
import type { Relief } from "../ground/relief";
import { ENERGY } from "../look";
import { ribbon } from "../plant/Wires";
import type { YearField } from "./YearField";
import { Fn, abs, attribute, cameraPosition, exp, float, floor, fract, fwidth, hash, max, mix, normalize, positionGeometry, smoothstep, uniform, varying, vec3, vec4, vector, type N, type U } from "../tsl";

/** What the energy layer shows at one instant, as fractions of the rated power of each path. */
export interface EnergyState {
  /** Photovoltaic power that is used. */
  readonly pv: number;
  /** Share of the available photovoltaic power that is thrown away. */
  readonly curtailed: number;
  /** Battery power: positive discharges. */
  readonly bess: number;
  readonly export: number;
  /** State of charge, 0 to 1; null when the battery is not there. */
  readonly soc: number | null;
}

export class Energy {
  readonly pv = uniform(0);
  readonly curtailed = uniform(0);
  readonly bess = uniform(0);
  readonly export = uniform(0);
  readonly soc = uniform(0);
  readonly present = uniform(1);
  readonly gain = uniform(1);
  readonly pixel = uniform(0.001);
  readonly clocks = { row: uniform(0), trench: uniform(0), battery: uniform(0), line: uniform(0) } as const;
  meshes: readonly Mesh[] = [];
  readonly year: YearField;

  constructor(year: YearField) {
    this.year = year;
  }

  set(s: EnergyState): void {
    this.pv.value = s.pv;
    this.curtailed.value = s.curtailed;
    this.bess.value = Math.abs(s.bess);
    this.sense = Math.sign(s.bess);
    this.export.value = Math.max(0, s.export);
    this.soc.value = s.soc ?? 0;
    this.present.value = s.soc === null ? 0 : 1;
  }
  private sense = 1;

  /** Moves the pulses. They never turn back except in the battery, which charges and discharges. */
  tick(seconds: number): void {
    const { row, trench, line } = ENERGY.speedM;
    this.clocks.row.value = (this.clocks.row.value + seconds * row) % 1e4;
    this.clocks.trench.value = (this.clocks.trench.value + seconds * trench) % 1e4;
    this.clocks.battery.value = (this.clocks.battery.value + seconds * trench * this.sense) % 1e4;
    this.clocks.line.value = (this.clocks.line.value + seconds * line) % 1e4;
  }

  /** Brightness of the pulses at a distance `arc` of a path that carries `power` of its rated value. */
  pulses(arc: N, power: N, spacing: number, clock: U<number>, lane: N = float(0)): N {
    const s = arc.sub(clock).div(spacing).toVar();
    const slot = hash(floor(s).add(1000).add(lane.mul(57.3)));
    const carries = smoothstep(slot.sub(0.03), slot.add(0.03), power.mul(1.06).sub(0.03));
    const x = fract(s);
    const w = fwidth(s);
    // A bright head and a tail that fades behind it; when it is smaller than a pixel, its mean.
    const shape = x.pow(4).mul(smoothstep(float(1), float(0.94).sub(w), x)).mul(1.3);
    return mix(shape.mul(carries), power.mul(0.16), smoothstep(0.25, 0.8, w));
  }

  /** From afar the ribbon is wider than the light it stands for, so it shines less. */
  distant(d: N): N {
    return mix(float(1), float(0.3), smoothstep(50, 380, d));
  }

  /** Buried circuits: light that seeps through the ground over the trench. */
  bury(routes: FlowRoutes, relief: Relief): void {
    const lay = (points: readonly PlanPoint3[]): [number, number, number][] => {
      const out: [number, number, number][] = [];
      points.forEach((p, i) => {
        const before = points[i - 1];
        const steps = before ? Math.max(1, Math.ceil(Math.hypot(p[0] - before[0], p[2] - before[2]) / 7)) : 1;
        for (let k = 1; k <= steps; k++) {
          const u = k / steps;
          const [x, z] = before ? toScene(before[0] + (p[0] - before[0]) * u, before[2] + (p[2] - before[2]) * u) : toScene(p[0], p[2]);
          out.push([x, relief(x, z) + 0.16, z]);
        }
      });
      return out;
    };
    const trench = (paths: readonly (readonly PlanPoint3[])[], power: N, clock: U<number>): Mesh => {
      const material = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending });
      const run = varying(attribute("run", "vec2"));
      const half = (d: N): N => max(float(1.3), d.mul(this.pixel).mul(4));
      const along = attribute("along", "vec3");
      const toCamera = cameraPosition.sub(positionGeometry).length();
      material.positionNode = vector(positionGeometry.add(normalize(vec3(along.z, 0, along.x.negate())).mul(run.y).mul(half(toCamera))));
      material.outputNode = vector(
        Fn(() => {
          const d = positionGeometry.distance(cameraPosition);
          const off = abs(run.y).mul(half(d));
          // Close by, the light comes out through the joints of the lids that cover the trench, so it reads as
          // something that runs underneath; from afar the joints melt into one thin line.
          const soft = d.mul(this.pixel).mul(0.8).add(0.012);
          const { halfM, lidM, jointM } = ENERGY.trench;
          const gap = (x: N): N => smoothstep(soft.add(jointM), 0, x).mul(float(jointM).div(soft.add(jointM)).sqrt());
          const inside = smoothstep(soft.add(halfM), float(halfM).sub(soft), off);
          const joint = gap(abs(fract(run.x.div(lidM)).sub(0.5)).mul(lidM)).mul(inside);
          const slits = max(joint, gap(abs(off.sub(halfM)))).add(inside.mul(0.05));
          const core = max(float(0.11), d.mul(this.pixel).mul(0.75));
          const line = exp(off.div(core).pow(2).negate());
          const shape = mix(slits, line, smoothstep(18, 60, d));
          const lane = floor(run.x.div(5000));
          const passing = this.pulses(run.x.mod(5000), power, ENERGY.spacingM.trench, clock, lane);
          return vec4(vec3(...ENERGY.colour).mul(shape).mul(passing).mul(this.gain).mul(ENERGY.gain.trench).mul(this.distant(d)), 1);
        })(),
      );
      material.fog = false;
      const mesh = new Mesh(ribbon(paths.map(lay), paths.map((_, i) => i * 5000)), material);
      mesh.frustumCulled = false;
      mesh.renderOrder = 6;
      return mesh;
    };
    this.meshes = [trench(routes.pv, this.pv, this.clocks.trench), trench(routes.bess, this.bess.mul(this.present), this.clocks.battery), trench(routes.link, this.export, this.clocks.trench)];
  }

  /** Light on a module at `z`, running along its row towards the collector road, and the shade of the waste. */
  onRow(position: N, seed: N): { readonly light: N; readonly wasted: N } {
    const light = this.pulses(position.z.negate().add(4000), this.pv, ENERGY.spacingM.row, this.clocks.row, floor(seed.mul(97)));
    return { light: light.mul(this.gain).mul(ENERGY.gain.row), wasted: this.wasted(position) };
  }

  /** The curtailed share of the field, swept from the south, where the plant is seen from: that part of its area is the part thrown away. */
  /** 1 sweeps it from the north: what is in front of the visitor of the cover is the first to be saved. */
  readonly afar = uniform(0);
  private readonly extent = uniform(0);
  private readonly start = uniform(0);
  setField(southM: number, northM: number): void {
    this.start.value = southM;
    this.extent.value = northM - southM;
  }
  wasted(position: N): N {
    const south = position.z.sub(this.start).div(this.extent);
    const share = mix(south, south.oneMinus(), this.afar);
    return smoothstep(this.curtailed.add(0.006), this.curtailed.sub(0.006), share).mul(smoothstep(0.001, 0.01, this.curtailed));
  }

  dispose(): void {
    this.year.dispose();
    for (const mesh of this.meshes) {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicNodeMaterial).dispose();
    }
  }
}
