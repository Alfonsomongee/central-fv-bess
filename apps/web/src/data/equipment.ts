/**
 * Equipment catalogue written by `vega assets export` from data/assets/equipment.yaml
 * (schema: packages/schema/equipment.schema.json). Names and roles only: every figure on the
 * equipment sheet comes from the registry keys in `specRefs`.
 */

export interface Equipment {
  readonly id: string;
  readonly rds: string;
  readonly category: string;
  readonly parent: string | null;
  readonly name: { readonly es: string; readonly en: string };
  readonly role: { readonly es: string; readonly en: string };
  readonly specRefs: readonly string[];
}

export interface EquipmentCatalogue {
  readonly equipmentHash: string;
  readonly registryHash: string;
  readonly byId: ReadonlyMap<string, Equipment>;
}

export class EquipmentFormatError extends Error {
  override name = "EquipmentFormatError";
}

function str(v: unknown, where: string): string {
  if (typeof v !== "string" || v === "") throw new EquipmentFormatError(`${where} must be a non-empty string`);
  return v;
}

export function parseEquipment(json: unknown): EquipmentCatalogue {
  if (typeof json !== "object" || json === null) throw new EquipmentFormatError("equipment must be an object");
  const d = json as Record<string, unknown>;
  if (!Array.isArray(d.equipment) || d.equipment.length === 0) throw new EquipmentFormatError("equipment list missing");
  const byId = new Map<string, Equipment>();
  d.equipment.forEach((raw: unknown, i) => {
    if (typeof raw !== "object" || raw === null) throw new EquipmentFormatError(`equipment[${String(i)}] must be an object`);
    const e = raw as Record<string, unknown>;
    const id = str(e.id, `equipment[${String(i)}].id`);
    if (byId.has(id)) throw new EquipmentFormatError(`duplicate equipment id ${id}`);
    const refs = e.spec_refs;
    if (!Array.isArray(refs) || !refs.every((r): r is string => typeof r === "string")) {
      throw new EquipmentFormatError(`${id}.spec_refs must be a list of strings`);
    }
    byId.set(id, {
      id,
      rds: str(e.rds, `${id}.rds`),
      category: str(e.category, `${id}.category`),
      parent: e.parent === null ? null : str(e.parent, `${id}.parent`),
      name: { es: str(e.name_es, `${id}.name_es`), en: str(e.name_en, `${id}.name_en`) },
      role: { es: str(e.role_es, `${id}.role_es`), en: str(e.role_en, `${id}.role_en`) },
      specRefs: refs,
    });
  });
  return {
    equipmentHash: str(d.equipment_hash, "equipment_hash"),
    registryHash: str(d.registry_hash, "registry_hash"),
    byId,
  };
}

export async function loadEquipment(url = `${import.meta.env.BASE_URL}equipment/equipment.json`): Promise<EquipmentCatalogue> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`equipment: HTTP ${String(res.status)}`);
  return parseEquipment(await res.json());
}
