/**
 * Grid services of the plant (ADR 0045): the response to a voltage dip (`vega dip`, ADR 0030) and the
 * voltage control of the year (`vega voltage-control`, ADR 0031). Every figure comes from their artifacts.
 */
import type { DipManifest } from "@vega/schema/dip-manifest";
import type { VoltageControl } from "@vega/schema/voltage-control";
import { readEventParquet } from "./event";
import { fetchArrayBuffer, fetchJson } from "./http";

export const DIP_ID = "event-dip";
export const DIP_WEAK_GRID_ID = "event-dip-weak-grid";

/** Time drawn before the fault and after the ramp of the ride-through profile. */
const MARGIN_S = 0.1;

const DIP_KPIS = [
  "p_before_mw",
  "v_poi_residual_pu",
  "iq_during_fault_mean_pu",
  "iq_settled_window_ms",
  "i_max_pu",
  "v_poi_max_after_clear_pu",
  "v_poi_above_v_max_ms",
] as const satisfies readonly (keyof DipManifest["kpis"])[];

const SETTLEMENT = ["variable_eur", "fixed_eur", "net_eur"] as const satisfies readonly (keyof VoltageControl["totals"]["tr"])[];

export interface DipRun {
  readonly manifest: DipManifest;
  /** Seconds since the fault. */
  readonly t: readonly number[];
  readonly v: readonly number[];
  readonly p: readonly number[];
  readonly q: readonly number[];
  /** Voltage above which the plant must stay connected; null before the fault. */
  readonly envelope: readonly (number | null)[];
}

export interface DipPair {
  readonly normal: DipRun;
  readonly weak: DipRun;
}

type Json = Record<string, unknown>;

function record(value: unknown, where: string): Json {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new TypeError(`${where} is not an object`);
  return value as Json;
}

function requireNumbers(value: unknown, keys: readonly string[], where: string): void {
  const source = record(value, where);
  for (const key of keys) {
    if (typeof source[key] !== "number" || !Number.isFinite(source[key])) throw new TypeError(`${where}.${key} is not finite`);
  }
}

export function parseDip(manifestRaw: unknown, rows: readonly Json[]): DipRun {
  const raw = record(manifestRaw, "dip manifest");
  requireNumbers(raw, ["scr_ratio", "steps", "window_duration_s"], "dip manifest");
  requireNumbers(raw.fault, ["time_s", "clear_s", "reactance_pu"], "dip fault");
  requireNumbers(raw.kpis, DIP_KPIS, "dip kpis");
  record(raw.validation_checks, "dip validation_checks");
  const manifest = manifestRaw as DipManifest;
  if (rows.length !== manifest.steps) {
    throw new RangeError(`dip parquet has ${String(rows.length)} rows; manifest declares ${String(manifest.steps)}`);
  }
  const column = (name: string) =>
    rows.map((row, i) => {
      const value = row[name];
      if (typeof value !== "number" || !Number.isFinite(value)) {
        throw new TypeError(`dip parquet row ${String(i)} column ${name} is not finite`);
      }
      return value;
    });
  const envelope = rows.map((row) => (typeof row.v_envelope_pu === "number" ? row.v_envelope_pu : null));
  const t = column("t_s").map((s) => s - manifest.fault.time_s);
  const flat = Math.max(...envelope.map((v) => v ?? 0));
  const rampEnd = t[envelope.findIndex((v) => v !== null && v >= flat)] ?? 0;
  const from = t.findIndex((s) => s >= -MARGIN_S);
  const to = t.findLastIndex((s) => s <= rampEnd + MARGIN_S) + 1;
  return {
    manifest,
    t: t.slice(from, to),
    v: column("v_poi_gfl_pu").slice(from, to),
    p: column("p_bess_gfl_mw").slice(from, to),
    q: column("q_bess_gfl_mvar").slice(from, to),
    envelope: envelope.slice(from, to),
  };
}

