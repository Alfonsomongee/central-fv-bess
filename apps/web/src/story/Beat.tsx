import { Link } from "wouter";
import type { EventData } from "../data/event";
import type { Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { useRunStore } from "../data/store";
import type { YearData } from "../data/year";
import { useYearStore } from "../data/yearStore";
import { RetryNote } from "../errors/RetryNote";
import { GlossaryRuns, type ActiveGlossaryTerm } from "../glossary/GlossaryText";
import { useLocale, useMessages } from "../i18n";
import { dayIncome, MoneyBands, yearIncome } from "./MoneyBands";
import type { PlinthNote } from "./PlinthNotes";
import {
  BALANCE_CHAPTER,
  beatText,
  chapterHeadline,
  headlineHour,
  chapterSpec,
  chapterTexts,
  CLOSE_CHAPTER,
  counterfactualBeat,
  DEFAULT_CHAPTER,
  EVENT_CHAPTER,
  fillChapterText,
  formatResolved,
  hasCounterfactual,
  type Place,
} from "./story";
import { counterfactualActive, useStoryStore } from "./storyStore";

export interface BeatContent {
  readonly run: RunData;
  readonly registry: Registry;
  readonly event: EventData | null;
  /** Year of the simulation, read when the closing is reached. */
  readonly year: YearData | null;
  readonly yearStatus: "idle" | "loading" | "ready" | "error";
  readonly directoryCount: number | null;
  readonly onOpenDirectory: () => void;
}

/**
 * One beat of the tour, written on the plinth: its figure in painted lettering, its title and its sentence.
 * What explains them, a term of the glossary or the sources, opens over the scene (PlinthNotes).
 */
export function Beat({
  place: { chapter, beat },
  content,
  active,
  note,
  onNote,
}: {
  place: Place;
  content: BeatContent;
  /** Whether the scene, the time and the address follow this beat. */
  active: boolean;
  note: PlinthNote | null;
  onNote: (note: PlinthNote | null) => void;
}) {
  const t = useMessages();
  const locale = useLocale();
  const { run, registry, event, year, yearStatus, directoryCount, onOpenDirectory } = content;
  const counterfactual = useStoryStore(counterfactualActive);
  const setCounterfactual = useStoryStore((s) => s.setCounterfactual);
  const { goToChapter, goToBeat } = useStoryStore.getState();
  const loadYear = useYearStore((s) => s.load);

  const spec = chapterSpec(chapter);
  const comparator = hasCounterfactual(chapter) && beat === counterfactualBeat(chapter);
  const without = comparator && active && counterfactual;
  // Once the visitor moves the clock, the figure says which hour it belongs to.
  const hour = headlineHour(chapter, run, without, beat);
  const moved = useRunStore((s) => active && hour !== null && run.localTime[s.step] !== hour);
  if (spec.isEvent && !event) return null;
  const text = beatText(chapter, beat, locale);
  const chapterText = chapterTexts[locale][chapter];
  // The closing needs the year: until it has been read, the plinth says so instead of guessing.
  const yearPending = chapter === CLOSE_CHAPTER && year === null;
  const body = without ? (chapterText?.bodyCounterfactual ?? text.body) : text.body;
  const label = without ? (chapterText?.headlineLabelCounterfactual ?? text.headlineLabel) : text.headlineLabel;
  const parts = yearPending ? [] : fillChapterText(body, chapter, run, registry, event, year, locale);
  const headline = yearPending ? null : chapterHeadline(chapter, run, registry, event, without, year, beat);
  const figure = headline ? formatResolved(headline, locale) : null;
  const prefix = locale === "en" ? "/en" : "";
  const seen = new Set<string>();
  const titleId = `beat-title-${String(chapter)}-${String(beat)}`;
  const income = chapter === BALANCE_CHAPTER ? dayIncome(run, registry) : chapter === CLOSE_CHAPTER && year !== null ? yearIncome(run, registry, year) : null;
  // The closing divides the wall for its money before the year has been read, so nothing moves when it arrives.
  const money = income !== null || chapter === CLOSE_CHAPTER;
  const toggleTerm = (term: ActiveGlossaryTerm) => {
    onNote(note?.kind === "term" && note.term.id === term.id ? null : { kind: "term", term });
  };
  // Every beat is in the page, to be read; the keyboard only stops at the one in force. Focus on another would
  // scroll the reel, and with it the address and the hour.
  const tabIndex = active ? undefined : -1;
  const compare = (on: boolean) => {
    if (!active) goToBeat(run, { chapter, beat });
    setCounterfactual(on);
  };

  return (
    <section
      className={money ? "beat beat--money" : "beat"}
      data-active={active || undefined}
      data-chapter-id={chapter}
      aria-labelledby={titleId}
      {...(spec.isEvent ? { "aria-live": "polite" as const } : {})}
    >
      {money ? (
        income && figure !== null ? <MoneyBands income={income} added={figure} label={label} /> : <div className="beat__reserve" />
      ) : (
        figure !== null &&
        headline && (
          <p className="beat__figure">
            <span
              className={headline.illustrative ? "beat__number figure--illustrative" : "beat__number"}
              title={headline.illustrative ? t.illustrative : undefined}
              // Long amounts are painted narrower, so that they always fit their part of the wall.
              style={{ "--chars": figure.length }}
            >
              {figure}
            </span>
            <span className="beat__label">
              {label}
              {moved && hour !== null && ` ${t.beatAtHour.replace("{hour}", hour)}`}
            </span>
          </p>
        )
      )}
      <div className="beat__text">
        <h2 id={titleId} className="beat__title" tabIndex={-1}>
          {text.title}
        </h2>
        {yearPending && yearStatus === "error" ? (
          <RetryNote className="beat__body" message={t.storyYearError} onRetry={() => void loadYear()} tabIndex={tabIndex} />
        ) : (
          <p className="beat__body">
            {yearPending && t.storyYearLoading}
            {parts.map((p, i) =>
              "text" in p ? (
                <GlossaryRuns key={i} text={p.text} locale={locale} seen={seen} activeId={note?.kind === "term" ? note.term.id : null} onToggle={toggleTerm} tabIndex={tabIndex} />
              ) : (
                <span key={i} className={p.value.illustrative ? "figure figure--illustrative" : "figure"} title={p.value.illustrative ? t.illustrative : undefined}>
                  {formatResolved(p.value, locale)}
                </span>
              ),
            )}
          </p>
        )}
        {comparator && (
          <div className="beat__compare" role="group" aria-label={t.compareLabel}>
            <button type="button" className="beat__compare-btn" tabIndex={tabIndex} aria-pressed={!without} onClick={() => { compare(false); }}>
              {t.compareWithBess}
            </button>
            <button type="button" className="beat__compare-btn" tabIndex={tabIndex} aria-pressed={without} onClick={() => { compare(true); }}>
              {t.compareWithoutBess}
            </button>
          </div>
        )}
        <p className="beat__links">
          <button
            type="button"
            className="beat__link"
            tabIndex={tabIndex}
            aria-expanded={note?.kind === "sources" && note.chapter === chapter}
            onClick={() => {
              onNote(note?.kind === "sources" ? null : { kind: "sources", chapter });
            }}
          >
            {t.storySources}
          </button>
          {chapter === DEFAULT_CHAPTER && beat === 0 && directoryCount !== null && (
            <button type="button" className="beat__link" tabIndex={tabIndex} onClick={onOpenDirectory}>
              {t.storyDirectoryLink.replace("{count}", String(directoryCount))}
            </button>
          )}
          {chapter === BALANCE_CHAPTER && (
            <Link className="beat__link" tabIndex={tabIndex} href={`${prefix}/como-esta-hecho#hiw-day`}>
              {t.storySourceBalance}
            </Link>
          )}
          {chapter === CLOSE_CHAPTER && (
            <>
              <Link className="beat__link beat__link--main" tabIndex={tabIndex} href={`${prefix}/historico?tab=anual`}>
                {t.storyYearLink}
              </Link>
              <button type="button" className="beat__link" tabIndex={tabIndex} onClick={() => { goToChapter(run, EVENT_CHAPTER); }}>
                {t.storyCloseAnnex}
              </button>
              <button type="button" className="beat__link" tabIndex={tabIndex} onClick={() => { goToChapter(run, DEFAULT_CHAPTER); }}>
                {t.storyCloseRestart}
              </button>
            </>
          )}
          {spec.isEvent && (
            <>
              <Link className="beat__link" tabIndex={tabIndex} href={`${prefix}/como-esta-hecho#hiw-validation`}>
                {t.storySourceEvent}
              </Link>
              <button type="button" className="beat__link" tabIndex={tabIndex} onClick={() => { goToChapter(run, CLOSE_CHAPTER); }}>
                {t.storyBackToTour}
              </button>
            </>
          )}
        </p>
      </div>
    </section>
  );
}
