import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ledgerToCsv,
  ledgerToJson,
  closedMpcRevenue,
  loadDailyLedger,
  parseLedgerRows,
  yearMonthsToCsv,
  type DailyLedgerRow,
} from "./ledger";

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
  it("puts the rows in order and counts the ones it cannot read (A16)", () => {
    const second = { ...SAMPLE_ROW, date_local: "2026-12-11" };
    const { rows, discarded } = parseLedgerRows([
      SAMPLE_ROW,
      { date_local: "bad" },
      second,
      { ...SAMPLE_ROW, revenue_mpc_eur: "many" },
    ]);
    expect(rows.map((r) => r.date_local)).toEqual(["2026-12-11", "2026-12-12"]);
    expect(discarded).toBe(2);
  });

  it("keeps the columns added in December and tells an absent one from an empty one", () => {
    const { rows } = parseLedgerRows([
      { ...SAMPLE_ROW, date_local: "2026-12-11" },
      { ...SAMPLE_ROW, pv_available_mwh: 412.3, forecast_error_net_eur: null, cycle_basis: "usable", other: 1 },
    ]);
    expect(rows[0]).toEqual({ ...SAMPLE_ROW, date_local: "2026-12-11" });
    expect(rows[1]).toEqual({
      ...SAMPLE_ROW,
      pv_available_mwh: 412.3,
      forecast_error_net_eur: null,
      cycle_basis: "usable",
    });
  });

  it("never puts the predictive income of an unfinished run next to the figures of the closed day", () => {
    expect(closedMpcRevenue(SAMPLE_ROW), "rows of before December do not say it").toBe(32900.4);
    expect(closedMpcRevenue({ ...SAMPLE_ROW, forecast_run_kind: "observed" })).toBe(32900.4);
    expect(closedMpcRevenue({ ...SAMPLE_ROW, forecast_run_kind: "today" })).toBeNull();
    expect(closedMpcRevenue({ ...SAMPLE_ROW, day_kind: "today", forecast_run_kind: "today" })).toBe(32900.4);
  });

  it("serializes daily ledger and monthly CSV exports accurately", () => {
    const csv = ledgerToCsv([SAMPLE_ROW]);
    const lines = dataLines(csv);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("date_local,day_kind,pv_forecast_mwh");
    expect(lines[1]).toContain("2026-12-12,observed,410.5");
    // The columns of December go last, so a script that reads by position still works.
    expect(lines[0]).toMatch(/,updated_utc,cycle_basis,pv_available_mwh,/);

    const monthly = yearMonthsToCsv([
      { month: "2026-05", pvMwh: 38120.5, shiftedMwh: 10200.1, revenueEur: 2150000, pvOnlyRevenueEur: 950000 },
    ]);
    expect(monthly).toContain("month,pv_ac_available_mwh,bess_discharged_mwh,revenue_eur,pv_only_revenue_eur");
    expect(monthly).toContain("2026-05,38120.500,10200.100,2150000.00,950000.00");
  });

  it("credits every third-party source and its licence at the top of each download", () => {
    const daily = ledgerToCsv([SAMPLE_ROW]);
    const yearly = yearMonthsToCsv([
      { month: "2026-05", pvMwh: 1, shiftedMwh: 1, revenueEur: 1, pvOnlyRevenueEur: 1 },
    ]);
    for (const csv of [daily, yearly]) {
      const header = csv.slice(0, csv.indexOf(dataLines(csv)[0] ?? ""));
      expect(header).toContain("Weather data by Open-Meteo.com (https://open-meteo.com/)");
      expect(header).toContain("CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)");
      expect(header).toContain("OMIE (https://www.omie.es/)");
      expect(header).toContain("fictional plant");
    }
    // Real days come from satellite irradiance; the year from the ERA5 / IFS archive.
    expect(daily).toContain("EUMETSAT");
    expect(yearly).toContain("Contains modified Copernicus Climate Change Service information");
    expect(yearly).toContain("Neither the European Commission nor ECMWF is responsible");
  });

  it("carries the same credits inside the JSON download without touching the rows", () => {
    const json = JSON.parse(
      ledgerToJson({ source: "live-runs", updatedUtc: "2026-12-13T08:00:00Z", rows: [SAMPLE_ROW], discarded: 0 }),
    ) as { data_sources: { name: string; license: string; url: string }[]; source: string; rows: unknown[] };
    expect(json.data_sources.map((s) => s.name)).toEqual(["Open-Meteo", "OMIE"]);
    expect(json.data_sources.every((s) => s.license !== "" && s.url.startsWith("https://"))).toBe(true);
    expect(json.source).toBe("live-runs");
    expect(json.rows).toEqual([SAMPLE_ROW]);
  });
});

