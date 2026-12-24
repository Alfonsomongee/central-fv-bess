import type { Locale } from "@vega/units";
import { useEffect, type ReactNode } from "react";
import { useLocation } from "wouter";
import type { Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { useRunStore } from "../data/store";
import { useLocale, useMessages } from "../i18n";
import { dayIncome } from "./MoneyBands";
import { BALANCE_CHAPTER, chapterTexts, fillChapterText, formatResolved, sunriseStep } from "./story";
import { prefersReducedMotion, useStoryStore } from "./storyStore";

/** Time that the light of the cover moves; then it holds until the visitor starts the tour. */
export const COVER_MS = 20_000;
/** Quarters after sunrise where the cover starts to move, and where it stays without motion. */
const MOVING_OFFSET_STEPS = 4;
const STILL_OFFSET_STEPS = 7;

/** Run date `YYYY-MM-DD` as a long local date (calendar day, UTC to avoid shift). */
export function formatRunDate(isoDate: string, locale: Locale): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  return new Intl.DateTimeFormat(locale === "es" ? "es-ES" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}

export const tourPath = (locale: Locale): string => `${locale === "en" ? "/en" : ""}/planta?paso=1`;

/**
 * The cover (PRODUCT §4): the question and its answer painted on the wall. The two bands share scale and zero,
 * so the answer is seen before it is read.
 */
export function Cover({ run, registry }: { run: RunData; registry: Registry }) {
  const t = useMessages();
  const locale = useLocale();
  const [, navigate] = useLocation();
  const income = dayIncome(run, registry);
  const line = chapterTexts[locale][0]?.points?.[0];
  const about: ReactNode[] = line
    ? fillChapterText(line, 0, run, registry).map((p, i) =>
        "text" in p ? (
          p.text
        ) : (
          <span key={i} className={p.value.illustrative ? "figure figure--illustrative" : "figure"} title={p.value.illustrative ? t.illustrative : undefined}>
            {formatResolved(p.value, locale)}
          </span>
        ),
      )
    : [];

  useEffect(() => {
    const still = prefersReducedMotion();
    useRunStore.getState().setStep(Math.min(run.steps - 1, sunriseStep(run) + (still ? STILL_OFFSET_STEPS : MOVING_OFFSET_STEPS)));
    if (still) return undefined;
    useStoryStore.getState().play(run);
    const timer = setTimeout(() => {
      useStoryStore.getState().pause();
    }, COVER_MS);
    return () => {
      clearTimeout(timer);
      useStoryStore.getState().pause();
    };
  }, [run]);

  return (
    <section className="cover" aria-labelledby="cover-title" style={{ "--short": `${income.shortPct.toFixed(2)}%` }}>
      <div className="cover__with">
        <p className="cover__label">{t.coverWith.replace("{date}", formatRunDate(run.manifest.date, locale))}</p>
        <p className="cover__amount">{formatResolved(income.withBattery, locale)}</p>
      </div>
      <div className="cover__without">
        <p className="cover__label">{t.coverWithout}</p>
        <p className="cover__amount">{formatResolved(income.without, locale)}</p>
      </div>
      <div className="cover__wall">
        <h1 id="cover-title" className="cover__title">
          {t.introTitle}
        </h1>
        <p className="cover__about">{about}</p>
        <a
          className="cover__enter"
          href={tourPath(locale)}
          onClick={(e) => {
            e.preventDefault();
            navigate(tourPath(locale));
          }}
        >
          {t.introEnter.replace("{n}", String(BALANCE_CHAPTER))}
        </a>
      </div>
    </section>
  );
}
