import { useEffect, useRef } from "react";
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
  const isHowItWorks = path === "/como-esta-hecho" || path === "/en/como-esta-hecho";
  const isPlant = path === "/planta" || path === "/en/planta";
  const currentLocalTime = run?.localTime[step] ?? null;
  const timeQuery = currentLocalTime ? `?t=${encodeURIComponent(currentLocalTime)}` : "";

  const sceneHref = `${prefix}/planta${isPlant ? (search ? `?${search}` : "") : timeQuery}`;
  const controlRoomHref = `${prefix}/sala-de-control${isControlRoom ? (search ? `?${search}` : "") : timeQuery}`;
  const howItWorksHref = `${prefix}/como-esta-hecho`;
  // On narrow screens the bar wraps to two lines: publish its real height so the chapter text is
  // placed below it instead of under it (PRE_LAUNCH_AUDIT 1.3).
  const barRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const root = document.documentElement;
    const publish = () => {
      root.style.setProperty("--topbar-live-h", `${String(Math.ceil(bar.getBoundingClientRect().height))}px`);
    };
    publish();
    const ro = new ResizeObserver(publish);
    ro.observe(bar);
    return () => {
      ro.disconnect();
    };
  }, []);

  const langHref = `${otherLocalePath(path, locale)}${search ? `?${search}` : ""}`;

  return (
    <header className="topbar" ref={barRef}>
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
          className={isHowItWorks ? "topbar__meta topbar__meta--active" : "topbar__meta"}
          data-control="how-it-works"
          href={howItWorksHref}
          aria-current={isHowItWorks ? "page" : undefined}
        >
          {t.navHowItWorks}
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
