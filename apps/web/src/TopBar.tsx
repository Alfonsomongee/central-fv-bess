import { Link, useLocation, useSearch } from "wouter";
import { useRunStore } from "./data/store";
import { otherLocalePath, useLocale, useMessages } from "./i18n";

/** Thin top bar (PRODUCT §5). The fictional-plant disclaimer is never hidden. */
export function TopBar() {
  const t = useMessages();
  const locale = useLocale();
  const [path] = useLocation();
  const search = useSearch();
  const run = useRunStore((s) => s.run);
  const step = useRunStore((s) => s.step);

  const prefix = locale === "en" ? "/en" : "";
  const isControlRoom = path === "/sala-de-control" || path === "/en/sala-de-control";
  const isPlant = path === "/" || path === "/en" || path === "/planta" || path === "/en/planta";
  const currentLocalTime = run?.localTime[step] ?? null;
  const timeQuery = currentLocalTime ? `?t=${encodeURIComponent(currentLocalTime)}` : "";

  const sceneHref = `${prefix}/planta${isPlant ? (search ? `?${search}` : "") : timeQuery}`;
  const controlRoomHref = `${prefix}/sala-de-control${isControlRoom ? (search ? `?${search}` : "") : timeQuery}`;
  const langHref = `${otherLocalePath(path, locale)}${search ? `?${search}` : ""}`;

  return (
    <header className="topbar">
      <span className="topbar__name">{t.plantName}</span>
      <span className="topbar__disclaimer">&nbsp;·&nbsp;{t.fictionalPlant}</span>
      <div className="topbar__actions">
        <nav className="topbar__switch" data-control="view-switch" aria-label={t.navViewSwitch}>
          <Link
            className={isPlant ? "topbar__tab topbar__tab--active" : "topbar__tab"}
            href={sceneHref}
            aria-current={isPlant ? "page" : undefined}
          >
            {t.navScene}
          </Link>
          <Link
            className={isControlRoom ? "topbar__tab topbar__tab--active" : "topbar__tab"}
            href={controlRoomHref}
            aria-current={isControlRoom ? "page" : undefined}
          >
            {t.navControlRoom}
          </Link>
        </nav>
        <Link
          className="topbar__lang"
          data-control="language"
          href={langHref}
          aria-label={t.otherLanguageName}
          hrefLang={locale === "es" ? "en" : "es"}
        >
          {t.otherLanguageShort}
        </Link>
      </div>
    </header>
  );
}
