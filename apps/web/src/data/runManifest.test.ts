import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseManifest } from "./runManifest";

const read = (relative: string): Record<string, unknown> =>
  JSON.parse(readFileSync(fileURLToPath(new URL(relative, import.meta.url)), "utf8")) as Record<string, unknown>;

/** Published on 2026-12-22 by the previous engine: none of the newer optional fields. */
const beforeTheNewFields = read("../../../../engine/tests/fixtures/live_runs/today.manifest.json");
const published = read("../../public/runs/2026-05-26.manifest.json");

describe("manifest of a day published before the newer fields existed", () => {
  it("keeps the EMS comparison and leaves out what the file does not say", () => {
    const { ems, pv_forecast: provenance } = parseManifest(beforeTheNewFields);
    expect(ems?.forecast_error_cost_eur).toBe(1862.48);
    expect(ems).not.toHaveProperty("forecast_error_net_eur");
    expect(ems?.strategies.perfect_foresight).not.toHaveProperty("added_value");
    expect(ems?.strategies.perfect_foresight).not.toHaveProperty("final_soc_pct");
    expect(provenance).toBeUndefined();
  });
});

describe("manifest with the newer fields", () => {
  it("reads the breakdown of the added revenue as published", () => {
    const { ems } = parseManifest(published);
    const raw = (published.ems as { strategies: { fixed_rules: { added_value: unknown; final_soc_pct: number } } })
      .strategies.fixed_rules;
    expect(ems?.strategies.fixed_rules.added_value).toEqual(raw.added_value);
    expect(ems?.strategies.fixed_rules.final_soc_pct).toBe(raw.final_soc_pct);
    expect(ems?.forecast_error_net_eur).toBeNull();
  });

  it("reads the net forecast error and the forecast provenance", () => {
    const provenance = {
      origin: "d_minus_1",
      issued_utc: "2026-12-21T17:00:00Z",
      first_issued_utc: "2026-12-21T13:00:00Z",
      missing_reason: null,
    };
    const manifest = parseManifest({
      ...published,
      pv_forecast: provenance,
      ems: { ...(published.ems as object), forecast_error_cost_eur: -12.5, forecast_error_net_eur: 88.1 },
    });
    expect(manifest.ems?.forecast_error_net_eur).toBe(88.1);
    expect(manifest.ems?.forecast_error_cost_eur).toBe(-12.5);
    expect(manifest.pv_forecast).toEqual(provenance);
  });

  it("drops a breakdown with a missing figure instead of showing it incomplete", () => {
    const strategies = (published.ems as { strategies: Record<string, object> }).strategies;
    const manifest = parseManifest({
      ...published,
      ems: {
        ...(published.ems as object),
        strategies: { ...strategies, fixed_rules: { ...strategies.fixed_rules, added_value: { total_eur: 1 } } },
      },
    });
    expect(manifest.ems?.strategies.fixed_rules).not.toHaveProperty("added_value");
    expect(manifest.ems?.strategies.perfect_foresight).toHaveProperty("added_value");
  });
});
