/** Files of the scene: equipment models and relief. Each is asked for once and shared by later visits. */
import { BoxGeometry, type BufferGeometry } from "three/webgpu";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { registryNumber, type Registry } from "../data/registry";
import type { TrackerLevels, TrackerPart } from "./field/Trackers";
import { loadTerrain, type Terrain } from "./ground/terrain";
import { loadModel, type Model } from "./plant/models";
import { EQUIPMENT_MODELS, type EquipmentModel } from "./plant/Plant";

export interface StageAssets {
  readonly models: Readonly<Record<EquipmentModel, Model>>;
  readonly tracker: Model;
  readonly pile: Model;
  readonly drive: Model;
  /** Null when the relief could not be read: the plain is flat then, and nothing else changes. */
  readonly terrain: Terrain | null;
}

/** Models of the second contract live apart until every piece has been redrawn. */
const REDRAWN: ReadonlySet<string> = new Set(["tracker-1p", "tracker-pile", "tracker-drive", "bess-container"]);
const modelUrl = (base: string, name: string) => `${base}assets/${REDRAWN.has(name) ? "v2/" : ""}${name}.glb`;

let pending: Promise<StageAssets> | null = null;

export function loadStageAssets(base = import.meta.env.BASE_URL): Promise<StageAssets> {
  pending ??= Promise.all([
    Promise.all(EQUIPMENT_MODELS.map(async (name) => [name, await loadModel(modelUrl(base, name))] as const)),
    loadModel(modelUrl(base, "tracker-1p")),
    loadModel(modelUrl(base, "tracker-pile")),
    loadModel(modelUrl(base, "tracker-drive")),
    loadTerrain(`${base}place/`).catch(() => null),
  ]).then(([models, tracker, pile, drive, terrain]) => ({ models: Object.fromEntries(models) as Record<EquipmentModel, Model>, tracker, pile, drive, terrain }));
  // A failed load can be tried again.
  pending.catch(() => {
    pending = null;
  });
  return pending;
}

/** Inside of a container; asked for when someone opens one. */
export const loadInterior = (base = import.meta.env.BASE_URL): Promise<Model> => loadModel(`${base}assets/bess-cutaway.glb`);

export interface TrackerSize {
  readonly axisHeight: number;
  readonly moduleWidth: number;
  readonly moduleLength: number;
  readonly length: number;
}

const ROLE: Readonly<Record<string, TrackerPart["material"]>> = { "module-glass": "glass", "module-frame": "frame", "module-back": "back", "galvanised-steel": "steel", "painted-steel": "frame", "dark-metal": "dark", rubber: "dark" };

const merge = (list: readonly BufferGeometry[]): BufferGeometry => mergeGeometries(list.map((g) => {
  const plain = g.clone();
  for (const name of Object.keys(plain.attributes)) if (name !== "position" && name !== "normal") plain.deleteAttribute(name);
  return plain;
}));

const levelOf = (model: Model, level: number): Model["levels"][number] => model.levels[Math.min(level, model.levels.length - 1)] ?? [];

/** Levels of a tracker: the model near, its large parts further on, and the bare plane of glass at the end. */
export function trackerLevels({ tracker, pile, drive }: StageAssets, size: TrackerSize, registry: Registry): TrackerLevels {
  const spacing = registryNumber(registry, "asset.pile_spacing_m");
  const count = Math.max(2, Math.round(size.length / spacing) + 1);
  const middleOf = (count - 1) / 2;
  const at = (i: number) => -size.length / 2 + (i * size.length) / (count - 1);
  const standing = (level: number): TrackerPart => {
    const parts = levelOf(pile, level);
    // The motor stands where the middle pile would.
    const all = Array.from({ length: count }, (_, i) => i).flatMap((i) => (i === Math.round(middleOf) ? levelOf(drive, level) : parts).map((p) => p.geometry.clone().translate(0, -size.axisHeight, at(i))));
    return { geometry: merge(all), material: "steel", fixed: true };
  };
  const turning = (level: number): TrackerPart[] => {
    const own = levelOf(tracker, level);
    const roles = new Map<TrackerPart["material"], BufferGeometry[]>();
    for (const p of own) {
      const role = ROLE[p.material];
      if (!role) throw new Error(`The tracker uses an unknown material: ${p.material}`);
      roles.set(role, [...(roles.get(role) ?? []), p.geometry]);
    }
    return [...roles].map(([material, list]) => ({ geometry: merge(list), material, fixed: false }));
  };
  const plane = new BoxGeometry(size.moduleLength, 0.035, size.length).translate(0, 0.08, 0);
  return [[...turning(0), standing(0)], [...turning(1), standing(2)], [{ geometry: plane, material: "glass", fixed: false }]];
}
