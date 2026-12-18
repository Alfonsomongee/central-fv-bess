#!/usr/bin/env node
// Generates deterministic `apps/web/public/sitemap.xml` and `apps/web/public/robots.txt`
// directly from `apps/web/src/App.tsx` and `apps/web/src/siteConfig.ts` so routes and domain
// never drift out of sync.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));
const SITE_CONFIG_PATH = resolve(REPO_ROOT, "apps/web/src/siteConfig.ts");
const APP_TSX_PATH = resolve(REPO_ROOT, "apps/web/src/App.tsx");
const SITEMAP_OUT_PATH = resolve(REPO_ROOT, "apps/web/public/sitemap.xml");
const ROBOTS_OUT_PATH = resolve(REPO_ROOT, "apps/web/public/robots.txt");

export function normalizeSiteUrl(raw) {
  const cleaned = String(raw ?? "").trim().replace(/\/+$/, "");
  if (!cleaned) {
    throw new Error("gen-sitemap: site URL must not be empty");
  }
  return cleaned;
}

export function parseSiteConfig(source) {
  const defaultMatch = /export const DEFAULT_SITE_URL\s*=\s*"([^"]+)"/.exec(source);
  if (!defaultMatch?.[1]) {
    throw new Error("gen-sitemap: could not locate DEFAULT_SITE_URL in siteConfig.ts");
  }
  const aliasBlockMatch = /const ALIAS_TARGETS\b[^=]*=\s*\{([\s\S]*?)\};/.exec(source);
  if (!aliasBlockMatch?.[1]) {
    throw new Error("gen-sitemap: could not locate ALIAS_TARGETS in siteConfig.ts");
  }
  const aliasKeys = new Set();
  const keyRe = /"([^"]+)"\s*:/g;
  for (const m of aliasBlockMatch[1].matchAll(keyRe)) {
    if (m[1]) aliasKeys.add(m[1]);
  }
  return {
    defaultSiteUrl: normalizeSiteUrl(defaultMatch[1]),
    aliasKeys,
  };
}

export function extractCanonicalRoutes(appTsxSource, aliasKeys) {
  const seen = new Set();
  const routes = [];
  for (const match of appTsxSource.matchAll(/<Route\s+path="([^"]+)"\s*>/g)) {
    const routePath = match[1];
    if (!routePath || aliasKeys.has(routePath) || seen.has(routePath)) continue;
    seen.add(routePath);
    routes.push(routePath);
  }
  if (routes.length === 0) {
    throw new Error("gen-sitemap: no <Route path=\"...\"> entries found in App.tsx");
  }
  for (const routePath of routes) {
    const pair = routePath === "/" ? "/en" : routePath.startsWith("/en") ? routePath.replace(/^\/en(?=\/|$)/, "") || "/" : `/en${routePath}`;
    if (!seen.has(pair)) {
      throw new Error(`gen-sitemap: canonical route "${routePath}" is missing locale counterpart "${pair}"`);
    }
  }
  return routes;
}

function canonicalRouteUrl(routePath, siteUrl) {
  const base = normalizeSiteUrl(siteUrl);
  return routePath === "/" ? `${base}/` : `${base}${routePath}`;
}

function xmlEscape(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function buildSitemapXml(routes, siteUrl) {
  const base = normalizeSiteUrl(siteUrl);
  const urls = routes.map((routePath) => {
    const basePath = routePath === "/en" ? "/" : routePath.replace(/^\/en(?=\/|$)/, "") || "/";
    const esUrl = xmlEscape(canonicalRouteUrl(basePath, base));
    const enUrl = xmlEscape(canonicalRouteUrl(basePath === "/" ? "/en" : `/en${basePath}`, base));
    const loc = xmlEscape(canonicalRouteUrl(routePath, base));
    return [
      "  <url>",
      `    <loc>${loc}</loc>`,
      `    <xhtml:link rel="alternate" hreflang="es" href="${esUrl}" />`,
      `    <xhtml:link rel="alternate" hreflang="en" href="${enUrl}" />`,
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${esUrl}" />`,
      "  </url>",
    ].join("\n");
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

export function buildRobotsTxt(siteUrl) {
  const base = normalizeSiteUrl(siteUrl);
  return `User-agent: *\nAllow: /\n\nSitemap: ${base}/sitemap.xml\n`;
}

export function generateSeoFiles(options = {}) {
  const siteConfigSource = readFileSync(SITE_CONFIG_PATH, "utf8");
  const appTsxSource = readFileSync(APP_TSX_PATH, "utf8");
  const { defaultSiteUrl, aliasKeys } = parseSiteConfig(siteConfigSource);
  const envSiteUrl = process.env.VITE_SITE_URL?.trim();
  const siteUrl = normalizeSiteUrl(options.siteUrl ?? (envSiteUrl && envSiteUrl !== "" ? envSiteUrl : defaultSiteUrl));
  const routes = extractCanonicalRoutes(appTsxSource, aliasKeys);

  writeFileSync(SITEMAP_OUT_PATH, buildSitemapXml(routes, siteUrl), "utf8");
  writeFileSync(ROBOTS_OUT_PATH, buildRobotsTxt(siteUrl), "utf8");

  return { siteUrl, routes };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { siteUrl, routes } = generateSeoFiles();
  console.log(`gen-sitemap: ${String(routes.length)} canonical routes -> ${siteUrl}`);
}
