import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import type { RunData } from "../data/run";
import type { Film } from "../stage/camera/film";
import { prefersReducedMotion } from "../story/storyStore";
import { useFilmStore } from "./filmStore";
import { filmCues } from "./script";

/** Address that starts the film: `/?cine=1`. */
const FILM_QUERY = "cine";
const asksForFilm = (): boolean => new URLSearchParams(window.location.search).get(FILM_QUERY) === "1";

export interface Reel {
  /** Shot of the cue, or null while the film is not on. */
  readonly camera: { readonly shot: Film["opening"][number]; readonly entry: string; readonly fly: boolean; readonly flightS?: number } | null;
  /** Somebody asked for the film: it starts with the first picture of the scene. */
  readonly asked: boolean;
  readonly without: boolean;
  /** Asks for the film; null where there is no scene to film. */
  readonly start: (() => void) | null;
  readonly stop: () => void;
}

/** The film of the day, over the cover: it waits for the scene, and it goes back to the cover when it ends. */
export function useReel({ film, run, intro, playable, frameReady }: { film: Film | null; run: RunData | null; intro: boolean; playable: boolean; frameReady: boolean }): Reel {
  const cues = useFilmStore((s) => s.cues);
  const index = useFilmStore((s) => s.cue);
  const { load, roll, leave } = useFilmStore.getState();
  const [wish, setWish] = useState(() => intro && typeof window !== "undefined" && asksForFilm());
  const asked = wish && intro && playable;
  const filming = asked && cues.length > 0;
  const day = useMemo(() => (film && run ? filmCues(film, run) : null), [film, run]);

  // Before the stage takes its first shot, so that it is already the one of the film.
  useLayoutEffect(() => {
    if (asked && day && run) load(day, run);
  }, [asked, day, run, load]);
  useEffect(() => {
    if (filming && frameReady) roll();
  }, [filming, frameReady, roll]);

  // It ended, or somebody left it. The scene may also give way half way through, or another page come.
  useEffect(
    () =>
      useFilmStore.subscribe((now, before) => {
        if (before.cues.length > 0 && now.cues.length === 0) setWish(false);
      }),
    [],
  );
  useEffect(() => {
    if (!asked) leave();
    if (!intro || !playable) setWish(false);
  }, [asked, intro, playable, leave]);
  useEffect(() => leave, [leave]);

  const start = useCallback(() => {
    setWish(true);
    // A phone or the browser inside another app may not have it: the film goes on in the page.
    if ("requestFullscreen" in document.documentElement) document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => undefined);
  }, []);

  const stop = useCallback(() => {
    setWish(false);
  }, []);

  const cue = filming ? cues[index] : undefined;
  // A cue that holds goes on with the entry of the one before.
  const entry = cue?.holds === true ? index - 1 : index;
  const camera = useMemo(
    () => (cue ? { shot: cue.shot, entry: `film-${String(entry)}`, fly: cue.flight > 0 && !prefersReducedMotion(), ...(cue.flight > 0 ? { flightS: cue.flight } : {}) } : null),
    [cue, entry],
  );
  return { camera, asked, without: cue?.without === true, start: playable ? start : null, stop };
}
