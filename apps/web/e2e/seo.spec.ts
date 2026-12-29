import { expect, test } from "@playwright/test";
import { withoutScene } from "./device";
import { stubLiveRuns, stubRedata } from "./liveRuns";

interface RouteCase {
  readonly path: string;
  readonly expectedLang: "es" | "en";
  readonly expectedOgLocale: "es_ES" | "en_GB";
  readonly expectedCanonicalPath: string;
  readonly expectedEsPath: string;
  readonly expectedEnPath: string;
}

const CANONICAL_ROUTES: readonly RouteCase[] = [
  {
    path: "/",
    expectedLang: "es",
    expectedOgLocale: "es_ES",
    expectedCanonicalPath: "/",
    expectedEsPath: "/",
    expectedEnPath: "/en",
  },
  {
    path: "/en",
    expectedLang: "en",
    expectedOgLocale: "en_GB",
    expectedCanonicalPath: "/en",
    expectedEsPath: "/",
    expectedEnPath: "/en",
  },
  {
    path: "/planta",
    expectedLang: "es",
    expectedOgLocale: "es_ES",
    expectedCanonicalPath: "/planta",
    expectedEsPath: "/planta",
    expectedEnPath: "/en/planta",
  },
  {
    path: "/en/planta",
    expectedLang: "en",
    expectedOgLocale: "en_GB",
    expectedCanonicalPath: "/en/planta",
    expectedEsPath: "/planta",
    expectedEnPath: "/en/planta",
  },
  {
    path: "/operacion",
    expectedLang: "es",
    expectedOgLocale: "es_ES",
    expectedCanonicalPath: "/operacion",
    expectedEsPath: "/operacion",
    expectedEnPath: "/en/operacion",
  },
  {
    path: "/en/operacion",
    expectedLang: "en",
    expectedOgLocale: "en_GB",
    expectedCanonicalPath: "/en/operacion",
    expectedEsPath: "/operacion",
    expectedEnPath: "/en/operacion",
  },
  {
    path: "/historico",
    expectedLang: "es",
    expectedOgLocale: "es_ES",
    expectedCanonicalPath: "/historico",
    expectedEsPath: "/historico",
    expectedEnPath: "/en/historico",
  },
  {
    path: "/en/historico",
    expectedLang: "en",
    expectedOgLocale: "en_GB",
    expectedCanonicalPath: "/en/historico",
    expectedEsPath: "/historico",
    expectedEnPath: "/en/historico",
  },
  {
    path: "/como-esta-hecho",
    expectedLang: "es",
    expectedOgLocale: "es_ES",
    expectedCanonicalPath: "/como-esta-hecho",
    expectedEsPath: "/como-esta-hecho",
    expectedEnPath: "/en/como-esta-hecho",
  },
  {
    path: "/en/como-esta-hecho",
    expectedLang: "en",
    expectedOgLocale: "en_GB",
    expectedCanonicalPath: "/en/como-esta-hecho",
    expectedEsPath: "/como-esta-hecho",
    expectedEnPath: "/en/como-esta-hecho",
  },
];

test.use({ reducedMotion: "reduce" });

test.beforeEach(async ({ page }) => {
  await withoutScene(page);
});

/** Content of the attribute `wanted` of the only tag of the HTML that carries `mark`. */
function attribute(html: string, mark: string, wanted: string): string {
  const tags = [...html.matchAll(/<(?:meta|link)\s[^>]*>/g)].map(([tag]) => tag).filter((tag) => tag.includes(mark));
  expect(tags, mark).toHaveLength(1);
  return new RegExp(`${wanted}="([^"]*)"`).exec(tags[0] ?? "")?.[1] ?? "";
}

