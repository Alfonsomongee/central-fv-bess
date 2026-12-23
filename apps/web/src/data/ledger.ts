/**
 * Daily ledger of the real days and its CSV/JSON downloads (ADR 0025).
 *
 * With `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the build, the browser reads the table
 * `public.daily_ledger`. Without them, or when the table has nothing to give, it reads the file
 * `history/daily-ledger.json` that the daily workflow publishes.
 */
import type { LedgerRow } from "@vega/schema/daily-ledger";
import { csvCredits, LEDGER_SOURCES, PLANT_NOTICE, YEAR_SOURCES } from "./attribution";
import { fetchJson } from "./http";
import { LIVE_RUNS_BASE_URL } from "./live";

export type DailyLedgerRow = LedgerRow;

export interface DailyLedger {
  readonly source: "supabase" | "live-runs";
  readonly updatedUtc: string | null;
  /** Oldest first. */
  readonly rows: readonly DailyLedgerRow[];
  /** Rows that came but could not be read. */
  readonly discarded: number;
}

/**
 * Income of the predictive strategy as far as it can be set beside the other figures of the row. A closed
 * day without a usable forecast keeps the one of the run made while it was in progress, which mixed
 * forecast and observation: that is another calculation.
 */
export function closedMpcRevenue(row: DailyLedgerRow): number | null {
  return row.day_kind === "observed" && row.forecast_run_kind === "today" ? null : row.revenue_mpc_eur;
}

type ColumnType = "text" | "number" | "number or null" | "optional text" | "optional number";

/** Every column in the order of the CSV that the engine publishes. */
const COLUMNS = {
  date_local: "text",
  day_kind: "text",
  pv_forecast_mwh: "number or null",
  pv_observed_mwh: "number",
  poi_export_mwh: "number",
  bess_charged_mwh: "number",
  bess_discharged_mwh: "number",
  bess_equivalent_cycles: "number",
  bess_aux_mwh: "number",
  bess_temp_cell_max_c: "number",
  price_min_eur_per_mwh: "number",
  price_mean_eur_per_mwh: "number",
  price_max_eur_per_mwh: "number",
  pv_only_revenue_eur: "number",
  revenue_rules_eur: "number",
  revenue_mpc_eur: "number or null",
  revenue_perfect_eur: "number",
  cycle_cost_eur: "number",
  forecast_error_eur: "number or null",
  registry_hash: "text",
  engine_version: "text",
  weather_source: "text",
  updated_utc: "text",
  cycle_basis: "optional text",
  pv_available_mwh: "optional number",
  plant_aux_mwh: "optional number",
  forecast_error_net_eur: "optional number",
  forecast_origin: "optional text",
  forecast_issued_utc: "optional text",
  forecast_first_issued_utc: "optional text",
  forecast_run_kind: "optional text",
  forecast_run_utc: "optional text",
} as const satisfies Readonly<Record<keyof DailyLedgerRow, ColumnType>>;

const COLUMN_NAMES = Object.keys(COLUMNS) as (keyof DailyLedgerRow)[];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isValid(value: unknown, type: ColumnType): boolean {
  if (value === undefined || value === null) return type.startsWith("optional") || type === "number or null";
  return type.endsWith("text") ? typeof value === "string" && value !== "" : Number.isFinite(value);
}

/** A row with the known columns only, or `null` when one of them is not what it should be. */
function parseLedgerRow(raw: unknown): DailyLedgerRow | null {
  if (!isRecord(raw) || (raw.day_kind !== "observed" && raw.day_kind !== "today")) return null;
  const row: Record<string, unknown> = {};
  for (const name of COLUMN_NAMES) {
    const value = raw[name];
    if (!isValid(value, COLUMNS[name])) return null;
    // An absent column stays absent: it is not the same as a figure that could not be computed.
    if (value !== undefined) row[name] = value;
  }
  return row as unknown as DailyLedgerRow;
}

export function parseLedgerRows(rawRows: readonly unknown[]): Pick<DailyLedger, "rows" | "discarded"> {
  const rows = rawRows.map(parseLedgerRow).filter((row) => row !== null);
  return {
    rows: rows.sort((a, b) => a.date_local.localeCompare(b.date_local)),
    discarded: rawRows.length - rows.length,
  };
}

/** Rows asked for at once. Supabase gives at most 1000, so a shorter page is the last one. */
const PAGE_ROWS = 500;

async function readTable(supabaseUrl: string, anonKey: string, signal?: AbortSignal): Promise<DailyLedger> {
  const endpoint = `${supabaseUrl.replace(/\/$/, "")}/rest/v1/daily_ledger?select=*&order=date_local.desc`;
  const raw: unknown[] = [];
  for (;;) {
    const page = await fetchJson(`${endpoint}&limit=${String(PAGE_ROWS)}&offset=${String(raw.length)}`, {
      cache: "no-cache",
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
      signal,
      timeoutMs: 5_000,
      retries: 0,
      dedupe: false,
      label: "supabase ledger",
    });
    if (!Array.isArray(page)) throw new Error("supabase ledger: malformed");
    raw.push(...(page as unknown[]));
    if (page.length < PAGE_ROWS) break;
  }
  const { rows, discarded } = parseLedgerRows(raw);
  const updatedUtc = rows.reduce<string | null>(
    (latest, r) => (latest === null || r.updated_utc > latest ? r.updated_utc : latest),
    null,
  );
  return { source: "supabase", updatedUtc, rows, discarded };
}

async function readFile(baseUrl: string, signal?: AbortSignal): Promise<DailyLedger> {
  const json = await fetchJson(`${baseUrl}history/daily-ledger.json`, {
    cache: "no-cache",
    signal,
    timeoutMs: 6_000,
    retries: 1,
    label: "daily-ledger.json",
  });
  if (!isRecord(json) || !Array.isArray(json.rows)) throw new Error("daily-ledger.json: malformed");
  const updatedUtc = typeof json.updated_utc === "string" ? json.updated_utc : null;
  return { source: "live-runs", updatedUtc, ...parseLedgerRows(json.rows) };
}

/** Rejects when no source could be read; a ledger without days yet has no rows (A16). */
export async function loadDailyLedger(
  signal?: AbortSignal,
  config?: { readonly supabaseUrl?: string; readonly supabaseAnonKey?: string; readonly liveRunsBaseUrl?: string },
): Promise<DailyLedger> {
  const supabaseUrl = (config?.supabaseUrl ?? (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? "").trim();
  const supabaseAnonKey = (
    config?.supabaseAnonKey ??
    (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ??
    ""
  ).trim();
  if (supabaseUrl !== "" && supabaseAnonKey !== "") {
    try {
      const table = await readTable(supabaseUrl, supabaseAnonKey, signal);
      if (table.rows.length > 0) return table;
    } catch (e) {
      if (signal?.aborted) throw e;
    }
  }
  return readFile(config?.liveRunsBaseUrl ?? LIVE_RUNS_BASE_URL, signal);
}

function csvCell(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function ledgerToCsv(rows: readonly DailyLedgerRow[]): string {
  const lines = [...csvCredits(LEDGER_SOURCES), COLUMN_NAMES.join(",")];
  for (const row of rows) {
    lines.push(COLUMN_NAMES.map((col) => csvCell(row[col])).join(","));
  }
  return `${lines.join("\n")}\n`;
}

export function ledgerToJson(ledger: DailyLedger): string {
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
