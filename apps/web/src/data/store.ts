import { create } from "zustand";
import { loadRun, type NumericSignal, type RunData } from "./run";

export type RunStatus = "idle" | "loading" | "ready" | "error";

interface RunState {
  status: RunStatus;
  run: RunData | null;
  error: string | null;
  /** `baseUrl + id` of the run loaded or being loaded (the last request wins). */
  key: string | null;
  /** Current discrete time step (index into the run's 15-min series). */
  step: number;
  /** Loads `<baseUrl><id>.parquet` + manifest; `baseUrl` defaults to the published runs. */
  load: (id: string, baseUrl?: string) => Promise<void>;
  setStep: (step: number) => void;
}

export function clampStep(step: number, steps: number): number {
  if (steps <= 0) return 0;
  return Math.min(Math.max(Math.round(step), 0), steps - 1);
}

export function clampPlayhead(position: number, steps: number): number {
  if (steps <= 1) return 0;
  return Math.min(Math.max(position, 0), steps - 1);
}

/**
 * High-frequency fractional playhead shared directly with the 3D scene so playback and
 * chapter transitions interpolate smoothly at 60 fps without triggering 60 Hz React re-renders.
 */
let currentPlayhead = 0;
const playheadListeners = new Set<() => void>();

export function getPlayhead(): number {
  return currentPlayhead;
}

export function setPlayheadImmediate(position: number, steps: number): void {
  const next = clampPlayhead(position, steps);
  if (next === currentPlayhead) return;
  currentPlayhead = next;
  for (const listener of playheadListeners) listener();
}

export function subscribePlayhead(listener: () => void): () => void {
  playheadListeners.add(listener);
  return () => {
    playheadListeners.delete(listener);
  };
}

/** Identity of a run request in the store: same id from another base URL is another run. */
export function runKey(id: string, baseUrl?: string): string {
  return `${baseUrl ?? ""}|${id}`;
}

export const useRunStore = create<RunState>()((set, get) => ({
  status: "idle",
  run: null,
  error: null,
  step: 0,
  key: null,
  load: async (id, baseUrl) => {
    const key = runKey(id, baseUrl);
    const { status, key: current } = get();
    // Already loading or loaded (e.g. switching /planta ↔ /en/planta).
    if (current === key && (status === "loading" || status === "ready")) return;
    set({ status: "loading", error: null, key });
    try {
      const run = await (baseUrl === undefined ? loadRun(id) : loadRun(id, baseUrl));
      if (get().key !== key) return; // A later request replaced this one.
      const clamped = clampStep(get().step, run.steps);
      setPlayheadImmediate(clamped, run.steps);
      set({ status: "ready", run, step: clamped });
    } catch (e) {
      if (get().key !== key) return;
      set({ status: "error", error: e instanceof Error ? e.message : String(e) });
    }
  },
  setStep: (step) => {
    const run = get().run;
    const clamped = clampStep(step, run?.steps ?? 0);
    setPlayheadImmediate(clamped, run?.steps ?? 0);
    set({ step: clamped });
  },
}));

/** Value of a numeric signal at a discrete step. */
export function valueAt(run: RunData, signal: NumericSignal, step: number): number {
  const v = run.numeric[signal][clampStep(step, run.steps)];
  if (v === undefined) throw new RangeError(`no value for ${signal} at step ${String(step)}`);
  return v;
}

/** Linearly interpolated value of a numeric signal at a fractional playhead position. */
export function sampleSignal(run: RunData, signal: NumericSignal, position: number): number {
  const clamped = clampPlayhead(position, run.steps);
  const i0 = Math.floor(clamped);
  const i1 = Math.min(run.steps - 1, i0 + 1);
  const f = clamped - i0;
  const arr = run.numeric[signal];
  const v0 = arr[i0];
  const v1 = arr[i1];
  if (v0 === undefined || v1 === undefined) {
    throw new RangeError(`no value for ${signal} at position ${String(position)}`);
  }
  return v0 + (v1 - v0) * f;
}

/** Shortest-arc angular interpolation (degrees, 0..360) for solar azimuth across 0°/360°. */
export function sampleAzimuthDeg(run: RunData, position: number): number {
  const clamped = clampPlayhead(position, run.steps);
  const i0 = Math.floor(clamped);
  const i1 = Math.min(run.steps - 1, i0 + 1);
  const f = clamped - i0;
  const arr = run.numeric.solar_azimuth_deg;
  const a0 = arr[i0] ?? 0;
  const a1 = arr[i1] ?? a0;
  const delta = ((((a1 - a0) % 360) + 540) % 360) - 180;
  return (((a0 + delta * f) % 360) + 360) % 360;
}
