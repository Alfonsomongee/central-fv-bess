/**
 * Plant electrical topology published by `vega topology export` from data/topology/plant.yaml
 * (ARCHITECTURE §4.2). Single source of truth shared between pandapower and the control room SLD.
 */
import { create } from "zustand";

export interface LocalizedText {
  readonly es: string;
  readonly en: string;
}

export interface TopologyBus {
  readonly id: string;
  readonly rds: string;
  readonly legacyId: string | null;
  readonly name: LocalizedText;
  readonly voltageKv: number;
  readonly zone: string;
  readonly role: string;
}

export interface TopologyExternalGrid {
  readonly id: string;
  readonly rds: string;
  readonly legacyId: string | null;
  readonly bus: string;
  readonly name: LocalizedText;
  readonly vmPu: number;
  readonly scrNormal: number;
  readonly scrWeak: number;
  readonly sRefMw: number;
}

export interface TopologyLine {
  readonly id: string;
  readonly rds: string;
  readonly legacyId: string | null;
  readonly kind: "overhead" | "cable";
  readonly name: LocalizedText;
  readonly fromBus: string;
  readonly toBus: string;
  readonly lengthKm: number;
  readonly maxIKa: number;
  readonly parallel: number;
}

export interface TopologyTransformer {
  readonly id: string;
  readonly rds: string;
  readonly legacyId: string | null;
  readonly name: LocalizedText;
  readonly hvBus: string;
  readonly lvBus: string;
  readonly snMva: number;
  readonly vnHvKv: number;
  readonly vnLvKv: number;
  readonly vectorGroup: string;
  readonly parallel: number;
  readonly hasOltc: boolean;
}

export interface TopologySwitch {
  readonly id: string;
  readonly rds: string;
  readonly legacyId: string | null;
  readonly name: LocalizedText;
  readonly ansiCode: string;
  readonly targetKind: "bus" | "line" | "transformer";
  readonly bus: string;
  readonly target: string;
  readonly closed: boolean;
}

export interface TopologyInjection {
  readonly id: string;
  readonly rds: string;
  readonly legacyId: string | null;
  readonly kind: "pv" | "bess";
  readonly name: LocalizedText;
  readonly bus: string;
  readonly totalPNomMw: number;
  readonly groupCount: number;
  readonly unitSNomMva: number;
  readonly unitsPerGroup: number;
}

export interface PlantTopology {
  readonly topologyHash: string;
  readonly registryHash: string;
  readonly plantId: string;
  readonly poiBus: string;
  readonly frequencyHz: number;
  readonly sBaseMva: number;
  readonly externalGrid: TopologyExternalGrid;
  readonly buses: readonly TopologyBus[];
  readonly lines: readonly TopologyLine[];
  readonly transformers: readonly TopologyTransformer[];
  readonly switches: readonly TopologySwitch[];
  readonly injections: readonly TopologyInjection[];
}

