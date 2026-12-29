import { readFileSync } from "node:fs";
import { cssVariables } from "@vega/ui-tokens";
import { describe, expect, it } from "vitest";
import { messages, routeMeta } from "../i18n";
import { CANONICAL_PATHS, htmlFileOf } from "../siteConfig";
import { routeHtml } from "./routeHtml";

const template = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
const SITE = "https://example.test";
const page = (path: string): string => routeHtml(template, path, { siteUrl: SITE });

/** The text a reader sees, with its entities undone. */
const plain = (html: string): string =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
const count = (html: string, pattern: RegExp): number => [...html.matchAll(pattern)].length;

describe("one HTML file for each page", () => {
  it("names a file for each path that a static server finds by itself", () => {
    expect(CANONICAL_PATHS.map(htmlFileOf)).toEqual([
      "index.html",
      "en.html",
      "planta.html",
      "en/planta.html",
      "operacion.html",
      "en/operacion.html",
      "como-esta-hecho.html",
      "en/como-esta-hecho.html",
      "historico.html",
      "en/historico.html",
    ]);
  });

  it.each(CANONICAL_PATHS)("%s tells its language, its name and its address without JavaScript", (path) => {
    const html = page(path);
    const meta = routeMeta(path, SITE);
    expect(html).toContain(`<html lang="${meta.locale}">`);
    expect(html).toContain(`<title>${meta.title}</title>`);
    for (const attrs of [
      `name="description" content="${meta.description}"`,
      `property="og:type" content="website"`,
      `property="og:locale" content="${meta.ogLocale}"`,
      `property="og:locale:alternate" content="${meta.ogLocaleAlternate}"`,
      `property="og:title" content="${meta.title}"`,
      `property="og:description" content="${meta.description}"`,
      `property="og:url" content="${meta.canonicalUrl ?? ""}"`,
      `property="og:image" content="${SITE}/og.png"`,
      `property="og:image:alt" content="${messages[meta.locale].metaImageAlt}"`,
      `name="twitter:card" content="summary_large_image"`,
      `name="twitter:title" content="${meta.title}"`,
      `name="twitter:description" content="${meta.description}"`,
      `name="twitter:image" content="${SITE}/og.png"`,
    ]) {
      expect(html, path).toContain(`<meta ${attrs}>`);
    }
    expect(html).toContain(`<link rel="canonical" href="${meta.canonicalUrl ?? ""}">`);
    for (const [lang, href] of Object.entries(meta.alternates ?? {})) {
      expect(html).toContain(`<link rel="alternate" hreflang="${lang}" href="${href}">`);
    }
    // One of each: what the page changes later is what is written here.
    for (const once of [/<title>/g, /name="description"/g, /rel="canonical"/g, /property="og:url"/g, /<main/g, /<h1/g]) {
      expect(count(html, once), `${path} ${String(once)}`).toBe(1);
    }
    expect(html).not.toContain("<!--");
  });

  it.each(CANONICAL_PATHS)("%s can be read before the code arrives, with no figure in it", (path) => {
    const meta = routeMeta(path, SITE);
    const t = messages[meta.locale];
    const root = /<div id="root">([\s\S]*)<\/div>\s*<script/.exec(page(path))?.[1] ?? "";
    const text = plain(root);
    for (const said of [t.plantName, t.fictionalPlant, meta.heading, meta.description]) expect(text).toContain(said);
    // The descriptions name no quantity, so neither does what is written before the data.
    expect(text).not.toMatch(/\d/);
  });

  it("carries the design tokens, so that what is written has its colours and its letters", () => {
    const style = /<style>([\s\S]*?)<\/style>/.exec(page("/"))?.[1] ?? "";
    for (const [name, value] of Object.entries(cssVariables())) expect(style).toContain(`${name}:${value};`);
  });

  it("escapes what it writes", () => {
    const { title, metaImageAlt } = { title: messages.es.metaHomeTitle, metaImageAlt: messages.es.metaImageAlt };
    expect(title).not.toMatch(/[<>&"]/);
    expect(metaImageAlt).not.toMatch(/[<>&"]/);
    const html = routeHtml(template, "/", { siteUrl: `${SITE}/?a=1&b="x"` });
    expect(html).toContain(`href="${SITE}/?a=1&amp;b=&quot;x&quot;`);
  });

  it("refuses a template without the places it fills", () => {
    expect(() => routeHtml("<html lang=\"es\"></html>", "/", { siteUrl: SITE })).toThrow(/route head/);
  });
});
