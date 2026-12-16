/**
 * State of the story: current chapter, playback and the eased move between chapters.
 * The time step itself lives in the run store (data/store.ts), shared with the scene.
 */
import { create } from "zustand";
import type { RunData } from "../data/run";
import { getPlayhead, setPlayheadImmediate, useRunStore } from "../data/store";
import { advancePlayhead, CHAPTER_TRANSITION_MS, transitionPlayhead } from "./playback";
import { chapterAtStep, chapterStep, DEFAULT_CHAPTER, FIRST_CHAPTER, hasCounterfactual, MAX_CHAPTER } from "./story";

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
  /** Equipment the camera has flown to (chosen from the directory or a shared link), if any. */
  framedEquipment: string | null;
  /** BESS block id currently opened in interactive 3D cutaway inspection (ADR 0012). */
  cutawayBlockId: string | null;
  /**
   * «Sin batería» side of the chapter comparator (PRODUCT §5). Only meaningful in chapters that
   * offer it; read it through `counterfactualActive`.
   */
  counterfactual: boolean;
  setCounterfactual: (on: boolean) => void;
  setEquipment: (id: string | null) => void;
  /** Select an equipment and move the camera to it (directory, single-line diagram, shared link). `animate: false` cuts. */
  focusEquipment: (id: string, animate?: boolean) => void;
  setCutawayBlockId: (id: string | null) => void;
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
  framedEquipment: null,
  cutawayBlockId: null,
  counterfactual: false,
  setCounterfactual: (on) => {
    set((s) => ({ counterfactual: on && hasCounterfactual(s.chapter) && !s.playing }));
  },
  setEquipment: (equipment) => {
    set((s) => ({
      equipment,
      framedEquipment: equipment !== null && equipment === s.framedEquipment ? s.framedEquipment : null,
      cutawayBlockId: equipment !== null && s.cutawayBlockId === equipment ? s.cutawayBlockId : null,
    }));
  },
  focusEquipment: (id, animate = true) => {
    set((s) => ({
      equipment: id,
      framedEquipment: id,
      cutawayBlockId: null,
      chapterEntry: s.chapterEntry + 1,
      entryAnimated: animate && !prefersReducedMotion(),
    }));
  },
  setCutawayBlockId: (cutawayBlockId) => {
    set((s) => ({
      cutawayBlockId,
      chapterEntry: s.chapterEntry + 1,
      entryAnimated: !prefersReducedMotion(),
    }));
  },

  goToChapter: (run, id, animate = true) => {
    const chapter = Math.min(Math.max(id, FIRST_CHAPTER), MAX_CHAPTER);
    stopFrames();
    const fly = animate && !prefersReducedMotion();
    set((s) => ({
      chapter,
      enteredChapter: chapter,
      playing: false,
      cutawayBlockId: null,
      framedEquipment: null,
      counterfactual: false,
      chapterEntry: s.chapterEntry + 1,
      entryAnimated: fly,
    }));
    const runStore = useRunStore.getState();
    const from = getPlayhead();
    const to = chapterStep(run, chapter);
    if (!fly || Math.abs(from - to) < 1e-4) {
      runStore.setStep(to);
      return;
    }
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = now - start;
      const pos = transitionPlayhead(from, to, elapsed);
      const discrete = Math.round(pos);
      if (discrete !== useRunStore.getState().step) {
        useRunStore.setState({ step: discrete });
      }
      setPlayheadImmediate(pos, run.steps);
      if (elapsed < CHAPTER_TRANSITION_MS) {
        frame = requestAnimationFrame(tick);
      } else {
        frame = null;
        useRunStore.getState().setStep(to);
      }
    };
    frame = requestAnimationFrame(tick);
  },

  scrubTo: (run, step) => {
    stopFrames();
    useRunStore.getState().setStep(step);
    const chapter = chapterAtStep(run, useRunStore.getState().step);
    set((s) => ({ playing: false, chapter, counterfactual: s.counterfactual && chapter === s.chapter }));
  },

  play: (run) => {
    stopFrames();
    const runStore = useRunStore.getState();
    // From the end of the day, start again at midnight; otherwise resume smoothly from the playhead.
    const startPos = runStore.step >= run.steps - 1 ? 0 : Math.max(runStore.step, getPlayhead());
    let position = startPos >= run.steps - 1 ? 0 : startPos;
    if (position === 0 && runStore.step !== 0) runStore.setStep(0);
    setPlayheadImmediate(position, run.steps);
    set({ playing: true, counterfactual: false });
    let last = performance.now();
    const tick = (now: number) => {
      const next = advancePlayhead(position, now - last, run.manifest.timestep_min, run.steps);
      last = now;
      position = next.position;
      const step = Math.floor(position);
      if (step !== useRunStore.getState().step) {
        useRunStore.setState({ step });
        const chapter = chapterAtStep(run, step);
        if (chapter !== get().chapter) set({ chapter });
      }
      setPlayheadImmediate(position, run.steps);
      if (next.ended) {
        frame = null;
        useRunStore.getState().setStep(run.steps - 1);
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

/** Whether the scene, values and text show the counterfactual day without BESS (PRODUCT §5). */
export function counterfactualActive(
  s: Pick<StoryState, "counterfactual" | "chapter" | "playing" | "equipment">,
): boolean {
  // An open equipment sheet shows the plant's real (hybrid) series, so the comparator pauses while
  // it is open and resumes when it closes: sheet, cutaway and scene never mix the two scenarios.
  return s.counterfactual && !s.playing && s.equipment === null && hasCounterfactual(s.chapter);
}
