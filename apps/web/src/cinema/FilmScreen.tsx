import { useCallback, useEffect, useRef, useState } from "react";
import type { Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { useRunStore } from "../data/store";
import { useLocale, useMessages } from "../i18n";
import { chapterSpec, chapterStep, fillChapterText, formatResolved, resolveValue } from "../story/story";
import captionsEn from "./captions.en.json";
import captionsEs from "./captions.es.json";
import { useFilmStore } from "./filmStore";

/** The controls go away when the pointer has been still for this long. */
const IDLE_MS = 2200;

/**
 * The film: the scene fills the window and its caption is painted on a strip of the plinth. Its only controls,
 * pause and leave, come with the pointer or the keyboard. While its first picture is on the way, the strip says so.
 */
export function FilmScreen({ run, registry, ready, onLeave }: { run: RunData | null; registry: Registry | null; ready: boolean; onLeave: () => void }) {
  const t = useMessages();
  const locale = useLocale();
  const cue = useFilmStore((s) => (ready ? s.cues[s.cue] : undefined));
  const rolling = useFilmStore((s) => s.rolling);
  const time = useRunStore((s) => run?.localTime[s.step]);
  const { pause, roll } = useFilmStore.getState();
  const [awake, setAwake] = useState(true);
  const idle = useRef(0);
  const strip = useRef<HTMLElement>(null);

  const wake = useCallback(() => {
    setAwake(true);
    window.clearTimeout(idle.current);
    idle.current = window.setTimeout(() => {
      setAwake(false);
    }, IDLE_MS);
  }, []);

  useEffect(() => {
    strip.current?.focus({ preventScroll: true });
    wake();
    const onKey = (e: KeyboardEvent) => {
      wake();
      if (e.key === "Escape") onLeave();
      // On a button the space bar already does what the button says.
      if (e.key !== " " || e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      if (useFilmStore.getState().rolling) pause();
      else roll();
    };
    // Leaving full screen with the browser's own gesture leaves the film too.
    const onFull = () => {
      if (!document.fullscreenElement) onLeave();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointermove", wake);
    window.addEventListener("pointerdown", wake);
    document.addEventListener("fullscreenchange", onFull);
    return () => {
      window.clearTimeout(idle.current);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("pointerdown", wake);
      document.removeEventListener("fullscreenchange", onFull);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    };
  }, [onLeave, pause, roll, wake]);

  const leave = (
    <button type="button" className="film__button" onClick={onLeave}>
      {t.filmLeave}
    </button>
  );
  if (!cue || !run || !registry) {
    return (
      <>
        <div className="film__controls" data-awake="true">
          {leave}
        </div>
        <section ref={strip} tabIndex={-1} className="film__strip" aria-label={t.filmTitle}>
          <p className="film__caption" role="status" data-testid="scene-loading">
            <span className="film__text">{t.sceneLoading}</span>
          </p>
          <p className="film__note">{t.fictionalPlant}</p>
        </section>
      </>
    );
  }
  const spec = chapterSpec(cue.chapter).values[cue.figure];
  if (!spec) throw new RangeError(`chapter ${String(cue.chapter)} has no value ${cue.figure}`);
  const figure = formatResolved(resolveValue(spec, run, registry, chapterStep(run, cue.chapter)), locale);
  const text = (locale === "en" ? captionsEn : captionsEs)[cue.caption];
  return (
    <>
      <div className="film__controls" data-awake={awake || !rolling || undefined}>
        <button type="button" className="film__button" onClick={rolling ? pause : roll}>
          {rolling ? t.filmPause : t.filmResume}
        </button>
        {leave}
      </div>
      <section ref={strip} tabIndex={-1} className="film__strip" data-paint={cue.paint} aria-label={t.filmTitle}>
        <p className="film__caption" aria-live="polite" key={cue.caption}>
          <span className="film__figure">{figure}</span>{" "}
          <span className="film__text">
            {fillChapterText(text, cue.chapter, run, registry, null, null, locale)
              .map((p) => ("text" in p ? p.text : formatResolved(p.value, locale)))
              .join("")}
          </span>
        </p>
        <p className="film__note">
          <span className="film__time">{time}</span>
          {t.fictionalPlant}
        </p>
      </section>
    </>
  );
}
