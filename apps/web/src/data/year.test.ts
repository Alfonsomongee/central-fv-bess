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
  };
}

describe("parseYear", () => {
  it("reads the columnar daily table and the totals", () => {
    const y = parseYear(payload(["2025-12-30", "2025-12-31", "2026-01-01"]));
    expect(y.dates).toHaveLength(3);
    expect(Array.from(y.days.revenue_eur)).toEqual([1, 2, 3]);
    expect(y.kpis.days).toBe(3);
    expect(y.illustrative).toEqual(["bess.x"]);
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
