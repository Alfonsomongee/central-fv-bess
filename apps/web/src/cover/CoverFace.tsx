/**
 * The cover as it is laid out (PRODUCT §4): the plant from its battery, and under it, on the wall, the question,
 * what is happening, the price of the day and one button. The build writes it in the HTML with no figure; the
 * page puts the day in the same places.
 */
import type { ReactNode } from "react";
import type { Locale } from "@vega/units";
import type { Messages } from "../i18n";
import { inEnglish } from "../siteConfig";
import { COVER_FORMATS, firstFile, FORMAT_SIZE, WIDE_QUERY, type CoverFormat } from "./frameList";

const inLocale = (path: string, locale: Locale): string => (locale === "en" ? inEnglish(path) : path);
export const tourPath = (locale: Locale): string => inLocale("/planta?paso=1", locale);
const nowPath = (locale: Locale): string => inLocale("/operacion?day=today", locale);

const pixels = (format: CoverFormat): { readonly width: number; readonly height: number } => {
  const { width, height, firstScale } = FORMAT_SIZE[format];
  return { width: Math.round(width * firstScale), height: Math.round(height * firstScale) };
};

/** The first picture. It is in the HTML, so it is asked for before any code. */
export function CoverPicture() {
  const [tall, wide] = COVER_FORMATS as readonly [CoverFormat, CoverFormat];
  return (
    <picture>
      <source media={WIDE_QUERY} srcSet={`/media/cover/${firstFile(wide)}`} {...pixels(wide)} />
      <img className="cover__picture" src={`/media/cover/${firstFile(tall)}`} {...pixels(tall)} alt="" fetchPriority="high" decoding="sync" draggable={false} />
    </picture>
  );
}

/** The other ways on: they are links also without the code of the page. */
export function CoverLinks({ t, locale, go, onFilm }: { readonly t: Messages; readonly locale: Locale; readonly go?: (path: string) => void; readonly onFilm?: (() => void) | null }) {
  const link = (path: string, className: string, text: string) => (
    <a
      className={className}
      href={path}
      {...(go
        ? {
            onClick: (e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              e.preventDefault();
              go(path);
            },
          }
        : {})}
    >
      {text}
    </a>
  );
  return (
    <p className="cover__more">
      {link(tourPath(locale), "cover__link cover__enter", t.coverTour)}
      {link(nowPath(locale), "cover__link", t.coverNow)}
      {onFilm && (
        <button type="button" className="cover__link" onClick={onFilm}>
          {t.filmOpen}
        </button>
      )}
    </p>
  );
}

export interface CoverFaceProps {
  readonly t: Messages;
  /** What goes over the first picture. */
  readonly sky?: ReactNode;
  /** The scene in three dimensions is seen through. */
  readonly live?: boolean;
  readonly said: ReactNode;
  readonly chart?: ReactNode;
  readonly button: ReactNode;
  readonly links: ReactNode;
  readonly description: string;
}

export function CoverFace({ t, sky, live = false, said, chart, button, links, description }: CoverFaceProps) {
  return (
    <>
      <div className="cover__sky" role="img" aria-label={t.coverSceneLabel} data-live={live || undefined}>
        <CoverPicture />
        {sky}
      </div>
      <section className="cover" aria-labelledby="cover-title">
        <div className="cover__said">
          <div className="cover__words">
            <h1 id="cover-title" className="cover__title">
              {t.introTitle}
            </h1>
            <p className="sr-only">{description}</p>
            <div className="cover__voice" aria-live="polite">
              {said}
            </div>
          </div>
        </div>
        <div className="cover__chart">{chart}</div>
        {button}
        {links}
      </section>
    </>
  );
}

/** The cover before its code and its data. */
export function CoverWaiting({ t, locale, description }: { readonly t: Messages; readonly locale: Locale; readonly description: string }) {
  return (
    <CoverFace
      t={t}
      description={description}
      said={<p className="cover__sentence">{t.coverIdle}</p>}
      button={
        <button type="button" className="cover__hold" disabled>
          <span className="cover__does">{t.coverHold}</span>
        </button>
      }
      links={<CoverLinks t={t} locale={locale} />}
    />
  );
}
