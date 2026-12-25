import { readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { parseEventManifest } from "../data/event";
import { parseRegistry } from "../data/registry";
import { parseManifest } from "../data/runManifest";
import {
  ADRS,
  buildRegistryRows,
  countRegistry,
  filterRegistryRows,
  MAX_REGISTRY_QUERY_LEN,
  PLANT_SUMMARY_KEYS,
  sanitizeRegistryQuery,
} from "./howItWorks";

const registry = parseRegistry(
  JSON.parse(await readFile(new URL("../../public/registry/registry.json", import.meta.url), "utf8")) as unknown,
);
const manifest = parseManifest(
  JSON.parse(await readFile(new URL("../../public/runs/2026-05-26.manifest.json", import.meta.url), "utf8")) as unknown,
);
const eventManifest = parseEventManifest(
  JSON.parse(await readFile(new URL("../../public/runs/event-gfm-vs-gfl.manifest.json", import.meta.url), "utf8")) as unknown,
);

describe("how-it-works data layer", () => {
  it("parses full run provenance (sources, assumptions, counterfactual, validation_checks, layout)", () => {
    expect(manifest.sources?.market?.provider).toContain("OMIE");
    expect(manifest.sources?.weather?.provider).toContain("Open-Meteo");
    expect(manifest.counterfactual_pv_only?.kpi_keys.length).toBeGreaterThanOrEqual(4);
    expect(manifest.validation_checks?.all_power_flows_converged).toBe(true);
    expect(manifest.layout?.tracker_count).toBeGreaterThan(0);
  });

  it("summarizes every registry parameter and counts illustrative parameters in both runs accurately", () => {
    const rows = buildRegistryRows(registry, manifest, "es", { yes: "sí", no: "no" }, eventManifest);
    const counts = countRegistry(rows);
    expect(counts.total).toBe(Object.keys(registry.parameters).length);
    expect(counts.normative + counts.market + counts.design + counts.illustrative).toBe(counts.total);
    expect(counts.illustrativeInRun).toBe(manifest.illustrative_parameters.length);
    expect(counts.verified).toBeGreaterThanOrEqual(40);
    const scr = rows.find((r) => r.key === "grid.scr_normal_ratio");
    expect(scr?.inPublishedRun).toBe(true);
    expect(scr?.inEventRun).toBe(true);
  });

  it("has every plant summary key present in the published registry", () => {
    for (const key of PLANT_SUMMARY_KEYS) {
      expect(registry.parameters[key], key).toBeDefined();
    }
  });

  it("filters registry rows by kind and free-text query", () => {
    const rows = buildRegistryRows(registry, manifest, "en", { yes: "yes", no: "no" });
    const normative = filterRegistryRows(rows, "normative", "");
    expect(normative.every((r) => r.kind === "normative")).toBe(true);
    expect(normative.length).toBeGreaterThan(20);

    const rd1064 = filterRegistryRows(rows, "all", "1064/2026");
    expect(rd1064.some((r) => r.key === "regulation.rd_1064_2026_code")).toBe(true);
  });

  it("lists every decision of docs/adr with ES and EN titles", () => {
    const written = readdirSync(new URL("../../../../docs/adr/", import.meta.url)).filter((f) => f.endsWith(".md"));
    expect(ADRS.map((a) => a.file)).toEqual(written.sort());
    for (const a of ADRS) {
      expect(a.href).toMatch(/^https:\/\/github\.com\//);
      expect(a.title.es.length).toBeGreaterThan(10);
      expect(a.title.en.length).toBeGreaterThan(10);
    }
  });

  it("sanitizes registry search queries by removing control characters and capping length", () => {
    expect(sanitizeRegistryQuery(null)).toBe("");
    expect(sanitizeRegistryQuery("poi\u0000\u001f_mw\u007f")).toBe("poi_mw");
    const long = "a".repeat(MAX_REGISTRY_QUERY_LEN + 40);
    expect(sanitizeRegistryQuery(long)).toHaveLength(MAX_REGISTRY_QUERY_LEN);
  });
});
