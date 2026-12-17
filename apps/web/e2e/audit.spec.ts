/**
 * Phase 1 pre-launch audit script (sections 1.1, 1.2, 1.3 and 1.5 idle-frame check).
 * Writes JSON reports and screenshots to AUDIT_OUT_DIR (defaults to `tmp/audit`).
 * Excluded from CI until Phase 3.
 */
import { test, type Page } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PUBLISHED, PUBLIC_RUNS, stubLiveRuns, stubRedata, stubTodayRun } from "./liveRuns";

test.describe.configure({ mode: "serial" });

const OUT_DIR = process.env.AUDIT_OUT_DIR ?? path.resolve("tmp/audit");
const SHOTS_DIR = path.join(OUT_DIR, "shots");
mkdirSync(SHOTS_DIR, { recursive: true });

const ROUTES = [
  "/",
  "/planta",
  "/planta?anexo=red",
  "/operacion",
  "/historico",
  "/como-esta-hecho",
  "/en",
  "/en/planta",
  "/en/planta?anexo=red",
  "/en/operacion",
  "/en/historico",
  "/en/como-esta-hecho",
  "/sala-de-control",
  "/un-ano",
  "/no-existe",
] as const;

const VIEWPORTS = [
  { label: "1440x900", width: 1440, height: 900 },
  { label: "1280x720", width: 1280, height: 720 },
  { label: "768x1024", width: 768, height: 1024 },
  { label: "390x844", width: 390, height: 844 },
] as const;

interface AuditWindow extends Window {
  __auditCls?: number;
  __auditLcp?: number;
  __glDrawCount?: number;
  __glClearCount?: number;
  __glCounting?: boolean;
}

interface RouteMetrics {
  viewport: string;
  route: string;
  finalUrl: string;
  consoleErrors: string[];
  consoleWarnings: string[];
  pageErrors: string[];
  requestFailed: string[];
  httpErrors: string[];
  duplicateRequests: Record<string, number>;
  requestCount: number;
  requestUrls: string[];
  cls: number;
  lcpMs: number | null;
  scrollWidth: number;
  innerWidth: number;
  overflowX: boolean;
  controls: string[];
  valuesCount: number;
  disclaimerVisible: boolean;
  seo: {
    title: string;
    description: string | null;
    canonical: string | null;
    ogUrl: string | null;
    ogLocale: string | null;
    hreflangCount: number;
    h1Count: number;
    h1Texts: string[];
    mainCount: number;
    navCount: number;
    headingSequence: number[];
  };
  clippedCount: number;
  clippedSamples: string[];
  smallTapTargets: Array<{ tag: string; cls: string; text: string; w: number; h: number }>;
  closingCheck?: {
    sectionScrollHeight: number;
    reelClientHeight: number;
    ctaVisibleInsideReel: boolean;
  };
}

const matrixRows: RouteMetrics[] = [];

async function installPerfObservers(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as AuditWindow;
    w.__auditCls = 0;
    w.__auditLcp = 0;
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const shift = entry as PerformanceEntry & { hadRecentInput?: boolean; value?: number };
          if (!shift.hadRecentInput && typeof shift.value === "number") {
            w.__auditCls = (w.__auditCls ?? 0) + shift.value;
          }
        }
      }).observe({ type: "layout-shift", buffered: true });
    } catch {
      // Unsupported in browser context.
    }
    try {
      new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const last = entries[entries.length - 1];
        if (last) w.__auditLcp = last.startTime;
      }).observe({ type: "largest-contentful-paint", buffered: true });
    } catch {
      // Unsupported in browser context.
    }
  });
}

function attachTrackers(page: Page) {
  const consoleErrors: string[] = [];
  const consoleWarnings: string[] = [];
  const pageErrors: string[] = [];
  const requestFailed: string[] = [];
  const httpErrors: string[] = [];
  const reqCounts = new Map<string, number>();

  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
    else if (msg.type() === "warning") consoleWarnings.push(msg.text());
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });
  page.on("requestfailed", (req) => {
    requestFailed.push(`${req.method()} ${req.url()} :: ${req.failure()?.errorText ?? "failed"}`);
  });
  page.on("request", (req) => {
    const u = req.url();
    reqCounts.set(u, (reqCounts.get(u) ?? 0) + 1);
  });
  page.on("response", (res) => {
    if (res.status() >= 400) {
      httpErrors.push(`${String(res.status())} ${res.url()}`);
    }
  });

  return { consoleErrors, consoleWarnings, pageErrors, requestFailed, httpErrors, reqCounts };
}

