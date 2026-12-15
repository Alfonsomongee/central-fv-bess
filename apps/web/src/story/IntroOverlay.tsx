import { formatQuantity, type Locale } from "@vega/units";
import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import type { Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { useRunStore } from "../data/store";
import { GlossaryDefinition, GlossaryRuns, type ActiveGlossaryTerm } from "../glossary/GlossaryText";
import { useLocale, useMessages } from "../i18n";
import { chapterTexts, fillChapterText, formatResolved, sunriseStep } from "./story";
import { prefersReducedMotion, useStoryStore } from "./storyStore";

/**
 * Length of the intro animation (PRODUCT §4: ≈ 20 s). It then holds on screen until the visitor
 * starts the tour: the page never changes on its own.
 */
export const INTRO_MS = 20_000;
/** Quarters after sunrise for the animated intro start (clean golden morning light, trackers tilting). */
const INTRO_ANIMATED_OFFSET_STEPS = 4;
/** Quarters after sunrise for the static reduced-motion intro (grazing morning shadows & glass sheen). */
const INTRO_STATIC_OFFSET_STEPS = 7;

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

/** `/`: 5-second comprehension entry block anchored to the bezel, leaving >= 70% of 3D open. */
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
  const [activeTerm, setActiveTerm] = useState<ActiveGlossaryTerm | null>(null);

  const plantPath = locale === "en" ? "/en/planta" : "/planta";
  const operationTodayPath = locale === "en" ? "/en/operacion?day=today" : "/operacion?day=today";
  const priceMin = run.manifest.kpis.price_min_eur_per_mwh;
  const priceMax = run.manifest.kpis.price_max_eur_per_mwh;
  const dateLabel = formatRunDate(run.manifest.date, locale);
  const introText = chapterTexts[locale][0];
  const parts = introText ? fillChapterText(introText.body, 0, run, registry) : [];
  const seen = new Set<string>();

  useEffect(() => {
    setActiveTerm(null);
  }, [locale]);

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
      <section className="intro__panel" aria-labelledby="intro-title">
        <div className="intro__content">
          <p className="intro__kicker">
            <span className="intro__kicker-place">{t.introKicker}</span>
            <span className="intro__kicker-date">{dateLabel}</span>
          </p>
          <h1 id="intro-title" className="intro__title">
            {t.introTitle}
          </h1>
          <p className="intro__body">
            {parts.map((p, i) =>
              "text" in p ? (
                <GlossaryRuns
                  key={i}
                  text={p.text}
                  locale={locale}
                  seen={seen}
                  activeId={activeTerm?.id ?? null}
                  onToggle={(term) => {
                    setActiveTerm((prev) => (prev?.id === term.id ? null : term));
                  }}
                />
              ) : (
                <span
                  key={i}
                  className={p.value.illustrative ? "figure figure--illustrative" : "figure"}
                  title={p.value.illustrative ? t.illustrative : undefined}
                >
                  {formatResolved(p.value, locale)}
                </span>
              ),
            )}
          </p>
          {activeTerm && (
            <GlossaryDefinition
              term={activeTerm}
              closeLabel={t.glossaryClose}
              onClose={() => {
                setActiveTerm(null);
              }}
            />
          )}
          <div className="intro__actions">
            <a
              className="intro__enter"
              href={`${plantPath}?paso=1`}
              onClick={(e) => {
                e.preventDefault();
                navigate(`${plantPath}?paso=1`);
              }}
            >
              <span>{t.introEnter}</span>
              <span className="intro__enter-arrow" aria-hidden="true">
                →
              </span>
            </a>
            {liveTodayAvailable && (
              <Link className="intro__live-link" href={operationTodayPath}>
                {t.introLiveOperationLink} <span aria-hidden="true">→</span>
              </Link>
            )}
          </div>
        </div>
        <footer className="intro__meta">
          {priceMin !== undefined && priceMax !== undefined && (
            <span className="intro__meta-price">
              {t.introMetaPrice
                .replace("{min}", formatQuantity(priceMin, "€/MWh", { digits: 2, locale }))
                .replace("{max}", formatQuantity(priceMax, "€/MWh", { digits: 2, locale }))}
            </span>
          )}
          <span className="intro__meta-engines">{t.introMetaEngines}</span>
        </footer>
      </section>
    </div>
  );
}
