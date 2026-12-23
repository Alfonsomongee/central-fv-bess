/**
 * Dimensions the Blender scripts may use, read through the same `inputs.ts` as every other asset
 * and exported to `dimensions.json` (ADR 0003: single source). Only these keys count for the
 * manifest: a change in any other registry parameter does not make the assets stale.
 */
import type { Inputs } from "../inputs.ts";

export const REGISTRY_KEYS = [
  "asset.ais_gantry_height_m",
  "asset.ais_yard_depth_m",
  "asset.ais_yard_width_m",
  "asset.bess_skid_height_m",
  "asset.bess_skid_length_m",
  "asset.bess_skid_width_m",
  "asset.gis_building_height_m",
  "asset.gis_building_length_m",
  "asset.gis_building_width_m",
  "asset.main_trafo_height_m",
  "asset.main_trafo_length_m",
  "asset.main_trafo_width_m",
  "asset.meteo_base_m",
  "asset.meteo_mast_height_m",
  "asset.module_thickness_m",
  "asset.mv_station_height_m",
  "asset.mv_station_length_m",
  "asset.mv_station_width_m",
  "asset.ohl_tower_arm_span_m",
  "asset.ohl_tower_base_m",
  "asset.ohl_tower_height_m",
  "asset.pile_section_m",
  "asset.torque_tube_side_m",
  "bess.container_height_m",
  "bess.container_length_m",
  "bess.container_width_m",
  "pv.module_length_m",
  "pv.module_width_m",
  "pv.tracker_axis_height_m",
] as const;

/** `dimensions.json`, byte for byte. */
export function dimensionsJson(inp: Inputs): string {
  const values: Record<string, number> = { "layout.tracker_length_m": inp.trackerLengthM };
  for (const key of REGISTRY_KEYS) values[key] = inp.num(key);
  return `${JSON.stringify({ source: "assets-src/inputs.ts", values }, null, 2)}\n`;
}