test.describe("the HTML of each page, as it comes from the server", () => {
  test("each route answers with its own language, name and address, before any JavaScript", async ({ request }) => {
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    for (const entry of CANONICAL_ROUTES) {
      const response = await request.get(entry.path);
      expect(response.status(), entry.path).toBe(200);
      const html = await response.text();
      const canonical = attribute(html, 'rel="canonical"', "href");
      const { origin, pathname } = new URL(canonical);

      expect(html, entry.path).toContain(`<html lang="${entry.expectedLang}">`);
      expect(pathname).toBe(entry.expectedCanonicalPath);
      expect(attribute(html, 'property="og:url"', "content")).toBe(canonical);
      expect(attribute(html, 'property="og:locale"', "content")).toBe(entry.expectedOgLocale);
      expect(attribute(html, 'hreflang="es"', "href")).toBe(`${origin}${entry.expectedEsPath}`);
      expect(attribute(html, 'hreflang="en"', "href")).toBe(`${origin}${entry.expectedEnPath}`);
      expect(attribute(html, 'hreflang="x-default"', "href")).toBe(`${origin}${entry.expectedEsPath}`);

      const title = /<title>([^<]+)<\/title>/.exec(html)?.[1] ?? "";
      const description = attribute(html, 'name="description"', "content");
      expect(title.length).toBeGreaterThan(10);
      expect(description.length).toBeGreaterThan(50);
      titles.add(title);
      descriptions.add(description);
      for (const card of ['property="og:title"', 'name="twitter:title"']) expect(attribute(html, card, "content")).toBe(title);
      for (const card of ['property="og:description"', 'name="twitter:description"']) expect(attribute(html, card, "content")).toBe(description);
    }
    expect(titles.size).toBe(CANONICAL_ROUTES.length);
    expect(descriptions.size).toBe(CANONICAL_ROUTES.length);
  });

  test("without JavaScript each page says its name, that the plant is fictional and what it tells", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, ...(baseURL === undefined ? {} : { baseURL }) });
    const page = await context.newPage();
    for (const entry of CANONICAL_ROUTES) {
      await page.goto(entry.path);
      const spanish = entry.expectedLang === "es";
      await expect(page.locator(".topbar__name"), entry.path).toHaveText("Vega del Guadiana");
      await expect(page.locator(".topbar__disclaimer")).toBeVisible();
      await expect(page.locator(".topbar__disclaimer")).toHaveText(spanish ? /ficticia/i : /fictional/i);
      await expect(page.locator("main")).toHaveCount(1);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("h1")).toBeVisible();
      // The bar and the wall are already those of the page, not the ones a browser draws by itself.
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--color-bg").trim())).toMatch(/^#/);
      expect(await page.locator("h1").evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/Archivo/);
    }
    await context.close();
  });
});

