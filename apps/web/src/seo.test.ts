import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CANONICAL_PATHS, DEFAULT_SITE_URL, ROUTES } from "./siteConfig";

const sitemap = readFileSync(new URL("../public/sitemap.xml", import.meta.url), "utf8");
const robots = readFileSync(new URL("../public/robots.txt", import.meta.url), "utf8");
const vercel = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")) as {
  rewrites: { source: string; destination: string }[];
};

describe("paths of the site", () => {
  it("keeps the published addresses and their aliases, in both languages", () => {
    expect(new Set(ROUTES.map((r) => r.path))).toEqual(
      new Set([
        ...["/", "/planta", "/operacion", "/sala-de-control", "/historico", "/un-ano", "/como-esta-hecho"],
        ...["/en", "/en/planta", "/en/operacion", "/en/sala-de-control", "/en/historico", "/en/un-ano"],
        "/en/como-esta-hecho",
      ]),
    );
  });

  it("opens each of them on a direct visit, not only from inside the site", () => {
    const rewritten = vercel.rewrites.filter((r) => r.destination === "/index.html").map((r) => r.source);
    expect(new Set(rewritten)).toEqual(new Set(ROUTES.map((r) => r.path).filter((path) => path !== "/")));
  });
});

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

    const alternateLinks = sitemap.match(/<xhtml:link\b[^>]+>/g) ?? [];
    expect(alternateLinks).toHaveLength(expectedLocs.length * 3);
  });

  it("points robots.txt to the canonical sitemap", () => {
    expect(robots).toContain("User-agent: *");
    expect(robots).toContain("Allow: /");
    expect(robots).toContain(`Sitemap: ${DEFAULT_SITE_URL}/sitemap.xml`);
  });
});
