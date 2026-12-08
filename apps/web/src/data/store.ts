import { create } from "zustand";
import { loadRun, type NumericSignal, type RunData } from "./run";

export type RunStatus = "idle" | "loading" | "ready" | "error";

interface RunState {
  status: RunStatus;
  run: RunData | null;
  error: string | null;
  /** Current time step (index into the run's 15-min series). */
  step: number;
  load: (date: string) => Promise<void>;
  setStep: (step: number) => void;
}

export function clampStep(step: number, steps: number): number {
  if (steps <= 0) return 0;
  return Math.min(Math.max(Math.round(step), 0), steps - 1);
}

export const useRunStore = create<RunState>()((set, get) => ({
  status: "idle",
  run: null,
  error: null,
  step: 0,
  load: async (date) => {
    const { status, run: current } = get();
    // Already loading, or this day is already loaded (e.g. switching /planta ↔ /en/planta).
    if (status === "loading" || (status === "ready" && current?.manifest.date === date)) return;
    set({ status: "loading", error: null });
    try {
      const run = await loadRun(date);
      set({ status: "ready", run, step: clampStep(get().step, run.steps) });
    } catch (e) {
      set({ status: "error", error: e instanceof Error ? e.message : String(e) });
    }
  },
  setStep: (step) => {
    const run = get().run;
    set({ step: clampStep(step, run?.steps ?? 0) });
  },
}));

/** Value of a numeric signal at a step. */
export function valueAt(run: RunData, signal: NumericSignal, step: number): number {
  const v = run.numeric[signal][clampStep(step, run.steps)];
  if (v === undefined) throw new RangeError(`no value for ${signal} at step ${String(step)}`);
  return v;
}