function shotName(route: string): string | null {
  const map: Record<string, string> = {
    "/": "home",
    "/planta": "planta",
    "/planta?anexo=red": "anexo-red",
    "/operacion": "operacion",
    "/historico": "historico",
    "/como-esta-hecho": "como-esta-hecho",
    "/en/planta": "en-planta",
    "/en/operacion": "en-operacion",
  };
  return map[route] ?? null;
}

test.describe("Phase 1.1 route matrix", () => {
  for (const vp of VIEWPORTS) {
    test(`matrix ${vp.label}`, async ({ browser }) => {
      test.setTimeout(240_000);
      const vpRows: RouteMetrics[] = [];

      for (const route of ROUTES) {
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          locale: route.startsWith("/en") ? "en-GB" : "es-ES",
          timezoneId: "Europe/Madrid",
          reducedMotion: "reduce",
        });
        const page = await context.newPage();
        await installPerfObservers(page);
        const t = attachTrackers(page);

        await page.goto(route, { waitUntil: "domcontentloaded" });
        await page.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => undefined);
        // 5 s post-load window for CLS & async data settling (section 1.1).
        await page.waitForTimeout(5_000);

        const dom = await page.evaluate((isPhone: boolean) => {
          const w = window as AuditWindow;
          const visible = (el: Element): boolean => {
            const cs = getComputedStyle(el);
            if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return false;
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          };
          const controls = [...document.querySelectorAll("[data-control]")]
            .filter(visible)
            .map((el) => el.getAttribute("data-control") ?? "");
          const valuesCount = [...document.querySelectorAll(".values__item")].filter(visible).length;
          const disclaimerEl = document.querySelector(".topbar__disclaimer");
          let disclaimerVisible = false;
          if (disclaimerEl && visible(disclaimerEl)) {
            const r = disclaimerEl.getBoundingClientRect();
            disclaimerVisible = r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1;
          }

          const h1s = [...document.querySelectorAll("h1")].filter(visible);
          const headingSequence = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")]
            .filter(visible)
            .map((el) => Number(el.tagName.slice(1)));

          const clippedSamples: string[] = [];
          for (const el of document.querySelectorAll("p, h1, h2, h3, dt, dd, th, td, button, a, span")) {
            if (!visible(el)) continue;
            const cs = getComputedStyle(el);
            if (cs.overflowX === "visible" && el.tagName !== "TD" && el.tagName !== "TH") continue;
            if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) {
              clippedSamples.push(`${el.tagName}.${el.className}: "${el.textContent.trim().slice(0, 40)}" (${String(el.scrollWidth)}>${String(el.clientWidth)})`);
            }
          }

          const smallTapTargets: Array<{ tag: string; cls: string; text: string; w: number; h: number }> = [];
          if (isPhone) {
            for (const el of document.querySelectorAll("button, a[href], input, select")) {
              if (!visible(el)) continue;
              const r = el.getBoundingClientRect();
              if (r.width < 44 || r.height < 44) {
                smallTapTargets.push({
                  tag: el.tagName.toLowerCase(),
                  cls: typeof el.className === "string" ? el.className : "",
                  text: el.textContent.trim().slice(0, 32),
                  w: Math.round(r.width),
                  h: Math.round(r.height),
                });
              }
            }
          }

          return {
            finalUrl: window.location.pathname + window.location.search + window.location.hash,
            cls: Number((w.__auditCls ?? 0).toFixed(4)),
            lcpMs: w.__auditLcp ? Math.round(w.__auditLcp) : null,
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
            overflowX: document.documentElement.scrollWidth > window.innerWidth,
            controls,
            valuesCount,
            disclaimerVisible,
            seo: {
              title: document.title,
              description: document.querySelector('meta[name="description"]')?.getAttribute("content") ?? null,
              canonical: document.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? null,
              ogUrl: document.querySelector('meta[property="og:url"]')?.getAttribute("content") ?? null,
              ogLocale: document.querySelector('meta[property="og:locale"]')?.getAttribute("content") ?? null,
              hreflangCount: document.querySelectorAll('link[rel="alternate"][hreflang]').length,
              h1Count: h1s.length,
              h1Texts: h1s.map((h) => h.textContent.trim()),
              mainCount: document.querySelectorAll("main").length,
              navCount: document.querySelectorAll("nav").length,
              headingSequence,
            },
            clippedCount: clippedSamples.length,
            clippedSamples: clippedSamples.slice(0, 15),
            smallTapTargets,
          };
        }, vp.width === 390);

        const duplicateRequests: Record<string, number> = {};
        let requestCount = 0;
        for (const [u, c] of t.reqCounts) {
          requestCount += c;
          if (c > 1) duplicateRequests[u] = c;
        }
        const requestUrls = [...t.reqCounts.keys()];

        let closingCheck: RouteMetrics["closingCheck"] | undefined;
        if ((vp.label === "1280x720" || vp.label === "768x1024") && route === "/planta") {
          await page.goto("/planta?paso=cierre", { waitUntil: "domcontentloaded" });
          await page.waitForTimeout(2_000);
          closingCheck = await page.evaluate(() => {
            const sec = document.querySelector('.story-section[data-chapter-id="5"]');
            const reel = document.querySelector(".story-reel");
            const cta = sec?.querySelector(".story__cta");
            const reelRect = reel?.getBoundingClientRect();
            const ctaRect = cta?.getBoundingClientRect();
            return {
              sectionScrollHeight: sec?.scrollHeight ?? 0,
              reelClientHeight: reel?.clientHeight ?? 0,
              ctaVisibleInsideReel: Boolean(
                reelRect && ctaRect && ctaRect.top >= reelRect.top && ctaRect.bottom <= reelRect.bottom + 1,
              ),
            };
          });
          await page.screenshot({ path: path.join(SHOTS_DIR, `${vp.label}__planta-cierre.png`) });
        }

        const sName = shotName(route);
        if (sName && (!route.startsWith("/en") || vp.label === "390x844")) {
          await page.screenshot({ path: path.join(SHOTS_DIR, `${vp.label}__${sName}.png`), fullPage: false });
        }

        const row: RouteMetrics = {
          viewport: vp.label,
          route,
          ...dom,
          consoleErrors: t.consoleErrors,
          consoleWarnings: t.consoleWarnings,
          pageErrors: t.pageErrors,
          requestFailed: t.requestFailed,
          httpErrors: t.httpErrors,
          duplicateRequests,
          requestCount,
          requestUrls,
          ...(closingCheck ? { closingCheck } : {}),
        };
        vpRows.push(row);
        matrixRows.push(row);
        await context.close();
      }

      writeFileSync(path.join(OUT_DIR, `matrix-${vp.label}.json`), JSON.stringify(vpRows, null, 2) + "\n", "utf8");
      writeFileSync(path.join(OUT_DIR, "matrix.json"), JSON.stringify(matrixRows, null, 2) + "\n", "utf8");
    });
  }
});

