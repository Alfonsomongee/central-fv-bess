/** All the equipment, each piece where the layout says and standing on the relief. */
import { BoxGeometry, Group, MeshBasicNodeMaterial, type Camera, type Frustum } from "three/webgpu";
import type { FieldLayout, Point } from "../../data/layout";
import { registryNumber, type Registry } from "../../data/registry";
import { flowRoutes } from "../../scene/flowRoutes";
import { toScene } from "../../scene/frame";
import { evacuationConductors, substationPlan } from "../../scene/substationLayout";
import { Energy } from "../energy/Energy";
import type { Relief } from "../ground/relief";
import { Instances, PLACE } from "../instances";
import { ENERGY } from "../look";
import type { SkyLight } from "../sky/SkyLight";
import { Fn, attribute, float, fract, mix, positionGeometry, positionWorld, smoothstep, vec3, vector } from "../tsl";
import { Dressing } from "./dressing";
import type { Lamps } from "./lamps";
import { Paints } from "./materials";
import type { Model } from "./models";
import { Wires } from "./Wires";

export const EQUIPMENT_MODELS = ["substation-ais", "ohl-tower-220kv", "tr-30-220", "bess-container", "substation-gis", "mv-station", "bess-skid", "meteo-station"] as const;
export type EquipmentModel = (typeof EQUIPMENT_MODELS)[number];

/** Distance in metres at which each piece drops to its next level; the last one never ends. */
const REACH: Readonly<Record<EquipmentModel, readonly [number, number]>> = {
  "substation-ais": [170, 700],
  "ohl-tower-220kv": [160, 800],
  "tr-30-220": [90, 450],
  "bess-container": [45, 260],
  "substation-gis": [90, 450],
  "mv-station": [60, 300],
  "bess-skid": [50, 260],
  "meteo-station": [40, 160],
};
const RADIUS: Readonly<Record<EquipmentModel, number>> = { "substation-ais": 45, "ohl-tower-220kv": 34, "tr-30-220": 14, "bess-container": 5, "substation-gis": 22, "mv-station": 8, "bess-skid": 6, "meteo-station": 8 };

export class Plant {
  readonly group = new Group();
  readonly energy: Energy;
  private readonly paints: Paints;
  private readonly pieces: Instances[] = [];
  private readonly containers: { readonly blocks: readonly string[]; readonly bodies: Instances; readonly gauges: Instances };
  private readonly dressing: Dressing;
  private readonly wires: Wires;

  constructor(layout: FieldLayout, registry: Registry, relief: Relief, models: Readonly<Record<EquipmentModel, Model>>, sky: SkyLight, lamps: Lamps, energy: Energy, quality: "high" | "low") {
    this.energy = energy;
    this.paints = new Paints(sky, lamps);
    const plan = substationPlan(layout, registry);
    const near = quality === "high" ? 1 : 0.4;
    const put = (name: EquipmentModel, at: readonly Point[], lift = 0): Instances => {
      const places = at.flatMap(([e, n], i) => {
        const [x, z] = toScene(e, n);
        return [x, relief(x, z) + lift, z, i / at.length];
      });
      const { levels } = models[name];
      const piece = new Instances(
        new Float32Array(places),
        levels.map((parts, i) => ({
          until: i === levels.length - 1 ? Infinity : REACH[name][i as 0 | 1] * near,
          parts: parts.map((p) => ({ geometry: p.geometry, material: this.paints.get(p.material, p.tinted), castShadow: true, receiveShadow: true })),
        })),
        { radius: RADIUS[name] },
      );
      this.pieces.push(piece);
      return piece;
    };
    const slab = 0.08;
    put("substation-ais", [plan.aisCenter]);
    put("tr-30-220", [plan.trafoCenter]);
    put("substation-gis", [plan.gisCenter]);
    put("meteo-station", [plan.meteoCenter]);
    put("ohl-tower-220kv", plan.towerPoints);
    put("mv-station", layout.pvBlocks.map((b) => b.station), 0.05);
    put("bess-skid", layout.bessBlocks.map((b) => b.skid), slab);
    // From the substation outwards, so the battery fills like a street that lights up.
    const boxes = layout.bessBlocks.flatMap((b) => b.containers.map((r) => ({ block: b.id, at: [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2] as Point }))).sort((a, b) => b.at[0] - a.at[0] || a.at[1] - b.at[1]);
    const bodies = put("bess-container", boxes.map((b) => b.at), slab);
    const gauges = this.gauges(boxes.map((b) => b.at), relief, slab, registry, boxes.length);
    this.pieces.push(gauges);
    this.containers = { blocks: boxes.map((b) => b.block), bodies, gauges };

    this.dressing = new Dressing(layout, relief, this.paints, sky, { heightM: registryNumber(registry, "asset.fence_height_m"), spacingM: registryNumber(registry, "asset.fence_post_spacing_m") });
    this.pieces.push(...this.dressing.instances);
    this.wires = new Wires(evacuationConductors(plan, registry), relief, sky, energy);
    energy.bury(flowRoutes(layout, plan, registry), relief);
    const north = layout.pvBlocks.map((b) => b.rect);
    energy.setField(Math.min(...north.map((r) => r[1])), Math.max(...north.map((r) => r[3])));
    this.group.add(...this.pieces.map((p) => p.group), ...this.dressing.meshes, ...this.wires.meshes, ...energy.meshes);
  }

