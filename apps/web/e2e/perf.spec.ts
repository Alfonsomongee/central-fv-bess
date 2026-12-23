import { expect, test } from "@playwright/test";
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

test.describe("Block D performance, network hygiene, fonts, idle WebGL and desktop vitals", () => {
  test("non-3D views do not fetch layout, equipment, 3D chunks or Parquet manifests; grid annex skips year.json", async ({
    page,
  }) => {
    await stubLiveRuns(page);
    await stubRedata(page);

    const requested: string[] = [];
    page.on("request", (req) => {
      requested.push(new URL(req.url()).pathname);
    });

    const reset = () => {
      requested.length = 0;
    };

    reset();
    await page.goto("/operacion", { waitUntil: "networkidle" });
    await expect(page.locator('[data-cr-status="ready"]')).toBeVisible();
    expect(requested.some((p) => p.endsWith("/layout.json"))).toBe(false);
    expect(requested.some((p) => p.endsWith("/equipment.json"))).toBe(false);
    expect(requested.some((p) => /\/assets\/(three|PlantScene)-.*\.js$/.test(p))).toBe(false);

    reset();
    await page.goto("/historico", { waitUntil: "networkidle" });
    await expect(page.locator('[data-year-status="ready"]')).toBeVisible();
    expect(requested.some((p) => p.endsWith("/layout.json"))).toBe(false);
    expect(requested.some((p) => p.endsWith("/equipment.json"))).toBe(false);
    expect(requested.some((p) => /\/assets\/(three|PlantScene)-.*\.js$/.test(p))).toBe(false);

    reset();
    await page.goto("/como-esta-hecho", { waitUntil: "networkidle" });
    await expect(page.locator('[data-hiw-status="ready"]')).toBeVisible();
    expect(requested.some((p) => p.endsWith("/layout.json"))).toBe(false);
    expect(requested.some((p) => p.endsWith("/equipment.json"))).toBe(false);
    expect(requested.some((p) => p.endsWith(".parquet"))).toBe(false);
    expect(requested.some((p) => /\/assets\/(three|PlantScene)-.*\.js$/.test(p))).toBe(false);

    reset();
    await page.goto("/planta?anexo=red", { waitUntil: "networkidle" });
    await expect(page.locator(".event-panel")).toBeVisible();
    expect(requested.some((p) => p.endsWith("/year.json"))).toBe(false);
  });

  test("the year of the closing is read ahead once the scene is up, but not when saving data", async ({ browser }) => {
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
      await expect(page.locator('.scene[data-frame-ready="true"]')).toBeVisible({ timeout: 60_000 });
      if (saveData) await page.waitForLoadState("networkidle");
      await expect.poll(() => years.length, { message: `saveData ${String(saveData)}` }).toBe(saveData ? 0 : 1);
      await page.close();
    }
  });

  test("primary variable font is preloaded in head and downloaded only once", async ({ page }) => {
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

  test("scene stays completely idle at rest with frameloop=demand (0 draw calls in 3 s)", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as {
        __vegaDrawCalls?: number;
        __vegaClears?: number;
      };
      w.__vegaDrawCalls = 0;
      w.__vegaClears = 0;
      const proto = WebGL2RenderingContext.prototype as unknown as Record<
        string,
        ((this: unknown, ...args: unknown[]) => unknown) | undefined
      >;
      for (const key of ["drawElements", "drawElementsInstanced", "drawArrays", "clear"]) {
        const orig = proto[key];
        if (typeof orig !== "function") continue;
        proto[key] = function (this: unknown, ...args: unknown[]) {
          if (key === "clear") w.__vegaClears = (w.__vegaClears ?? 0) + 1;
          else w.__vegaDrawCalls = (w.__vegaDrawCalls ?? 0) + 1;
          return orig.apply(this, args);
        };
      }
    });

    await page.setViewportSize(DESKTOP_VIEWPORT);
    await page.goto("/planta?paso=1", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.scene[data-frame-ready="true"]')).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(1500);
    await page.evaluate(() => {
      const w = window as unknown as { __vegaDrawCalls?: number; __vegaClears?: number };
      w.__vegaDrawCalls = 0;
      w.__vegaClears = 0;
    });
    await page.waitForTimeout(3000);
    const idleCounts = await page.evaluate(() => {
      const w = window as unknown as { __vegaDrawCalls?: number; __vegaClears?: number };
      return { draws: w.__vegaDrawCalls ?? 0, clears: w.__vegaClears ?? 0 };
    });
    expect(idleCounts).toEqual({ draws: 0, clears: 0 });
  });

  test("the shaders compiled before the plant is shown are the ones that draw it", async ({ page }) => {
    await page.addInitScript(() => {
      const kinds = new Set<string>();
      const original = Reflect.get(WebGL2RenderingContext.prototype, "shaderSource") as (...args: unknown[]) => void;
      Reflect.set(WebGL2RenderingContext.prototype, "shaderSource", function (this: unknown, ...args: unknown[]) {
        for (const [, kind] of String(args[1]).matchAll(/#define (SHADOWMAP_TYPE_\w+)/g)) if (kind) kinds.add(kind);
        original.apply(this, args);
      });
      Object.assign(window, { shadowKinds: kinds });
    });
    await stubLiveRuns(page);
    await page.goto("/planta?paso=2");
    await expect(page.locator('.scene[data-frame-ready="true"]')).toBeVisible({ timeout: 90_000 });
    // Two kinds of shadow mean two sets of shaders: one compiled for nothing and one while the page waits.
    const kinds = await page.evaluate(() => [...(window as unknown as { shadowKinds: Set<string> }).shadowKinds]);
    expect(kinds).toHaveLength(1);
  });

  test("mobile (390x844, quality=low) preloads the 9 base GLBs in parallel and skips tracker-pile.glb", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await stubLiveRuns(page);
    await stubRedata(page);

    const requestedGlbs: string[] = [];
    page.on("request", (req) => {
      const p = new URL(req.url()).pathname;
      if (p.endsWith(".glb")) requestedGlbs.push(p);
    });

    await page.goto("/planta", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.scene[data-scene-quality="low"][data-frame-ready="true"]')).toBeVisible({
      timeout: 30_000,
    });

    expect(requestedGlbs.some((p) => p.endsWith("/tracker-pile.glb"))).toBe(false);
    expect(requestedGlbs).toHaveLength(9);

    const glbTimings = await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .filter((e): e is PerformanceResourceTiming => e.name.endsWith(".glb"))
        .map((e) => ({ name: new URL(e.name).pathname, startTime: e.startTime })),
    );
    expect(glbTimings.some((g) => g.name.endsWith("/tracker-pile.glb"))).toBe(false);
    expect(glbTimings).toHaveLength(9);
    const starts = glbTimings.map((g) => g.startTime);
    expect(Math.max(...starts) - Math.min(...starts), "parallel GLB preload spread (ms)").toBeLessThan(400);
  });

  for (const route of DESKTOP_ROUTES) {
    test(`desktop CLS <= 0.1 and LCP <= 2.5 s on ${route}`, async ({ page }) => {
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
