import { create } from "zustand";
import { loadRun, stepFromLocalTime, type NumericSignal, type RunData, type RunSource } from "./run";

export type RunStatus = "idle" | "loading" | "ready" | "error";

interface RunState {
  status: RunStatus;
  run: RunData | null;
  error: Error | null;
  /** Last day asked for: the one loading, on screen or failed. */
  requested: RunSource | null;
  /** Where `run` comes from. */
  shown: RunSource | null;
  /** Current discrete time step (index into the run's 15-min series). */
  step: number;
  /**
   * Loads a day. A newer version of the day on screen replaces it only once it is complete: until
   * then, and if it cannot be read, the previous one stays.
   */
  load: (source: RunSource) => Promise<void>;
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

/** The same files: their address carries the version of the publication. */
function isSameVersion(a: RunSource | null, b: RunSource): boolean {
  return a !== null && a.slot === b.slot && a.manifest.url === b.manifest.url && a.parquet.url === b.parquet.url;
}

/** Step of `next` at the local time shown until now. */
function stepAtSameTime(previous: RunData | null, next: RunData, step: number): number {
  const time = previous?.localTime[step];
  if (time === undefined || next.localTime[step] === time) return clampStep(step, next.steps);
  const same = stepFromLocalTime(next, time);
  return clampStep(same >= 0 ? same : step, next.steps);
}

export const useRunStore = create<RunState>()((set, get) => ({
  status: "idle",
  run: null,
  error: null,
  step: 0,
  requested: null,
  shown: null,
  load: async (source) => {
    const before = get();
    if (isSameVersion(before.requested, source)) {
      // Already loading or loaded (e.g. switching /planta ↔ /en/planta).
      if (before.status === "loading") return;
      if (before.status === "ready") {
        // The same files, confirmed by a later publication.
        if (isSameVersion(before.shown, source)) set({ requested: source, shown: source });
        return;
      }
    }
    const refreshing = before.status === "ready" && before.shown?.slot === source.slot;
    set(refreshing ? { requested: source } : { status: "loading", error: null, requested: source });
    try {
      const run = await loadRun(source);
      if (get().requested !== source) return; // A later request replaced this one.
      const { step } = get();
      const kept = refreshing ? stepAtSameTime(before.run, run, step) : clampStep(step, run.steps);
      // During playback the playhead sits between two steps: a refresh leaves it where it is.
      if (!refreshing || kept !== step) setPlayheadImmediate(kept, run.steps);
      set({ status: "ready", run, shown: source, step: kept });
    } catch (e) {
      if (get().requested !== source) return;
      if (refreshing) set({ requested: before.shown });
      else set({ status: "error", error: e instanceof Error ? e : new Error(String(e)) });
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
