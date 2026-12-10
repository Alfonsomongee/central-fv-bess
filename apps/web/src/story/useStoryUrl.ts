import { useEffect, useRef, useState } from "react";
import type { RunData } from "../data/run";
import { useRunStore } from "../data/store";
import { chapterAtStep, DEFAULT_CHAPTER } from "./story";
import { counterfactualActive, useStoryStore } from "./storyStore";
import { parseStoryQuery, queryTimeFromStep, serializeStoryQuery, stepFromQueryTime } from "./urlState";

/** Quiet time before the URL follows a drag or playback (browsers throttle replaceState). */
const URL_WRITE_DELAY_MS = 250;

/**
 * Two-way link between the URL and the story (PRODUCT §3.7): reads `?cap=&t=&eq=` once the run
 * is loaded, then keeps the address bar in step without adding history entries.
 * Returns `true` once the initial URL parameters have been applied to the store.
 */
export function useStoryUrl(run: RunData | null): boolean {
  const applied = useRef(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!run) {
      applied.current = false;
      setReady(false);
      return;
    }
    if (applied.current) return;
    applied.current = true;
    const q = parseStoryQuery(window.location.search);
    const story = useStoryStore.getState();
    story.setEquipment(q.eq);
    const timeStep = q.t !== null ? stepFromQueryTime(run, q.t) : -1;
    story.goToChapter(run, q.cap ?? (timeStep >= 0 ? chapterAtStep(run, timeStep) : DEFAULT_CHAPTER), false);
    // A shared time wins over the chapter's own time; the chapter keeps its text and camera.
    if (timeStep >= 0) useRunStore.getState().setStep(timeStep);
    if (q.cf === true) story.setCounterfactual(true);
    setReady(true);
  }, [run]);

  useEffect(() => {
    if (!run) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const write = () => {
      const story = useStoryStore.getState();
      const query = serializeStoryQuery({
        cap: story.chapter,
        t: queryTimeFromStep(run, useRunStore.getState().step),
        eq: story.equipment,
        cf: counterfactualActive(story),
      });
      const url = `${window.location.pathname}?${query}`;
      if (url !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(null, "", url);
    };
    const schedule = () => {
      if (!applied.current) return;
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(write, URL_WRITE_DELAY_MS);
    };
    const unsubRun = useRunStore.subscribe(schedule);
    const unsubStory = useStoryStore.subscribe(schedule);
    return () => {
      unsubRun();
      unsubStory();
      if (timer !== null) clearTimeout(timer);
    };
  }, [run]);

  return ready;
}
