import { useEffect, useState } from "react";
import { Link } from "wouter";
import type { EventData } from "../data/event";
import type { Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { GlossaryDefinition, GlossaryRuns, type ActiveGlossaryTerm } from "../glossary/GlossaryText";
import { useLocale, useMessages } from "../i18n";
import {
  chapterHeadline,
  chapterSpec,
  chapterTexts,
  DEFAULT_CHAPTER,
  fillChapterText,
  formatResolved,
  hasCounterfactual,
  LAST_CHAPTER,
  type ResolvedValue,
} from "./story";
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
  5: "hiw-day",
  6: "hiw-validation",
};

/** Chapter whose balance links to `/historico?tab=anual`. */
const YEAR_LINK_CHAPTER = 5;

/**
 * Guided chapter slab (PRODUCT §5): step progress, prose, contextual comparator (cap 3 & 5),
 * headline reading, source links and integrated Previous / Next progression (`data-control="chapters"`).
 */
export function StoryPanel({
  chapter,
  run,
  registry,
  event = null,
  dimmed = false,
  hiddenMobile = false,
  directoryCount = null,
  onOpenDirectory,
  onCloseSidePanel,
}: {
  chapter: number;
  run: RunData;
  registry: Registry;
  event?: EventData | null;
  /** DESIGN §0: when a sheet or directory opens, the chapter collapses to a clickable breadcrumb. */
  dimmed?: boolean;
  /** On <= 900 px in Chapter 6, switches cleanly between overview and RMS charts without overlap. */
  hiddenMobile?: boolean;
  directoryCount?: number | null;
  onOpenDirectory?: () => void;
  onCloseSidePanel?: () => void;
}) {
  const t = useMessages();
  const locale = useLocale();
  const [activeTerm, setActiveTerm] = useState<ActiveGlossaryTerm | null>(null);
  const counterfactual = useStoryStore(counterfactualActive);
  const setCounterfactual = useStoryStore((s) => s.setCounterfactual);
  const goToChapter = useStoryStore((s) => s.goToChapter);

  useEffect(() => {
    setActiveTerm(null);
  }, [chapter, locale, dimmed, counterfactual]);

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
  const parts = fillChapterText(cf ? (text.bodyCounterfactual ?? text.body) : text.body, chapter, run, registry, event);
  const headline = chapterHeadline(chapter, run, registry, event, cf);
  const headlineLabel = cf ? (text.headlineLabelCounterfactual ?? text.headlineLabel) : text.headlineLabel;
  const nextText = chapter < LAST_CHAPTER ? texts[chapter + 1] : undefined;
  const prefix = locale === "en" ? "/en" : "";
  const seen = new Set<string>();
  const toggleTerm = (term: ActiveGlossaryTerm) => {
    setActiveTerm((prev) => (prev?.id === term.id ? null : term));
  };

  const progressPct = Math.min(100, Math.max(0, (chapter / LAST_CHAPTER) * 100));
  const cls = [
    "story",
    dimmed ? "story--dimmed" : "",
    spec.isEvent && !dimmed ? "story--event" : "",
    spec.isEvent && !dimmed && hiddenMobile ? "story--event-hidden" : "",
    cf ? "story--counterfactual" : "",
  ]
    .join(" ")
    .trim();

  const hasLinks = anchor !== undefined || chapter === YEAR_LINK_CHAPTER || spec.isEvent;

  return (
    <section className={cls} aria-live="polite">
      <div className="story__progress" aria-hidden="true">
        <div className="story__progress-fill" style={{ width: `${progressPct.toFixed(1)}%` }} />
      </div>

      <div className="story__scroll">
        {dimmed ? (
          <h1 className="story__title">
            <button
              type="button"
              className="story__breadcrumb-btn"
              aria-label={t.storyBackToChapter.replace("{n}", String(chapter))}
              onClick={onCloseSidePanel}
            >
              <span aria-hidden="true">←</span>
              <span className="story__number">{chapter}</span>
              <span>{text.title}</span>
            </button>
          </h1>
        ) : (
          <>
            <p className="story__step">
              <span>{t.storyStepPrefix}</span>
              <span className="story__number">{chapter}</span>
              <span>{t.storyStepTotal.replace("{total}", String(LAST_CHAPTER))}</span>
            </p>
            <h1 className="story__title">{text.title}</h1>
          </>
        )}

        <p className="story__body">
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

        {!dimmed && spec.isEvent && <p className="story__rms-note">{t.eventScopeNote}</p>}

        {!dimmed && chapter === DEFAULT_CHAPTER && onOpenDirectory && directoryCount !== null && (
          <p className="story__hint">
            {t.storyDirectoryHint}{" "}
            <button type="button" className="story__hint-link" onClick={onOpenDirectory}>
              {t.storyDirectoryLink.replace("{count}", String(directoryCount))}
            </button>
          </p>
        )}

        {!dimmed && hasLinks && (
          <div className="story__links">
            {anchor !== undefined && (
              <Link className="story__source" href={`${prefix}/como-esta-hecho#${anchor}`}>
                {anchor === "hiw-day" ? t.storySourceBalance : t.storySourceEvent}
              </Link>
            )}
            {chapter === YEAR_LINK_CHAPTER && (
              <Link className="story__source" href={`${prefix}/historico?tab=anual`}>
                {t.storyYearLink}
              </Link>
            )}
            {spec.isEvent && (
              <Link className="story__next-area" href={`${prefix}/operacion`}>
                {t.storyFinishToOperation} →
              </Link>
            )}
          </div>
        )}
      </div>

      {!dimmed && chapter >= DEFAULT_CHAPTER && (
        <nav className="story__nav" data-control="chapters" aria-label={t.chapterMarks}>
          <button
            type="button"
            className="story__nav-btn story__nav-btn--prev"
            aria-label={t.previousChapter}
            disabled={chapter <= DEFAULT_CHAPTER}
            onClick={() => {
              goToChapter(run, Math.max(DEFAULT_CHAPTER, chapter - 1));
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
              goToChapter(run, chapter + 1);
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
