import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { cellAt, parseSensitivity, SensitivityFormatError } from "./sensitivity";
import { parseYear } from "./year";

const runs = (name: string) => new URL(`../../public/runs/${name}`, import.meta.url);

describe("parseSensitivity", () => {
  it("reads the published matrix; its reference cell is the plant of year.json (ADR 0039)", async () => {
    const s = parseSensitivity(JSON.parse(await readFile(runs("bess_sensitivity.json"), "utf8")) as unknown);
    const year = parseYear(JSON.parse(await readFile(runs("year.json"), "utf8")) as unknown);
    expect(s.registryHash).toBe(year.registryHash);
    const refs = s.cells.filter((c) => c.isReference);
    expect(refs).toHaveLength(1);
    const ref = refs[0];
    expect(ref).toBeDefined();
    if (!ref) return;
    expect(Math.abs(ref.addedRevenueEur - year.kpis.bess_added_revenue_eur)).toBeLessThanOrEqual(1);
    // More power or more hours never earns less (monotonic grid).
    for (const p of s.powersMw)
      for (let i = 1; i < s.durationsH.length; i++) {
        const a = cellAt(s, p, s.durationsH[i - 1] ?? 0);
        const b = cellAt(s, p, s.durationsH[i] ?? 0);
        expect(b?.addedRevenueEur ?? 0).toBeGreaterThanOrEqual(a?.addedRevenueEur ?? 0);
      }
  });

  it("has the cycling-cost sweep of the reference battery (A6)", async () => {
    const s = parseSensitivity(JSON.parse(await readFile(runs("bess_sensitivity.json"), "utf8")) as unknown);
    const ref = s.cycleCostSweep.filter((p) => p.isReference);
    expect(ref).toHaveLength(1);
    expect(ref[0]?.addedRevenueEur).toBe(s.cells.find((c) => c.isReference)?.addedRevenueEur);
    const cycles = s.cycleCostSweep.map((p) => p.equivalentCycles);
    expect(cycles).toEqual([...cycles].sort((a, b) => b - a));
  });

  it("rejects a grid with a missing cell", () => {
    const cell = {
      p_bess_mw: 1,
      duration_h: 1,
      e_nom_mwh: 1,
      is_reference: true,
      added_revenue_eur: 1,
      added_revenue_per_mwh_eur_yr: 1,
      bess_equivalent_cycles: 1,
      soh_year_10_pct: null,
    };
    const bad = {
      manifest: { period_start_local: "2025-12-01", registry_hash: "x" },
      powers_mw: [1, 2],
      durations_h: [1],
      cells: [cell, cell],
    };
    expect(() => parseSensitivity(bad)).toThrow(SensitivityFormatError);
  });
});