test.describe("Block C SEO metadata, semantic HTML landmarks and sitemaps", () => {
  test("every canonical route has unique title, description, canonical, bidirectional hreflang, single h1 and named landmarks", async ({
    page,
  }) => {
    await stubLiveRuns(page);
    await stubRedata(page);
    const seenTitles = new Map<string, string>();
    let expectedOrigin = "";

    for (const entry of CANONICAL_ROUTES) {
      await page.goto(entry.path, { waitUntil: "domcontentloaded" });
      await expect(page.locator("main")).toHaveCount(1);
      await expect(page.locator("h1")).toHaveCount(1);
      // Wait for route view to finish loading so lazy routes settle headings and landmarks.
      // «Servicios de red» is not part of it: it loads when the reader comes near (ADR 0045).
      await expect(page.locator(".view-loading:not(.grid-services *)")).toHaveCount(0, { timeout: 10_000 });

      const snapshot = await page.evaluate(() => {
        const metaContent = (selector: string) =>
          document.head.querySelector<HTMLMetaElement>(selector)?.content ?? null;
        const linkHref = (selector: string) =>
          document.head.querySelector<HTMLLinkElement>(selector)?.getAttribute("href") ?? null;
        const h1 = document.querySelector("h1");
        const main = document.querySelector("main");
        const navLabels = [...document.querySelectorAll("nav")].map(
          (el) => el.getAttribute("aria-label")?.trim() ?? "",
        );
        return {
          lang: document.documentElement.lang,
          title: document.title,
          description: metaContent('meta[name="description"]'),
          canonical: linkHref('link[rel="canonical"]'),
          hreflangEs: linkHref('link[rel="alternate"][hreflang="es"]'),
          hreflangEn: linkHref('link[rel="alternate"][hreflang="en"]'),
          hreflangDefault: linkHref('link[rel="alternate"][hreflang="x-default"]'),
          ogUrl: metaContent('meta[property="og:url"]'),
          ogLocale: metaContent('meta[property="og:locale"]'),
          ogTitle: metaContent('meta[property="og:title"]'),
          ogDescription: metaContent('meta[property="og:description"]'),
          ogImage: metaContent('meta[property="og:image"]'),
          twitterTitle: metaContent('meta[name="twitter:title"]'),
          appleTouchIcon: linkHref('link[rel="apple-touch-icon"][sizes="180x180"]'),
          themeColor: metaContent('meta[name="theme-color"]'),
          h1Text: h1?.textContent.trim() ?? "",
          mainLabel: main?.getAttribute("aria-label")?.trim() ?? "",
          navLabels,
        };
      });

      expect(snapshot.lang).toBe(entry.expectedLang);
      expect(snapshot.title.length).toBeGreaterThan(10);
      expect(seenTitles.has(snapshot.title), `duplicate title on ${entry.path}`).toBe(false);
      seenTitles.set(snapshot.title, entry.path);

      expect(snapshot.description).toBeTruthy();
      expect(snapshot.canonical).toBeTruthy();
      const canonUrl = new URL(snapshot.canonical ?? "");
      if (!expectedOrigin) expectedOrigin = canonUrl.origin;
      expect(canonUrl.origin).toBe(expectedOrigin);
      expect(canonUrl.pathname).toBe(entry.expectedCanonicalPath);

      expect(snapshot.hreflangEs).toBe(
        entry.expectedEsPath === "/" ? `${expectedOrigin}/` : `${expectedOrigin}${entry.expectedEsPath}`,
      );
      expect(snapshot.hreflangEn).toBe(`${expectedOrigin}${entry.expectedEnPath}`);
      expect(snapshot.hreflangDefault).toBe(snapshot.hreflangEs);

      expect(snapshot.ogUrl).toBe(snapshot.canonical);
      expect(snapshot.ogLocale).toBe(entry.expectedOgLocale);
      expect(snapshot.ogTitle).toBe(snapshot.title);
      expect(snapshot.ogDescription).toBe(snapshot.description);
      expect(snapshot.ogImage).toBe(`${expectedOrigin}/og.png`);
      expect(snapshot.twitterTitle).toBe(snapshot.title);
      expect(snapshot.appleTouchIcon).toBe("/apple-touch-icon.png");
      expect(snapshot.themeColor).toMatch(/^#[0-9A-Fa-f]{6}$/);

      expect(snapshot.h1Text.length).toBeGreaterThan(0);
      expect.soft(snapshot.mainLabel, `name of <main> on ${entry.path}`).not.toBe("");
      for (const label of snapshot.navLabels) {
        expect(label.length).toBeGreaterThan(0);
      }
      expect(new Set(snapshot.navLabels).size).toBe(snapshot.navLabels.length);
    }
  });

  test("grid annex keeps exactly one h1 and one main on desktop and mobile charts tab", async ({ page }) => {
    await stubLiveRuns(page);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/planta?anexo=red", { waitUntil: "domcontentloaded" });
    await expect(page.locator("main")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveCount(1);
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    expect(canonical && new URL(canonical).pathname).toBe("/planta");

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/planta?anexo=red", { waitUntil: "domcontentloaded" });
    await expect(page.locator("main")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveCount(1);
  });

  test("legacy aliases resolve to canonical URLs and unknown routes drop canonical and hreflang", async ({
    page,
  }) => {
    await stubLiveRuns(page);
    await stubRedata(page);

    await page.goto("/sala-de-control", { waitUntil: "domcontentloaded" });
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/operacion$/);

    await page.goto("/en/un-ano", { waitUntil: "domcontentloaded" });
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/en\/historico$/);

    await page.goto("/no-existe", { waitUntil: "domcontentloaded" });
    await expect(page.locator('[data-not-found="true"] h1')).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(0);
    await expect(page.locator("main")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveCount(1);
  });

  test("serves robots.txt, valid sitemap.xml with 10 canonical URLs and 180x180 apple-touch-icon.png", async ({
    request,
  }) => {
    const robotsRes = await request.get("/robots.txt");
    expect(robotsRes.status()).toBe(200);
    const robotsText = await robotsRes.text();
    expect(robotsText).toContain("User-agent: *");
    expect(robotsText).toMatch(/Sitemap:\s*https:\/\/[^\s]+\/sitemap\.xml/);

    const sitemapRes = await request.get("/sitemap.xml");
    expect(sitemapRes.status()).toBe(200);
    const sitemapText = await sitemapRes.text();
    const locs = [...sitemapText.matchAll(/<loc>([^<]+)<\/loc>/g)];
    expect(locs).toHaveLength(CANONICAL_ROUTES.length);

    const iconRes = await request.get("/apple-touch-icon.png");
    expect(iconRes.status()).toBe(200);
    const buf = await iconRes.body();
    expect(buf.readUInt32BE(16)).toBe(180);
    expect(buf.readUInt32BE(20)).toBe(180);
  });
});
