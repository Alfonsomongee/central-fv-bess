/**
 * Published RMS dynamic event run (ANDES REGF2 vs REGCP1, ADR 0011).
 * Loaded lazily on demand when Chapter 6 or `/como-esta-hecho` needs the dynamic event traces.
 */
import { decompress as decompressZstd } from "fzstd";
import { parquetReadObjects, type AsyncBuffer, type Compressors } from "hyparquet";
import { create } from "zustand";
import { fetchArrayBuffer, fetchJson } from "./http";

export const PUBLISHED_EVENT_ID = "event-gfm-vs-gfl";
/** Same contingency on the weak grid of the registry, `grid.scr_weak_ratio` (ADR 0019). */
export const WEAK_GRID_EVENT_ID = "event-weak-grid";

/** Grid strength at the POI shown in chapter 6: normal or weak short-circuit ratio. */
export type GridStrength = "normal" | "weak";

export function eventIdFor(grid: GridStrength): string {
  return grid === "weak" ? WEAK_GRID_EVENT_ID : PUBLISHED_EVENT_ID;
}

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

/** Fetches and parses only `<eventId>.manifest.json` (avoids downloading `.parquet` outside Chapter 6). */
export async function loadEventManifest(
  eventId: string = PUBLISHED_EVENT_ID,
  signal?: AbortSignal,
): Promise<EventManifest> {
  const base = `${import.meta.env.BASE_URL}runs/${eventId}`;
  return parseEventManifest(await fetchJson(`${base}.manifest.json`, { label: `${eventId}.manifest.json`, signal }));
}

export async function fetchEvent(eventId: string = PUBLISHED_EVENT_ID): Promise<EventData> {
  const base = `${import.meta.env.BASE_URL}runs/${eventId}`;
  const [mfRaw, pqBuf] = await Promise.all([
    fetchJson(`${base}.manifest.json`, { label: `${eventId}.manifest.json` }),
    fetchArrayBuffer(`${base}.parquet`, { label: `${eventId}.parquet` }),
  ]);
  const rows = await readEventParquet(pqBuf);
  return parseEvent(mfRaw, rows);
}

export type EventControlMode = "gfm" | "gfl";

/** Slow-motion factor for Chapter 6 RMS playback (12 s event played over 24 s real time). */
export const EVENT_PLAYBACK_SPEED = 0.5;

export function cursorIndexForEventTime(tArr: Float64Array, tSec: number): number {
  let lo = 0;
  let hi = Math.max(0, tArr.length - 1);
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((tArr[mid] ?? 0) < tSec) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

interface EventStoreState {
  status: "idle" | "loading" | "ready" | "error";
  event: EventData | null;
  error: string | null;
  /** Active inverter control mode highlighted in both EventChartPanel and the 3D scene. */
  mode: EventControlMode;
  /** Grid strength whose event is loaded or loading (ADR 0019). */
  grid: GridStrength;
  /** Active sample index into the 12 s RMS trace (initialized at the GFM frequency nadir). */
  cursorIdx: number;
  /** True while slow-motion Chapter 6 RMS playback is advancing. */
  playing: boolean;
  load: (eventId?: string) => Promise<void>;
  setGrid: (grid: GridStrength) => void;
  setMode: (mode: EventControlMode) => void;
  setCursorIdx: (idx: number) => void;
  playEvent: () => void;
  pauseEvent: () => void;
}

let inFlight: Promise<void> | null = null;
let inFlightId: string | null = null;
let eventFrame: number | null = null;

function stopEventFrames(): void {
  if (eventFrame !== null) cancelAnimationFrame(eventFrame);
  eventFrame = null;
}

export const useEventStore = create<EventStoreState>()((set, get) => ({
  status: "idle",
  event: null,
  error: null,
  mode: "gfm",
  grid: "normal",
  cursorIdx: 0,
  playing: false,
  load: async (eventId) => {
    const id = eventId ?? eventIdFor(get().grid);
    const cur = get();
    if (cur.status === "ready" && cur.event?.manifest.event_id === id) return;
    if (inFlight && inFlightId === id) return inFlight;
    stopEventFrames();
    set({ status: "loading", error: null, playing: false });
    inFlightId = id;
    const request = fetchEvent(id);
    inFlight = request
      .then((event) => {
        // A later request (the visitor switched grid again) wins.
        if (inFlightId !== id) return;
        const nadirIdx = cursorIndexForEventTime(event.numeric.t_s, event.manifest.kpis.t_nadir_gfm_s);
        set({ status: "ready", event, error: null, cursorIdx: nadirIdx, playing: false });
      })
      .catch((err: unknown) => {
        if (inFlightId !== id) return;
        set({ status: "error", error: err instanceof Error ? err.message : String(err) });
      })
      .finally(() => {
        if (inFlightId === id) {
          inFlight = null;
          inFlightId = null;
        }
      });
    return inFlight;
  },
  setGrid: (grid) => {
    set({ grid });
    void get().load(eventIdFor(grid));
  },
  setMode: (mode) => {
    set({ mode });
  },
  setCursorIdx: (idx) => {
    stopEventFrames();
    const ev = get().event;
    const clamped = ev ? Math.min(Math.max(0, Math.round(idx)), ev.steps - 1) : 0;
    set({ cursorIdx: clamped, playing: false });
  },
  playEvent: () => {
    const ev = get().event;
    if (!ev) return;
    stopEventFrames();
    const tArr = ev.numeric.t_s;
    const curT = tArr[get().cursorIdx] ?? 0;
    const endT = tArr[ev.steps - 1] ?? ev.manifest.window_duration_s;
    // When starting from the default nadir or near the end, rewind just before the t = 1 s trip
    // so the user immediately sees the pre-fault steady state and the disturbance wave arrive.
    const preTripT = Math.max(0, ev.manifest.contingency_time_s - 0.55);
    let simT = curT >= ev.manifest.kpis.t_nadir_gfm_s - 0.1 || curT >= endT - 0.2 ? preTripT : curT;
    set({ cursorIdx: cursorIndexForEventTime(tArr, simT), playing: true });
    let last = performance.now();
    const tick = (now: number) => {
      const dtSec = Math.max(0, (now - last) / 1000) * EVENT_PLAYBACK_SPEED;
      last = now;
      simT = Math.min(endT, simT + dtSec);
      const nextIdx = cursorIndexForEventTime(tArr, simT);
      if (nextIdx !== get().cursorIdx) set({ cursorIdx: nextIdx });
      if (simT >= endT) {
        eventFrame = null;
        set({ playing: false });
      } else {
        eventFrame = requestAnimationFrame(tick);
      }
    };
    eventFrame = requestAnimationFrame(tick);
  },
  pauseEvent: () => {
    stopEventFrames();
    set({ playing: false });
  },
}));
