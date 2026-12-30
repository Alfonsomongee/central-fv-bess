import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { withoutScene } from "./device";
import { PUBLIC_RUNS, PUBLISHED, stubLiveRuns, stubRedata, stubTodayRun } from "./liveRuns";

interface CspViolationRecord {
  directive: string;
  blocked: string;
  source: string;
}

function readVercelCsp(): string {
  const raw = JSON.parse(readFileSync(path.join(import.meta.dirname, "..", "vercel.json"), "utf8")) as {
    headers?: { source: string; headers: { key: string; value: string }[] }[];
  };
  const global = raw.headers?.find((r) => r.source === "/(.*)");
  const csp = global?.headers.find((h) => h.key === "Content-Security-Policy")?.value;
  if (!csp) throw new Error("Content-Security-Policy missing in vercel.json");
  return csp;
}

test.use({ reducedMotion: "reduce" });

// Tests of the scene ask for it with an explicit level, which wins over the card.
test.beforeEach(async ({ page }) => {
  await withoutScene(page);
});

/** Whether the middle of the element is what the reader sees there, and not a panel drawn over it. */
async function isUncovered(element: Locator): Promise<boolean> {
  return element.evaluate((el) => {
    const { left, top, width, height } = el.getBoundingClientRect();
    return document.elementsFromPoint(left + width / 2, top + height / 2)[0] === el;
  });
}

function trackConsoleErrors(page: Page, ignoreNetworkResource = false): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    if (ignoreNetworkResource && text.includes("Failed to load resource")) return;
    errors.push(`console.error: ${text}`);
  });
  return errors;
}

