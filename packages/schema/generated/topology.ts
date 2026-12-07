/* Generated from topology.schema.json by json-schema-to-typescript. Do not edit: run pnpm schema:gen. */

/**
 * Dotted lower snake case key defined in data/registry/*.yaml.
 */
export type RegistryKey = string;
/**
 * Stable uppercase identifier of a topology node or branch (e.g. TR-30-220, BUS-POI-220).
 */
export type AssetId = string;
/**
 * Functional plant zone, used for grouping in the single-line diagram and analysis.
 */
export type Zone = "grid" | "substation_hv" | "substation_mv" | "collector_mv" | "pv" | "bess";
/**
 * Electrical role of a bus.
 */
export type BusRole = "poi" | "busbar" | "collector" | "generation_lv" | "storage_lv";
export type LineKind = "overhead" | "cable";
export type TapSide = "hv" | "lv";
export type SwitchTargetKind = "bus" | "line" | "transformer";
export type InjectionKind = "pv" | "bess";

/**
 * Single source of truth for the electrical topology of the plant (data/topology/plant.yaml). Used to build the pandapower steady-state/short-circuit network, the control-room SVG single-line diagram and the future ANDES dynamic network. Every electrical parameter is referenced by key in data/registry/.
 */
export interface PlantTopology {
  /**
   * Topology schema version.
   */
  schema_version: "1";
  /**
   * Stable identifier of the plant.
   */
  plant_id: string;
  frequency_hz_ref: RegistryKey;
  s_base_mva_ref: RegistryKey;
  poi_bus: AssetId;
  /**
   * @minItems 1
   */
  buses: [Bus, ...Bus[]];
  external_grid: ExternalGrid;
  lines: Line[];
  transformers: Transformer[];
  switches: Switch[];
  injections: Injection[];
}
export interface Bus {
  id: AssetId;
  /**
   * IEC 81346 reference designation.
   */
  rds?: string | null;
  /**
   * Matching equipment ID from data/legacy/, if any.
   */
  legacy_id?: string | null;
  name_es: string;
  name_en: string;
  voltage_kv_ref: RegistryKey;
  zone: Zone;
  role: BusRole;
}
/**
 * Thevenin equivalent of the external transmission network at the POI.
 */
export interface ExternalGrid {
  id: AssetId;
  rds?: string | null;
  legacy_id?: string | null;
  bus: AssetId;
  name_es: string;
  name_en: string;
  vm_pu_ref: RegistryKey;
  scr_normal_ref: RegistryKey;
  scr_weak_ref: RegistryKey;
  x_over_r_ref: RegistryKey;
  s_ref_mw_ref: RegistryKey;
}
export interface Line {
  id: AssetId;
  rds?: string | null;
  legacy_id?: string | null;
  kind: LineKind;
  name_es: string;
  name_en: string;
  from_bus: AssetId;
  to_bus: AssetId;
  length_km_ref: RegistryKey;
  r_ohm_per_km_ref: RegistryKey;
  x_ohm_per_km_ref: RegistryKey;
  c_nf_per_km_ref: RegistryKey;
  max_i_ka_ref: RegistryKey;
  /**
   * Optional registry key for number of identical parallel circuits (defaults to 1 when null).
   */
  parallel_ref?: string | null;
}
export interface Transformer {
  id: AssetId;
  rds?: string | null;
  legacy_id?: string | null;
  name_es: string;
  name_en: string;
  hv_bus: AssetId;
  lv_bus: AssetId;
  sn_mva_ref: RegistryKey;
  vn_hv_kv_ref: RegistryKey;
  vn_lv_kv_ref: RegistryKey;
  vk_pct_ref: RegistryKey;
  vkr_pct_ref: RegistryKey;
  pfe_kw_ref: RegistryKey;
  i0_pct_ref: RegistryKey;
  vector_group_ref: RegistryKey;
  /**
   * Optional registry key for number of identical transformer units in parallel (defaults to 1 when null).
   */
  parallel_ref?: string | null;
  oltc?: OltcSpec | null;
}
/**
 * On-load tap changer specification referencing registry keys.
 */
export interface OltcSpec {
  tap_side: TapSide;
  tap_step_pct_ref: RegistryKey;
  tap_min_ref: RegistryKey;
  tap_max_ref: RegistryKey;
  tap_neutral_ref: RegistryKey;
}
export interface Switch {
  id: AssetId;
  rds?: string | null;
  legacy_id?: string | null;
  name_es: string;
  name_en: string;
  /**
   * ANSI device number (e.g. 52 for AC circuit breaker).
   */
  ansi_code: string;
  target_kind: SwitchTargetKind;
  bus: AssetId;
  target: AssetId;
  closed: boolean;
}
/**
 * Aggregated PV or BESS converter injection point coupled to a low-voltage bus.
 */
export interface Injection {
  id: AssetId;
  rds?: string | null;
  legacy_id?: string | null;
  kind: InjectionKind;
  name_es: string;
  name_en: string;
  bus: AssetId;
  total_p_nom_mw_ref: RegistryKey;
  group_count_ref: RegistryKey;
  unit_s_nom_mva_ref: RegistryKey;
  units_per_group_ref: RegistryKey;
}
