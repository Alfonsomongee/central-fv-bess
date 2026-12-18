/**
 * Tags written into `index.html` at build time, so the first frame is already dark (the blank page
 * before the stylesheet arrives was white) and canonical/Open Graph URLs come from one site config.
 * Imported by `vite.config.ts`, so it reads modules by relative path.
 */
import type { HtmlTagDescriptor } from "vite";
import { color } from "../../../../packages/ui-tokens/src/index";
import { DEFAULT_SITE_URL, normalizeSiteUrl } from "../siteConfig";

export function fontPreloadTags(fontPaths: readonly string[]): HtmlTagDescriptor[] {
  return [...fontPaths]
    .sort()
    .map((assetPath) => {
      const normalized = assetPath.replace(/^\/+/, "");
      return {
        tag: "link",
        attrs: {
          rel: "preload",
          as: "font",
          type: "font/woff2",
          href: `/${normalized}`,
          crossorigin: "",
        },
        injectTo: "head",
      };
    });
}

export function criticalHeadTags(
  siteUrl: string = DEFAULT_SITE_URL,
  fontPaths: readonly string[] = [],
): HtmlTagDescriptor[] {
  const base = normalizeSiteUrl(siteUrl);
  return [
    ...fontPreloadTags(fontPaths),
    { tag: "meta", attrs: { name: "color-scheme", content: "dark" }, injectTo: "head" },
    { tag: "meta", attrs: { name: "theme-color", content: color.bg }, injectTo: "head" },
    { tag: "meta", attrs: { property: "og:url", content: `${base}/` }, injectTo: "head" },
    { tag: "meta", attrs: { property: "og:image", content: `${base}/og.png` }, injectTo: "head" },
    { tag: "meta", attrs: { name: "twitter:image", content: `${base}/og.png` }, injectTo: "head" },
    { tag: "link", attrs: { rel: "canonical", href: `${base}/` }, injectTo: "head" },
    { tag: "link", attrs: { rel: "alternate", hreflang: "es", href: `${base}/` }, injectTo: "head" },
    { tag: "link", attrs: { rel: "alternate", hreflang: "en", href: `${base}/en` }, injectTo: "head" },
    { tag: "link", attrs: { rel: "alternate", hreflang: "x-default", href: `${base}/` }, injectTo: "head" },
    { tag: "style", children: `html,body{background:${color.bg};margin:0}`, injectTo: "head" },
  ];
}
