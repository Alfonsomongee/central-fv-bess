import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { monthlyTotals, parseYear, YEAR_COLUMNS, YEAR_KPIS, YearFormatError } from "./year";

function payload(dates: string[]) {
  const kpis = Object.fromEntries(YEAR_KPIS.map((k) => [k, 1]));
  kpis.days = dates.length;
  return {
    manifest: {
      period_start_local: dates[0],
      period_end_local: dates[dates.length - 1],
      registry_hash: "abc",
      engine_version: "0.0.0",
      illustrative_parameters: ["bess.x"],
      kpis,
    },
    dates,
    days: Object.fromEntries(YEAR_COLUMNS.map((c) => [c, dates.map((_, i) => i + 1)])),
    degradation_10y: [
      {
        year: 0,
        soh_pct: 100,
        calendar_loss_pct: 0,
        cycling_loss_pct: 0,
        usable_energy_mwh: 345.6,
        cumulative_efc: 0,
        projected_shifted_mwh: 0,
        projected_added_revenue_eur: 0,
      },
    ],
  };
}

describe("parseYear", () => {
  it("reads the published v1.2 year artifact including thermal, EMS rules and 10y degradation", async () => {
    const raw = JSON.parse(await readFile(new URL("../../public/runs/year.json", import.meta.url), "utf8")) as unknown;
    const y = parseYear(raw);
    expect(y.kpis.days).toBe(365);
    expect(y.kpis.days_with_overnight_carryover).toBeGreaterThan(0);
    expect(y.degradation10y).toHaveLength(11);
    expect(y.degradation10y[10]?.soh_pct).toBe(y.kpis.soh_year_10_pct);
  });

  it("reads the columnar daily table and the totals", () => {
    const y = parseYear(payload(["2025-12-30", "2025-12-31", "2026-01-01"]));
    expect(y.dates).toHaveLength(3);
    expect(Array.from(y.days.revenue_eur)).toEqual([1, 2, 3]);
    expect(y.kpis.days).toBe(3);
    expect(y.illustrative).toEqual(["bess.x"]);
    expect(y.degradation10y).toHaveLength(1);
  });

  it("rejects a column of the wrong length and a count that disagrees", () => {
    const bad = payload(["2026-01-01", "2026-01-02"]);
    bad.days.revenue_eur = [1];
    expect(() => parseYear(bad)).toThrow(YearFormatError);
    const badCount = payload(["2026-01-01"]);
    badCount.manifest.kpis.days = 2;
    expect(() => parseYear(badCount)).toThrow(YearFormatError);
  });
});

describe("monthlyTotals", () => {
  it("adds each calendar month in date order", () => {
    const y = parseYear(payload(["2025-12-30", "2025-12-31", "2026-01-01"]));
    expect(monthlyTotals(y, "revenue_eur")).toEqual([
      ["2025-12", 3],
      ["2026-01", 3],
    ]);
  });
});

describe("the year's revenue base (T18)", () => {
  it("revenue_eur is gross: it does not discount the notional cycling cost, so no label may say «neto»", async () => {
    const raw = JSON.parse(await readFile(new URL("../../public/runs/year.json", import.meta.url), "utf8")) as unknown;
    const y = parseYear(raw);
    const gross = y.days.revenue_eur.reduce((a, b) => a + b, 0);
    const cycling = y.days.cycle_cost_eur.reduce((a, b) => a + b, 0);
    expect(cycling).toBeGreaterThan(0);
    // The published total is the sum of the daily gross revenues, not that sum minus the cycling cost.
    expect(Math.abs(y.kpis.revenue_eur - gross)).toBeLessThan(Math.abs(cycling) / 2);
    for (const lang of ["es", "en"]) {
      const messages = JSON.parse(
        await readFile(new URL(`../i18n/${lang}.json`, import.meta.url), "utf8"),
      ) as Record<string, string>;
      for (const [key, text] of Object.entries(messages)) {
        if (key.startsWith("year")) expect(text, `${lang}.${key}`).not.toMatch(/\b(neto|net)\b/i);
      }
    }
  });

  it("step 4 and the closing state the same basis with the same words", async () => {
    for (const lang of ["es", "en"]) {
      const chapters = JSON.parse(
        await readFile(new URL(`../story/chapters.${lang}.json`, import.meta.url), "utf8"),
      ) as { chapters: { body: string }[] } | { body: string }[];
      const list = Array.isArray(chapters) ? chapters : chapters.chapters;
      const basis = lang === "es" ? "sin coste de ciclado ni degradación y con previsión perfecta" : "no cycling cost or degradation and with perfect foresight";
      expect(list.filter((c) => c.body.includes(basis)).length, lang).toBeGreaterThanOrEqual(2);
      const messages = JSON.parse(await readFile(new URL(`../i18n/${lang}.json`, import.meta.url), "utf8")) as Record<string, string>;
      expect(messages.yearHeroBasis?.toLowerCase(), lang).toContain(basis);
    }
  });
});
