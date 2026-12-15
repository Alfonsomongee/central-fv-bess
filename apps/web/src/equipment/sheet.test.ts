import { THIN_NBSP } from "@vega/units";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseEquipment } from "../data/equipment";
import { parseLayout, trackerCentres } from "../data/layout";
import { parseRegistry } from "../data/registry";
import { NUMERIC_SIGNALS } from "../data/run";
import {
  blockAt,
  blockOfInstance,
  codeLabels,
  equipmentRects,
  formatRegistryValue,
  MAX_SHEET_FACTS,
  sheetFacts,
  sheetSignal,
  sourceHref,
  sparklinePoints,
  sparklineZero,
  specLabels,
} from "./sheet";

const pub = new URL("../../public/", import.meta.url);
const read = async (p: string) => JSON.parse(await readFile(new URL(p, pub), "utf8")) as unknown;
const registry = parseRegistry(await read("registry/registry.json"));
const catalogue = parseEquipment(await read("equipment/equipment.json"));
const layout = parseLayout(await read("layout/layout.json"));
const words = { yes: "sí", no: "no" };
const repoRoot = new URL("../../../../", import.meta.url);
const eq = (id: string) => {
  const e = catalogue.byId.get(id);
  if (!e) throw new Error(`no equipment ${id}`);
  return e;
};

describe("published equipment catalogue", () => {
  it("comes from the same registry as registry.json", () => {
    expect(catalogue.registryHash).toBe(registry.registryHash);
  });

  it("gives every block of layout.json a sheet", () => {
    for (const b of [...layout.pvBlocks, ...layout.bessBlocks]) expect(catalogue.byId.has(b.id)).toBe(true);
  });
});

