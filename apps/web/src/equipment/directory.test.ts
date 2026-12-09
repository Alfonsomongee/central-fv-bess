import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { parseEquipment } from "../data/equipment";
import { CATEGORY_ORDER, groupEquipment } from "./directory";

const pub = new URL("../../public/", import.meta.url);
const catalogue = parseEquipment(JSON.parse(await readFile(new URL("equipment/equipment.json", pub), "utf8")) as unknown);

describe("keyboard equipment directory (DESIGN §8)", () => {
  it("groups every equipment item of the published catalogue in plant order", () => {
    const groups = groupEquipment(catalogue, "es", "");
    expect(groups.map((g) => g.category)).toEqual(CATEGORY_ORDER);
    const total = groups.reduce((acc, g) => acc + g.items.length, 0);
    expect(total).toBe(catalogue.byId.size);
    expect(total).toBe(52);
  });

  it("filters equipment by id, rds code and localized name", () => {
    const byId = groupEquipment(catalogue, "es", "PPC-POI");
    expect(byId).toHaveLength(1);
    expect(byId[0]?.items.map((e) => e.id)).toEqual(["PPC-POI"]);

    const byRds = groupEquipment(catalogue, "en", "=E1.TA1");
    expect(byRds).toHaveLength(1);
    expect(byRds[0]?.items.map((e) => e.id)).toEqual(["TR-30-220"]);

    const byNameEn = groupEquipment(catalogue, "en", "weather station");
    expect(byNameEn).toHaveLength(1);
    expect(byNameEn[0]?.items.map((e) => e.id)).toEqual(["MET-STATION"]);

    expect(groupEquipment(catalogue, "es", "no-existe-equipo")).toEqual([]);
  });
});
