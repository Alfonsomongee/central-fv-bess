import { useEffect } from "react";
import { useLocation } from "wouter";
import type { Locale } from "@vega/units";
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

/** Keeps `<html lang>` and the document title in step with the route locale. */
export function useDocumentLocale(): void {
  const locale = useLocale();
  const title = messages[locale].documentTitle;
  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = title;
  }, [locale, title]);
}
