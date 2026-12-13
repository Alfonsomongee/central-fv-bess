import { describe, expect, it, vi } from "vitest";
import { ledgerToCsv, loadDailyLedger, parseLedgerRows, yearMonthsToCsv, type DailyLedgerRow } from "./ledger";

const SAMPLE_ROW: DailyLedgerRow = {
  date_local: "2026-12-12",
  day_kind: "observed",
  pv_forecast_mwh: 410.5,
  pv_observed_mwh: 398.2,
  poi_export_mwh: 376.1,
  bess_charged_mwh: 120.4,
  bess_discharged_mwh: 105.9,
  bess_equivalent_cycles: 0.306,
  bess_aux_mwh: 8.2,
  bess_temp_cell_max_c: 29.4,
  price_min_eur_per_mwh: 12.1,
  price_mean_eur_per_mwh: 68.5,
  price_max_eur_per_mwh: 135.4,
  pv_only_revenue_eur: 25100.5,
  revenue_rules_eur: 31250.2,
  revenue_mpc_eur: 32900.4,
  revenue_perfect_eur: 34120.9,
  cycle_cost_eur: 1059.0,
  forecast_error_eur: 1220.5,
  registry_hash: "abc123",
  engine_version: "0.1.0",
  weather_source: "Open-Meteo",
  updated_utc: "2026-12-13T08:00:00Z",
};

describe("daily ledger client", () => {
  it("parses valid rows sorted by date_local and skips malformed entries", () => {
    const second = { ...SAMPLE_ROW, date_local: "2026-12-11" };
    const parsed = parseLedgerRows([SAMPLE_ROW, { date_local: "bad" }, second]);
    expect(parsed.map((r) => r.date_local)).toEqual(["2026-12-11", "2026-12-12"]);
  });

  it("reads Supabase first when credentials are configured, else falls back cleanly to live-runs", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify([SAMPLE_ROW]), { status: 200 }))
      .mockResolvedValueOnce(new Response("server error", { status: 500 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ schema_version: 1, updated_utc: "2026-12-13T08:00:00Z", rows: [SAMPLE_ROW] }), {
          status: 200,
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    try {
      const fromSupa = await loadDailyLedger(undefined, {
        supabaseUrl: "https://example.supabase.co",
        supabaseAnonKey: "anon-key",
        liveRunsBaseUrl: "https://live/",
      });
      expect(fromSupa.source).toBe("supabase");
      expect(fromSupa.rows).toHaveLength(1);

      const fallback = await loadDailyLedger(undefined, {
        supabaseUrl: "https://example.supabase.co",
        supabaseAnonKey: "anon-key",
        liveRunsBaseUrl: "https://live/",
      });
      expect(fallback.source).toBe("live-runs");
      expect(fallback.rows).toHaveLength(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("serializes daily ledger and monthly CSV exports accurately", () => {
    const csv = ledgerToCsv([SAMPLE_ROW]);
    const lines = csv.trim().split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("date_local,day_kind,pv_forecast_mwh");
    expect(lines[1]).toContain("2026-12-12,observed,410.5");

    const monthly = yearMonthsToCsv([
      { month: "2026-05", pvMwh: 38120.5, shiftedMwh: 10200.1, revenueEur: 2150000, pvOnlyRevenueEur: 950000 },
    ]);
    expect(monthly).toContain("month,pv_ac_available_mwh,bess_discharged_mwh,revenue_eur,pv_only_revenue_eur");
    expect(monthly).toContain("2026-05,38120.500,10200.100,2150000.00,950000.00");
  });
});
