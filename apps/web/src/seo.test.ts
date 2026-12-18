import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CANONICAL_PATHS, DEFAULT_SITE_URL } from "./siteConfig";

const sitemap = readFileSync(new URL("../public/sitemap.xml", import.meta.url), "utf8");
const robots = readFileSync(new URL("../public/robots.txt", import.meta.url), "utf8");
const appTsx = readFileSync(new URL("./App.tsx", import.meta.url), "utf8");

describe("generated sitemap.xml and robots.txt", () => {
  it("lists every canonical ES and EN route without aliases or query strings", () => {
    expect(sitemap.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(sitemap).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"');
    expect(sitemap).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');

    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1] ?? "");
    const expectedLocs = CANONICAL_PATHS.map((p) => (p === "/" ? `${DEFAULT_SITE_URL}/` : `${DEFAULT_SITE_URL}${p}`));
    expect(new Set(locs)).toEqual(new Set(expectedLocs));
    expect(locs).toHaveLength(expectedLocs.length);
    for (const loc of locs) {
      expect(loc).not.toContain("?");
      expect(loc).not.toContain("sala-de-control");
      expect(loc).not.toContain("un-ano");
    }

    const appRoutes = new Set(
      [...appTsx.matchAll(/<Route\s+path="([^"]+)"/g)].map((m) => m[1] ?? ""),
    );
    for (const canonical of CANONICAL_PATHS) {
      expect(appRoutes).toContain(canonical);
    }

    const alternateLinks = sitemap.match(/<xhtml:link\b[^>]+>/g) ?? [];
    expect(alternateLinks).toHaveLength(expectedLocs.length * 3);
  });

  it("points robots.txt to the canonical sitemap", () => {
    expect(robots).toContain("User-agent: *");
    expect(robots).toContain("Allow: /");
    expect(robots).toContain(`Sitemap: ${DEFAULT_SITE_URL}/sitemap.xml`);
  });
});