describe("sheet facts", () => {
  it("labels every spec_ref in ES and EN, without figures", () => {
    for (const eq of catalogue.byId.values()) {
      for (const key of eq.specRefs) {
        for (const labels of Object.values(specLabels)) {
          expect(labels[key], key).toBeTruthy();
          expect(labels[key]).not.toMatch(/\d/);
        }
      }
    }
    expect(Object.keys(specLabels.en).sort()).toEqual(Object.keys(specLabels.es).sort());
  });

  it("shows at most five facts, each with a value, a source and a link", () => {
    for (const eq of catalogue.byId.values()) {
      const facts = sheetFacts(eq, registry, "es", words);
      expect(facts.length).toBeLessThanOrEqual(MAX_SHEET_FACTS);
      // Nothing is cut silently: the catalogue itself lists at most five facts (PRODUCT §5).
      expect(eq.specRefs.length).toBeLessThanOrEqual(MAX_SHEET_FACTS);
      expect(facts.map((f) => f.key)).toEqual(eq.specRefs);
      for (const f of facts) {
        expect(f.value.text).not.toBe("");
        expect(f.source).not.toBe("");
        expect(f.href).toMatch(/^https:\/\//);
      }
    }
  });

  it("shows the grid-forming control mode on every BESS block and the site on the weather station", () => {
    for (const eq of catalogue.byId.values()) {
      if (eq.category === "bess") expect(eq.specRefs[0]).toBe("bess.control_mode_code");
    }
    expect(catalogue.byId.get("MET-STATION")?.specRefs.length).toBeGreaterThanOrEqual(3);
  });

  it("formats registry values with their unit and locale", () => {
    const p = registry.parameters["substation.mv_cable_max_i_ka"];
    if (!p || typeof p.value !== "number") throw new Error("missing key");
    const es = formatRegistryValue(p, "es", words).text;
    expect(es).toContain(String(p.value).replace(".", ","));
    expect(es.endsWith(THIN_NBSP + p.unit)).toBe(true);
    const ratio = registry.parameters["grid.scr_weak_ratio"];
    if (!ratio) throw new Error("missing key");
    expect(formatRegistryValue(ratio, "en", words).text).toBe(String(ratio.value));
    const chem = registry.parameters["bess.chemistry_code"];
    if (!chem || typeof chem.value !== "string") throw new Error("missing key");
    expect(formatRegistryValue(chem, "es", words)).toEqual({
      text: codeLabels.es[chem.value],
      code: false,
      rawCode: chem.value,
    });
    const vectorGroup = registry.parameters["substation.transformer_vector_group_code"];
    if (!vectorGroup || typeof vectorGroup.value !== "string") throw new Error("missing key");
    expect(formatRegistryValue(vectorGroup, "es", words)).toEqual({ text: vectorGroup.value, code: true });
    expect(Object.keys(codeLabels.en).sort()).toEqual(Object.keys(codeLabels.es).sort());
  });

  it("links to the published source, or else to the registry file that exists in the repo", () => {
    for (const [key, p] of Object.entries(registry.parameters)) {
      const href = sourceHref(key, p);
      if (p.source_url) {
        expect(href).toBe(p.source_url);
      } else {
        const file = href.split("/blob/main/")[1] ?? "";
        expect(existsSync(fileURLToPath(new URL(file, repoRoot))), file).toBe(true);
      }
    }
  });

  it("marks illustrative registry values", () => {
    const scr = sheetFacts(eq("POI-REE"), registry, "en", words).find((f) => f.key === "grid.scr_weak_ratio");
    expect(scr?.illustrative).toBe(true);
  });
});

describe("value now", () => {
  it("reads only run columns, and says when the value is the plant total", () => {
    for (const eq of catalogue.byId.values()) {
      const s = sheetSignal(eq);
      if (s) expect(NUMERIC_SIGNALS).toContain(s.signal);
    }
    expect(sheetSignal(eq("PV-B07"))?.scope).toBe("plant");
    expect(sheetSignal(eq("BESS-C2"))?.signal).toBe("p_bess_mw");
    expect(sheetSignal(eq("POI-REE"))?.scope).toBe("equipment");
    expect(sheetSignal(eq("EMS-SCADA"))).toBeNull();
  });

  it("draws the day inside its box and marks zero when the series crosses it", () => {
    const pts = sparklinePoints([-2, 0, 2], 100, 20).split(" ");
    expect(pts).toEqual(["0.0,20.0", "50.0,10.0", "100.0,0.0"]);
    expect(sparklineZero([-2, 0, 2], 20)).toBe(10);
    expect(sparklineZero([0, 1, 2], 20)).toBeNull();
    expect(sparklinePoints([5, 5], 10, 4)).toBe("0.0,4.0 10.0,4.0");
  });
});

describe("scene picking", () => {
  it("maps every tracker instance back to its block", () => {
    const ids = layout.pvBlocks.map((b) => b.id);
    const counts = layout.pvBlocks.map((b) => trackerCentres(b).length);
    let i = 0;
    layout.pvBlocks.forEach((b, bi) => {
      for (let k = 0; k < (counts[bi] ?? 0); k++) expect(blockOfInstance(ids, counts, i++)).toBe(b.id);
    });
    expect(blockOfInstance(ids, counts, i)).toBeNull();
  });

  it("selects the block a ground tap lands in, and nothing outside the blocks", () => {
    for (const b of [...layout.pvBlocks, ...layout.bessBlocks]) {
      expect(blockAt(layout, (b.rect[0] + b.rect[2]) / 2, (b.rect[1] + b.rect[3]) / 2)).toBe(b.id);
    }
    expect(blockAt(layout, 0, 0)).toBeNull();
  });

  it("outlines a block, every block of a collector circuit, or substation hero equipment", () => {
    expect(equipmentRects("PV-B07", catalogue, layout, registry)).toHaveLength(1);
    const circuit = [...catalogue.byId.values()].filter((e) => e.parent === "PV-C2").length;
    expect(equipmentRects("PV-C2", catalogue, layout, registry)).toHaveLength(circuit);
    expect(equipmentRects("TR-30-220", catalogue, layout, registry)).toHaveLength(1);
    expect(equipmentRects("AIS-220KV", catalogue, layout, registry)).toHaveLength(1);
    expect(equipmentRects("GIS-30KV", catalogue, layout, registry)).toHaveLength(1);
    expect(equipmentRects("MET-STATION", catalogue, layout, registry)).toHaveLength(1);
    expect(equipmentRects("EMS-SCADA", catalogue, layout, registry)).toEqual([]);
  });
});

describe("the sheet's chart title says whose power it is (T25)", () => {
  it("a plant total next to one block names the whole battery or the whole solar plant in its first line", async () => {
    for (const lang of ["es", "en"]) {
      const m = JSON.parse(await readFile(new URL(`../i18n/${lang}.json`, import.meta.url), "utf8")) as Record<string, string>;
      expect(m.signalBess, lang).toMatch(lang === "es" ? /toda la batería \(no solo de este bloque\)/ : /whole battery \(not just this block\)/);
      expect(m.signalPv, lang).toMatch(lang === "es" ? /toda la fotovoltaica/ : /whole solar plant/);
      expect(m.sheetSignBess, lang).toBeTruthy();
    }
  });
});
