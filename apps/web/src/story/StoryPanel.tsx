import { useEffect, useState, type ReactNode } from "react";
import { Link } from "wouter";
import type { EventData } from "../data/event";
import type { Registry } from "../data/registry";
import type { RunData } from "../data/run";
import type { YearData } from "../data/year";
import { useYearStore } from "../data/yearStore";
import { RetryNote } from "../errors/RetryNote";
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
 * One chapter of the tour (PRODUCT §5, §6): prose, the midday comparator, the balance bars, headline
 * reading, the closing's way out and source links. As a `section` it is one screen of the scrolling
 * column (ADR 0041); as a `panel` it stands alone (the annex, or the breadcrumb while a sheet is open).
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
  variant = "panel",
  active = true,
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
  /** `section`: one screen of the scrolling column (ADR 0041). */
  variant?: "panel" | "section";
  /** Whether this section is the chapter in force (scene, time and URL follow it). */
  active?: boolean;
}) {
  const t = useMessages();
  const locale = useLocale();
  const [activeTerm, setActiveTerm] = useState<ActiveGlossaryTerm | null>(null);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const counterfactual = useStoryStore(counterfactualActive);
  const setCounterfactual = useStoryStore((s) => s.setCounterfactual);
  const goToChapter = useStoryStore((s) => s.goToChapter);
  const loadYear = useYearStore((s) => s.load);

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

  const section = variant === "section";
  const progressPct = Math.min(100, Math.max(0, (chapter / LAST_CHAPTER) * 100));
  const cls = [
    section ? "story-section" : "story",
    active ? "story--active" : "",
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
  const titleId = `story-title-${String(chapter)}`;
  // A section's kicker is the moment it looks at; the balance is about the whole day.
  const kicker =
    chapter === CLOSE_CHAPTER
      ? t.storyCloseKicker
      : spec.isEvent
        ? t.storyAnnexKicker
        : chapter < BALANCE_CHAPTER
          ? (run.localTime[chapterStep(run, chapter)] ?? null)
          : null;
  // From the comparator of a section not yet in force: enter its chapter first, then switch.
  const compare = (on: boolean) => {
    if (!active) goToChapter(run, chapter);
    setCounterfactual(on);
  };

  return (
    <section
      className={cls}
      data-chapter-id={chapter}
      {...(section ? { "aria-labelledby": titleId } : { "aria-live": "polite" as const })}
    >
      {!section && (
        <div className="story__progress" aria-hidden="true">
          <div className="story__progress-fill" style={{ width: `${progressPct.toFixed(1)}%` }} />
        </div>
      )}

      {readings !== null && !dimmed && <div className="story__readings">{readings}</div>}

      <div className="story__scroll">
        {dimmed ? (
          <h2 className="story__title">
            <button
              type="button"
              className="story__breadcrumb-btn"
              aria-label={t.storyBackToChapter.replace("{title}", text.title)}
              onClick={onCloseSidePanel}
            >
              <span aria-hidden="true">←</span>
              <span>{text.title}</span>
            </button>
          </h2>
        ) : (
          <>
            {kicker !== null && (
              <p className="story__step">
                <span className={chapter < BALANCE_CHAPTER ? "story__time" : undefined}>{kicker}</span>
              </p>
            )}
            {section ? (
              <h2 id={titleId} className="story__title" tabIndex={-1}>
                {text.title}
              </h2>
            ) : (
              <h2 className="story__title">{text.title}</h2>
            )}
          </>
        )}

        {yearPending && yearStatus === "error" ? (
          <RetryNote className="story__body" message={t.storyYearError} onRetry={() => void loadYear()} />
        ) : (
          <p className="story__body">
            {yearPending && t.storyYearLoading}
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
        )}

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
                  compare(false);
                }}
              >
                {t.compareWithBess}
              </button>
              <button
                type="button"
                className="story__compare-btn"
                aria-pressed={cf}
                onClick={() => {
                  compare(true);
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

    </section>
  );
}
