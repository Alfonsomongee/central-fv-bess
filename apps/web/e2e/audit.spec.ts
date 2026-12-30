/**
 * Every page at every size, as a first visit finds it: nothing fails, nothing is asked for twice, nothing is cut
 * and the notice of the fictional plant is on screen. Each fault is told with its page.
 */
import { expect, test } from "@playwright/test";
import { withoutScene } from "./device";
import { stubLiveRuns, stubRedata } from "./liveRuns";

const ROUTES = [
  { path: "/", ready: ".cover__plot" },
  { path: "/?suelta=20:45", ready: ".cover__basis" },
  { path: "/planta?paso=1", ready: ".beat[data-active] .beat__figure" },
  { path: "/planta?paso=cierre", ready: ".beat[data-active] .beat__link--main" },
  { path: "/planta?anexo=red", ready: ".event-panel" },
  { path: "/operacion", ready: '.cr-page[data-cr-status="ready"]' },
  { path: "/historico", ready: '.hiw-page[data-year-status="ready"]' },
  { path: "/como-esta-hecho", ready: '.hiw-page[data-hiw-status="ready"]' },
  { path: "/no-existe", ready: '[data-not-found="true"]' },
] as const;

test.use({ reducedMotion: "reduce" });

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
]) {
  test(`every page is whole at ${String(viewport.width)}×${String(viewport.height)}, in Spanish and in English`, async ({ browser }) => {
    test.setTimeout(240_000);
    const faults: Record<string, string[]> = {};
    for (const { path, ready } of ROUTES) {
      for (const url of [path, path === "/" ? "/en" : `/en${path}`]) {
        // A new context each time: a first visit has nothing in its cache.
        const context = await browser.newContext({ viewport, locale: "es-ES", timezoneId: "Europe/Madrid", reducedMotion: "reduce" });
        const page = await context.newPage();
        const found: string[] = [];
        const asked = new Map<string, number>();
        page.on("console", (message) => {
          if (["error", "warning"].includes(message.type())) found.push(`console: ${message.text()}`);
        });
        page.on("pageerror", (error) => found.push(`exception: ${error.message}`));
        page.on("response", (response) => {
          if (response.status() >= 400) found.push(`HTTP ${String(response.status())}: ${response.url()}`);
        });
        page.on("request", (request) => {
          // The recorded video is read in pieces.
          if (request.resourceType() !== "media") asked.set(request.url(), (asked.get(request.url()) ?? 0) + 1);
        });
        await withoutScene(page);
        await stubLiveRuns(page);
        await stubRedata(page);
        await page.goto(url, { waitUntil: "networkidle" });
        await expect(page.locator(ready).first(), url).toBeVisible();
        await page.evaluate(() => document.fonts.ready);

        for (const [address, times] of asked) if (times > 1) found.push(`asked ${String(times)} times: ${address}`);
        found.push(
          ...(await page.evaluate(() => {
            const out: string[] = [];
            const visible = (el: Element): boolean => el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && el.getBoundingClientRect().width > 1;
            const notice = document.querySelector(".topbar__disclaimer")?.getBoundingClientRect();
            if (!notice || notice.width === 0 || notice.right > innerWidth + 1 || notice.bottom > innerHeight + 1) out.push("the notice of the fictional plant is not on screen");
            const levels = [...document.querySelectorAll("h1, h2, h3, h4, h5, h6")].filter((h) => h.checkVisibility({ visibilityProperty: true })).map((h) => Number(h.tagName.slice(1)));
            if (levels.filter((l) => l === 1).length !== 1) out.push(`${String(levels.filter((l) => l === 1).length)} h1`);
            levels.forEach((level, i) => {
              if (level - (levels[i - 1] ?? 0) > 1 && i > 0) out.push(`heading jumps from h${String(levels[i - 1])} to h${String(level)}`);
            });
            for (const el of document.querySelectorAll<HTMLElement>("p, h1, h2, h3, dt, dd, button, a, span, li")) {
              const style = getComputedStyle(el);
              if (!visible(el) || style.overflowX === "visible" || style.overflowX === "auto" || el.closest(".sr-only")) continue;
              if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2) out.push(`cut: ${el.tagName}.${el.className} «${el.textContent.trim().slice(0, 40)}»`);
            }
            return out;
          })),
        );
        if (found.length > 0) faults[url] = [...new Set(found)];
        await context.close();
      }
    }
    expect(faults).toEqual({});
  });
}