test.describe("Phase 1.2 end-to-end user flows, keyboard, and idle WebGL", () => {
  test("executes flows 1-9 and measures WebGL idle draw calls", async ({ browser }) => {
    test.setTimeout(240_000);
    const out: Record<string, unknown> = {};

    // Flows 1, 2, 3, 4, 6, 7, 8, 9 (with deterministic live-runs stub so offline runs stay clean)
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      locale: "es-ES",
      timezoneId: "Europe/Madrid",
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    await stubLiveRuns(page);
    await stubRedata(page);

    // Flow 1: Intro -> tour (ArrowRight, PageDown, scroll, ruler mark Enter) -> closing -> Year
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.locator(".intro__enter").click();
    await page.waitForURL("**/planta?paso=1**");
    await page.waitForTimeout(400);
    const histStart = await page.evaluate(() => window.history.length);
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(400);
    const afterArrow = page.url();
    await page.keyboard.press("PageDown");
    await page.waitForTimeout(400);
    const afterPgDn = page.url();
    await page.locator(".story-reel").evaluate((el) => {
      const slot = el.querySelector('.story-reel__slot[data-chapter="4"]');
      if (slot instanceof HTMLElement) el.scrollTo({ top: slot.offsetTop });
    });
    await page.waitForTimeout(500);
    const afterScrollImmediate = page.url();
    await page.waitForTimeout(1_600);
    await page.locator(".story-reel").evaluate((el) => {
      const slot = el.querySelector('.story-reel__slot[data-chapter="4"]');
      if (slot instanceof HTMLElement) el.scrollTo({ top: slot.offsetTop });
    });
    await page.waitForTimeout(500);
    const afterScrollSettled = page.url();
    // Focus ruler mark 2 and press Enter; check ADR 0041 §6 focus transfer to .story__title
    const mark2 = page.locator(".ruler__mark").nth(1);
    await mark2.focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(500);
    const focusAfterRuler = await page.evaluate(() => {
      const a = document.activeElement;
      return { tag: a?.tagName ?? null, cls: a?.getAttribute("class") ?? null, text: a ? a.textContent.trim() : null };
    });
    // Jump to closing via ArrowRight x3
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(250);
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(250);
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(500);
    const closingUrl = page.url();
    const histEnd = await page.evaluate(() => window.history.length);
    const ctaHref = await page.locator(".story--active .story__cta").getAttribute("href");
    await page.goBack();
    await page.waitForTimeout(400);
    const urlAfterBack = page.url();
    out.flow1 = {
      histStart,
      histEnd,
      afterArrow,
      afterPgDn,
      afterScrollImmediate,
      afterScrollSettled,
      focusAfterRuler,
      closingUrl,
      ctaHref,
      urlAfterBack,
    };

    // Flow 2: Midday comparator
    await page.goto("/planta?paso=2", { waitUntil: "domcontentloaded" });
    await page.locator(".story--active .story__compare-btn").nth(1).waitFor({ state: "visible" });
    const beforeCfHeadline = await page.locator(".story--active .story__headline-value").innerText();
    const beforeCfValues = await page.locator(".values").innerText();
    await page.locator(".story--active .story__compare-btn").nth(1).click();
    await page.waitForTimeout(400);
    const afterCfHeadline = await page.locator(".story--active .story__headline-value").innerText();
    const afterCfValues = await page.locator(".values").innerText();
    const cfUrl = page.url();
    out.flow2 = { beforeCfHeadline, afterCfHeadline, beforeCfValues, afterCfValues, cfUrl };

    // Flow 3: Directory & EquipmentSheet Escape focus restoration + unknown ?eq=
    await page.goto("/planta?paso=1", { waitUntil: "domcontentloaded" });
    const hintBtn = page.locator("button.story__hint-link");
    await hintBtn.waitFor({ state: "visible" });
    await hintBtn.focus();
    await page.keyboard.press("Enter");
    await page.locator(".directory").waitFor({ state: "visible" });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    const focusAfterDirEsc = await page.evaluate(() => {
      const a = document.activeElement;
      return { tag: a?.tagName ?? null, cls: a?.getAttribute("class") ?? null, text: a ? a.textContent.trim() : null };
    });
    await hintBtn.click();
    await page.locator(".directory__item").first().click();
    await page.locator(".sheet").waitFor({ state: "visible" });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    const focusAfterSheetEsc = await page.evaluate(() => {
      const a = document.activeElement;
      return { tag: a?.tagName ?? null, cls: a?.getAttribute("class") ?? null, text: a ? a.textContent.trim() : null };
    });
    await page.goto("/planta?paso=2&eq=NO-EXISTE", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);
    out.flow3 = {
      focusAfterDirEsc,
      focusAfterSheetEsc,
      unknownEqSheetCount: await page.locator(".sheet").count(),
      unknownEqUrl: page.url(),
    };

    // Flow 4: Annex strong vs weak, play, RMS/EMT note, return to closing
    await page.goto("/planta?paso=cierre", { waitUntil: "domcontentloaded" });
    await page.locator('.story--active a[href*="anexo=red"], .story--active button').filter({ hasText: /anexo|red|grid/i }).first().click();
    await page.waitForURL("**/planta?anexo=red**");
    await page.locator(".event-mode-btn").nth(1).waitFor({ state: "visible" });
    await page.locator(".event-mode-btn").nth(1).click();
    await page.locator(".timeline__button").first().click();
    await page.waitForTimeout(400);
    const rmsNote = await page.locator(".story__rms-note").innerText();
    await page.keyboard.press("ArrowLeft");
    await page.waitForTimeout(400);
    out.flow4 = { rmsNote, backToCloseUrl: page.url() };

    // Flow 5: /operacion 3 states
    const flow5: Record<string, unknown> = {};
    // 5a: today + REData OK
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await stubTodayRun(page, "2026-05-26T14:30:00Z", "2026-05-26T14:15:00Z");
    await stubRedata(page);
    await page.goto("/operacion", { waitUntil: "domcontentloaded" });
    await page.locator('.cr-page[data-cr-status="ready"]').waitFor({ state: "visible" });
    flow5.today = {
      activeDay: await page.locator('.cr-day-tab[aria-pressed="true"]').getAttribute("data-day"),
      note: await page.locator('[data-testid="cr-day-note"]').innerText(),
      redataFootnote: await page.locator(".cr-trend__footnote").innerText().catch(() => null),
      disabledTabs: await page.locator(".cr-day-tab[disabled]").evaluateAll((els) => els.map((e) => e.getAttribute("data-day"))),
    };
    // 5b: live-runs 404
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.route("**/live-runs/**", (r) => r.fulfill({ status: 404 }));
    await page.route("**/live-test/**", (r) => r.fulfill({ status: 404 }));
    await page.goto("/operacion", { waitUntil: "domcontentloaded" });
    await page.locator('.cr-page[data-cr-status="ready"]').waitFor({ state: "visible" });
    flow5.live404 = {
      activeDay: await page.locator('.cr-day-tab[aria-pressed="true"]').getAttribute("data-day"),
      note: await page.locator('[data-testid="cr-day-note"]').innerText(),
      disabledTabs: await page.locator(".cr-day-tab[disabled]").evaluateAll((els) => els.map((e) => e.getAttribute("data-day"))),
    };
    // 5c: observed
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await stubLiveRuns(page, true);
    await stubRedata(page);
    await page.goto("/operacion", { waitUntil: "domcontentloaded" });
    await page.locator('.cr-page[data-cr-status="ready"]').waitFor({ state: "visible" });
    flow5.observed = {
      activeDay: await page.locator('.cr-day-tab[aria-pressed="true"]').getAttribute("data-day"),
      note: await page.locator('[data-testid="cr-day-note"]').innerText(),
      disabledTabs: await page.locator(".cr-day-tab[disabled]").evaluateAll((els) => els.map((e) => e.getAttribute("data-day"))),
    };
    out.flow5 = flow5;

    // Flow 6: /historico tabs
    await page.goto("/historico", { waitUntil: "domcontentloaded" });
    await page.locator('.hiw-page[data-year-status="ready"]').waitFor({ state: "visible" });
    const tabs: Record<string, unknown> = {};
    for (const tabKey of ["anual", "degradacion", "diario"] as const) {
      await page.locator(`.history-tab[data-history-tab="${tabKey}"]`).click();
      await page.waitForTimeout(200);
      tabs[tabKey] = {
        url: page.url(),
        sizingRows: await page.locator("[data-sizing-section] tbody tr").count(),
        hasCapture: (await page.locator("[data-capture-section]").count()) > 0,
      };
    }
    out.flow6 = tabs;

    // Flow 7: /como-esta-hecho search & anchors
    await page.goto("/como-esta-hecho", { waitUntil: "domcontentloaded" });
    await page.locator('.hiw-page[data-hiw-status="ready"]').waitFor({ state: "visible" });
    const searchInput = page.locator(".hiw-search").first();
    const searchResults: Record<string, number> = {};
    for (const q of ["zzzzzz", "tensión", "MVA", '% < " \'']) {
      await searchInput.fill(q);
      await page.waitForTimeout(100);
      searchResults[q] = await page.locator("#hiw-registry ~ .hiw-table-wrap tbody tr, section:has(#hiw-registry) tbody tr").count();
    }
    const bibSearch = page.locator(".hiw-search").nth(1);
    await bibSearch.fill("PVGIS");
    const bibPvgis = await page.locator(".hiw-bib li").count();
    await bibSearch.fill("zzzzzz");
    const bibNone = await page.locator(".hiw-bib li").count();

    await page.goto("/como-esta-hecho#hiw-day", { waitUntil: "domcontentloaded" });
    await page.locator('.hiw-page[data-hiw-status="ready"]').waitFor({ state: "visible" });
    await page.waitForTimeout(300);
    const anchorDayTop = await page.locator("#hiw-day").evaluate((el) => Math.round(el.getBoundingClientRect().top));

    await page.goto("/como-esta-hecho#hiw-validation", { waitUntil: "domcontentloaded" });
    await page.locator('.hiw-page[data-hiw-status="ready"]').waitFor({ state: "visible" });
    await page.waitForTimeout(300);
    const anchorValTop = await page.locator("#hiw-validation").evaluate((el) => Math.round(el.getBoundingClientRect().top));
    out.flow7 = { searchResults, bibPvgis, bibNone, anchorDayTop, anchorValTop };

    // Flow 8: Language toggle preserving route, params, hash
    const langTests: Array<{ from: string; to: string }> = [];
    for (const route of [
      "/",
      "/planta?paso=2&cf=1",
      "/planta?anexo=red",
      "/operacion?day=extreme",
      "/historico?tab=degradacion",
      "/como-esta-hecho#hiw-validation",
    ]) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(400);
      await page.locator('[data-control="language"]').click();
      await page.waitForTimeout(400);
      langTests.push({ from: route, to: page.url().replace("http://127.0.0.1:4173", "") });
    }
    out.flow8 = langTests;

    // Flow 9: Legacy ?cap=0..6
    const legacy: Array<{ from: string; to: string }> = [];
    for (const from of ["/planta?cap=0", "/planta?cap=1", "/planta?cap=2", "/planta?cap=3&cf=1", "/planta?cap=4", "/planta?cap=5", "/planta?cap=6"]) {
      await page.goto(from, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(600);
      legacy.push({ from, to: page.url().replace("http://127.0.0.1:4173", "") });
    }
    out.flow9 = legacy;

    await context.close();

    // Idle WebGL check (section 1.5)
    const glCtx = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      locale: "es-ES",
      timezoneId: "Europe/Madrid",
    });
    const glPage = await glCtx.newPage();
    await stubLiveRuns(glPage);
    await glPage.addInitScript(() => {
      const w = window as AuditWindow;
      w.__glDrawCount = 0;
      w.__glClearCount = 0;
      w.__glCounting = false;
      const proto = WebGL2RenderingContext.prototype;
      const wrap = (name: "drawElements" | "drawArrays" | "clear", counter: "__glDrawCount" | "__glClearCount") => {
        const orig = Reflect.get(proto, name) as (this: WebGL2RenderingContext, ...args: unknown[]) => unknown;
        Reflect.set(proto, name, function (this: WebGL2RenderingContext, ...args: unknown[]) {
          if (w.__glCounting) w[counter] = (w[counter] ?? 0) + 1;
          return orig.apply(this, args);
        });
      };
      wrap("drawElements", "__glDrawCount");
      wrap("drawArrays", "__glDrawCount");
      wrap("clear", "__glClearCount");
    });
    await glPage.goto("/planta?paso=1", { waitUntil: "domcontentloaded" });
    await glPage.locator('.scene[data-frame-ready="true"]').waitFor({ state: "visible", timeout: 60_000 });
    await glPage.waitForTimeout(1_500);
    await glPage.evaluate(() => {
      const w = window as AuditWindow;
      w.__glDrawCount = 0;
      w.__glClearCount = 0;
      w.__glCounting = true;
    });
    await glPage.waitForTimeout(3_000);
    const idleGl = await glPage.evaluate(() => {
      const w = window as AuditWindow;
      return { drawCallsIn3s: w.__glDrawCount ?? 0, clearsIn3s: w.__glClearCount ?? 0 };
    });
    out.idleWebGl = idleGl;
    await glCtx.close();

    writeFileSync(path.join(OUT_DIR, "flows.json"), JSON.stringify(out, null, 2) + "\n", "utf8");
  });
});

