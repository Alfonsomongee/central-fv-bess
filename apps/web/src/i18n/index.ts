import { useEffect } from "react";
import { useLocation } from "wouter";
import type { Locale } from "@vega/units";
import { basePath, canonicalUrl, getSiteUrl, inEnglish, type BasePath } from "../siteConfig";
import en from "./en.json";
import es from "./es.json";

/** UI strings. Chapter texts live in src/story/chapters.<lang>.json (.claude/rules/web.md). */
export type Messages = typeof es;

export const messages: Record<Locale, Messages> = { es, en };

export type HreflangKey = "es" | "en" | "x-default";

export interface RouteMetadata {
  readonly locale: Locale;
  readonly isKnown: boolean;
  readonly title: string;
  readonly description: string;
  /** What the page calls itself, in its `h1`. */
  readonly heading: string;
  readonly canonicalUrl: string | null;
  readonly alternates: Readonly<Record<HreflangKey, string>> | null;
  readonly ogLocale: "es_ES" | "en_GB";
  readonly ogLocaleAlternate: "es_ES" | "en_GB";
}

const ROUTE_META_KEYS: Readonly<
  Record<
    BasePath,
    {
      readonly titleKey: keyof Messages;
      readonly descriptionKey: keyof Messages;
      readonly headingKey: keyof Messages;
    }
  >
> = {
  "/": { titleKey: "metaHomeTitle", descriptionKey: "metaHomeDescription", headingKey: "introTitle" },
  "/planta": { titleKey: "metaPlantTitle", descriptionKey: "metaPlantDescription", headingKey: "introTitle" },
  "/operacion": { titleKey: "metaOperationTitle", descriptionKey: "metaOperationDescription", headingKey: "nowTitleToday" },
  "/historico": { titleKey: "metaHistoryTitle", descriptionKey: "metaHistoryDescription", headingKey: "yearQuestion" },
  "/como-esta-hecho": { titleKey: "metaHowItWorksTitle", descriptionKey: "metaHowItWorksDescription", headingKey: "hiwTitle" },
};

/** Locale from the route: `/en/...` is English, everything else Spanish (PRODUCT §4). */
export function localeFromPath(path: string): Locale {
  return path === "/en" || path.startsWith("/en/") ? "en" : "es";
}

/** Path of the same page in the other language (PRODUCT §4: `/en/...` mirrors every route). */
export function otherLocalePath(path: string, locale: Locale): string {
  const clean = path.replace(/^\/+/, "/");
  if (locale === "en") return clean.replace(/^\/en(?=\/|$)/, "").replace(/^\/+/, "/") || "/";
  return inEnglish(clean);
}

/** Pure resolver of per-route and per-locale `<title>`, description, `canonical`, `hreflang` and Open Graph metadata. */
export function routeMeta(pathname: string, siteUrl: string = getSiteUrl()): RouteMetadata {
  const locale = localeFromPath(pathname);
  const t = messages[locale];
  const ogLocale = locale === "en" ? "en_GB" : "es_ES";
  const ogLocaleAlternate = locale === "en" ? "es_ES" : "en_GB";
  const base = basePath(pathname);
  if (base === null) {
    return {
      locale,
      isKnown: false,
      title: t.metaNotFoundTitle,
      description: t.metaNotFoundDescription,
      heading: t.notFoundTitle,
      canonicalUrl: null,
      alternates: null,
      ogLocale,
      ogLocaleAlternate,
    };
  }
  const keys = ROUTE_META_KEYS[base];
  const esUrl = canonicalUrl(base, siteUrl);
  const enUrl = canonicalUrl(inEnglish(base), siteUrl);
  return {
    locale,
    isKnown: true,
    title: t[keys.titleKey],
    description: t[keys.descriptionKey],
    heading: t[keys.headingKey],
    canonicalUrl: locale === "en" ? enUrl : esUrl,
    alternates: {
      es: esUrl,
      en: enUrl,
      "x-default": esUrl,
    },
    ogLocale,
    ogLocaleAlternate,
  };
}

function upsertMeta(selector: string, attrs: Readonly<Record<string, string>>, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement("meta");
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    document.head.appendChild(el);
  }
  el.content = content;
}

function upsertLink(selector: string, attrs: Readonly<Record<string, string>>, href: string): void {
  let el = document.head.querySelector<HTMLLinkElement>(selector);
  if (!el) {
    el = document.createElement("link");
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    document.head.appendChild(el);
  }
  el.href = href;
}

export function useLocale(): Locale {
  const [location] = useLocation();
  return localeFromPath(location);
}

export function useMessages(): Messages {
  return messages[useLocale()];
}

/** Keeps `<html lang>`, document title, description, canonical, hreflang and Open Graph metadata in step with the route. */
export function useDocumentLocale(): void {
  const [location] = useLocation();
  useEffect(() => {
    const meta = routeMeta(location);
    document.documentElement.lang = meta.locale;
    document.title = meta.title;
    upsertMeta('meta[name="description"]', { name: "description" }, meta.description);
    upsertMeta('meta[property="og:title"]', { property: "og:title" }, meta.title);
    upsertMeta('meta[property="og:description"]', { property: "og:description" }, meta.description);
    upsertMeta('meta[property="og:image:alt"]', { property: "og:image:alt" }, messages[meta.locale].metaImageAlt);
    upsertMeta('meta[property="og:locale"]', { property: "og:locale" }, meta.ogLocale);
    upsertMeta('meta[property="og:locale:alternate"]', { property: "og:locale:alternate" }, meta.ogLocaleAlternate);
    upsertMeta('meta[name="twitter:title"]', { name: "twitter:title" }, meta.title);
    upsertMeta('meta[name="twitter:description"]', { name: "twitter:description" }, meta.description);

    if (meta.canonicalUrl !== null && meta.alternates !== null) {
      upsertLink('link[rel="canonical"]', { rel: "canonical" }, meta.canonicalUrl);
      upsertMeta('meta[property="og:url"]', { property: "og:url" }, meta.canonicalUrl);
      const langs: readonly HreflangKey[] = ["es", "en", "x-default"];
      for (const hreflang of langs) {
        upsertLink(
          `link[rel="alternate"][hreflang="${hreflang}"]`,
          { rel: "alternate", hreflang },
          meta.alternates[hreflang],
        );
      }
    } else {
      document.head.querySelector('link[rel="canonical"]')?.remove();
      document.head.querySelector('meta[property="og:url"]')?.remove();
      for (const el of document.head.querySelectorAll('link[rel="alternate"][hreflang]')) el.remove();
    }
  }, [location]);
}
