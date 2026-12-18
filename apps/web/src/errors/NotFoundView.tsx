import { useEffect } from "react";
import { Link } from "wouter";
import { TopBar } from "../TopBar";
import { useDocumentLocale, useLocale, useMessages } from "../i18n";

/** Explicit 404 page for unknown paths (noindex, fictional-plant disclaimer, links to all four areas). */
export function NotFoundView() {
  const t = useMessages();
  const locale = useLocale();
  useDocumentLocale();

  useEffect(() => {
    let robots = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
    let created = false;
    const prev = robots?.content ?? null;
    if (!robots) {
      robots = document.createElement("meta");
      robots.name = "robots";
      document.head.appendChild(robots);
      created = true;
    }
    robots.content = "noindex";
    return () => {
      if (created) {
        robots.remove();
      } else if (prev !== null) {
        robots.content = prev;
      } else {
        robots.removeAttribute("content");
      }
    };
  }, []);

  const prefix = locale === "en" ? "/en" : "";
  const homeHref = locale === "en" ? "/en" : "/";

  return (
    <div className="hiw-page error-page" data-not-found="true">
      <TopBar />
      <main className="hiw-main error-main" aria-label={t.notFoundTitle}>
        <p className="error-code">404</p>
        <h1 className="hiw-title">{t.notFoundTitle}</h1>
        <p className="hiw-lead">{t.notFoundBody}</p>
        <nav className="error-links" aria-label={t.notFoundNavLabel}>
          <Link className="run-error__btn" href={`${prefix}/planta`}>
            {t.navScene}
          </Link>
          <Link className="run-error__btn" href={`${prefix}/operacion`}>
            {t.navControlRoom}
          </Link>
          <Link className="run-error__btn" href={`${prefix}/historico`}>
            {t.navHistory}
          </Link>
          <Link className="run-error__btn" href={`${prefix}/como-esta-hecho`}>
            {t.navHowItWorks}
          </Link>
          <Link className="run-error__btn" href={homeHref}>
            {t.errorActionHome}
          </Link>
        </nav>
      </main>
    </div>
  );
}
