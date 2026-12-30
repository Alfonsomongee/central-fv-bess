import type { ReactNode } from "react";
import { CoverWaiting } from "./cover/CoverFace";
import { messages, routeMeta } from "./i18n";
import { basePath, type BasePath } from "./siteConfig";

interface Place {
  readonly page?: string;
  readonly main?: string;
  readonly head: string;
  readonly title: string;
  readonly about: string;
}

const STAGE: Place = { main: "stage-main", head: "stage-wait", title: "stage-wait__title", about: "stage-wait__about" };
const READING: Place = { page: "hiw-page", main: "hiw-main", head: "hiw-hero", title: "hiw-title", about: "hiw-lead" };

/** Where each page writes its title: before its code and its data, what is known of it stands in the same place. */
const PLACES: Readonly<Record<BasePath, Place>> = {
  "/": STAGE,
  "/planta": STAGE,
  "/operacion": { page: "cr-page", head: "now__head", title: "now__title", about: "now__status" },
  "/historico": { page: "hiw-page", head: "landscape landscape--flat", title: "landscape__title", about: "landscape__basis" },
  "/como-esta-hecho": READING,
};

const placeOf = (path: string): Place => {
  const base = basePath(path);
  return base === null ? READING : PLACES[base];
};

/** The name of a page and what it tells, with no figure: those come with the data. */
export function WaitingHead({ path }: { readonly path: string }) {
  const { head, title, about } = placeOf(path);
  const { heading, description } = routeMeta(path);
  return (
    <div className={head}>
      <h1 className={title} data-waiting="">
        {heading}
      </h1>
      <p className={about}>{description}</p>
    </div>
  );
}

/** A page whose code or data are still to come. The build writes the same one in the HTML of each route. */
export function WaitingPage({ path, bar, children }: { readonly path: string; readonly bar: ReactNode; readonly children?: ReactNode }) {
  const place = placeOf(path);
  const { heading, description, locale } = routeMeta(path);
  if (basePath(path) === "/") {
    return (
      <div>
        {bar}
        <main className="stage-main stage-main--cover" aria-label={heading}>
          <CoverWaiting t={messages[locale]} locale={locale} description={description} />
        </main>
      </div>
    );
  }
  return (
    <div className={place.page}>
      {bar}
      <main className={place.main} aria-label={heading}>
        {place === STAGE && <div className="scene" />}
        <WaitingHead path={path} />
        {children}
      </main>
    </div>
  );
}
