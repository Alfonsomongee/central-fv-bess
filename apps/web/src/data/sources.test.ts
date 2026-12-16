import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { chapterSources, sourceIds } from "../story/SourcePanel";
import { CHAPTERS } from "../story/story";
import { parseRegistry } from "./registry";
import { filterReferences, parseBibliography, parseTrace, SourcesFormatError } from "./sources";

const read = (path: string): unknown => JSON.parse(readFileSync(new URL(`../../public/${path}`, import.meta.url), "utf-8"));

const bibliography = parseBibliography(read("bibliography/bibliography.json"));
const trace = parseTrace(read("runs/trace.json"));
const registry = parseRegistry(read("registry/registry.json"));

describe("published sources", () => {
  it("come from the same registry as the page", () => {
    expect(bibliography.registryHash).toBe(registry.registryHash);
    for (const run of Object.values(trace.runs)) expect(run.registry_hash).toBe(registry.registryHash);
  });

  it("pin every code link to the trace commit, never main", () => {
    for (const fig of Object.values(trace.figures)) {
      for (const c of fig.code) {
        expect(c.url).toContain(`/blob/${trace.commit}/`);
        expect(c.url).not.toContain("/blob/main/");
      }
    }
  });

  it("refuse a trace that is not pinned", () => {
    const bad = { commit: "a".repeat(40), runs: {}, figures: { x: { run: "r", code: [{ name: "f", path: "p", url: "https://x/blob/main/p" }], parameter_prefixes: [], cites: [] } } };
    expect(() => parseTrace(bad)).toThrow(SourcesFormatError);
  });

  it("cite only works that exist", () => {
    for (const fig of Object.values(trace.figures)) for (const c of fig.cites) expect(bibliography.byId.has(c)).toBe(true);
    for (const p of Object.values(registry.parameters)) for (const c of p.cites ?? []) expect(bibliography.byId.has(c)).toBe(true);
  });
});

describe("chapter sources", () => {
  it("reach a primary source from every chapter with figures (figure → panel → source)", () => {
    for (const spec of CHAPTERS) {
      const id = spec.id;
      if (Object.keys(spec.values).length === 0) continue;
      const src = chapterSources(spec, trace, registry);
      expect(src.cites.length, `chapter ${String(id)}`).toBeGreaterThan(0);
      for (const c of src.cites) expect(bibliography.byId.get(c)?.url).toMatch(/^https?:\/\//);
    }
  });

  it("map a KPI difference to both KPIs", () => {
    expect(sourceIds({ kind: "kpiDiff", plus: "a", minus: "b" }).figures).toEqual(["kpi:a", "kpi:b"]);
  });
});

describe("bibliography search", () => {
  it("finds a work by a registry key that cites it", () => {
    const key = bibliography.references.find((r) => r.cited_by.length > 0)?.cited_by[0] ?? "";
    expect(filterReferences(bibliography.references, key, "es").length).toBeGreaterThan(0);
    expect(filterReferences(bibliography.references, "", "en")).toHaveLength(bibliography.references.length);
  });
});
