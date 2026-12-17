import { useEffect } from "react";
import { useLocation } from "wouter";
import type { Locale } from "@vega/units";
import { canonicalUrl } from "../siteConfig";
import en from "./en.json";
import es from "./es.json";

/** UI strings. Chapter texts live in src/story/chapters.<lang>.json (.claude/rules/web.md). */
export type Messages = typeof es;

export const messages: Record<Locale, Messages> = { es, en };

/** Locale from the route: `/en/...` is English, everything else Spanish (PRODUCT §4). */
export function localeFromPath(path: string): Locale {
  return path === "/en" || path.startsWith("/en/") ? "en" : "es";
}

/** Path of the same page in the other language (PRODUCT §4: `/en/...` mirrors every route). */
export function otherLocalePath(path: string, locale: Locale): string {
  if (locale === "en") return path.replace(/^\/en(?=\/|$)/, "") || "/";
  return path === "/" ? "/en" : `/en${path}`;
}

export function useLocale(): Locale {
  const [location] = useLocation();
  return localeFromPath(location);
}

export function useMessages(): Messages {
  return messages[useLocale()];
}

/** Keeps `<html lang>`, document title, canonical link and `og:url` in step with the route. */
export function useDocumentLocale(): void {
  const [location] = useLocation();
  const locale = localeFromPath(location);
  const title = messages[locale].documentTitle;
  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = title;
    const url = canonicalUrl(location);
    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.appendChild(canonical);
    }
    canonical.href = url;
    const ogUrl = document.head.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    if (ogUrl) ogUrl.content = url;
  }, [locale, location, title]);
}
