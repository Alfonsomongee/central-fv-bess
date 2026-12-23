/**
 * The Blender pieces and what each GLB promises to the web: envelope from the registry, triangle
 * budgets and material names. `build.ts` writes them and `assets.test.ts` checks them.
 */
import type { Inputs } from "../inputs.ts";

export interface PieceDef {
  /** File name of the GLB and, with underscores, of its script. */
  readonly name: string;
  /** Envelope the registry implies, [x, y, z] in metres (VALIDATION §2.6); null when the registry has none. */
  readonly expectedSizeM: ((inp: Inputs) => readonly [number, number, number]) | null;
  /** Triangle budget of LOD0, LOD1 and LOD2. */
  readonly budget: readonly [number, number, number];
  /** Scripts of other pieces that this one imports. */
  readonly uses?: readonly string[];
}

const size =
  (x: string, y: string, z: string) =>
  (inp: Inputs): readonly [number, number, number] => [inp.num(x), inp.num(y), inp.num(z)];

export const PIECES: readonly PieceDef[] = [
  {
    name: "tracker-1p",
    expectedSizeM: (inp) => [
      inp.num("pv.module_length_m"),
      inp.num("asset.torque_tube_side_m") + inp.num("asset.module_thickness_m"),
      inp.trackerLengthM,
    ],
    budget: [6000, 600, 24],
  },
  {
    name: "tracker-pile",
    expectedSizeM: size("asset.pile_section_m", "pv.tracker_axis_height_m", "asset.pile_section_m"),
    budget: [400, 60, 12],
  },
  // Static drive post at mid length: visual detail without a registry envelope.
  { name: "tracker-drive", expectedSizeM: null, budget: [1200, 120, 12] },
  {
    name: "bess-container",
    expectedSizeM: size("bess.container_length_m", "bess.container_height_m", "bess.container_width_m"),
    budget: [9000, 1500, 120],
  },
  {
    name: "bess-cutaway",
    expectedSizeM: size("bess.container_length_m", "bess.container_height_m", "bess.container_width_m"),
    budget: [25000, 3000, 200],
    uses: ["bess_container.py"],
  },
  {
    name: "tr-30-220",
    expectedSizeM: size("asset.main_trafo_length_m", "asset.main_trafo_height_m", "asset.main_trafo_width_m"),
    budget: [30000, 5000, 500],
  },
  {
    name: "substation-ais",
    expectedSizeM: size("asset.ais_yard_width_m", "asset.ais_gantry_height_m", "asset.ais_yard_depth_m"),
    budget: [60000, 12000, 1500],
  },
  {
    name: "ohl-tower-220kv",
    expectedSizeM: size("asset.ohl_tower_arm_span_m", "asset.ohl_tower_height_m", "asset.ohl_tower_base_m"),
    budget: [12000, 2500, 300],
  },
  {
    name: "bess-skid",
    expectedSizeM: size("asset.bess_skid_length_m", "asset.bess_skid_height_m", "asset.bess_skid_width_m"),
    budget: [8000, 1200, 100],
  },
  {
    name: "mv-station",
    expectedSizeM: size("asset.mv_station_length_m", "asset.mv_station_height_m", "asset.mv_station_width_m"),
    budget: [9000, 1500, 120],
  },
  {
    name: "substation-gis",
    expectedSizeM: size("asset.gis_building_length_m", "asset.gis_building_height_m", "asset.gis_building_width_m"),
    budget: [10000, 2000, 150],
  },
  {
    name: "meteo-station",
    expectedSizeM: size("asset.meteo_base_m", "asset.meteo_mast_height_m", "asset.meteo_base_m"),
    budget: [5000, 800, 80],
  },
];

/** Material names the web may meet; it replaces them by name. */
export const MATERIAL_NAMES: readonly string[] = [
  "module-glass",
  "module-back",
  "module-frame",
  "galvanised-steel",
  "painted-steel",
  "painted-dark",
  "dark-metal",
  "concrete",
  "porcelain",
  "copper",
  "rubber",
  "window-glass",
  "lamp",
  "pilot-green",
  "pilot-amber",
  "label",
];

/** Weight limit of all the pieces together. */
export const TOTAL_BYTES_MAX = 2_500_000;
/** Code every script uses. */
export const SHARED: readonly string[] = ["kit.py", "detail.py"];
export const OUT_DIR = "apps/web/public/assets/equipment/";
export const scriptOf = (name: string): string => `${name.replaceAll("-", "_")}.py`;
