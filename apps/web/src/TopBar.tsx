import { useEffect, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { useRunStore } from "./data/store";
import { otherLocalePath, useLocale, useMessages } from "./i18n";
import { useLiveHeightVar } from "./layout/useLiveHeightVar";

function useLocationHash(path: string, search: string): string {
  const [hash, setHash] = useState(() => (typeof window === "undefined" ? "" : window.location.hash));
  useEffect(() => {
    const sync = () => {
      setHash(window.location.hash);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
    };
  }, [path, search]);
  return hash;
}

/** Thin top bar (PRODUCT §5). The fictional-plant disclaimer is never hidden. */
export function TopBar() {
  const t = useMessages();
  const locale = useLocale();
  const [path] = useLocation();
  const search = useSearch();
  const hash = useLocationHash(path, search);
  const run = useRunStore((s) => s.run);
  const step = useRunStore((s) => s.step);

  const prefix = locale === "en" ? "/en" : "";
  const homeHref = locale === "en" ? "/en" : "/";
  const isHome = path === "/" || path === "/en";
  const isPlant = path === "/planta" || path === "/en/planta";
  const isTour = isHome || isPlant;
  const isControlRoom =
    path === "/operacion" ||
    path === "/en/operacion" ||
    path === "/sala-de-control" ||
    path === "/en/sala-de-control";
  const isHistory =
    path === "/historico" || path === "/en/historico" || path === "/un-ano" || path === "/en/un-ano";
  const isHowItWorks = path === "/como-esta-hecho" || path === "/en/como-esta-hecho";
  const currentLocalTime = run?.localTime[step] ?? null;
  const timeQuery = currentLocalTime ? `?t=${encodeURIComponent(currentLocalTime)}` : "";

  const sceneHref = `${prefix}/planta${isPlant ? (search ? `?${search}` : "") : timeQuery}`;
  const controlRoomHref = `${prefix}/operacion${isControlRoom && search ? `?${search}` : ""}`;
  const historyHref = `${prefix}/historico`;
  const howItWorksHref = `${prefix}/como-esta-hecho`;

  // Publish real rendered height so every fixed overlay and scrolling route stacks cleanly below it.
  const barRef = useLiveHeightVar("--topbar-live-h");
  const langHref = `${otherLocalePath(path, locale)}${search ? `?${search}` : ""}${hash}`;

  return (
    <header className={isTour ? "topbar topbar--tour" : "topbar"} ref={barRef}>
      <div className="topbar__brand">
        <Link className="topbar__name" href={homeHref} aria-label={`${t.plantName} — ${t.navHomeLabel}`}>
          {t.plantName}
        </Link>
        <span className="topbar__disclaimer">{t.fictionalPlant}</span>
      </div>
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
          <Link
            className={isHistory ? "topbar__tab topbar__tab--active" : "topbar__tab"}
            href={historyHref}
            aria-current={isHistory ? "page" : undefined}
          >
            {t.navHistory}
          </Link>
        </nav>
        <Link
          className={isHowItWorks ? "topbar__meta topbar__meta--active" : "topbar__meta"}
          data-control="how-it-works"
          aria-label={t.navHowItWorks}
          href={howItWorksHref}
          aria-current={isHowItWorks ? "page" : undefined}
        >
          <span className="topbar__long">{t.navHowItWorks}</span>
          <span className="topbar__short" aria-hidden="true">
            {t.navHowItWorksShort}
          </span>
        </Link>
        <Link
          className="topbar__lang"
          data-control="language"
          href={langHref}
          title={t.otherLanguageName}
          aria-label={`${t.otherLanguageShort} — ${t.otherLanguageName}`}
          hrefLang={locale === "es" ? "en" : "es"}
        >
          {t.otherLanguageShort}
        </Link>
      </div>
    </header>
  );
}
