/**
 * Cumulative daily operating ledger reader and CSV/JSON export helpers (ADR 0025).
 *
 * When `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are configured in the build environment,
 * the browser reads directly from Supabase PostgREST (`public.daily_ledger`). Otherwise — or on
 * fallback — it reads the static `history/daily-ledger.json` written by `.github/workflows/daily-run.yml`.
 */
import { csvCredits, LEDGER_SOURCES, PLANT_NOTICE, YEAR_SOURCES } from "./attribution";
import { fetchJson } from "./http";
import { LIVE_RUNS_BASE_URL } from "./live";

export interface DailyLedgerRow {
  readonly date_local: string;
  readonly day_kind: string;
  readonly pv_forecast_mwh: number | null;
  readonly pv_observed_mwh: number;
  readonly poi_export_mwh: number;
  readonly bess_charged_mwh: number;
  readonly bess_discharged_mwh: number;
  readonly bess_equivalent_cycles: number;
  readonly bess_aux_mwh: number;
  readonly bess_temp_cell_max_c: number;
  readonly price_min_eur_per_mwh: number;
  readonly price_mean_eur_per_mwh: number;
  readonly price_max_eur_per_mwh: number;
  readonly pv_only_revenue_eur: number;
  readonly revenue_rules_eur: number;
  readonly revenue_mpc_eur: number | null;
  readonly revenue_perfect_eur: number;
  readonly cycle_cost_eur: number;
  readonly forecast_error_eur: number | null;
  readonly registry_hash: string;
  readonly engine_version: string;
  readonly weather_source: string;
  readonly updated_utc: string;
}

export type LedgerSource = "supabase" | "live-runs" | "empty";

export interface LedgerLoadResult {
  readonly source: LedgerSource;
  readonly updatedUtc: string | null;
  readonly rows: readonly DailyLedgerRow[];
}

export const LEDGER_CSV_COLUMNS: readonly (keyof DailyLedgerRow)[] = [
  "date_local",
  "day_kind",
  "pv_forecast_mwh",
  "pv_observed_mwh",
  "poi_export_mwh",
  "bess_charged_mwh",
  "bess_discharged_mwh",
  "bess_equivalent_cycles",
  "bess_aux_mwh",
  "bess_temp_cell_max_c",
  "price_min_eur_per_mwh",
  "price_mean_eur_per_mwh",
  "price_max_eur_per_mwh",
  "pv_only_revenue_eur",
  "revenue_rules_eur",
  "revenue_mpc_eur",
  "revenue_perfect_eur",
  "cycle_cost_eur",
  "forecast_error_eur",
  "registry_hash",
  "engine_version",
  "weather_source",
  "updated_utc",
];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function asStr(v: unknown): string | null {
  return typeof v === "string" && v !== "" ? v : null;
}

