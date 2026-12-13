import { formatQuantity, type Locale } from "@vega/units";
import { useEffect } from "react";
import { Link, useLocation } from "wouter";
import type { Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { useRunStore } from "../data/store";
import { useLocale, useMessages } from "../i18n";
import { StoryPanel } from "./StoryPanel";
import { sunriseStep } from "./story";
import { prefersReducedMotion, useStoryStore } from "./storyStore";

/**
 * Length of the intro animation (PRODUCT §4: ≈ 20 s). It then holds on screen until the visitor
 * enters the plant: the page never changes on its own.
 */
export const INTRO_MS = 20_000;
/** Quarters after sunrise for the animated intro start (just after horizon, trackers tilting). */
const INTRO_ANIMATED_OFFSET_STEPS = 1;
/** Quarters after sunrise for the static reduced-motion intro (DESIGN §9: sunrise backlighting/backtracking). */
const INTRO_STATIC_OFFSET_STEPS = 5;

/** Run date `YYYY-MM-DD` as a long local date (the day is a calendar day, so no time zone shift). */
export function formatRunDate(isoDate: string, locale: Locale): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  return new Intl.DateTimeFormat(locale === "es" ? "es-ES" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}

/** `/`: the plant at sunrise on the extreme reference day (ADR 0026), with optional live link. */
export function IntroOverlay({
  run,
  registry,
  liveTodayAvailable = false,
}: {
  run: RunData;
  registry: Registry;
  liveTodayAvailable?: boolean;
}) {
  const t = useMessages();
  const locale = useLocale();
  const [, navigate] = useLocation();
  const plantPath = locale === "en" ? "/en/planta" : "/planta";
  const operationTodayPath = locale === "en" ? "/en/operacion?day=today" : "/operacion?day=today";
  const priceMin = run.manifest.kpis.price_min_eur_per_mwh;
  const priceMax = run.manifest.kpis.price_max_eur_per_mwh;

  useEffect(() => {
    const reduced = prefersReducedMotion();
    const offset = reduced ? INTRO_STATIC_OFFSET_STEPS : INTRO_ANIMATED_OFFSET_STEPS;
    useRunStore.getState().setStep(Math.min(run.steps - 1, sunriseStep(run) + offset));
    if (reduced) return;
    useStoryStore.getState().play(run);
    const timer = setTimeout(() => {
      useStoryStore.getState().pause();
    }, INTRO_MS);
    return () => {
      clearTimeout(timer);
      useStoryStore.getState().pause();
    };
  }, [run]);

  return (
    <div className="intro">
      <StoryPanel chapter={0} run={run} registry={registry} />
      {/* First five seconds: say this is a real day, real prices and open engineering tools. */}
      <p className="intro__meta">
        <span>{t.introMetaDay.replace("{date}", formatRunDate(run.manifest.date, locale))}</span>
        {priceMin !== undefined && priceMax !== undefined && (
          <span>
            {t.introMetaPrice
              .replace("{min}", formatQuantity(priceMin, "€/MWh", { digits: 2, locale }))
              .replace("{max}", formatQuantity(priceMax, "€/MWh", { digits: 2, locale }))}
          </span>
        )}
        <span>{t.introMetaEngines}</span>
      </p>
      <div className="intro__actions">
        <a
          className="intro__enter"
          href={`${plantPath}?cap=1`}
          onClick={(e) => {
            e.preventDefault();
            navigate(`${plantPath}?cap=1`);
          }}
        >
          {t.introEnter}
        </a>
        {liveTodayAvailable && (
          <Link className="intro__live-link" href={operationTodayPath}>
            {t.introLiveOperationLink}
          </Link>
        )}
      </div>
    </div>
  );
}
