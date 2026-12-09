/**
 * Published RMS dynamic event run (ANDES REGF2 vs REGCP1, ADR 0011).
 * Loaded lazily on demand when Chapter 6 or `/como-esta-hecho` needs the dynamic event traces.
 */
import { decompress as decompressZstd } from "fzstd";
import { parquetReadObjects, type AsyncBuffer, type Compressors } from "hyparquet";
import { create } from "zustand";

export const PUBLISHED_EVENT_ID = "event-gfm-vs-gfl";

export interface EventKpis {
  readonly contingency_trip_mw: number;
  readonly bess_initial_power_mw: number;
  readonly nominal_frequency_hz: number;
  readonly f_nadir_gfm_hz: number;
  readonly f_nadir_gfl_hz: number;
  readonly f_nadir_improvement_mhz: number;
  readonly t_nadir_gfm_s: number;
  readonly t_nadir_gfl_s: number;
  readonly rocof_gfm_hz_per_s: number;
  readonly rocof_gfl_hz_per_s: number;
  readonly p_bess_gfm_peak_mw: number;
  readonly p_bess_gfl_peak_mw: number;
  readonly p_bess_gfm_delta_mw: number;
  readonly p_bess_gfl_delta_mw: number;
  readonly v_poi_gfm_min_pu: number;
  readonly v_poi_gfl_min_pu: number;
}

export interface EventManifest {
  readonly event_id: string;
  readonly model_scope: string;
  readonly fictional_plant_disclaimer: string;
  readonly engine_version: string;
  readonly andes_version: string;
  readonly registry_hash: string;
  readonly gfm_model: string;
  readonly gfl_model: string;
  readonly timestep_ms: number;
  readonly export_step_ms: number;
  readonly window_duration_s: number;
  readonly contingency_time_s: number;
  readonly steps: number;
  readonly illustrative_parameters: readonly string[];
  readonly assumptions: {
    readonly solver: string;
    readonly system_equivalent: string;
    readonly gfm_control: string;
    readonly gfl_control: string;
    readonly limits: string;
  };
  readonly validation_checks: {
    readonly gfm_converged: boolean;
    readonly gfl_converged: boolean;
    readonly step_halving_nadir_diff_pct: number;
    readonly step_halving_pass: boolean;
    readonly gfm_params_in_et_gfm_range: boolean;
  };
  readonly kpis: EventKpis;
}

export const EVENT_SIGNALS = [
  "t_s",
  "f_gfm_hz",
  "f_gfl_hz",
  "p_bess_gfm_mw",
  "p_bess_gfl_mw",
  "v_poi_gfm_pu",
  "v_poi_gfl_pu",
] as const;

export type EventSignal = (typeof EVENT_SIGNALS)[number];
export type EventKpiKey = keyof EventManifest["kpis"];

export interface EventData {
  readonly manifest: EventManifest;
  readonly steps: number;
  readonly numeric: Readonly<Record<EventSignal, Float64Array>>;
}

const compressors: Compressors = {
  ZSTD: (input: Uint8Array) => decompressZstd(input),
};

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function parseEventManifest(raw: unknown): EventManifest {
  if (!isObject(raw) || typeof raw.event_id !== "string" || typeof raw.registry_hash !== "string") {
    throw new TypeError("event manifest: missing event_id or registry_hash");
  }
  if (!isObject(raw.kpis) || !isObject(raw.validation_checks) || !isObject(raw.assumptions)) {
    throw new TypeError("event manifest: missing kpis, validation_checks or assumptions");
  }
  return raw as unknown as EventManifest;
}

export async function readEventParquet(file: AsyncBuffer | ArrayBuffer): Promise<Record<string, unknown>[]> {
  return parquetReadObjects({ file, compressors });
}

export function parseEvent(manifestRaw: unknown, rows: readonly Record<string, unknown>[]): EventData {
  const manifest = parseEventManifest(manifestRaw);
  const steps = rows.length;
  if (steps !== manifest.steps) {
    throw new RangeError(`event parquet has ${String(steps)} rows; manifest declares ${String(manifest.steps)}`);
  }
  const numeric = Object.fromEntries(EVENT_SIGNALS.map((k) => [k, new Float64Array(steps)])) as Record<
    EventSignal,
    Float64Array
  >;
  for (let i = 0; i < steps; i++) {
    const row = rows[i] ?? {};
    for (const sig of EVENT_SIGNALS) {
      const v = row[sig];
      if (typeof v !== "number" || !Number.isFinite(v)) {
        throw new TypeError(`event parquet row ${String(i)} column ${sig} is not finite`);
      }
      numeric[sig][i] = v;
    }
  }
  return { manifest, steps, numeric };
}

export async function fetchEvent(eventId: string = PUBLISHED_EVENT_ID): Promise<EventData> {
  const base = `${import.meta.env.BASE_URL}runs/${eventId}`;
  const [mfRes, pqRes] = await Promise.all([fetch(`${base}.manifest.json`), fetch(`${base}.parquet`)]);
  if (!mfRes.ok) throw new Error(`${eventId}.manifest.json: HTTP ${String(mfRes.status)}`);
  if (!pqRes.ok) throw new Error(`${eventId}.parquet: HTTP ${String(pqRes.status)}`);
  const [mfRaw, pqBuf] = await Promise.all([mfRes.json() as Promise<unknown>, pqRes.arrayBuffer()]);
  const rows = await readEventParquet(pqBuf);
  return parseEvent(mfRaw, rows);
}

interface EventStoreState {
  status: "idle" | "loading" | "ready" | "error";
  event: EventData | null;
  error: string | null;
  load: (eventId?: string) => Promise<void>;
}

let inFlight: Promise<void> | null = null;

export const useEventStore = create<EventStoreState>()((set, get) => ({
  status: "idle",
  event: null,
  error: null,
  load: async (eventId = PUBLISHED_EVENT_ID) => {
    const cur = get();
    if (cur.status === "ready" && cur.event?.manifest.event_id === eventId) return;
    if (inFlight) return inFlight;
    set({ status: "loading", error: null });
    inFlight = fetchEvent(eventId)
      .then((event) => {
        set({ status: "ready", event, error: null });
      })
      .catch((err: unknown) => {
        set({ status: "error", error: err instanceof Error ? err.message : String(err) });
      })
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  },
}));