function asNum(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function asNullableNum(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  return asNum(v);
}

export function parseLedgerRow(raw: unknown): DailyLedgerRow | null {
  if (!isRecord(raw)) return null;
  const dateLocal = asStr(raw.date_local);
  const dayKind = asStr(raw.day_kind);
  const pvObserved = asNum(raw.pv_observed_mwh);
  const poiExport = asNum(raw.poi_export_mwh);
  const bessCharged = asNum(raw.bess_charged_mwh);
  const bessDischarged = asNum(raw.bess_discharged_mwh);
  const bessCycles = asNum(raw.bess_equivalent_cycles);
  const bessAux = asNum(raw.bess_aux_mwh);
  const tempMax = asNum(raw.bess_temp_cell_max_c);
  const pMin = asNum(raw.price_min_eur_per_mwh);
  const pMean = asNum(raw.price_mean_eur_per_mwh);
  const pMax = asNum(raw.price_max_eur_per_mwh);
  const pvOnlyRev = asNum(raw.pv_only_revenue_eur);
  const rulesRev = asNum(raw.revenue_rules_eur);
  const perfectRev = asNum(raw.revenue_perfect_eur);
  const cycleCost = asNum(raw.cycle_cost_eur);
  const regHash = asStr(raw.registry_hash);
  const engineVer = asStr(raw.engine_version);
  const weatherSrc = asStr(raw.weather_source);
  const updatedUtc = asStr(raw.updated_utc);
  if (
    !dateLocal ||
    !dayKind ||
    pvObserved === null ||
    poiExport === null ||
    bessCharged === null ||
    bessDischarged === null ||
    bessCycles === null ||
    bessAux === null ||
    tempMax === null ||
    pMin === null ||
    pMean === null ||
    pMax === null ||
    pvOnlyRev === null ||
    rulesRev === null ||
    perfectRev === null ||
    cycleCost === null ||
    !regHash ||
    !engineVer ||
    !weatherSrc ||
    !updatedUtc
  ) {
    return null;
  }
  return {
    date_local: dateLocal,
    day_kind: dayKind,
    pv_forecast_mwh: asNullableNum(raw.pv_forecast_mwh),
    pv_observed_mwh: pvObserved,
    poi_export_mwh: poiExport,
    bess_charged_mwh: bessCharged,
    bess_discharged_mwh: bessDischarged,
    bess_equivalent_cycles: bessCycles,
    bess_aux_mwh: bessAux,
    bess_temp_cell_max_c: tempMax,
    price_min_eur_per_mwh: pMin,
    price_mean_eur_per_mwh: pMean,
    price_max_eur_per_mwh: pMax,
    pv_only_revenue_eur: pvOnlyRev,
    revenue_rules_eur: rulesRev,
    revenue_mpc_eur: asNullableNum(raw.revenue_mpc_eur),
    revenue_perfect_eur: perfectRev,
    cycle_cost_eur: cycleCost,
    forecast_error_eur: asNullableNum(raw.forecast_error_eur),
    registry_hash: regHash,
    engine_version: engineVer,
    weather_source: weatherSrc,
    updated_utc: updatedUtc,
  };
}

export function parseLedgerRows(rawRows: unknown): DailyLedgerRow[] {
  if (!Array.isArray(rawRows)) return [];
  const rows: DailyLedgerRow[] = [];
  for (const item of rawRows) {
    const parsed = parseLedgerRow(item);
    if (parsed) rows.push(parsed);
  }
  return rows.sort((a, b) => a.date_local.localeCompare(b.date_local));
}

export async function loadDailyLedger(
  signal?: AbortSignal,
  config?: { readonly supabaseUrl?: string; readonly supabaseAnonKey?: string; readonly liveRunsBaseUrl?: string },
): Promise<LedgerLoadResult> {
  const supabaseUrl = (config?.supabaseUrl ?? (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? "").trim();
  const supabaseAnonKey = (
    config?.supabaseAnonKey ??
    (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ??
    ""
  ).trim();
  const baseUrl = config?.liveRunsBaseUrl ?? LIVE_RUNS_BASE_URL;

  if (supabaseUrl !== "" && supabaseAnonKey !== "") {
    try {
      const endpoint = `${supabaseUrl.replace(/\/$/, "")}/rest/v1/daily_ledger?select=*&order=date_local.asc`;
      const raw = await fetchJson(endpoint, {
        cache: "no-cache",
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
        },
        signal,
        timeoutMs: 5_000,
        retries: 0,
        dedupe: false,
        label: "supabase ledger",
      });
      const rows = parseLedgerRows(raw);
      const updatedUtc = rows.reduce<string | null>(
        (latest, r) => (latest === null || r.updated_utc > latest ? r.updated_utc : latest),
        null,
      );
      return { source: rows.length > 0 ? "supabase" : "empty", updatedUtc, rows };
    } catch {
      if (signal?.aborted) return { source: "empty", updatedUtc: null, rows: [] };
    }
  }

  try {
    const json = await fetchJson(`${baseUrl}history/daily-ledger.json`, {
      cache: "no-cache",
      signal,
      timeoutMs: 6_000,
      retries: 1,
      label: "daily-ledger.json",
    });
    if (isRecord(json)) {
      const rows = parseLedgerRows(json.rows);
      const updatedUtc = asStr(json.updated_utc);
      return { source: rows.length > 0 ? "live-runs" : "empty", updatedUtc, rows };
    }
  } catch {
    // Missing history file returns empty cleanly without failing the page.
  }

  return { source: "empty", updatedUtc: null, rows: [] };
}

function csvCell(v: string | number | null): string {
  if (v === null) return "";
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function ledgerToCsv(rows: readonly DailyLedgerRow[]): string {
  const lines = [...csvCredits(LEDGER_SOURCES), LEDGER_CSV_COLUMNS.join(",")];
  for (const row of rows) {
    lines.push(LEDGER_CSV_COLUMNS.map((col) => csvCell(row[col])).join(","));
  }
  return `${lines.join("\n")}\n`;
}

export function ledgerToJson(ledger: LedgerLoadResult): string {
  return JSON.stringify(
    {
      notice: PLANT_NOTICE,
      data_sources: LEDGER_SOURCES,
      source: ledger.source,
      updated_utc: ledger.updatedUtc,
      rows: ledger.rows,
    },
    null,
    2,
  );
}

export interface MonthlyExportRow {
  readonly month: string;
  readonly pvMwh: number;
  readonly shiftedMwh: number;
  readonly revenueEur: number;
  readonly pvOnlyRevenueEur: number;
}

export function yearMonthsToCsv(months: readonly MonthlyExportRow[]): string {
  const header = "month,pv_ac_available_mwh,bess_discharged_mwh,revenue_eur,pv_only_revenue_eur";
  const lines = [
    ...csvCredits(YEAR_SOURCES),
    header,
    ...months.map((m) =>
      [m.month, m.pvMwh.toFixed(3), m.shiftedMwh.toFixed(3), m.revenueEur.toFixed(2), m.pvOnlyRevenueEur.toFixed(2)].join(","),
    ),
  ];
  return `${lines.join("\n")}\n`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
