/* Generated from equipment.schema.json by json-schema-to-typescript. Do not edit: run pnpm schema:gen. */

/**
 * Stable uppercase identifier, used in the URL (?eq=) and in signal names.
 */
export type EquipmentId = string;
/**
 * Plant area the equipment belongs to; groups the scene and the sheet.
 */
export type Category = "grid" | "substation_hv" | "substation_mv" | "collector_mv" | "pv" | "bess" | "control" | "site";
/**
 * Voltage level that colours the equipment in the electrical layer (DESIGN §2.2, ADR 0009). For equipment that spans several levels, the highest one it connects to.
 */
export type VoltageLevel = "dc_1500v" | "lv_ac" | "mv_30kv" | "hv_220kv" | "control";
/**
 * Dotted lower snake case key defined in data/registry/*.yaml.
 */
export type RegistryKey = string;
/**
 * id of a bus, line, transformer, switch, injection or the external grid in data/topology/plant.yaml.
 */
export type TopologyId = string;

/**
 * Selectable equipment of the plant (data/assets/equipment.yaml): what the scene highlights, what the equipment sheet shows and how it links to the registry and the topology (ARCHITECTURE §4.2). Holds no numbers: every figure on the sheet comes from spec_refs.
 */
export interface EquipmentCatalogue {
  /**
   * Equipment schema version.
   */
  schema_version: "1";
  /**
   * Must match plant_id in data/topology/plant.yaml.
   */
  plant_id: string;
  /**
   * @minItems 1
   */
  equipment: [Equipment, ...Equipment[]];
}
export interface Equipment {
  id: EquipmentId;
  /**
   * Matching equipment ID in data/legacy/equipment.json, if any.
   */
  legacy_id?: string | null;
  /**
   * IEC 81346 reference designation (function aspect, '=').
   */
  rds: string;
  category: Category;
  /**
   * id of the containing equipment; null for top-level areas.
   */
  parent?: EquipmentId | null;
  name_es: string;
  name_en: string;
  /**
   * One sentence on what the equipment does. No figures: they come from spec_refs.
   */
  role_es: string;
  /**
   * English version of role_es. No figures.
   */
  role_en: string;
  voltage_level?: VoltageLevel | null;
  /**
   * Registry keys shown on the equipment sheet, in display order.
   */
  spec_refs?: RegistryKey[];
  /**
   * Topology elements that model this equipment in the network (an aggregate may model several pieces of equipment).
   */
  topology_refs?: TopologyId[];
  /**
   * Name of the glTF node that draws the equipment; null until its asset exists (W2-5).
   */
  model3d?: string | null;
  /**
   * Name of the camera preset that frames the equipment; null until presets exist (W2-6).
   */
  camera_preset?: string | null;
}
