/**
 * Grouping and filtering selectors for the keyboard-accessible equipment directory (DESIGN §8).
 * Pure functions tested in directory.test.ts.
 */
import type { Locale } from "@vega/units";
import type { Equipment, EquipmentCatalogue } from "../data/equipment";

export type DirectoryCategory =
  | "grid"
  | "substation_hv"
  | "substation_mv"
  | "control"
  | "site"
  | "collector_mv"
  | "pv"
  | "bess";

export const CATEGORY_ORDER: readonly DirectoryCategory[] = [
  "grid",
  "substation_hv",
  "substation_mv",
  "control",
  "site",
  "collector_mv",
  "pv",
  "bess",
];

export interface DirectoryGroup {
  readonly category: DirectoryCategory;
  readonly items: readonly Equipment[];
}

/** Filters equipment by id, IEC 81346 rds code, localized name or role, and groups by plant area. */
export function groupEquipment(
  catalogue: EquipmentCatalogue,
  locale: Locale,
  query: string,
): DirectoryGroup[] {
  const q = query.trim().toLocaleLowerCase(locale);
  const buckets = new Map<DirectoryCategory, Equipment[]>();
  for (const cat of CATEGORY_ORDER) buckets.set(cat, []);

  for (const eq of catalogue.byId.values()) {
    if (q !== "") {
      const hay = `${eq.id} ${eq.rds} ${eq.name[locale]} ${eq.role[locale]}`.toLocaleLowerCase(locale);
      if (!hay.includes(q)) continue;
    }
    const list = buckets.get(eq.category as DirectoryCategory);
    if (list) list.push(eq);
  }

  const groups: DirectoryGroup[] = [];
  for (const category of CATEGORY_ORDER) {
    const items = buckets.get(category) ?? [];
    if (items.length > 0) groups.push({ category, items });
  }
  return groups;
}
