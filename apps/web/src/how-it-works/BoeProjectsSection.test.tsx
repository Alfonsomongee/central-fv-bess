import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  BoeProjectsFormatError,
  parseBoeProjects,
  plantMetrics,
  projectMetrics,
  type BoeProject,
  type BoeProjects,
} from "../data/boeProjects";
import { parseRegistry, registryNumber } from "../data/registry";
import { pageMessages } from "../i18n/pages";
import { BoeProjectsSection } from "./BoeProjectsSection";

const read = (path: string): unknown => JSON.parse(readFileSync(new URL(`../../public/${path}`, import.meta.url), "utf-8"));
const registry = parseRegistry(read("registry/registry.json"));

// Test fixture with round numbers, not real data: the real rows come from the published JSON.
const row = (over: Partial<BoeProject>): BoeProject => ({
  id: "fixture",
  notice: "BOE-B-2026-1",
  published_on: "2026-01-02",
  pdf_url: "https://www.boe.es/boe/dias/2026/01/02/pdfs/BOE-B-2026-1.pdf",
  province: "P",
  municipality: "M",
  bess_name: "B",
  pv_name: "F",
  pv_mw: { value: 50, page: 10 },
  bess_mw: { value: 20, page: 11 },
  bess_mwh: { value: 80, page: 11, basis: "nominal" },
  access_mw: null,
  verified_by: "Reviewer",
  verified_on: "2026-01-03",
  ...over,
});

const doc = (projects: BoeProject[], candidates = projects.length): BoeProjects => ({
  candidates,
  verified: projects.length,
  projects,
});

describe("BOE projects data", () => {
  it("parses the published file, which holds verified rows only", () => {
    const data = parseBoeProjects(read("references/boe_projects.json"));
    expect(data.verified).toBe(data.projects.length);
    expect(data.candidates).toBeGreaterThanOrEqual(data.verified);
  });

  it("refuses a PDF link outside the BOE", () => {
    const bad = { candidates: 1, verified: 1, projects: [{ ...row({}), pdf_url: "https://example.com/x.pdf" }] };
    expect(() => parseBoeProjects(bad)).toThrow(BoeProjectsFormatError);
  });

  it("uses the access capacity when the notice gives it, else the PV installed power", () => {
    expect(projectMetrics(row({})).bessOverAccess).toBeCloseTo(20 / 50);
    expect(projectMetrics(row({})).accessIsPvProxy).toBe(true);
    const withAccess = projectMetrics(row({ access_mw: { value: 40, page: 11 } }));
    expect(withAccess.bessOverAccess).toBeCloseTo(20 / 40);
    expect(withAccess.accessIsPvProxy).toBe(false);
    expect(withAccess.durationH).toBeCloseTo(4);
  });

  it("takes the plant's figures from the registry", () => {
    const m = plantMetrics(registry);
    const bess = registryNumber(registry, "bess.power_mw");
    expect(m.bessOverAccess).toBeCloseTo(bess / registryNumber(registry, "poi.access_capacity_mw"));
    expect(m.durationH).toBeCloseTo(registryNumber(registry, "bess.energy_mwh") / bess);
  });
});

describe("BoeProjectsSection", () => {
  it("publishes no table or chart while no row is verified", () => {
    const html = renderToStaticMarkup(
      <BoeProjectsSection data={doc([], 13)} registry={registry} locale="es" t={pageMessages.es} />,
    );
    expect(html).toContain('data-testid="hiw-boe-pending"');
    expect(html).toContain("13");
    expect(html).not.toContain("hiw-boe-table");
    expect(html).not.toContain("<svg");
  });

  it("draws both strips, the plant marker and a row with its PDF and pages", () => {
    const html = renderToStaticMarkup(
      <BoeProjectsSection data={doc([row({})], 3)} registry={registry} locale="en" t={pageMessages.en} />,
    );
    expect(html).toContain('data-testid="hiw-boe-ratio"');
    expect(html).toContain('data-testid="hiw-boe-duration"');
    expect(html).toContain(pageMessages.en.hiwBoePlant);
    expect(html).toContain('href="https://www.boe.es/boe/dias/2026/01/02/pdfs/BOE-B-2026-1.pdf"');
    expect(html).toContain("pp. PV 10, MW 11, MWh 11");
    expect(html).toContain(pageMessages.en.hiwBoeProxyNote);
    expect(html).toContain("Rows checked against the notice PDF by: Reviewer (2026-01-03).");
  });

  it("says what the sample is: between which dates, and that nothing is built yet", () => {
    const rows = [row({ published_on: "2026-01-09" }), row({ id: "b", published_on: "2026-01-02" })];
    const html = (locale: "es" | "en") =>
      renderToStaticMarkup(<BoeProjectsSection data={doc(rows)} registry={registry} locale={locale} t={pageMessages[locale]} />);
    expect(html("es")).toContain("anuncios publicados entre el 02/01/2026 y el 09/01/2026");
    expect(html("es")).toContain("no plantas construidas");
    expect(html("en")).toContain("notices published between 2026-01-02 and 2026-01-09");
    expect(html("en")).toContain("not built plants");
  });
});
