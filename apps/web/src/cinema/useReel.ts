import { useCallback, useEffect, useLayoutEffect, useMemo } from "react";
import type { RunData } from "../data/run";
import { useRunStore } from "../data/store";
import type { Film } from "../stage/camera/film";
import { prefersReducedMotion } from "../story/storyStore";
import { useFilmStore } from "./filmStore";
import { coverStep, filmCues, openingCues } from "./script";

/** The opening is told once: whoever comes back to the cover finds it as it ends. */
let opened = false;

/** Address that starts the film: `/?cine=1`. */
const FILM_QUERY = "cine";
const asksForFilm = (): boolean => new URLSearchParams(window.location.search).get(FILM_QUERY) === "1";

export interface Reel {
  /** Shot of the cue, or null while no reel is loaded. */
  readonly camera: { readonly shot: Film["opening"][number]; readonly entry: string; readonly fly: boolean; readonly flightS?: number } | null;
  readonly landing: number;
  readonly filming: boolean;
  /** The opening is on its way and can be skipped. */
  readonly opening: boolean;
  readonly without: boolean;
  /** Starts the film, in full screen where the browser lets it; null where there is no scene. */
  readonly start: (() => void) | null;
  readonly leave: () => void;
  readonly markPlaceReady: () => void;
}

/** What the cover does with the two reels: the opening on arrival, and the film when it is asked for. */
export function useReel({ film, run, intro, playable, frameReady }: { film: Film | null; run: RunData | null; intro: boolean; playable: boolean; frameReady: boolean }): Reel {
  const reel = useFilmStore((s) => s.reel);
  const cues = useFilmStore((s) => s.cues);
  const index = useFilmStore((s) => s.cue);
  const rolling = useFilmStore((s) => s.rolling);
  const landing = useFilmStore((s) => s.landing);
  const { load, roll, reset, leave, markPlaceReady } = useFilmStore.getState();
  const reelOfDay = useMemo(() => (film && run ? filmCues(film, run) : null), [film, run]);

  // Before the stage takes its first shot, so that it is already the one of the reel.
  useLayoutEffect(() => {
    if (!intro) {
      opened = true;
      reset();
      return;
    }
    if (!film || !run || !reelOfDay) return;
    if (playable && asksForFilm()) load("film", reelOfDay, run);
    else if (playable && !opened && !prefersReducedMotion()) load("opening", openingCues(film, run), run);
    else {
      // The scene may give way to the video half way through a reel: its captions go with it.
      if (!playable) reset();
      useRunStore.getState().setStep(coverStep(run));
    }
    opened = true;
  }, [intro, film, run, reelOfDay, playable, load, reset]);

  useEffect(() => reset, [reset]);

  useEffect(() => {
    if (frameReady && reel !== null) roll();
  }, [frameReady, reel, roll]);

  // Any key or a click on the scene goes straight to the end of the opening.
  const opening = intro && reel === "opening" && rolling;
  useEffect(() => {
    if (!opening) return undefined;
    const skip = (e: Event) => {
      if (e instanceof KeyboardEvent ? !["Tab", "Shift", "Control", "Alt", "Meta"].includes(e.key) : e.target instanceof HTMLCanvasElement) leave();
    };
    window.addEventListener("keydown", skip);
    window.addEventListener("pointerdown", skip);
    return () => {
      window.removeEventListener("keydown", skip);
      window.removeEventListener("pointerdown", skip);
    };
  }, [opening, leave]);

  const start = useCallback(() => {
    if (!run || !reelOfDay) return;
    load("film", reelOfDay, run);
    roll();
    // A phone or the browser inside another app may not have it: the film goes on in the page.
    if ("requestFullscreen" in document.documentElement) document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => undefined);
  }, [run, reelOfDay, load, roll]);

  const cue = cues[index];
  // A cue that holds goes on with the entry of the one before.
  const entry = cue?.holds === true ? index - 1 : index;
  const camera = useMemo(
    () => (cue ? { shot: cue.shot, entry: `${String(reel)}-${String(entry)}`, fly: cue.flight > 0 && !prefersReducedMotion(), ...(cue.flight > 0 ? { flightS: cue.flight } : {}) } : null),
    [cue, reel, entry],
  );
  return {
    camera: intro ? camera : null,
    landing,
    filming: intro && reel === "film",
    opening,
    without: cue?.without === true,
    start: playable && reelOfDay ? start : null,
    leave,
    markPlaceReady,
  };
}
