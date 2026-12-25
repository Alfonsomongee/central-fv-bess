import { useEffect, useRef, useState } from "react";
import type { RunData } from "../data/run";
import { useRunStore } from "../data/store";
import { isCleanRenderMode, parseQualityOverride } from "../scene/capability";
import { chapterAtStep, DEFAULT_CHAPTER } from "./story";
import { counterfactualActive, useStoryStore } from "./storyStore";
import { parseStoryQuery, queryTimeFromStep, serializeStoryQuery, stepFromQueryTime } from "./urlState";

/** Quiet time before the URL follows a drag or playback (browsers throttle replaceState). */
const URL_WRITE_DELAY_MS = 250;

/** Replaces the address bar with the current state, leaving the history as it is. */
function writeUrl(run: RunData): void {
  const story = useStoryStore.getState();
  const query = serializeStoryQuery({
    chapter: story.chapter,
    beat: story.beat,
    t: queryTimeFromStep(run, useRunStore.getState().step),
    eq: story.equipment,
    cf: counterfactualActive(story),
  });
  const quality = parseQualityOverride(window.location.search);
  const cleanRender = isCleanRenderMode(window.location.search);
  const gpu = new URLSearchParams(window.location.search).get("gpu");
  const extra: string[] = [];
  if (quality !== null) extra.push(`quality=${quality}`);
  if (gpu === "webgl") extra.push(`gpu=${gpu}`);
  if (cleanRender) extra.push("render=clean");
  const full = [query, ...extra].filter(Boolean).join("&");
  const url = `${window.location.pathname}${full !== "" ? `?${full}` : ""}`;
  if (url !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(null, "", url);
}

/**
 * Two-way link between the URL and the story (PRODUCT §3.7): reads `?paso=&plano=&t=&eq=` (or the old
 * `?cap=`) once the run is loaded, then keeps the address bar in step without adding history
 * entries, so an old link is rewritten to the new form.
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
    story.goToBeat(run, { chapter: q.chapter ?? (timeStep >= 0 ? chapterAtStep(run, timeStep) : DEFAULT_CHAPTER), beat: q.beat ?? 0 }, false);
    // A shared time wins over the chapter's own time; the chapter keeps its text and camera.
    if (timeStep >= 0) useRunStore.getState().setStep(timeStep);
    // A link that names an equipment (single-line diagram, shared link) frames it, not the chapter.
    if (q.eq !== null) story.focusEquipment(q.eq, false);
    if (q.cf === true) story.setCounterfactual(true);
    // An old `?cap=` or dirty URL is rewritten at once, not at the first change of the story.
    if (q.legacy === true || q.dirty === true) writeUrl(run);
    setReady(true);
  }, [run]);

  useEffect(() => {
    if (!run) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const write = () => {
      writeUrl(run);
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