  /** One line of light along each container: the battery fills them one after another. */
  private gauges(at: readonly Point[], relief: Relief, lift: number, registry: Registry, count: number): Instances {
    const length = registryNumber(registry, "bess.container_length_m");
    const width = registryNumber(registry, "bess.container_width_m");
    const height = registryNumber(registry, "bess.container_height_m");
    const run = length * 0.94;
    const { energy } = this;
    const material = new MeshBasicNodeMaterial({ fog: false });
    const place = attribute(PLACE, "vec4");
    material.positionNode = vector(positionGeometry.add(place.xyz));
    material.outputNode = vector(
      Fn(() => {
        const share = energy.soc.mul(count).sub(place.w.mul(count)).clamp(0, 1);
        const u = positionGeometry.x.negate().div(run).add(0.5);
        const lit = smoothstep(share.add(0.004), share.sub(0.004), u).mul(energy.present);
        // Light flows along the lines that are full while power goes in or out.
        const wave = fract(positionWorld.x.negate().sub(energy.clocks.battery.mul(0.35)).div(9)).pow(3).mul(energy.bess);
        const colour = vec3(...ENERGY.colour).mul(energy.gain).mul(ENERGY.gain.store).mul(wave.mul(1.3).add(0.55));
        return mix(vec3(0.02, 0.02, 0.022), colour, lit).toVec4(float(1));
      })(),
    );
    const sides = [-1, 1].map((s) => new BoxGeometry(run, 0.055, 0.03).translate(0, height - 0.32, s * (width / 2 + 0.012)));
    return new Instances(
      new Float32Array(at.flatMap(([e, n], i) => {
        const [x, z] = toScene(e, n);
        return [x, relief(x, z) + lift, z, i / count];
      })),
      [{ until: 2600, parts: sides.map((geometry) => ({ geometry, material })) }],
      { radius: 5 },
    );
  }

  /** The container that the open model replaces, or none. */
  open(blockId: string | null): void {
    const i = blockId === null ? -1 : this.containers.blocks.indexOf(blockId);
    this.containers.bodies.hide(i < 0 ? null : i);
    this.containers.gauges.hide(i < 0 ? null : i);
  }

  update(camera: Camera, view: Frustum, pixel: number): void {
    for (const p of this.pieces) p.update(camera, view);
    this.wires.pixel.value = pixel;
    this.energy.pixel.value = pixel;
  }

  dispose(): void {
    for (const p of this.pieces) p.dispose();
    this.dressing.dispose();
    this.wires.dispose();
    this.energy.dispose();
    this.paints.dispose();
  }
}
