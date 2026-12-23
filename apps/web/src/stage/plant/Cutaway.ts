/** A container with its shell lifted: racks, cooling and busbars, and the charge of the battery on each rack. */
import { BoxGeometry, Group, MeshBasicNodeMaterial } from "three/webgpu";
import type { BessBlock } from "../../data/layout";
import { registryNumber, type Registry } from "../../data/registry";
import { toScene } from "../../scene/frame";
import type { Energy } from "../energy/Energy";
import type { Relief } from "../ground/relief";
import { Instances, PLACE, type InstancePart } from "../instances";
import { ENERGY, OPENING } from "../look";
import { attribute, mix, positionGeometry, step, uniform, vec3, vec4, vector } from "../tsl";
import type { Paints } from "./materials";
import type { Model } from "./models";

/** The container of a block that opens: the one that faces the camera of its framing. */
export function openContainer(block: BessBlock): readonly [number, number] {
  const c = [...block.containers].sort((a, b) => a[1] - b[1] || a[0] - b[0])[0] ?? block.rect;
  return [(c[0] + c[2]) / 2, (c[1] + c[3]) / 2];
}

export class Cutaway {
  readonly group = new Group();
  private readonly lift = uniform(0);
  private readonly ghost = uniform(1);
  private readonly pieces: Instances[] = [];
  private readonly bars: MeshBasicNodeMaterial;
  private clock = 0;

  constructor(block: BessBlock, interior: Model, shell: Model, registry: Registry, relief: Relief, paints: Paints, energy: Energy) {
    const [x, z] = toScene(...openContainer(block));
    const place = new Float32Array([x, relief(x, z) + 0.08, z, 0]);
    const put = (parts: readonly InstancePart[]): void => {
      const piece = new Instances(place, [{ until: Infinity, parts }], { radius: 8 });
      this.pieces.push(piece);
      this.group.add(piece.group);
    };
    put((interior.levels[0] ?? []).map((p) => ({ geometry: p.geometry, material: paints.get(p.material, p.tinted), castShadow: true, receiveShadow: true })));
    put((shell.levels[0] ?? []).map((p) => ({ geometry: p.geometry, material: paints.lifted(p.material, p.tinted, this.lift, this.ghost) })));

    const length = registryNumber(registry, "bess.container_length_m");
    const tall = registryNumber(registry, "bess.container_height_m") - 0.62;
    this.bars = new MeshBasicNodeMaterial({ fog: false });
    this.bars.positionNode = vector(positionGeometry.add(attribute(PLACE, "vec4").xyz));
    const lit = step(positionGeometry.y.sub(0.24).div(tall), energy.soc).mul(energy.present);
    this.bars.outputNode = vector(vec4(mix(vec3(0.03, 0.03, 0.03), vec3(...ENERGY.colour).mul(energy.gain).mul(1.4), lit), 1));
    const racks = [-0.4, -0.3, -0.2, -0.1, 0.1, 0.2, 0.3, 0.4];
    put(racks.map((k) => ({ geometry: new BoxGeometry(0.045, tall, 0.035).translate(k * length + 0.22, 0.24 + tall / 2, -0.28), material: this.bars })));
  }

  /** Lifts the shell. Returns whether it is still moving. */
  advance(seconds: number, atOnce: boolean): boolean {
    this.clock = atOnce ? OPENING.seconds : this.clock + seconds;
    const u = Math.min(1, this.clock / OPENING.seconds);
    const s = u * u * u * (10 + u * (6 * u - 15));
    this.lift.value = s * OPENING.liftM;
    this.ghost.value = 1 - s * (1 - OPENING.ghost);
    return u < 1;
  }

  update(...args: Parameters<Instances["update"]>): void {
    for (const p of this.pieces) p.update(...args);
  }

  dispose(): void {
    for (const p of this.pieces) p.dispose();
    this.bars.dispose();
  }
}
