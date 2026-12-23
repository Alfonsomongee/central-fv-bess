import { useEffect, useRef, useState } from "react";
import { nowPosition } from "../data/live";
import type { RunData } from "../data/run";
import { useRunStore } from "../data/store";
import { useStoryStore } from "../story/storyStore";
import { parseStoryQuery, queryTimeFromStep, stepFromQueryTime } from "../story/urlState";
import { parseDayChoice, type DayChoice } from "./shownDay";

const URL_WRITE_DELAY_MS = 250;

/** The day of `?day=`, also after going back or forward; `null` lets the page choose. */
export function useDayChoice(): readonly [DayChoice | null, (choice: DayChoice | null) => void] {
  const [choice, setChoice] = useState(() => parseDayChoice(window.location.search));
  useEffect(() => {
    const read = () => {
      setChoice(parseDayChoice(window.location.search));
    };
    window.addEventListener("popstate", read);
    return () => {
      window.removeEventListener("popstate", read);
    };
  }, []);
  return [choice, setChoice];
}

/**
 * Keeps `?t=` and `?day=` as the page is, so the address can be shared. `run` is the day asked for,
 * once it is on screen; `day` is what the address must say, or `null` when the page fell back to
 * the tour's day and nobody asked for it.
 */
export function useControlRoomUrl(run: RunData | null, day: DayChoice | null): void {
  const applied = useRef(false);

  useEffect(() => {
    if (!run || applied.current) return;
    applied.current = true;
    const { t } = parseStoryQuery(window.location.search);
    if (t !== null) {
      const step = stepFromQueryTime(run, t);
      if (step >= 0) useStoryStore.getState().scrubTo(run, step);
      return;
    }
    // Today without a shared time opens at the current quarter (ADR 0015).
    const now = day === "today" ? nowPosition(run, new Date()) : null;
    if (now !== null) useStoryStore.getState().scrubTo(run, Math.floor(now));
  }, [run, day]);

  useEffect(() => {
    if (!run) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const write = () => {
      const time = queryTimeFromStep(run, useRunStore.getState().step);
      const url = `${window.location.pathname}?t=${time}${day === null ? "" : `&day=${day}`}`;
      if (url !== `${window.location.pathname}${window.location.search}`) {
        window.history.replaceState(null, "", url);
      }
    };
    // The day at once: it must be there if the person leaves the page right after choosing it.
    write();
    const unsubscribe = useRunStore.subscribe(() => {
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(write, URL_WRITE_DELAY_MS);
    });
    return () => {
      unsubscribe();
      if (timer !== null) clearTimeout(timer);
    };
  }, [run, day]);
}
