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
  type ResolvedValue,
} from "./story";
import { counterfactualActive, useStoryStore } from "./storyStore";

function Figure({ value }: { value: ResolvedValue }) {
  const t = useMessages();
  const locale = useLocale();
  const text = formatResolved(value, locale);
  // Illustrative values carry a visual mark (.claude/rules/web.md); the title says why.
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

/** Chapter whose balance links to `/un-ano`. */
const YEAR_LINK_CHAPTER = 5;

/** Chapter title, one column of text and the headline number (PRODUCT §5). */
export function StoryPanel({
  chapter,
  run,
  registry,
  event = null,
  dimmed = false,
  directoryCount = null,
  onOpenDirectory,
}: {
  chapter: number;
  run: RunData;
  registry: Registry;
  event?: EventData | null;
  /** DESIGN §0: when a sheet opens, the chapter steps back. */
  dimmed?: boolean;
  /** Size of the equipment directory, to offer it in the first chapter (DESIGN §8). */
  directoryCount?: number | null;
  onOpenDirectory?: () => void;
}) {
  const t = useMessages();
  const locale = useLocale();
  const [activeTerm, setActiveTerm] = useState<ActiveGlossaryTerm | null>(null);
  const counterfactual = useStoryStore(counterfactualActive);
  const setCounterfactual = useStoryStore((s) => s.setCounterfactual);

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

  const text = chapterTexts[locale][chapter];
  if (!text) return null;
  const spec = chapterSpec(chapter);
  if (spec.isEvent && !event) return null;
  const anchor = SOURCE_ANCHORS[chapter];
  const comparator = hasCounterfactual(chapter);
  const cf = comparator && counterfactual && text.bodyCounterfactual !== undefined;
  const parts = fillChapterText(cf ? (text.bodyCounterfactual ?? text.body) : text.body, chapter, run, registry, event);
  const headline = chapterHeadline(chapter, run, registry, event, cf);
  const headlineLabel = cf ? (text.headlineLabelCounterfactual ?? text.headlineLabel) : text.headlineLabel;
  const seen = new Set<string>();
  const toggleTerm = (term: ActiveGlossaryTerm) => {
    setActiveTerm((prev) => (prev?.id === term.id ? null : term));
  };

  const cls = [
    "story",
    dimmed ? "story--dimmed" : "",
    spec.isEvent && !dimmed ? "story--event" : "",
    cf ? "story--counterfactual" : "",
  ]
    .join(" ")
    .trim();

  return (
    <section className={cls} aria-live="polite">
      <h1 className="story__title">
        <span className="story__number">{chapter}</span>
        <span>{text.title}</span>
      </h1>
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
        // Contextual control of chapters 3 and 5 only (PRODUCT §3.2, §5): not a persistent control.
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
      {!dimmed && anchor !== undefined && (
        <Link className="story__source" href={`${locale === "en" ? "/en" : ""}/como-esta-hecho#${anchor}`}>
          {anchor === "hiw-day" ? t.storySourceBalance : t.storySourceEvent}
        </Link>
      )}
      {!dimmed && chapter === YEAR_LINK_CHAPTER && (
        // The balance of the day opens onto the historical ledger and full year (ADR 0020, 0026).
        <Link className="story__source" href={`${locale === "en" ? "/en" : ""}/historico?tab=anual`}>
          {t.storyYearLink}
        </Link>
      )}
    </section>
  );
}
