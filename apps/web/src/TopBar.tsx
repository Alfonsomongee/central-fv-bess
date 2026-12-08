import { Link, useLocation, useSearch } from "wouter";
import { otherLocalePath, useLocale, useMessages } from "./i18n";

/** Thin top bar (PRODUCT §5). The fictional-plant disclaimer is never hidden. */
export function TopBar() {
  const t = useMessages();
  const locale = useLocale();
  const [path] = useLocation();
  const search = useSearch();
  const href = `${otherLocalePath(path, locale)}${search ? `?${search}` : ""}`;
  return (
    <header className="topbar">
      <span className="topbar__name">{t.plantName}</span>
      <span className="topbar__disclaimer">&nbsp;·&nbsp;{t.fictionalPlant}</span>
      <Link
        className="topbar__lang"
        data-control="language"
        href={href}
        aria-label={t.otherLanguageName}
        hrefLang={locale === "es" ? "en" : "es"}
      >
        {t.otherLanguageShort}
      </Link>
    </header>
  );
}
