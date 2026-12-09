import { Link } from "wouter";
import type { Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { useLocale, useMessages } from "../i18n";
import { chapterHeadline, chapterTexts, fillChapterText, formatResolved, LAST_CHAPTER, type ResolvedValue } from "./story";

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

/** Chapter title, one column of text and the headline number (PRODUCT §5). */
export function StoryPanel({
  chapter,
  run,
  registry,
  dimmed = false,
}: {
  chapter: number;
  run: RunData;
  registry: Registry;
  /** DESIGN §0: when a sheet opens, the chapter steps back. */
  dimmed?: boolean;
}) {
  const t = useMessages();
  const locale = useLocale();
  const text = chapterTexts[locale][chapter];
  if (!text) return null;
  const parts = fillChapterText(text.body, chapter, run, registry);
  const headline = chapterHeadline(chapter, run, registry);
  const howHref = locale === "en" ? "/en/como-esta-hecho" : "/como-esta-hecho";
  return (
    <section className={dimmed ? "story story--dimmed" : "story"} aria-live="polite">
      <h1 className="story__title">
        {chapter} · {text.title}
      </h1>
      <p className="story__body">
        {parts.map((p, i) => ("text" in p ? <span key={i}>{p.text}</span> : <Figure key={i} value={p.value} />))}
      </p>
      {headline && (
        <p className="story__headline">
          <span className="story__headline-value">
            <Figure value={headline} />
          </span>
          <span className="story__headline-label">{text.headlineLabel}</span>
        </p>
      )}
      {!dimmed && chapter === LAST_CHAPTER && (
        <p className="story__next-doc">
          <Link className="story__doc-link" href={howHref}>
            → {t.navHowItWorks}
          </Link>
        </p>
      )}
    </section>
  );
}
