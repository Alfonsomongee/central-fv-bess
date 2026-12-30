/**
 * What each page carries in its head from the build: its name and its address, taken from one site config, and
 * the design tokens, so that the first frame already has the wall and its lettering.
 * Imported by `vite.config.ts`, so it reads modules by relative path.
 */
import type { HtmlTagDescriptor } from "vite";
import { color, cssVariables } from "../../../../packages/ui-tokens/src/index";
import { PUBLISHED_RUN_DATE } from "../data/run";
import { messages, routeMeta } from "../i18n";
import { basePath, DEFAULT_SITE_URL, normalizeSiteUrl } from "../siteConfig";

const head = (tag: string, attrs: Record<string, string>): HtmlTagDescriptor => ({ tag, attrs, injectTo: "head" });

export function fontPreloadTags(fontPaths: readonly string[]): HtmlTagDescriptor[] {
  return [...fontPaths]
    .sort()
    .map((assetPath) => head("link", { rel: "preload", as: "font", type: "font/woff2", href: `/${assetPath.replace(/^\/+/, "")}`, crossorigin: "" }));
}

/** The cover plays with one file of data: it comes with the code, not after it. */
const coverDataTags = (pathname: string): HtmlTagDescriptor[] =>
  basePath(pathname) === "/" ? [head("link", { rel: "preload", as: "fetch", href: `/runs/${PUBLISHED_RUN_DATE}.hold-plans.json`, crossorigin: "" })] : [];

export function criticalHeadTags(
  siteUrl: string = DEFAULT_SITE_URL,
  fontPaths: readonly string[] = [],
  pathname = "/",
): HtmlTagDescriptor[] {
  const base = normalizeSiteUrl(siteUrl);
  const meta = routeMeta(pathname, base);
  if (meta.canonicalUrl === null || meta.alternates === null) throw new RangeError(`${pathname} is not a page of the site`);
  const tokens = Object.entries(cssVariables())
    .map(([name, value]) => `${name}:${value};`)
    .join("");
  return [
    ...fontPreloadTags(fontPaths),
    ...coverDataTags(pathname),
    { tag: "title", children: meta.title, injectTo: "head" },
    { tag: "style", children: `:root{${tokens}}html,body{background:${color.bg};margin:0}`, injectTo: "head" },
    head("meta", { name: "color-scheme", content: "light" }),
    head("meta", { name: "theme-color", content: color.bg }),
    head("meta", { name: "description", content: meta.description }),
    head("link", { rel: "canonical", href: meta.canonicalUrl }),
    ...Object.entries(meta.alternates).map(([hreflang, href]) => head("link", { rel: "alternate", hreflang, href })),
    head("meta", { property: "og:type", content: "website" }),
    head("meta", { property: "og:locale", content: meta.ogLocale }),
    head("meta", { property: "og:locale:alternate", content: meta.ogLocaleAlternate }),
    head("meta", { property: "og:title", content: meta.title }),
    head("meta", { property: "og:description", content: meta.description }),
    head("meta", { property: "og:url", content: meta.canonicalUrl }),
    head("meta", { property: "og:image", content: `${base}/og.png` }),
    head("meta", { property: "og:image:alt", content: messages[meta.locale].metaImageAlt }),
    head("meta", { property: "og:image:width", content: "1200" }),
    head("meta", { property: "og:image:height", content: "627" }),
    head("meta", { name: "twitter:card", content: "summary_large_image" }),
    head("meta", { name: "twitter:title", content: meta.title }),
    head("meta", { name: "twitter:description", content: meta.description }),
    head("meta", { name: "twitter:image", content: `${base}/og.png` }),
  ];
}
