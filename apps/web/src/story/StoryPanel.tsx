import { useEffect, useState, type ReactNode } from "react";
import { Link } from "wouter";
import type { EventData } from "../data/event";
import type { Registry } from "../data/registry";
import type { RunData } from "../data/run";
import type { YearData } from "../data/year";
import { GlossaryDefinition, GlossaryRuns, type ActiveGlossaryTerm } from "../glossary/GlossaryText";
import { useLocale, useMessages } from "../i18n";
import { BalanceBars } from "./BalanceBars";
import {
  BALANCE_CHAPTER,
  chapterHeadline,
  chapterSpec,
  chapterStep,
  chapterTexts,
  CLOSE_CHAPTER,
  DEFAULT_CHAPTER,
  EVENT_CHAPTER,
  fillChapterText,
  formatResolved,
  hasCounterfactual,
  LAST_CHAPTER,
  nextChapterId,
  previousChapterId,
  resolveValue,
  type ResolvedValue,
} from "./story";
import { SourcePanel } from "./SourcePanel";
import { counterfactualActive, useStoryStore } from "./storyStore";

function Figure({ value }: { value: ResolvedValue }) {
  const t = useMessages();
  const locale = useLocale();
  const text = formatResolved(value, locale);
  return value.illustrative ? (
    <span className="figure figure--illustrative" title={t.illustrative}>
      {text}
    </span>
  ) : (
    <span className="figure">{text}</span>
  );
}

/** Sections of `/como-esta-hecho` a chapter points to, for its figures' sources (≤ 2 clicks). */
const SOURCE_ANCHORS: Readonly<Partial<Record<number, "hiw-day" | "hiw-validation">>> = {
  [BALANCE_CHAPTER]: "hiw-day",
  [EVENT_CHAPTER]: "hiw-validation",
};

/**
 * Guided step slab (PRODUCT §5, §6): progress, prose, the midday comparator, the balance bars,
 * headline reading, the closing's way out, source links and integrated Previous / Next
 * progression (`data-control="chapters"`).
 */
