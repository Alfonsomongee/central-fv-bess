/**
 * State of the story: current chapter, playback and the eased move between chapters.
 * The time step itself lives in the run store (data/store.ts), shared with the scene.
 */
import { create } from "zustand";
import type { RunData } from "../data/run";
import { useRunStore } from "../data/store";
import { advancePlayhead, CHAPTER_TRANSITION_MS, transitionStep } from "./playback";
import { chapterAtStep, chapterStep, DEFAULT_CHAPTER, FIRST_CHAPTER, LAST_CHAPTER } from "./story";

/** DESIGN §5: cuts instead of flights when the user asks for less motion. */
export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

interface StoryState {
  chapter: number;
  playing: boolean;
  /** Chapter whose camera framing is in use: set on entry, not when time crosses a mark. */
  enteredChapter: number;
  /** Increments on every chapter entry, so the camera flies even when re-entering the same one. */
  chapterEntry: number;
  /** Whether the last entry should fly the camera (false: cut). */
  entryAnimated: boolean;
  /** Selected equipment id (`?eq=`), shown in the equipment sheet (W2-8). */
  equipment: string | null;
  setEquipment: (id: string | null) => void;
  /** Enter a chapter: time (and camera) move to it. `animate: false` cuts. */
  goToChapter: (run: RunData, id: number, animate?: boolean) => void;
  /** Drag on the timeline: the chapter follows the time. */
  scrubTo: (run: RunData, step: number) => void;
  play: (run: RunData) => void;
  pause: () => void;
}

let frame: number | null = null;

function stopFrames(): void {
  if (frame !== null) cancelAnimationFrame(frame);
  frame = null;
}

export const useStoryStore = create<StoryState>()((set, get) => ({
  chapter: DEFAULT_CHAPTER,
  playing: false,
  enteredChapter: DEFAULT_CHAPTER,
  chapterEntry: 0,
  entryAnimated: false,
  equipment: null,
  setEquipment: (equipment) => {
    set({ equipment });
  },

  goToChapter: (run, id, animate = true) => {
    const chapter = Math.min(Math.max(id, FIRST_CHAPTER), LAST_CHAPTER);
    stopFrames();
    const fly = animate && !prefersReducedMotion();
    set((s) => ({ chapter, enteredChapter: chapter, playing: false, chapterEntry: s.chapterEntry + 1, entryAnimated: fly }));
    const runStore = useRunStore.getState();
    const from = runStore.step;
    const to = chapterStep(run, chapter);
    if (!fly || from === to) {
      runStore.setStep(to);
      return;
    }
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = now - start;
      useRunStore.getState().setStep(transitionStep(from, to, elapsed));
      frame = elapsed < CHAPTER_TRANSITION_MS ? requestAnimationFrame(tick) : null;
    };
    frame = requestAnimationFrame(tick);
  },

  scrubTo: (run, step) => {
    stopFrames();
    useRunStore.getState().setStep(step);
    set({ playing: false, chapter: chapterAtStep(run, useRunStore.getState().step) });
  },

  play: (run) => {
    stopFrames();
    const runStore = useRunStore.getState();
    // From the end of the day, start again at midnight.
    let position = runStore.step >= run.steps - 1 ? 0 : runStore.step;
    runStore.setStep(position);
    set({ playing: true });
    let last = performance.now();
    const tick = (now: number) => {
      const next = advancePlayhead(position, now - last, run.manifest.timestep_min, run.steps);
      last = now;
      position = next.position;
      const step = Math.floor(position);
      if (step !== useRunStore.getState().step) {
        useRunStore.getState().setStep(step);
        const chapter = chapterAtStep(run, step);
        if (chapter !== get().chapter) set({ chapter });
      }
      if (next.ended) {
        frame = null;
        set({ playing: false });
      } else {
        frame = requestAnimationFrame(tick);
      }
    };
    frame = requestAnimationFrame(tick);
  },

  pause: () => {
    stopFrames();
    set({ playing: false });
  },
}));