export class TopologyFormatError extends Error {
  override name = "TopologyFormatError";
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function reqStr(obj: Record<string, unknown>, key: string, where: string): string {
  const v = obj[key];
  if (typeof v !== "string" || v === "") throw new TopologyFormatError(`${where}.${key} must be a non-empty string`);
  return v;
}

function optStr(obj: Record<string, unknown>, key: string, where: string): string | null {
  const v = obj[key];
  if (v === null || v === undefined) return null;
  if (typeof v !== "string") throw new TopologyFormatError(`${where}.${key} must be a string or null`);
  return v;
}

function reqNum(obj: Record<string, unknown>, key: string, where: string): number {
  const v = obj[key];
  if (typeof v !== "number" || !Number.isFinite(v)) throw new TopologyFormatError(`${where}.${key} must be a finite number`);
  return v;
}

function reqBool(obj: Record<string, unknown>, key: string, where: string): boolean {
  const v = obj[key];
  if (typeof v !== "boolean") throw new TopologyFormatError(`${where}.${key} must be a boolean`);
  return v;
}

function reqArr(obj: Record<string, unknown>, key: string): Record<string, unknown>[] {
  const v = obj[key];
  if (!Array.isArray(v) || v.length === 0) throw new TopologyFormatError(`${key} must be a non-empty list`);
  return v.map((item, i) => {
    if (!isObj(item)) throw new TopologyFormatError(`${key}[${String(i)}] must be an object`);
    return item;
  });
}

function localized(obj: Record<string, unknown>, where: string): LocalizedText {
  return { es: reqStr(obj, "name_es", where), en: reqStr(obj, "name_en", where) };
}

export function parseTopology(json: unknown): PlantTopology {
  if (!isObj(json)) throw new TopologyFormatError("topology must be an object");
  const egRaw = json.external_grid;
  if (!isObj(egRaw)) throw new TopologyFormatError("external_grid must be an object");

  const buses: TopologyBus[] = reqArr(json, "buses").map((b, i) => {
    const w = `buses[${String(i)}]`;
    return {
      id: reqStr(b, "id", w),
      rds: reqStr(b, "rds", w),
      legacyId: optStr(b, "legacy_id", w),
      name: localized(b, w),
      voltageKv: reqNum(b, "voltage_kv", w),
      zone: reqStr(b, "zone", w),
      role: reqStr(b, "role", w),
    };
  });

  const lines: TopologyLine[] = reqArr(json, "lines").map((ln, i) => {
    const w = `lines[${String(i)}]`;
    const kind = reqStr(ln, "kind", w);
    if (kind !== "overhead" && kind !== "cable") throw new TopologyFormatError(`${w}.kind invalid: ${kind}`);
    return {
      id: reqStr(ln, "id", w),
      rds: reqStr(ln, "rds", w),
      legacyId: optStr(ln, "legacy_id", w),
      kind,
      name: localized(ln, w),
      fromBus: reqStr(ln, "from_bus", w),
      toBus: reqStr(ln, "to_bus", w),
      lengthKm: reqNum(ln, "length_km", w),
      maxIKa: reqNum(ln, "max_i_ka", w),
      parallel: reqNum(ln, "parallel", w),
    };
  });

  const transformers: TopologyTransformer[] = reqArr(json, "transformers").map((tr, i) => {
    const w = `transformers[${String(i)}]`;
    return {
      id: reqStr(tr, "id", w),
      rds: reqStr(tr, "rds", w),
      legacyId: optStr(tr, "legacy_id", w),
      name: localized(tr, w),
      hvBus: reqStr(tr, "hv_bus", w),
      lvBus: reqStr(tr, "lv_bus", w),
      snMva: reqNum(tr, "sn_mva", w),
      vnHvKv: reqNum(tr, "vn_hv_kv", w),
      vnLvKv: reqNum(tr, "vn_lv_kv", w),
      vectorGroup: reqStr(tr, "vector_group", w),
      parallel: reqNum(tr, "parallel", w),
      hasOltc: reqBool(tr, "has_oltc", w),
    };
  });

  const switches: TopologySwitch[] = reqArr(json, "switches").map((sw, i) => {
    const w = `switches[${String(i)}]`;
    const targetKind = reqStr(sw, "target_kind", w);
    if (targetKind !== "bus" && targetKind !== "line" && targetKind !== "transformer") {
      throw new TopologyFormatError(`${w}.target_kind invalid: ${targetKind}`);
    }
    return {
      id: reqStr(sw, "id", w),
      rds: reqStr(sw, "rds", w),
      legacyId: optStr(sw, "legacy_id", w),
      name: localized(sw, w),
      ansiCode: reqStr(sw, "ansi_code", w),
      targetKind,
      bus: reqStr(sw, "bus", w),
      target: reqStr(sw, "target", w),
      closed: reqBool(sw, "closed", w),
    };
  });

  const injections: TopologyInjection[] = reqArr(json, "injections").map((inj, i) => {
    const w = `injections[${String(i)}]`;
    const kind = reqStr(inj, "kind", w);
    if (kind !== "pv" && kind !== "bess") throw new TopologyFormatError(`${w}.kind invalid: ${kind}`);
    return {
      id: reqStr(inj, "id", w),
      rds: reqStr(inj, "rds", w),
      legacyId: optStr(inj, "legacy_id", w),
      kind,
      name: localized(inj, w),
      bus: reqStr(inj, "bus", w),
      totalPNomMw: reqNum(inj, "total_p_nom_mw", w),
      groupCount: reqNum(inj, "group_count", w),
      unitSNomMva: reqNum(inj, "unit_s_nom_mva", w),
      unitsPerGroup: reqNum(inj, "units_per_group", w),
    };
  });

  return {
    topologyHash: reqStr(json, "topology_hash", "root"),
    registryHash: reqStr(json, "registry_hash", "root"),
    plantId: reqStr(json, "plant_id", "root"),
    poiBus: reqStr(json, "poi_bus", "root"),
    frequencyHz: reqNum(json, "frequency_hz", "root"),
    sBaseMva: reqNum(json, "s_base_mva", "root"),
    externalGrid: {
      id: reqStr(egRaw, "id", "external_grid"),
      rds: reqStr(egRaw, "rds", "external_grid"),
      legacyId: optStr(egRaw, "legacy_id", "external_grid"),
      bus: reqStr(egRaw, "bus", "external_grid"),
      name: localized(egRaw, "external_grid"),
      vmPu: reqNum(egRaw, "vm_pu", "external_grid"),
      scrNormal: reqNum(egRaw, "scr_normal", "external_grid"),
      scrWeak: reqNum(egRaw, "scr_weak", "external_grid"),
      sRefMw: reqNum(egRaw, "s_ref_mw", "external_grid"),
    },
    buses,
    lines,
    transformers,
    switches,
    injections,
  };
}

export async function loadTopology(url = `${import.meta.env.BASE_URL}topology/topology.json`): Promise<PlantTopology> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`topology: HTTP ${String(res.status)}`);
  return parseTopology(await res.json());
}

type Status = "idle" | "loading" | "ready" | "error";

interface TopologyStoreState {
  status: Status;
  topology: PlantTopology | null;
  error: string | null;
  load: () => Promise<void>;
}

/** Lazy topology store used by the control room so `/planta` does not fetch topology.json. */
export const useTopologyStore = create<TopologyStoreState>()((set, get) => ({
  status: "idle",
  topology: null,
  error: null,
  load: async () => {
    if (get().status === "loading" || get().status === "ready") return;
    set({ status: "loading", error: null });
    try {
      const topology = await loadTopology();
      set({ status: "ready", topology });
    } catch (e) {
      set({ status: "error", error: e instanceof Error ? e.message : String(e) });
    }
  },
}));