test.describe("Phase 1.3 data and network edge cases", () => {
  test("exercises missing, malformed, mismatched, slow, and WebGL-lost edge cases", async ({ browser }) => {
    test.setTimeout(240_000);
    const results: Array<Record<string, unknown>> = [];

    async function runCase(
      name: string,
      url: string,
      setup: (page: Page) => Promise<void>,
      waitMs = 2_000,
      afterLoad?: (page: Page) => Promise<Record<string, unknown>>,
    ): Promise<void> {
      const ctx = await browser.newContext({
        viewport: { width: 1280, height: 720 },
        locale: "es-ES",
        timezoneId: "Europe/Madrid",
        reducedMotion: "reduce",
      });
      const page = await ctx.newPage();
      const t = attachTrackers(page);
      await setup(page);
      await page.goto(url, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(waitMs);
      const extra = afterLoad ? await afterLoad(page) : {};
      const snap = await page.evaluate(() => ({
        bodyText: document.body.innerText.replace(/\s+/g, " ").trim().slice(0, 350),
        alerts: [...document.querySelectorAll('[role="alert"]')].map((e) => e.textContent.trim()),
        crStatus: document.querySelector(".cr-page")?.getAttribute("data-cr-status") ?? null,
        yearStatus: document.querySelector(".hiw-page")?.getAttribute("data-year-status") ?? null,
        hiwStatus: document.querySelector(".hiw-page")?.getAttribute("data-hiw-status") ?? null,
        runStatus: document.querySelector(".scene")?.getAttribute("data-run-status") ?? null,
        sceneQuality: document.querySelector(".scene")?.getAttribute("data-scene-quality") ?? null,
      }));
      results.push({
        name,
        url,
        finalUrl: page.url().replace("http://127.0.0.1:4173", ""),
        ...snap,
        ...extra,
        consoleErrors: t.consoleErrors,
        pageErrors: t.pageErrors,
        httpErrors: t.httpErrors,
      });
      await ctx.close();
    }

    await runCase("1a_year_404_historico", "/historico", async (p) => {
      await stubLiveRuns(p);
      await p.route("**/runs/year.json", (r) => r.fulfill({ status: 404 }));
    });
    await runCase("1b_year_404_cierre", "/planta?paso=cierre", async (p) => {
      await stubLiveRuns(p);
      await p.route("**/runs/year.json", (r) => r.fulfill({ status: 404 }));
    });
    await runCase("2_capture_404_historico", "/historico", async (p) => {
      await stubLiveRuns(p);
      await p.route("**/runs/capture_prices.json", (r) => r.fulfill({ status: 404 }));
    });
    await runCase("3_sensitivity_404_historico", "/historico", async (p) => {
      await stubLiveRuns(p);
      await p.route("**/runs/bess_sensitivity.json", (r) => r.fulfill({ status: 404 }));
    });
    for (const rPath of ["/planta", "/operacion", "/historico", "/como-esta-hecho"]) {
      await runCase(`4_registry_404_${rPath.slice(1)}`, rPath, async (p) => {
        await stubLiveRuns(p);
        await p.route("**/registry/registry.json", (r) => r.fulfill({ status: 404 }));
      });
    }
    await runCase("5a_bad_schema_year", "/historico", async (p) => {
      await stubLiveRuns(p);
      await p.route("**/runs/year.json", (r) => r.fulfill({ json: { schema_version: 999 } }));
    });
    await runCase("5b_bad_schema_manifest", "/planta?paso=1", async (p) => {
      await stubLiveRuns(p);
      await p.route("**/runs/2026-05-26.manifest.json", (r) => r.fulfill({ json: { schema_version: 999 } }));
    });

    const realManifest = JSON.parse(readFileSync(path.join(PUBLIC_RUNS, `${PUBLISHED}.manifest.json`), "utf8")) as Record<
      string,
      unknown
    >;
    await runCase("6a_hash_mismatch_planta", "/planta?paso=1", async (p) => {
      await stubLiveRuns(p);
      await p.route("**/runs/2026-05-26.manifest.json", (r) =>
        r.fulfill({ json: { ...realManifest, registry_hash: "deadbeef" } }),
      );
    });
    await runCase("6b_hash_mismatch_operacion", "/operacion?day=extreme", async (p) => {
      await stubLiveRuns(p);
      await p.route("**/runs/2026-05-26.manifest.json", (r) =>
        r.fulfill({ json: { ...realManifest, registry_hash: "deadbeef" } }),
      );
    });
    await runCase("7a_live_404", "/operacion", async (p) => {
      await p.route("**/live-runs/**", (r) => r.fulfill({ status: 404 }));
      await p.route("**/live-test/**", (r) => r.fulfill({ status: 404 }));
    });
    await runCase("7b_live_abort", "/operacion", async (p) => {
      await p.route("**/live-runs/**", (r) => r.abort("failed"));
      await p.route("**/live-test/**", (r) => r.abort("failed"));
    });
    await runCase(
      "7c_live_slow_20s",
      "/operacion",
      async (p) => {
        const delayHandler = async (r: import("@playwright/test").Route) => {
          await new Promise((res) => setTimeout(res, 20_000));
          await r.abort("timedout");
        };
        await p.route("**/live-runs/**", delayHandler);
        await p.route("**/live-test/**", delayHandler);
      },
      6_000,
    );
    await runCase(
      "8a_redata_abort",
      "/operacion",
      async (p) => {
        await stubTodayRun(p, "2026-05-26T14:30:00Z", "2026-05-26T14:15:00Z");
        await p.route("**/apidatos.ree.es/**", (r) => r.abort("failed"));
      },
      2_000,
      async (p) => ({
        activeDay: await p.locator('.cr-day-tab[aria-pressed="true"]').getAttribute("data-day").catch(() => null),
        redataNote: await p.locator(".cr-trends__note").innerText().catch(() => null),
      }),
    );
    await runCase(
      "8b_redata_429",
      "/operacion",
      async (p) => {
        await stubTodayRun(p, "2026-05-26T14:30:00Z", "2026-05-26T14:15:00Z");
        await p.route("**/apidatos.ree.es/**", (r) => r.fulfill({ status: 429 }));
      },
      2_000,
      async (p) => ({
        activeDay: await p.locator('.cr-day-tab[aria-pressed="true"]').getAttribute("data-day").catch(() => null),
        redataNote: await p.locator(".cr-trends__note").innerText().catch(() => null),
      }),
    );
    await runCase("9a_video_fallback_param", "/planta?paso=1&quality=video", async (p) => {
      await stubLiveRuns(p);
    });
    await runCase(
      "9b_webgl_context_lost",
      "/planta?paso=1",
      async (p) => {
        await stubLiveRuns(p);
      },
      2_500,
      async (p) => {
        await p.evaluate(() => {
          const canvas = document.querySelector(".scene canvas");
          if (canvas instanceof HTMLCanvasElement) {
            const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
            gl?.getExtension("WEBGL_lose_context")?.loseContext();
          }
        });
        await p.waitForTimeout(800);
        return {
          videoFallbackCount: await p.locator("video").count(),
          sceneQualityAfterLoss: await p.locator(".scene").getAttribute("data-scene-quality"),
        };
      },
    );
    await runCase(
      "10_reload_mid_flight",
      "/planta?paso=1",
      async (p) => {
        await stubLiveRuns(p);
      },
      1_500,
      async (p) => {
        await p.locator(".ruler__mark").nth(2).click();
        await p.waitForTimeout(150);
        await p.reload({ waitUntil: "domcontentloaded" });
        await p.waitForTimeout(1_000);
        return {
          urlAfterReload: p.url().replace("http://127.0.0.1:4173", ""),
          activeTitle: await p.locator(".story--active .story__title").innerText().catch(() => ""),
        };
      },
    );
    await runCase("11a_bad_params_planta", "/planta?paso=99&t=99:99&eq=<script>&cf=2", async (p) => {
      await stubLiveRuns(p);
    });
    await runCase("11b_bad_params_operacion", "/operacion?day=invalido&t=xx", async (p) => {
      await stubLiveRuns(p);
    });
    await runCase("11c_bad_params_historico", "/historico?tab=invalido", async (p) => {
      await stubLiveRuns(p);
    });

    writeFileSync(path.join(OUT_DIR, "edges.json"), JSON.stringify(results, null, 2) + "\n", "utf8");
  });
});
