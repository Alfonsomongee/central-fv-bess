#!/usr/bin/env node
// Generates deterministic `apps/web/public/sitemap.xml` and `apps/web/public/robots.txt` from the
// paths and the domain of `apps/web/src/siteConfig.ts`, the same ones the web reads.
import { writeFileSync } from "node:fs";
import { CANONICAL_BASE_PATHS, canonicalUrl, getSiteUrl, inEnglish } from "../apps/web/src/siteConfig.ts";

const PUBLIC_DIR = new URL("../apps/web/public/", import.meta.url);

function xmlEscape(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function sitemapXml(siteUrl) {
  const urls = CANONICAL_BASE_PATHS.flatMap((path) => {
    const es = xmlEscape(canonicalUrl(path, siteUrl));
    const en = xmlEscape(canonicalUrl(inEnglish(path), siteUrl));
    return [es, en].map((loc) =>
      [
        "  <url>",
        `    <loc>${loc}</loc>`,
        `    <xhtml:link rel="alternate" hreflang="es" href="${es}" />`,
        `    <xhtml:link rel="alternate" hreflang="en" href="${en}" />`,
        `    <xhtml:link rel="alternate" hreflang="x-default" href="${es}" />`,
        "  </url>",
      ].join("\n"),
    );
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
    '        xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n");
}

const siteUrl = getSiteUrl();
writeFileSync(new URL("sitemap.xml", PUBLIC_DIR), sitemapXml(siteUrl), "utf8");
writeFileSync(new URL("robots.txt", PUBLIC_DIR), `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`, "utf8");
console.log(`gen-sitemap: ${String(2 * CANONICAL_BASE_PATHS.length)} canonical routes -> ${siteUrl}`);
