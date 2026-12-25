import { expect, test } from "@playwright/test";
import { smallPhone, withoutScene } from "./device";
import { stubLiveRuns, stubRedata } from "./liveRuns";

const DESKTOP_VIEWPORT = { width: 1440, height: 900 };
const DESKTOP_ROUTES = [
  "/",
  "/en",
  "/planta",
  "/en/planta",
  "/planta?anexo=red",
  "/en/planta?anexo=red",
  "/operacion",
  "/en/operacion",
  "/sala-de-control",
  "/en/sala-de-control",
  "/historico",
  "/en/historico",
  "/un-ano",
  "/en/un-ano",
  "/como-esta-hecho",
  "/en/como-esta-hecho",
] as const;

test.use({ reducedMotion: "reduce" });

test.describe("Block D performance, network hygiene, fonts, shaders, models and desktop vitals", () => {
  test("pages without a scene fetch no 3D code, no models and no ground; grid annex skips year.json", async ({ page }) => {
    await withoutScene(page);
    await stubLiveRuns(page);
    await stubRedata(page);

    const requested: string[] = [];
    page.on("request", (req) => {
      requested.push(new URL(req.url()).pathname);
    });

    const reset = () => {
      requested.length = 0;
    };

    const threeD = (): string[] =>
      requested.filter((p) => /\/assets\/(three|PlantStage|YearStage)-.*\.js$/.test(p) || /\.(glb|ktx2)$/.test(p) || p.startsWith("/place/"));

    for (const [url, ready] of [
      ["/", ".cover__enter"],
      ["/planta", ".beat[data-active] .beat__figure"],
      ["/operacion", '[data-cr-status="ready"]'],
      ["/historico", '[data-year-status="ready"]'],
    ] as const) {
      reset();
      await page.goto(url, { waitUntil: "networkidle" });
      await expect(page.locator(ready)).toBeVisible();
      expect(threeD(), url).toEqual([]);
    }

    reset();
    await page.goto("/como-esta-hecho", { waitUntil: "networkidle" });
    await expect(page.locator('[data-hiw-status="ready"]')).toBeVisible();
    expect(requested.some((p) => p.endsWith("/layout.json"))).toBe(false);
    expect(requested.some((p) => p.endsWith("/equipment.json"))).toBe(false);
    expect(requested.some((p) => p.endsWith(".parquet"))).toBe(false);
    expect(threeD()).toEqual([]);

    reset();
    await page.goto("/planta?anexo=red", { waitUntil: "networkidle" });
    await expect(page.locator(".event-panel")).toBeVisible();
    expect(requested.some((p) => p.endsWith("/year.json"))).toBe(false);
  });

  test("the year of the closing is read ahead once the scene is up, but not when saving data", async ({ browser }) => {
    test.setTimeout(240_000);
    for (const saveData of [false, true]) {
      const page = await browser.newPage({ viewport: DESKTOP_VIEWPORT });
      await page.addInitScript((value) => {
        Object.defineProperty(navigator, "connection", { value: { saveData: value } });
      }, saveData);
      await stubLiveRuns(page);
      await stubRedata(page);
      const years: string[] = [];
      page.on("request", (request) => {
        if (request.url().endsWith("/year.json")) years.push(request.url());
      });
      await page.goto("/planta?paso=1&quality=low");
      await expect(page.locator('.scene[data-frame-ready="true"]')).toBeVisible({ timeout: 120_000 });
      if (saveData) await page.waitForLoadState("networkidle");
      await expect.poll(() => years.length, { message: `saveData ${String(saveData)}` }).toBe(saveData ? 0 : 1);
      await page.close();
    }
  });

  test("primary variable font is preloaded in head and downloaded only once", async ({ page }) => {
    await withoutScene(page);
    const fontRequests: string[] = [];
    page.on("request", (req) => {
      const p = new URL(req.url()).pathname;
      if (p.endsWith(".woff2")) fontRequests.push(p);
    });

    await page.goto("/", { waitUntil: "networkidle" });
    const preloads = await page.evaluate(() =>
      [...document.head.querySelectorAll<HTMLLinkElement>('link[rel="preload"][as="font"]')].map((el) => ({
        href: el.getAttribute("href") ?? "",
        type: el.getAttribute("type") ?? "",
        crossorigin: el.getAttribute("crossorigin"),
      })),
    );
    expect(preloads.length).toBeGreaterThanOrEqual(1);
    expect(preloads.some((p) => /^\/assets\/archivo-.*\.woff2$/.test(p.href) && p.type === "font/woff2" && p.crossorigin !== null)).toBe(
      true,
    );
    expect(fontRequests).toHaveLength(1);
  });

  test("another hour of the day needs no new shaders once the plant is furnished", async ({ page }) => {
    test.setTimeout(240_000);
    await page.addInitScript(() => {
      const w = Object.assign(window, { linked: 0 });
      const link = Reflect.get(WebGL2RenderingContext.prototype, "linkProgram") as (...args: unknown[]) => void;
      WebGL2RenderingContext.prototype.linkProgram = function (this: WebGL2RenderingContext, program: WebGLProgram) {
        w.linked += 1;
        link.apply(this, [program]);
      };
    });
    await stubLiveRuns(page);
    await page.goto("/planta?paso=2&quality=low&gpu=webgl");
    await expect(page.locator(".scene canvas[data-furnished]")).toBeVisible({ timeout: 180_000 });
    const linked = (): Promise<number> => page.evaluate(() => (window as unknown as { linked: number }).linked);
    const before = await linked();
    expect(before, "programs of the scene").toBeGreaterThan(0);
    // A shader compiled for a new hour would stop the picture in the middle of the day.
    for (const mark of [0, 2]) {
      await page.locator(".ruler__mark").nth(mark).click();
      await page.waitForTimeout(3000);
    }
    expect(await linked()).toBe(before);
  });

  test("a phone asks for the models of the plant once, together, and leaves the interior for later", async ({ page }) => {
    test.setTimeout(180_000);
    await smallPhone(page);
    await stubLiveRuns(page);
    await stubRedata(page);

    const requested: string[] = [];
    page.on("request", (req) => {
      const p = new URL(req.url()).pathname;
      if (p.endsWith(".glb")) requested.push(p);
    });

    await page.goto("/planta", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.scene[data-scene-quality="low"][data-frame-ready="true"]')).toBeVisible({ timeout: 120_000 });

    const equipment = requested.filter((p) => p.startsWith("/assets/equipment/"));
    expect(new Set(requested).size, "no model twice").toBe(requested.length);
    expect(equipment).toHaveLength(11);
    expect(equipment.some((p) => p.endsWith("/bess-cutaway.glb"))).toBe(false);

    const starts = await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .filter((e) => e.name.includes("/assets/equipment/") && e.name.endsWith(".glb"))
        .map((e) => e.startTime),
    );
    expect(starts).toHaveLength(11);
    expect(Math.max(...starts) - Math.min(...starts), "spread of the requests (ms)").toBeLessThan(400);
  });

  for (const route of DESKTOP_ROUTES) {
    test(`desktop CLS <= 0.1 and LCP <= 2.5 s on ${route}`, async ({ page }) => {
      await withoutScene(page);
      await page.setViewportSize(DESKTOP_VIEWPORT);
      await stubLiveRuns(page);
      await stubRedata(page);
      await page.addInitScript(() => {
        const w = window as unknown as { __perfCls?: number; __perfLcp?: number };
        w.__perfCls = 0;
        w.__perfLcp = 0;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            const shift = entry as PerformanceEntry & { hadRecentInput?: boolean; value?: number };
            if (!shift.hadRecentInput) w.__perfCls = (w.__perfCls ?? 0) + (shift.value ?? 0);
          }
        }).observe({ type: "layout-shift", buffered: true });
        new PerformanceObserver((list) => {
          const last = list.getEntries().at(-1);
          if (last) w.__perfLcp = last.startTime;
        }).observe({ type: "largest-contentful-paint", buffered: true });
      });

      await page.goto(route, { waitUntil: "networkidle" });
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator(".view-loading:not(.grid-services *)")).toHaveCount(0, { timeout: 10_000 });
      await page.waitForTimeout(400);
      const metrics = await page.evaluate(() => {
        const w = window as unknown as { __perfCls?: number; __perfLcp?: number };
        return {
          cls: Number((w.__perfCls ?? 0).toFixed(4)),
          lcpMs: Math.round(w.__perfLcp ?? 0),
        };
      });
      expect(metrics.cls, `CLS on ${route}`).toBeLessThanOrEqual(0.1);
      expect(metrics.lcpMs, `LCP on ${route}`).toBeLessThanOrEqual(2500);
    });
  }
});
