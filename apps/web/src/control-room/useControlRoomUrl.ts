import { useEffect, useRef, useState } from "react";
import { formatLocalTime } from "../data/live";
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
 * the tour's day and nobody asked for it. A page that follows the clock carries no time: whoever opens
 * the link sees the plant at their own hour. Another day asked for without a time opens at that hour too,
 * and not at its midnight.
 */
export function useControlRoomUrl(run: RunData | null, day: DayChoice | null, following: boolean): void {
  const applied = useRef(false);
  /** Day that went with the clock: when somebody takes its time, that time stays. */
  const followed = useRef<string | null>(null);

  useEffect(() => {
    if (!run) return;
    if (following) {
      followed.current = run.manifest.date;
      return;
    }
    if (applied.current) return;
    applied.current = true;
    if (followed.current === run.manifest.date) return;
    const { t } = parseStoryQuery(window.location.search);
    const wall = formatLocalTime(new Date(), run.manifest.timezone_display, "es");
    const step = stepFromQueryTime(run, t ?? wall ?? "");
    if (step >= 0) useStoryStore.getState().scrubTo(run, step);
  }, [run, following]);

  useEffect(() => {
    if (!run) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const write = () => {
      const query = [
        ...(following ? [] : [`t=${queryTimeFromStep(run, useRunStore.getState().step)}`]),
        ...(day === null ? [] : [`day=${day}`]),
      ].join("&");
      const url = `${window.location.pathname}${query === "" ? "" : `?${query}`}`;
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
  }, [run, day, following]);
}
