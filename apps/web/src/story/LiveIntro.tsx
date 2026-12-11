import type { Locale } from "@vega/units";
import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { nowPosition, observedUntil } from "../data/live";
import type { Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { setPlayheadImmediate, useRunStore } from "../data/store";
import { useLocale, useMessages } from "../i18n";
import { formatRunDate } from "./IntroOverlay";
import { StoryValues } from "./StoryValues";
import { useStoryStore } from "./storyStore";

/** How often the live intro moves its clock (the sun and the values follow the real time). */
const LIVE_TICK_MS = 30_000;

/** `HH:MM` of an instant in the run's display time zone. */
export function clockTime(at: Date, timeZone: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "es" ? "es-ES" : "en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  }).format(at);
}

/**
 * `/` with today's run (ADR 0015, PRODUCT §4): the plant at the real time in Mérida, its five
 * values now, what is observation and what is forecast, and two ways on: the story of the extreme
 * day and today in the control room. When the clock leaves the run's day, `onStale` hands back to
 * the regular intro.
 */
export function LiveIntro({
  run,
  registry,
  storyDate,
  computedUtc,
  onStale,
}: {
  run: RunData;
  registry: Registry;
  /** Date of the published extreme day the story follows. */
  storyDate: string;
  /** When the daily workflow computed the run (`generated_utc` of the live index). */
  computedUtc: string;
  onStale: () => void;
}) {
  const t = useMessages();
  const locale = useLocale();
  const [, navigate] = useLocation();
  const step = useRunStore((s) => s.step);
  const [now, setNow] = useState(() => new Date());
  const base = locale === "en" ? "/en" : "";
  const tz = run.manifest.timezone_display;

  useEffect(() => {
    const id = setInterval(() => {
      setNow(new Date());
    }, LIVE_TICK_MS);
    return () => {
      clearInterval(id);
    };
  }, []);

  const position = nowPosition(run, now);
  useEffect(() => {
    if (position === null) {
      onStale();
      return;
    }
    useStoryStore.getState().pause();
    useRunStore.getState().setStep(Math.floor(position));
    // Fractional playhead: the sun and the trackers sit at the exact minute, not the quarter.
    setPlayheadImmediate(position, run.steps);
  }, [position, run, onStale]);

  if (position === null) return null;
  const until = observedUntil(run);
  const source = until ? t.liveSource.replace("{until}", clockTime(until, tz, locale)) : t.liveSourceForecast;
  const computedAt = new Date(computedUtc);

  return (
    <div className="intro intro--live" data-live-intro="">
      <section className="story" aria-live="polite">
        <p className="live__kicker">{t.liveKicker}</p>
        <h1 className="story__title">{t.liveTitle}</h1>
        <p className="story__body">{t.liveBody.replace("{time}", clockTime(now, tz, locale))}</p>
        <p className="live__source">{source}</p>
        {!Number.isNaN(computedAt.getTime()) && (
          <p className="live__source">{t.liveUpdated.replace("{time}", clockTime(computedAt, tz, locale))}</p>
        )}
      </section>
      <div className="hud hud--live">
        <StoryValues run={run} registry={registry} step={step} />
        <div className="live__actions">
          <a
            className="intro__enter live__enter"
            href={`${base}/planta?cap=1`}
            onClick={(e) => {
              e.preventDefault();
              navigate(`${base}/planta?cap=1`);
            }}
          >
            {t.introEnter}
          </a>
          <a
            className="live__link"
            href={`${base}/sala-de-control?day=today`}
            onClick={(e) => {
              e.preventDefault();
              navigate(`${base}/sala-de-control?day=today`);
            }}
          >
            {t.liveToday}
          </a>
          <span className="live__note">{t.liveEnterNote.replace("{date}", formatRunDate(storyDate, locale))}</span>
        </div>
      </div>
    </div>
  );
}
