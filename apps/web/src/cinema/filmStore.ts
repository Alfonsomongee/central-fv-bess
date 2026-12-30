/** Rolls the film: which cue is on, and the clock of the run while it lasts. The stage only gets shots. */
import { create } from "zustand";
import type { RunData } from "../data/run";
import { setPlayheadImmediate, useRunStore } from "../data/store";
import { prefersReducedMotion } from "../story/storyStore";
import { cueStep, type Cue } from "./script";

/** Longest wait for the trees at the end of a cue that asks for them. */
const PLACE_WAIT_S = 5;
/** A longer gap between two frames counts as this: a stall delays the film instead of skipping it. */
const LONGEST_FRAME_MS = 100;

interface FilmState {
  readonly cues: readonly Cue[];
  readonly cue: number;
  /** False before the first picture and while paused. */
  readonly rolling: boolean;
  /** The trees and the grass have arrived. */
  readonly placeReady: boolean;
  /** Puts the film on its first cue, without starting it. */
  load: (cues: readonly Cue[], run: RunData) => void;
  roll: () => void;
  pause: () => void;
  /** Leaves the film for the cover, or for another page. */
  leave: () => void;
  markPlaceReady: () => void;
}

let frame = 0;
let last = 0;
let spent = 0;
let day: RunData | null = null;

function stop(): void {
  cancelAnimationFrame(frame);
  frame = 0;
  last = 0;
}

/** The scene follows the playhead at every frame; the rest of the page, the quarter it is in. */
function moveTo(position: number): void {
  if (!day) return;
  const step = Math.min(day.steps - 1, Math.max(0, Math.round(position)));
  if (step !== useRunStore.getState().step) useRunStore.setState({ step });
  setPlayheadImmediate(position, day.steps);
}

export const useFilmStore = create<FilmState>()((set, get) => {
  const tick = (now: number): void => {
    const { cues, cue: index, rolling, placeReady } = get();
    const cue = cues[index];
    if (!rolling || !cue) return;
    spent += last === 0 ? 0 : Math.min(now - last, LONGEST_FRAME_MS) / 1000;
    last = now;
    moveTo(prefersReducedMotion() ? cue.time[1] : cueStep(cue, spent));
    const waiting = cue.waits === true && !placeReady && spent < cue.seconds + PLACE_WAIT_S;
    if (spent >= cue.seconds && !waiting) {
      const next = cues[index + 1];
      if (next) {
        spent = 0;
        set({ cue: index + 1 });
        moveTo(prefersReducedMotion() ? next.time[1] : next.time[0]);
      } else {
        get().leave();
        return;
      }
    }
    frame = requestAnimationFrame(tick);
  };

  return {
    cues: [],
    cue: 0,
    rolling: false,
    placeReady: false,
    load: (cues, run) => {
      stop();
      day = run;
      spent = 0;
      set({ cues, cue: 0, rolling: false });
      const first = cues[0];
      if (first) moveTo(first.time[0]);
    },
    roll: () => {
      if (get().cues.length === 0 || get().rolling) return;
      stop();
      set({ rolling: true });
      frame = requestAnimationFrame(tick);
    },
    pause: () => {
      stop();
      set({ rolling: false });
    },
    leave: () => {
      stop();
      set({ cues: [], cue: 0, rolling: false });
    },
    markPlaceReady: () => {
      set({ placeReady: true });
    },
  };
});