/** The two grids share axes on screen, so they must be the same fault on the same instants. */
export function pairDips(normal: DipRun, weak: DipRun): DipPair {
  const [a, b] = [normal.manifest.fault, weak.manifest.fault];
  if (a.time_s !== b.time_s || a.clear_s !== b.clear_s) throw new TypeError("the two dips have a different fault");
  if (normal.t.length !== weak.t.length || normal.t.some((s, i) => s !== weak.t[i])) {
    throw new TypeError("the two dips have a different time base");
  }
  return { normal, weak };
}

export function parseVoltageControl(raw: unknown): VoltageControl {
  const source = record(raw, "voltage control");
  requireNumbers(source, ["q_obligatory_mvar", "u_ref_kv"], "voltage control");
  const totals = record(source.totals, "voltage control totals");
  const months = record(source.months, "voltage control months");
  for (const modality of ["tr", "fixed"]) {
    requireNumbers(totals[modality], SETTLEMENT, `voltage control totals.${modality}`);
    const list = months[modality];
    if (!Array.isArray(list)) throw new TypeError(`voltage control months.${modality} is not a list`);
    for (const month of list) requireNumbers(month, SETTLEMENT, `voltage control months.${modality}`);
  }
  if (!Array.isArray(source.sensitivity) || !Array.isArray(source.pq_curve)) {
    throw new TypeError("voltage control: missing sensitivity or pq_curve");
  }
  const data = raw as VoltageControl;
  if (data.months.tr.length !== data.months.fixed.length || data.months.tr.some((m, i) => m.month !== data.months.fixed[i]?.month)) {
    throw new TypeError("voltage control: the months of the two modalities differ");
  }
  return data;
}

/** Yearly revenue across the grid voltages of the sensitivity, and how far the voltage moves in it. */
export function revenueRange(
  { sensitivity }: VoltageControl,
  modality: "tr" | "fixed",
): { readonly offsetPu: number; readonly min: number; readonly max: number } {
  const points = sensitivity.filter((s) => s.modality === modality);
  const nets = points.map((s) => s.net_eur);
  return { offsetPu: Math.max(...points.map((s) => s.offset_pu)), min: Math.min(...nets), max: Math.max(...nets) };
}

export interface PqLimit {
  /** Active power of the converters, before the losses of the plant. */
  readonly p: number;
  /** Reactive power at the grid connection: the most it can give and take. */
  readonly inject: number;
  readonly absorb: number;
}

export function pqLimits({ pq_curve }: VoltageControl): PqLimit[] {
  const powers = [...new Set(pq_curve.map((point) => point.p_target_mw))].sort((a, b) => a - b);
  return powers.map((p) => {
    const q = pq_curve.filter((point) => point.p_target_mw === p).map((point) => point.q_poi_mvar);
    return { p, inject: Math.max(...q), absorb: Math.min(...q) };
  });
}

export function assertSameRegistry<T extends { readonly registry_hash: string }>(result: T, registryHash: string): T {
  if (result.registry_hash !== registryHash) throw new Error("result computed with another registry");
  return result;
}

async function loadDip(id: string, registryHash: string, signal: AbortSignal): Promise<DipRun> {
  const base = `${import.meta.env.BASE_URL}runs/${id}`;
  const [manifest, parquet] = await Promise.all([
    fetchJson(`${base}.manifest.json`, { label: `${id}.manifest.json`, signal }),
    fetchArrayBuffer(`${base}.parquet`, { label: `${id}.parquet`, signal }),
  ]);
  const run = parseDip(manifest, await readEventParquet(parquet));
  assertSameRegistry(run.manifest, registryHash);
  return run;
}

export async function loadDips(registryHash: string, signal: AbortSignal): Promise<DipPair> {
  const [normal, weak] = await Promise.all([
    loadDip(DIP_ID, registryHash, signal),
    loadDip(DIP_WEAK_GRID_ID, registryHash, signal),
  ]);
  return pairDips(normal, weak);
}

export async function loadVoltageControl(registryHash: string, signal: AbortSignal): Promise<VoltageControl> {
  const url = `${import.meta.env.BASE_URL}runs/voltage_control.json`;
  return assertSameRegistry(parseVoltageControl(await fetchJson(url, { label: "voltage_control.json", signal })), registryHash);
}