describe("where the ledger is read from (A16)", () => {
  const SUPABASE = { supabaseUrl: "https://example.supabase.co", supabaseAnonKey: "anon-key" };
  const LIVE = { liveRunsBaseUrl: "https://live/" };
  /** PostgREST never gives more than this many rows at once, whatever is asked for. */
  const SERVER_LIMIT = 1000;

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** Days from 2020-01-01 on, one row each. */
  const daysOf = (count: number) =>
    Array.from({ length: count }, (_, i) => ({
      ...SAMPLE_ROW,
      date_local: new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10),
    }));

  function serve(answers: { supabase?: readonly object[] | number; file?: readonly object[] | number }): void {
    vi.stubGlobal("fetch", (address: string) => {
      const url = new URL(address);
      const fromTable = url.host === "example.supabase.co";
      const answer = fromTable ? answers.supabase : answers.file;
      if (answer === undefined) return Promise.reject(new TypeError("network down"));
      if (typeof answer === "number") return Promise.resolve(new Response("no", { status: answer }));
      if (!fromTable) {
        return Promise.resolve(Response.json({ schema_version: 1, updated_utc: "2026-12-13T08:00:00Z", rows: answer }));
      }
      const query = url.searchParams;
      const ordered = query.get("order") === "date_local.desc" ? [...answer].reverse() : answer;
      const offset = Number(query.get("offset") ?? 0);
      const limit = Math.min(Number(query.get("limit") ?? SERVER_LIMIT), SERVER_LIMIT);
      return Promise.resolve(Response.json(ordered.slice(offset, offset + limit)));
    });
  }

  it("reads every day of a table longer than what the server gives at once", async () => {
    const days = daysOf(2100);
    serve({ supabase: days });
    const ledger = await loadDailyLedger(undefined, { ...SUPABASE, ...LIVE });
    expect(ledger.source).toBe("supabase");
    expect(ledger.rows).toHaveLength(2100);
    expect(ledger.rows.at(-1)?.date_local).toBe(days.at(-1)?.date_local);
  });

  it("goes to the published file when the table is empty, unreadable or unreachable", async () => {
    for (const supabase of [[], [{ date_local: "bad" }], 401, undefined] as const) {
      serve({ ...(supabase === undefined ? {} : { supabase }), file: [SAMPLE_ROW] });
      const ledger = await loadDailyLedger(undefined, { ...SUPABASE, ...LIVE });
      expect(ledger).toMatchObject({ source: "live-runs", rows: [SAMPLE_ROW], discarded: 0 });
    }
  });

  it("tells a ledger without days from one that could not be read", async () => {
    serve({ file: [] });
    expect((await loadDailyLedger(undefined, LIVE)).rows).toEqual([]);
    serve({ file: 404 });
    await expect(loadDailyLedger(undefined, LIVE)).rejects.toThrow("404");
    serve({ supabase: [] });
    await expect(loadDailyLedger(undefined, { ...SUPABASE, ...LIVE })).rejects.toThrow();
  });
});

function dataLines(csv: string): string[] {
  return csv
    .trim()
    .split("\n")
    .filter((line) => !line.startsWith("#"));
}
