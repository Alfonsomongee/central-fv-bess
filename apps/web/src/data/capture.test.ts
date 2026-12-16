import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { CAPTURE_FIELDS, CaptureFormatError, parseCapture } from "./capture";
import { parseYear } from "./year";

function period(name: string) {
  return {
    period: name,
    ...Object.fromEntries(CAPTURE_FIELDS.map((f) => [f, 1])),
    pv_capture_ratio_pct: null,
    hybrid_capture_ratio_pct: 50,
  };
}

function payload(months: string[]) {
  return {
    manifest: {
      period_start_local: "2025-12-01",
      period_end_local: "2026-11-30",
      registry_hash: "abc",
      engine_version: "0.0.0",
    },
    annual: period("annual"),
    monthly: months.map(period),
  };
}

const runs = (name: string) => new URL(`../../public/runs/${name}`, import.meta.url);

describe("parseCapture", () => {
  it("reads the published artifact and agrees with year.json (ADR 0038)", async () => {
    const capture = parseCapture(JSON.parse(await readFile(runs("capture_prices.json"), "utf8")) as unknown);
    const year = parseYear(JSON.parse(await readFile(runs("year.json"), "utf8")) as unknown);
    expect(capture.monthly).toHaveLength(12);
    expect(capture.registryHash).toBe(year.registryHash);
    expect(capture.periodStart).toBe(year.periodStart);
    expect(capture.periodEnd).toBe(year.periodEnd);
    // Same revenues as year.json within 1 EUR, and captured price x energy within the price's rounding
    // to 0.01 EUR/MWh (acceptance of ADR 0038).
    const a = capture.annual.values;
    expect(Math.abs(a.hybrid_revenue_eur - year.kpis.revenue_eur)).toBeLessThanOrEqual(1);
    expect(Math.abs(a.pv_only_revenue_eur - year.kpis.pv_only_revenue_eur)).toBeLessThanOrEqual(1);
    expect(Math.abs(a.hybrid_net_captured_eur_per_mwh * a.hybrid_poi_net_mwh - a.hybrid_revenue_eur)).toBeLessThanOrEqual(
      0.005 * a.hybrid_poi_net_mwh,
    );
  });

  it("keeps null capture ratios", () => {
    const c = parseCapture(payload(["2026-01"]));
    expect(c.annual.pvCaptureRatioPct).toBeNull();
    expect(c.annual.hybridCaptureRatioPct).toBe(50);
  });

  it("rejects a malformed month or a missing field", () => {
    expect(() => parseCapture(payload(["2026-1"]))).toThrow(CaptureFormatError);
    const bad = payload(["2026-01"]);
    delete (bad.annual as Record<string, unknown>).baseload_eur_per_mwh;
    expect(() => parseCapture(bad)).toThrow(CaptureFormatError);
    expect(() => parseCapture({ ...payload([]), monthly: [] })).toThrow(CaptureFormatError);
  });
});
