/** Rolls a reel: which cue is on, and the clock of the run while it lasts. The stage only gets shots. */
import { create } from "zustand";
import type { RunData } from "../data/run";
import { getPlayhead, setPlayheadImmediate, useRunStore } from "../data/store";
import { CHAPTER_TRANSITION_MS, transitionPlayhead } from "../story/playback";
import { prefersReducedMotion } from "../story/storyStore";
import { coverStep, cueStep, type Cue, type ReelName } from "./script";

/** Longest wait for the trees at the end of a cue that asks for them. */
const PLACE_WAIT_S = 5;
/** A longer gap between two frames counts as this: a stall delays the reel instead of skipping it. */
const LONGEST_FRAME_MS = 100;

interface FilmState {
  readonly reel: ReelName | null;
  readonly cues: readonly Cue[];
  readonly cue: number;
  /** False before the first picture, while paused and once the opening has landed. */
  readonly rolling: boolean;
  /** Changes when the cover has to take its own shot again. */
  readonly landing: number;
  readonly placeReady: boolean;
  /** Puts a reel on its first cue, without starting it. */
  load: (reel: ReelName, cues: readonly Cue[], run: RunData) => void;
  roll: () => void;
  pause: () => void;
  /** Leaves the reel for the cover: the camera flies there and the clock goes with it. */
  leave: () => void;
  /** Forgets the reel, for another page takes the stage. */
  reset: () => void;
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
    const { cues, cue: index, reel, rolling, placeReady } = get();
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
      } else if (reel === "opening") {
        // The last shot of the opening is the one of the cover: it stays.
        stop();
        set({ rolling: false });
        return;
      } else {
        get().leave();
        return;
      }
    }
    frame = requestAnimationFrame(tick);
  };

  const glide = (run: RunData): void => {
    const from = getPlayhead();
    const to = coverStep(run);
    if (prefersReducedMotion()) {
      moveTo(to);
      return;
    }
    const start = performance.now();
    const go = (now: number): void => {
      const elapsed = now - start;
      moveTo(transitionPlayhead(from, to, elapsed));
      frame = elapsed < CHAPTER_TRANSITION_MS ? requestAnimationFrame(go) : 0;
    };
    frame = requestAnimationFrame(go);
  };

  return {
    reel: null,
    cues: [],
    cue: 0,
    rolling: false,
    landing: 0,
    placeReady: false,
    load: (reel, cues, run) => {
      stop();
      day = run;
      spent = 0;
      set({ reel, cues, cue: 0, rolling: false });
      const first = cues[0];
      if (first) moveTo(first.time[0]);
    },
    roll: () => {
      if (get().reel === null || get().rolling) return;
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
      set((s) => ({ reel: null, cues: [], cue: 0, rolling: false, landing: s.landing + 1 }));
      if (day) glide(day);
    },
    reset: () => {
      stop();
      set({ reel: null, cues: [], cue: 0, rolling: false, landing: 0 });
    },
    markPlaceReady: () => {
      set({ placeReady: true });
    },
  };
});