test.describe("Block A resilience, error boundaries, degraded states and 404", () => {
  test("missing year.json on /historico shows explicit error with reload/home actions and recovers cleanly", async ({
    page,
  }) => {
    await stubLiveRuns(page);
    const errors = trackConsoleErrors(page, true);
    let blockYear = true;
    await page.route("**/runs/year.json", async (route) => {
      if (blockYear) return route.fulfill({ status: 404 });
      return route.continue();
    });

    await page.goto("/historico", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.hiw-page[data-year-status="error"]')).toBeVisible();
    await expect(page.locator('.run-error[role="alert"]')).toBeVisible();
    await expect(page.locator(".topbar__disclaimer")).toContainText("ficticia");
    await expect(page.getByRole("button", { name: "Volver a cargar" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Ir al inicio" })).toBeVisible();
    expect(errors).toEqual([]);

    blockYear = false;
    await page.getByRole("button", { name: "Volver a cargar" }).click();
    await expect(page.locator('.hiw-page[data-year-status="ready"]')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("missing optional annual JSONs show degraded note without breaking /historico", async ({ page }) => {
    await stubLiveRuns(page);
    const errors = trackConsoleErrors(page, true);
    await page.route("**/runs/capture_prices.json", (route) => route.fulfill({ status: 404 }));
    await page.route("**/runs/bess_sensitivity.json", (route) => route.fulfill({ status: 404 }));

    await page.goto("/historico", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.hiw-page[data-year-status="ready"]')).toBeVisible();
    await expect(page.getByTestId("year-optional-error")).toHaveCount(2);
    expect(errors).toEqual([]);
  });

  for (const part of [
    {
      name: "the sources of a step",
      url: "/planta?paso=2",
      files: ["**/runs/trace.json"],
      open: "Fuentes de estas cifras",
      failed: "#plinth-sources",
      loaded: "#plinth-sources .sources__link",
    },
    {
      name: "the year of the closing",
      url: "/planta?paso=cierre",
      files: ["**/runs/year.json"],
      failed: ".beat[data-active] .beat__body",
      loaded: ".beat[data-active] .bands__added dd, .beat[data-active] .beat__number",
    },
    {
      name: "the bibliography",
      url: "/como-esta-hecho",
      files: ["**/bibliography/bibliography.json"],
      failed: 'section[aria-labelledby="hiw-bibliography"]',
      loaded: ".hiw-bib li",
    },
    {
      name: "the captured price",
      url: "/historico",
      files: ["**/runs/capture_prices.json"],
      failed: 'section[aria-labelledby="year-capture-unavailable"]',
      loaded: "#year-capture",
    },
    {
      name: "the sizing of the battery",
      url: "/historico",
      files: ["**/runs/bess_sensitivity.json"],
      failed: 'section[aria-labelledby="year-sizing-unavailable"]',
      loaded: "#year-sizing",
    },
  ]) {
    test(`${part.name} can be asked for again without loading the page again`, async ({ page }) => {
      // A reader who saves data gets nothing read ahead: only the button can ask again.
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "connection", { value: { saveData: true } });
      });
      await stubLiveRuns(page);
      for (const file of part.files) await page.route(file, (route) => route.fulfill({ status: 404 }));
      await page.goto(part.url, { waitUntil: "domcontentloaded" });
      if (part.open !== undefined) {
        await page.locator(".beat[data-active]").getByRole("button", { name: part.open }).click();
      }
      const retry = page.locator(part.failed).getByRole("button", { name: "Volver a cargar" });
      await expect(retry).toBeVisible();
      await page.evaluate(() => Object.assign(window, { samePage: true }));
      for (const file of part.files) await page.unroute(file);
      await retry.click();
      await expect(page.locator(part.loaded).first()).toBeVisible();
      expect(await page.evaluate(() => "samePage" in window)).toBe(true);
    });
  }

  test("missing registry.json on every view shows explicit error with recovery actions and disclaimer", async ({
    page,
  }) => {
    await stubLiveRuns(page);
    for (const url of ["/planta", "/operacion", "/historico", "/como-esta-hecho"]) {
      const pageErrors: string[] = [];
      const onPageErr = (e: Error) => pageErrors.push(e.message);
      page.on("pageerror", onPageErr);
      await page.route("**/registry/registry.json", (route) => route.fulfill({ status: 404 }));

      await page.goto(url, { waitUntil: "domcontentloaded" });
      await expect(page.locator('.run-error[role="alert"]')).toBeVisible();
      await expect(page.locator(".topbar__disclaimer")).toBeVisible();
      await expect(page.getByRole("button", { name: "Volver a cargar" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Ir al inicio" })).toBeVisible();
      expect(pageErrors, url).toEqual([]);

      page.off("pageerror", onPageErr);
      await page.unroute("**/registry/registry.json");
    }
  });

  test("malformed schema in year.json or live-runs index is rejected safely", async ({ page }) => {
    await stubLiveRuns(page);
    const errors = trackConsoleErrors(page, true);
    await page.route("**/runs/year.json", (route) =>
      route.fulfill({ json: { schema_version: 99, manifest: {}, dates: [], days: {} } }),
    );
    await page.goto("/historico", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.hiw-page[data-year-status="error"]')).toBeVisible();
    await expect(page.locator('.run-error[role="alert"]')).toBeVisible();
    expect(errors).toEqual([]);

    await page.unrouteAll({ behavior: "wait" });
    await page.route("**/live-runs/**", (route) =>
      route.fulfill({ json: { schema_version: 99, generated_utc: "2026-12-10T00:00:00Z", runs: [] } }),
    );
    await page.goto("/operacion", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
    await expect(page.getByTestId("cr-live-degraded")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("a network failure on /operacion is retried without loading the page again", async ({ page }) => {
    await stubLiveRuns(page);
    for (const file of ["**/registry/registry.json", "**/topology/topology.json", `**/runs/${PUBLISHED}.parquet`]) {
      await page.route(file, (route) => route.fulfill({ status: 404 }));
      await page.goto("/operacion", { waitUntil: "domcontentloaded" });
      const retry = page.locator('.run-error[role="alert"]').getByRole("button", { name: "Volver a cargar" });
      await expect(retry, file).toBeVisible();
      await page.evaluate(() => {
        document.documentElement.dataset.visit = "same";
      });
      // It keeps failing: the notice comes back, with its button.
      await retry.click();
      await expect(retry, file).toBeVisible();
      await page.unroute(file);
      await retry.click();
      await expect(page.locator('.cr-page[data-cr-status="ready"] .now'), file).toBeVisible();
      await expect(page.locator(".run-error"), file).toHaveCount(0);
      await expect(page.locator("html"), file).toHaveAttribute("data-visit", "same");
    }
  });

  test("a day whose files do not fit together loads the page again, for the new version", async ({ page }) => {
    await stubLiveRuns(page);
    const manifest = JSON.parse(readFileSync(path.join(PUBLIC_RUNS, `${PUBLISHED}.manifest.json`), "utf8")) as Record<string, unknown>;
    const address = `**/runs/${PUBLISHED}.manifest.json`;
    await page.route(address, (route) => route.fulfill({ json: { ...manifest, registry_hash: "000000000000" } }));
    await page.goto("/operacion", { waitUntil: "domcontentloaded" });
    const alert = page.locator('.run-error[role="alert"]');
    await expect(alert).toContainText("versión del registro");
    await page.unroute(address);
    const again = page.waitForEvent("load");
    await alert.getByRole("button", { name: "Volver a cargar" }).click();
    await again;
    await expect(page.locator('.cr-page[data-cr-status="ready"] .now')).toBeVisible();
  });

  test("/operacion says why the scene is not there, in both languages", async ({ page }) => {
    await stubLiveRuns(page);
    for (const [url, text] of [
      ["/operacion?quality=video", "no dibuja la escena 3D"],
      ["/en/operacion?quality=video", "does not draw the 3D scene"],
    ] as const) {
      await page.goto(url, { waitUntil: "domcontentloaded" });
      await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
      const why = page.getByRole("status").filter({ has: page.getByTestId("scene-unavailable") });
      await expect(why).toBeVisible();
      await expect(why).toContainText(text);
      await expect(page.locator(".now__scene")).toHaveCount(0);
    }
  });

  test("registry_hash mismatch in run manifest blocks mixed figures on /planta and /operacion", async ({ page }) => {
    await stubLiveRuns(page);
    const mf = JSON.parse(readFileSync(path.join(PUBLIC_RUNS, `${PUBLISHED}.manifest.json`), "utf8")) as Record<
      string,
      unknown
    >;
    await page.route(`**/runs/${PUBLISHED}.manifest.json`, (route) =>
      route.fulfill({ json: { ...mf, registry_hash: "000000000000" } }),
    );

    await page.goto("/planta", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.run-error[role="alert"]')).toContainText("versión del registro");

    await page.goto("/operacion", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.cr-page[data-cr-status="error"]')).toBeVisible();
    await expect(page.locator('.run-error[role="alert"]')).toContainText("versión del registro");
    await expect(page.getByTestId("cr-day-note")).toHaveCount(0);
  });

  test("/operacion announces live-runs failure (404, abort, slow timeout) and stale today run without double Parquet fetch", async ({
    page,
  }) => {
    // 1. 404 on live-runs without ?day= -> explicit degraded banner + footer note
    await page.route("**/live-runs/**", (route) => route.fulfill({ status: 404 }));
    await page.goto("/operacion", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
    await expect(page.getByTestId("cr-live-degraded")).toContainText("live-runs");
    await expect(page.getByTestId("cr-day-note")).toContainText("live-runs");

    // 2. Network abort on live-runs
    await page.unrouteAll({ behavior: "wait" });
    await page.route("**/live-runs/**", (route) => route.abort());
    await page.goto("/operacion", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
    await expect(page.getByTestId("cr-live-degraded")).toContainText("live-runs");

    // 3. Slow live-runs (20 s stall) times out in ~6 s + retry cleanly
    await page.unrouteAll({ behavior: "wait" });
    await page.route("**/live-runs/**", async (route) => {
      await new Promise((r) => setTimeout(r, 20_000));
      await route.abort().catch(() => {});
    });
    await page.goto("/operacion", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("cr-live-degraded")).toContainText("live-runs");

    // 4. Healthy today run: fetches only 1 Parquet (no double download) + flags stale date if clock is another day
    await page.unrouteAll({ behavior: "wait" });
    const parquetUrls: string[] = [];
    page.on("request", (req) => {
      if (new URL(req.url()).pathname.endsWith(".parquet")) parquetUrls.push(req.url());
    });
    await stubTodayRun(page, "2026-12-17T12:00:00Z", "2026-05-26T14:00:00Z");
    await page.goto("/operacion", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
    await expect(page.getByTestId("cr-live-degraded")).toContainText("26/05/2026");
    await expect(page.getByTestId("cr-day-note")).toContainText("Publicado el 26/05 a las");
    expect(parquetUrls.length).toBe(1);
    expect(parquetUrls[0]).toContain("today.parquet");
  });

  test("REData abort or HTTP 429 keeps /operacion ready with plant series and explicit note", async ({ page }) => {
    await stubTodayRun(page, "2026-05-26T14:30:00Z", "2026-05-26T14:00:00Z");
    await page.route("**/apidatos.ree.es/**", (route) => route.abort());

    await page.goto("/operacion?day=today", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
    await expect(page.getByTestId("cr-redata-note")).toContainText("Red Eléctrica (REData) no ha respondido");

    await page.unroute("**/apidatos.ree.es/**");
    await page.route("**/apidatos.ree.es/**", (route) => route.fulfill({ status: 429 }));
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
    await expect(page.getByTestId("cr-redata-note")).toContainText("muestran las curvas propias");
  });

  test("daily ledger reads live-runs history when Supabase returns 401 or is absent", async ({ page }) => {
    await stubLiveRuns(page);
    await page.route("**/rest/v1/daily_ledger**", (route) => route.fulfill({ status: 401 }));
    await page.route("**/history/daily-ledger.json", (route) =>
      route.fulfill({
        json: {
          schema_version: 1,
          updated_utc: "2026-12-13T07:05:00Z",
          rows: [
            {
              date_local: "2026-12-12",
              day_kind: "observed",
              pv_forecast_mwh: 410,
              pv_observed_mwh: 420,
              poi_export_mwh: 380,
              bess_charged_mwh: 260,
              bess_discharged_mwh: 220,
              bess_equivalent_cycles: 0.72,
              bess_aux_mwh: 9.5,
              bess_temp_cell_max_c: 29.4,
              price_min_eur_per_mwh: 25,
              price_mean_eur_per_mwh: 85,
              price_max_eur_per_mwh: 155,
              pv_only_revenue_eur: 29000,
              revenue_rules_eur: 41000,
              revenue_mpc_eur: 43000,
              revenue_perfect_eur: 45000,
              cycle_cost_eur: 1100,
              forecast_error_eur: 2000,
              registry_hash: "abc",
              engine_version: "0.1.0",
              weather_source: "Open-Meteo",
              updated_utc: "2026-12-13T07:05:00Z",
            },
          ],
        },
      }),
    );

    await page.goto("/historico?tab=diario", { waitUntil: "domcontentloaded" });
    await expect(page.locator("#ledger-title")).toBeVisible();
    await expect(page.locator(".history-panel__meta").first()).toContainText("live-runs");
    await expect(page.locator(".ledger-table tbody tr")).toHaveCount(1);
  });

  test("WebGL fallback and a lost context keep the plant visible without blank screen", async ({
    page,
  }) => {
    await stubLiveRuns(page);
    await page.goto("/planta?paso=2", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".scene__video")).toBeVisible();
    await expect(page.locator(".beat[data-active] .beat__figure")).toBeVisible();

    await page.goto("/planta?paso=2&quality=low", { waitUntil: "domcontentloaded" });
    await page.waitForSelector('.scene[data-frame-ready="true"]', { timeout: 120_000 });
    // The first loss starts the scene again: the tour goes on with a canvas that is not the lost one.
    await page.locator(".scene canvas").evaluate((canvas) => {
      canvas.dataset.lost = "true";
      canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    });
    await expect(page.locator(".scene canvas:not([data-lost])")).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('.scene[data-frame-ready="true"]')).toBeVisible({ timeout: 60_000 });
    await expect(page.locator(".scene__video")).toHaveCount(0);
    await expect(page.locator(".beat[data-active] .beat__figure")).toBeVisible();
  });

  for (const { name, breakScene } of [
    {
      name: "a renderer that cannot be made",
      // The device passes the capability check, and then refuses the context of the scene.
      breakScene: (page: Page) =>
        page.addInitScript(() => {
          const original = Reflect.get(HTMLCanvasElement.prototype, "getContext") as (...args: unknown[]) => unknown;
          Reflect.set(HTMLCanvasElement.prototype, "getContext", function (this: HTMLCanvasElement, ...args: unknown[]) {
            return args[0] === "webgpu" || (args[0] === "webgl2" && args[1] !== undefined) ? null : original.apply(this, args);
          });
        }),
    },
    {
      name: "a model of the plant that does not arrive",
      breakScene: (page: Page) => page.route("**/assets/**/*.glb", (route) => route.fulfill({ status: 404 })),
    },
  ]) {
    test(`${name} leaves the tour with the recorded view and a note`, async ({ page }) => {
      await stubLiveRuns(page);
      await breakScene(page);
      await page.goto("/planta?paso=2&quality=low", { waitUntil: "domcontentloaded" });
      const note = page.getByTestId("scene-render-fallback");
      await expect(note).toBeVisible({ timeout: 60_000 });
      expect(await isUncovered(note), "the note can be read").toBe(true);
      await expect(page.locator(".scene__video")).toBeVisible();
      await expect(page.locator(".beat[data-active] .beat__figure")).toBeVisible();
    });
  }

  for (const [device, viewport] of [
    ["a desktop", { width: 1280, height: 720 }],
    ["a phone", { width: 390, height: 844 }],
  ] as const) {
    test(`while the 3D scene is on its way, the tour on ${device} says so and can already be read`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await stubLiveRuns(page);
      const held: Route[] = [];
      await page.route("**/assets/**/*.glb", (route) => {
        held.push(route);
      });
      await page.goto("/planta?paso=2&quality=low", { waitUntil: "domcontentloaded" });
      const status = page.getByTestId("scene-loading");
      await expect(status).toBeVisible();
      expect(await isUncovered(status), "the status can be read").toBe(true);
      await expect(page.locator(".beat[data-active] .beat__figure")).toBeVisible();
      await page.unroute("**/assets/**/*.glb");
      await Promise.all(held.map((route) => route.continue()));
      await expect(page.locator('.scene[data-frame-ready="true"]')).toBeVisible({ timeout: 60_000 });
      await expect(status).toHaveCount(0);
    });
  }

  test("ErrorBoundary catches lazy route failures while keeping fictional-plant notice and actions", async ({ page }) => {
    await stubLiveRuns(page);
    await page.route("**/assets/HowItWorksView-*.js", (route) => route.abort());

    await page.goto("/como-esta-hecho", { waitUntil: "domcontentloaded" });
    const boundary = page.getByTestId("error-boundary");
    await expect(boundary).toBeVisible();
    await expect(boundary.locator(".topbar__disclaimer")).toContainText("ficticia");
    await expect(boundary.getByRole("button", { name: "Volver a cargar" })).toBeVisible();
    await expect(boundary.getByRole("link", { name: "Ir al inicio" })).toBeVisible();
  });

  test("unknown paths render an explicit noindex 404 page instead of redirecting to /", async ({ page }) => {
    await stubLiveRuns(page);
    await page.goto("/no-existe", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/no-existe$/);
    await expect(page.locator('[data-not-found="true"]')).toBeVisible();
    await expect(page.locator(".topbar__disclaimer")).toContainText("ficticia");
    await expect(page.locator('head meta[name="robots"][content="noindex"]')).toHaveCount(1);
    for (const href of ["/planta", "/operacion", "/historico", "/como-esta-hecho"]) {
      await expect(page.locator(`nav[aria-label="Áreas de la aplicación"] a[href="${href}"]`)).toBeVisible();
    }

    await page.locator('nav[aria-label="Áreas de la aplicación"] a[href="/historico"]').click();
    await expect(page.locator('.hiw-page[data-year-status="ready"]')).toBeVisible();
    await expect(page.locator('head meta[name="robots"][content="noindex"]')).toHaveCount(0);

    await page.goto("/en/does-not-exist", { waitUntil: "domcontentloaded" });
    await expect(page.locator('[data-not-found="true"] h1')).toHaveText("Page not found");
  });

  test("normalizes invalid or out-of-range query parameters on /planta, /operacion, /historico and /como-esta-hecho", async ({
    page,
  }) => {
    await stubLiveRuns(page);

    await page.goto("/planta?paso=99&t=99:99&eq=%3Cscript%3E&cf=2", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".beat[data-active] .beat__figure")).toBeVisible();
    await expect(page).toHaveURL(/\/planta\?paso=1&t=\d{2}:\d{2}$/);

    await page.goto("/operacion?day=invalido&t=99:99", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
    await expect(page).toHaveURL(/\/operacion\?t=\d{2}:(00|15|30|45)$/);

    await page.goto("/historico?tab=invalido", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.hiw-page[data-year-status="ready"]')).toBeVisible();
    await expect(page).toHaveURL(/\/historico$/);

    const longQuery = "a".repeat(160);
    await page.goto(`/como-esta-hecho?q=${longQuery}#hiw-registry`, { waitUntil: "domcontentloaded" });
    await expect(page.locator('.hiw-page[data-hiw-status="ready"]')).toBeVisible();
    const currentSearch = await page.evaluate(() => ({ search: window.location.search, hash: window.location.hash }));
    const parsedQ = new URLSearchParams(currentSearch.search).get("q") ?? "";
    expect(parsedQ).toHaveLength(120);
    expect(currentSearch.hash).toBe("#hiw-registry");
  });

  test("reloading during a chapter transition on /planta restores the URL step cleanly", async ({ page }) => {
    await stubLiveRuns(page);
    await page.goto("/planta?paso=2", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".beat[data-active]")).toHaveAttribute("data-chapter-id", "2");

    await page.locator(".ruler__mark").nth(2).click();
    await expect(page).toHaveURL(/paso=3/);
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/paso=3/);
    await expect(page.locator(".beat[data-active]")).toHaveAttribute("data-chapter-id", "3");
  });

  test("all 14 routes load with zero console errors or uncaught exceptions", async ({ page }) => {
    await stubLiveRuns(page);
    const errors = trackConsoleErrors(page);
    const routes = [
      "/",
      "/en",
      "/planta",
      "/en/planta",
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
    ];
    for (const r of routes) {
      await page.goto(r, { waitUntil: "domcontentloaded" });
      await expect(page.locator(".topbar__disclaimer")).toBeVisible();
    }
    expect(errors).toEqual([]);
  });

  for (const headerName of ["Content-Security-Policy-Report-Only", "Content-Security-Policy"] as const) {
    test(`${headerName} from vercel.json triggers zero violations across routes and WebGL`, async ({ page }) => {
      test.setTimeout(240_000);
      const csp = readVercelCsp();
      const errors = trackConsoleErrors(page);

      // Kept out of the page: each address starts with a new window.
      const violations: CspViolationRecord[] = [];
      await page.exposeFunction("reportViolation", (record: CspViolationRecord) => {
        violations.push(record);
      });
      await page.addInitScript(() => {
        const { reportViolation } = window as unknown as { reportViolation: (record: CspViolationRecord) => void };
        document.addEventListener("securitypolicyviolation", (e) => {
          reportViolation({ directive: e.violatedDirective, blocked: e.blockedURI, source: e.sourceFile });
        });
      });

      await page.route("**/*", async (route) => {
        const url = route.request().url();
        if (!url.startsWith("http://127.0.0.1") && !url.startsWith("http://localhost")) {
          return route.continue();
        }
        const response = await route.fetch();
        const ct = response.headers()["content-type"] ?? "";
        if (ct.includes("text/html")) {
          return route.fulfill({
            response,
            headers: { ...response.headers(), [headerName]: csp },
          });
        }
        return route.fulfill({ response });
      });

      await stubTodayRun(page, "2026-05-26T14:30:00Z", "2026-05-26T14:00:00Z");
      await stubRedata(page);

      // The cover with a day closed: its data, its packs of pictures (blobs) and its canvas.
      await page.goto("/?suelta=20:45", { waitUntil: "domcontentloaded" });
      await expect(page.locator(".cover__hold")).toBeEnabled();
      await expect(page.locator(".cover__canvas")).toBeVisible();

      await page.goto("/planta?paso=2&quality=video", { waitUntil: "domcontentloaded" });
      await expect(page.locator(".scene__video")).toBeVisible();

      // Until everything is in: the trees and the textures of the ground come last.
      await page.goto("/planta?paso=2&quality=low", { waitUntil: "domcontentloaded" });
      await page.waitForSelector('.scene[data-frame-ready="true"]', { timeout: 120_000 });

      await expect(page.locator(".scene canvas[data-furnished]")).toBeVisible({ timeout: 120_000 });

      await page.goto("/planta?anexo=red", { waitUntil: "domcontentloaded" });
      await expect(page.locator(".event-panel")).toBeVisible();

      await page.goto("/operacion?day=today", { waitUntil: "domcontentloaded" });
      await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();

      for (const r of ["/historico", "/como-esta-hecho", "/no-existe", "/404.html"]) {
        await page.goto(r, { waitUntil: "domcontentloaded" });
        await expect(page.locator("main")).toBeVisible();
      }

      expect(violations).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
});