export function StoryPanel({
  chapter,
  run,
  registry,
  event = null,
  year = null,
  yearStatus = "idle",
  dimmed = false,
  hiddenMobile = false,
  directoryCount = null,
  onOpenDirectory,
  onCloseSidePanel,
  readings = null,
}: {
  chapter: number;
  run: RunData;
  registry: Registry;
  event?: EventData | null;
  /** Year of the simulation, read when the closing is reached. */
  year?: YearData | null;
  yearStatus?: "idle" | "loading" | "ready" | "error";
  /** DESIGN §0: when a sheet or directory opens, the chapter collapses to a clickable breadcrumb. */
  dimmed?: boolean;
  /** On <= 900 px in Chapter 6, switches cleanly between overview and RMS charts without overlap. */
  hiddenMobile?: boolean;
  directoryCount?: number | null;
  onOpenDirectory?: () => void;
  onCloseSidePanel?: () => void;
  /** Phone layout: the readings line sits at the top of the text, under the chart. */
  readings?: ReactNode;
}) {
  const t = useMessages();
  const locale = useLocale();
  const [activeTerm, setActiveTerm] = useState<ActiveGlossaryTerm | null>(null);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const counterfactual = useStoryStore(counterfactualActive);
  const setCounterfactual = useStoryStore((s) => s.setCounterfactual);
  const goToChapter = useStoryStore((s) => s.goToChapter);

  useEffect(() => {
    setActiveTerm(null);
  }, [chapter, locale, dimmed, counterfactual]);

  useEffect(() => {
    setSourcesOpen(false);
  }, [chapter, dimmed]);

  useEffect(() => {
    if (!activeTerm) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveTerm(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [activeTerm]);

  const texts = chapterTexts[locale];
  const text = texts[chapter];
  if (!text) return null;
  const spec = chapterSpec(chapter);
  if (spec.isEvent && !event) return null;

  const anchor = SOURCE_ANCHORS[chapter];
  const comparator = hasCounterfactual(chapter);
  const cf = comparator && counterfactual && text.bodyCounterfactual !== undefined;
  // The closing needs the year: until it has been read, the panel says so instead of guessing.
  const yearPending =
    (spec.dates !== undefined || Object.values(spec.values).some((v) => v.source.kind === "yearKpi")) && year === null;
  const parts = yearPending
    ? []
    : fillChapterText(cf ? (text.bodyCounterfactual ?? text.body) : text.body, chapter, run, registry, event, year, locale);
  const headline = yearPending ? null : chapterHeadline(chapter, run, registry, event, cf, year);
  const headlineLabel = cf ? (text.headlineLabelCounterfactual ?? text.headlineLabel) : text.headlineLabel;
  const nextText = chapter < LAST_CHAPTER ? texts[nextChapterId(chapter)] : undefined;
  const balanceRows =
    chapter === BALANCE_CHAPTER && spec.values.revenue && spec.values.cfRevenue
      ? [
          { label: t.compareWithBess, value: resolveValue(spec.values.revenue, run, registry, chapterStep(run, chapter)) },
          {
            label: t.compareWithoutBess,
            value: resolveValue(spec.values.cfRevenue, run, registry, chapterStep(run, chapter)),
          },
        ]
      : null;
  const prefix = locale === "en" ? "/en" : "";
  const seen = new Set<string>();
  const toggleTerm = (term: ActiveGlossaryTerm) => {
    setActiveTerm((prev) => (prev?.id === term.id ? null : term));
  };

  const progressPct = Math.min(100, Math.max(0, (chapter / LAST_CHAPTER) * 100));
  const cls = [
    "story",
    !spec.isEvent ? "story--tour" : "",
    dimmed ? "story--dimmed" : "",
    spec.isEvent && !dimmed ? "story--event" : "",
    spec.isEvent && !dimmed && hiddenMobile ? "story--event-hidden" : "",
    cf ? "story--counterfactual" : "",
  ]
    .join(" ")
    .trim();

  const hasSources = Object.keys(spec.values).length > 0;
  const sourcesId = `story-sources-${String(chapter)}`;
  const hasLinks = hasSources || anchor !== undefined || chapter === CLOSE_CHAPTER || spec.isEvent;

  return (
    <section className={cls} aria-live="polite">
      <div className="story__progress" aria-hidden="true">
        <div className="story__progress-fill" style={{ width: `${progressPct.toFixed(1)}%` }} />
      </div>

      {readings !== null && !dimmed && <div className="story__readings">{readings}</div>}

      <div className="story__scroll">
        {dimmed ? (
          <h1 className="story__title">
            <button
              type="button"
              className="story__breadcrumb-btn"
              aria-label={t.storyBackToChapter.replace("{title}", text.title)}
              onClick={onCloseSidePanel}
            >
              <span aria-hidden="true">←</span>
              {chapter <= BALANCE_CHAPTER && <span className="story__number">{chapter}</span>}
              <span>{text.title}</span>
            </button>
          </h1>
        ) : (
          <>
            <p className="story__step">
              {chapter <= BALANCE_CHAPTER ? (
                <>
                  <span>{t.storyStepPrefix}</span>
                  <span className="story__number">{chapter}</span>
                  <span>{t.storyStepTotal.replace("{total}", String(BALANCE_CHAPTER))}</span>
                </>
              ) : (
                <span>{chapter === CLOSE_CHAPTER ? t.storyCloseKicker : t.storyAnnexKicker}</span>
              )}
            </p>
            <h1 className="story__title">{text.title}</h1>
          </>
        )}

        <p className="story__body">
          {yearPending && (yearStatus === "error" ? t.yearLoadError : t.storyYearLoading)}
          {parts.map((p, i) =>
            "text" in p ? (
              <GlossaryRuns
                key={i}
                text={p.text}
                locale={locale}
                seen={seen}
                activeId={activeTerm?.id ?? null}
                onToggle={toggleTerm}
              />
            ) : (
              <Figure key={i} value={p.value} />
            ),
          )}
        </p>

        {!dimmed && balanceRows && (
          <BalanceBars
            rows={balanceRows}
            ariaLabel={`${t.balanceAria} ${balanceRows.map((r) => `${r.label}: ${formatResolved(r.value, locale)}`).join(" · ")}`}
          />
        )}

        {!dimmed && comparator && (
          <div className="story__compare-wrap">
            <span className="story__compare-heading">{t.compareHeading}</span>
            <div className="story__compare" role="group" aria-label={t.compareLabel}>
              <button
                type="button"
                className="story__compare-btn"
                aria-pressed={!cf}
                onClick={() => {
                  setCounterfactual(false);
                }}
              >
                {t.compareWithBess}
              </button>
              <button
                type="button"
                className="story__compare-btn"
                aria-pressed={cf}
                onClick={() => {
                  setCounterfactual(true);
                }}
              >
                {t.compareWithoutBess}
              </button>
            </div>
          </div>
        )}

        {!dimmed && activeTerm && (
          <GlossaryDefinition
            term={activeTerm}
            closeLabel={t.glossaryClose}
            onClose={() => {
              setActiveTerm(null);
            }}
          />
        )}

        {headline && (
          <p className="story__headline">
            <span className="story__headline-value">
              <Figure value={headline} />
            </span>
            <span className="story__headline-label">{headlineLabel}</span>
          </p>
        )}

        {!dimmed && chapter === CLOSE_CHAPTER && text.points !== undefined && (
          <ul className="story__points">
            {text.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        )}

        {!dimmed && spec.isEvent && <p className="story__rms-note">{t.eventScopeNote}</p>}

        {!dimmed && chapter === DEFAULT_CHAPTER && onOpenDirectory && directoryCount !== null && (
          <p className="story__hint">
            {t.storyDirectoryHint}{" "}
            <button type="button" className="story__hint-link" onClick={onOpenDirectory}>
              {t.storyDirectoryLink.replace("{count}", String(directoryCount))}
            </button>
          </p>
        )}

        {!dimmed && chapter === CLOSE_CHAPTER && (
          <Link className="story__cta" href={`${prefix}/historico?tab=anual`}>
            {t.storyYearLink}
          </Link>
        )}

        {!dimmed && hasLinks && (
          <div className="story__links">
            {hasSources && (
              <button
                type="button"
                className="story__source story__source--button"
                aria-expanded={sourcesOpen}
                aria-controls={sourcesId}
                onClick={() => {
                  setSourcesOpen((v) => !v);
                }}
              >
                {t.storySources}
              </button>
            )}
            {anchor !== undefined && (
              <Link className="story__source" href={`${prefix}/como-esta-hecho#${anchor}`}>
                {anchor === "hiw-day" ? t.storySourceBalance : t.storySourceEvent}
              </Link>
            )}
            {chapter === CLOSE_CHAPTER && (
              <>
                <Link className="story__source" href={`${prefix}/operacion`}>
                  {t.storyCloseToday}
                </Link>
                <Link className="story__source" href={`${prefix}/como-esta-hecho`}>
                  {t.storyCloseHow}
                </Link>
                <button
                  type="button"
                  className="story__source story__source--button"
                  onClick={() => {
                    goToChapter(run, EVENT_CHAPTER);
                  }}
                >
                  {t.storyCloseAnnex}
                </button>
                <button
                  type="button"
                  className="story__source story__source--button"
                  onClick={() => {
                    goToChapter(run, DEFAULT_CHAPTER);
                  }}
                >
                  {t.storyCloseRestart}
                </button>
              </>
            )}
            {spec.isEvent && (
              <Link className="story__next-area" href={`${prefix}/operacion`}>
                {t.storyFinishToOperation} →
              </Link>
            )}
          </div>
        )}
        {!dimmed && hasSources && sourcesOpen && <SourcePanel spec={spec} registry={registry} id={sourcesId} />}
      </div>

      {!dimmed && chapter >= DEFAULT_CHAPTER && (
        <nav className="story__nav" data-control="chapters" aria-label={t.chapterMarks}>
          <button
            type="button"
            className="story__nav-btn story__nav-btn--prev"
            aria-label={t.previousChapter}
            disabled={chapter <= DEFAULT_CHAPTER}
            onClick={() => {
              goToChapter(run, previousChapterId(chapter));
            }}
          >
            <span aria-hidden="true">←</span> {t.storyPrevShort}
          </button>
          <button
            type="button"
            className="story__nav-btn story__nav-btn--next"
            aria-label={t.nextChapter}
            disabled={chapter >= LAST_CHAPTER}
            onClick={() => {
              goToChapter(run, nextChapterId(chapter));
            }}
          >
            {nextText ? `${t.storyNextPrefix}: ${nextText.title}` : t.storyNextPrefix}
            <span aria-hidden="true">→</span>
          </button>
        </nav>
      )}
    </section>
  );
}
