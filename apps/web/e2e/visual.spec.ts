import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";

const MASK_CANVAS_CSS = path.join(import.meta.dirname, "mask-canvas.css");
const IS_LINUX = process.platform === "linux";

// Reference snapshots are generated on CI Linux: HUD (canvas hidden) is exact on Linux;
// the full 3D scene keeps a small WebGL rasterization tolerance.
const HUD_OPTIONS = {
  stylePath: MASK_CANVAS_CSS,
  ...(IS_LINUX ? { maxDiffPixels: 0 } : { maxDiffPixelRatio: 0.03 }),
} as const;

const SCENE_OPTIONS = {
  maxDiffPixelRatio: IS_LINUX ? 0.02 : 0.05,
  threshold: 0.1,
} as const;

// Deterministic captures: no intro auto-rotation, no camera flights, no CSS transitions.
test.use({ reducedMotion: "reduce" });

// Real-day runs (ADR 0014) come from the live-runs data branch, which changes every day: the
// suite never reaches it. By default no real day is available; one test serves the published
// run under the observed name to exercise the day selector.
const PUBLIC_RUNS = path.join(import.meta.dirname, "..", "public", "runs");
const PUBLISHED = "2026-05-26";

async function stubLiveRuns(page: Page, serveObserved = false): Promise<void> {
  const manifest = JSON.parse(readFileSync(path.join(PUBLIC_RUNS, `${PUBLISHED}.manifest.json`), "utf8")) as {
    registry_hash: string;
    topology_hash: string;
  };
  const index = {
    schema_version: 1,
    generated_utc: "2026-12-10T13:20:00Z",
    engine_version: "test",
    timezone_display: "Europe/Madrid",
    runs: [
      serveObserved
        ? {
            kind: "observed",
            date: "2026-12-09",
            available: true,
            file: "observed",
            run_id: "test-observed",
            registry_hash: manifest.registry_hash,
            topology_hash: manifest.topology_hash,
          }
        : { kind: "observed", date: "2026-12-09", available: false, reason: "test" },
      { kind: "scheduled", date: "2026-12-11", available: false, reason: "test" },
    ],
  };
  await page.route("**/live-runs/**", async (route) => {
    const name = new URL(route.request().url()).pathname.split("/").pop() ?? "";
    if (name === "index.json") return route.fulfill({ json: index });
    if (name === "daily-ledger.json") {
      return route.fulfill({ json: { schema_version: 1, updated_utc: "2026-12-10T07:05:00Z", columns: [], rows: [] } });
    }
    if (serveObserved && name === "observed.manifest.json") {
      return route.fulfill({ path: path.join(PUBLIC_RUNS, `${PUBLISHED}.manifest.json`) });
    }
    if (serveObserved && name === "observed.parquet") {
      return route.fulfill({ path: path.join(PUBLIC_RUNS, `${PUBLISHED}.parquet`) });
    }
    return route.fulfill({ status: 404 });
  });
}

test.beforeEach(async ({ page }) => {
  await stubLiveRuns(page);
});

interface ErrorLog {
  consoleErrors: string[];
  pageErrors: string[];
  failedResponses: string[];
}

function trackErrors(page: Page): ErrorLog {
  const log: ErrorLog = { consoleErrors: [], pageErrors: [], failedResponses: [] };
  page.on("console", (msg) => {
    if (msg.type() === "error") log.consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => {
    log.pageErrors.push(err.message);
  });
  page.on("response", (res) => {
    if (res.status() >= 400) log.failedResponses.push(`${String(res.status())} ${res.url()}`);
  });
  return log;
}

function assertZeroErrors(log: ErrorLog): void {
  expect(log.consoleErrors, "console.error messages").toEqual([]);
  expect(log.pageErrors, "uncaught page errors").toEqual([]);
  expect(log.failedResponses, "HTTP >= 400 responses").toEqual([]);
}

async function openAndWaitReady(page: Page, url: string, waitForSelector: string): Promise<ErrorLog> {
  const errors = trackErrors(page);
  await page.goto(url, { waitUntil: "domcontentloaded" });
  const scene = page.locator('.scene[data-run-status="ready"][data-scene-status="ready"][data-frame-ready="true"]');
  await expect(scene).toBeVisible();
  await expect(page.locator(waitForSelector)).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          resolve();
        });
      });
    });
  });
  const canvasBox = await page.locator(".scene canvas").boundingBox();
  expect(canvasBox?.width ?? 0).toBeGreaterThan(0);
  expect(canvasBox?.height ?? 0).toBeGreaterThan(0);
  return errors;
}

test.describe("main view budgets and interactions (PRODUCT §3, §5, §12)", () => {
  test("has <= 5 persistent control groups, <= 5 values, disclaimer, and zero errors", async ({ page }) => {
    const errors = await openAndWaitReady(page, "/planta?cap=3", ".story__headline");

    // Fictional-plant disclaimer is always visible (CLAUDE.md rule 5, PRODUCT §5).
    await expect(page.locator(".topbar__disclaimer")).toBeVisible();
    await expect(page.locator(".topbar__disclaimer")).toContainText("ficticia");

    // Persistent logical control groups (PRODUCT §3.2): <= 5 groups marked with data-control.
    const controls = page.locator("[data-control]:visible");
    const controlNames = await controls.evaluateAll((els) => els.map((el) => el.getAttribute("data-control")));
    expect(controlNames.length).toBeGreaterThanOrEqual(1);
    expect(controlNames.length).toBeLessThanOrEqual(5);
    expect(controlNames).toEqual(["view-switch", "how-it-works", "language", "chapters", "timeline"]);

    // Every visible persistent interactive element on /planta belongs to a counted data-control group
    // (inline prose glossary terms per PRODUCT §5 and sr-only skip links per DESIGN §8 are not toolbar controls).
    const uncounted = await page.evaluate(() => {
      const interactive = [...document.querySelectorAll("button, a[href], input, select, textarea")];
      return interactive
        .filter((el) => {
          if (el.closest(".sheet") || el.closest(".directory")) return false;
          if (el.classList.contains("glossary-term")) return false;
          // Brand wordmark returns to `/` (PRODUCT §3.4); not a separate toolbar control.
          if (el.classList.contains("topbar__name")) return false;
          // Contextual comparator of chapters 3 and 5 (PRODUCT §3.2, §5): not a persistent control.
          if (el.closest(".story__compare")) return false;
          const style = window.getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          return style.visibility !== "hidden" && style.display !== "none" && rect.width > 1 && rect.height > 1;
        })
        .filter((el) => !el.closest("[data-control]"))
        .map((el) => `${el.tagName}.${el.className}`);
    });
    expect(uncounted, "persistent interactive elements outside [data-control]").toEqual([]);

    // Persistent values (PRODUCT §3.6): <= 5 values.
    const valuesCount = await page.locator(".values__item:visible").count();
    expect(valuesCount).toBeGreaterThanOrEqual(1);
    expect(valuesCount).toBeLessThanOrEqual(5);

    // Counterfactual comparator (PRODUCT §5): «Sin batería» swaps text and values, and the URL keeps it.
    await page.locator(".story__compare-btn").nth(1).click();
    await expect(page.locator(".story__body")).toContainText("contrafactual");
    await expect(page.locator(".values")).toContainText("Parada");
    await expect(page).toHaveURL(/cf=1/);
    await page.locator(".story__compare-btn").nth(0).click();
    await expect(page.locator(".values")).not.toContainText("contrafactual");

    // Chapter navigation works cleanly without errors.
    await page.locator('[data-control="chapters"] button').nth(1).click();
    await expect(page.locator(".story__number")).toHaveText("4");

    // Chapter marks on the ruler are clickable and name their chapter (PRE_LAUNCH_AUDIT 1.1).
    const marks = page.locator(".ruler__mark");
    await expect(marks).toHaveCount(5);
    await marks.nth(1).click();
    await expect(page.locator(".story__number")).toHaveText("2");
    await expect(marks.nth(1)).toHaveAttribute("aria-current", "step");

    assertZeroErrors(errors);
  });

  test("preserves interactive 3D WebGL canvas from intro / to /planta and during playback", async ({ page }) => {
    const errors = await openAndWaitReady(page, "/", ".intro__enter");

    // Entering the plant from `/` must never drop WebGL into VideoFallback.
    await page.locator(".intro__enter").click();
    await page.waitForURL("**/planta**");
    const scene = page.locator('.scene[data-run-status="ready"][data-scene-status="ready"]');
    await expect(scene).toHaveAttribute("data-scene-quality", "high");
    await expect(page.locator(".scene canvas")).toBeVisible();
    await expect(page.locator(".scene__video")).toHaveCount(0);

    // Clicking Reproducir starts playback while keeping the 3D canvas alive and orbitable.
    const playBtn = page.locator(".timeline__play");
    await playBtn.click();
    await expect(playBtn).toHaveAttribute("aria-pressed", "true");
    await page.waitForTimeout(400);
    await expect(scene).toHaveAttribute("data-scene-quality", "high");
    await expect(page.locator(".scene canvas")).toBeVisible();

    await page.mouse.move(640, 400);
    await page.mouse.down();
    await page.mouse.move(780, 320, { steps: 6 });
    await page.mouse.up();
    await playBtn.click();
    await expect(playBtn).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator(".scene canvas")).toBeVisible();

    assertZeroErrors(errors);
  });

  test("opens equipment sheet via ?eq=PV-B03, shows readable code labels, dims story, and closes on Escape", async ({ page }) => {
    const errors = await openAndWaitReady(page, "/planta?cap=3&eq=PV-B03", ".sheet");

    await expect(page.locator(".sheet__ids")).toContainText("PV-B03");
    await expect(page.locator(".sheet")).toContainText("Seguidor 1P eje N–S con backtracking");
    await expect(page.locator(".sheet")).not.toContainText("1p_single_axis_ns_backtracking");
    await expect(page.locator(".story")).toHaveClass(/story--dimmed/);
    // Fact budget of PRODUCT §5: 3–5 facts.
    const factsCount = await page.locator(".sheet__fact").count();
    expect(factsCount).toBeGreaterThanOrEqual(3);
    expect(factsCount).toBeLessThanOrEqual(5);

    await page.keyboard.press("Escape");
    await expect(page.locator(".sheet")).toBeHidden();
    await expect(page.locator(".story")).not.toHaveClass(/story--dimmed/);

    assertZeroErrors(errors);
  });

  test("reveals one-line inline glossary definition on tap and supports keyboard equipment directory (PRODUCT §5, DESIGN §8)", async ({ page }) => {
    const errors = await openAndWaitReady(page, "/planta?cap=3", ".story__headline");

    // Inline technical term in chapter 3 prose reveals a one-line definition on click and closes on Escape.
    const firstTerm = page.locator(".story .glossary-term").first();
    await expect(firstTerm).toBeVisible();
    await firstTerm.click();
    await expect(page.locator(".story .glossary-def")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".story .glossary-def")).toBeHidden();

    // Keyboard skip link opens the 52-equipment directory, filters, and opens the same EquipmentSheet.
    await page.locator(".skip-directory").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".directory")).toBeVisible();
    await expect(page.locator(".directory")).toHaveAttribute("aria-modal", "true");
    await expect(page.locator(".directory__search")).toBeFocused();
    await expect(page.locator(".directory__count")).toContainText("52 / 52");
    // Shift+Tab from the first field stays inside the modal list (focus trap).
    await page.keyboard.press("Shift+Tab");
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest(".directory")))).toBe(true);
    // Esc closes it and gives focus back to what opened it.
    await page.keyboard.press("Escape");
    await expect(page.locator(".directory")).toBeHidden();
    await expect(page.locator(".skip-directory")).toBeFocused();
    await page.keyboard.press("Enter");
    await page.locator(".directory__search").fill("PPC-POI");
    await page.locator(".directory__item").first().click();
    await expect(page.locator(".directory")).toBeHidden();
    await expect(page.locator(".sheet")).toBeVisible();
    await expect(page.locator(".sheet__ids")).toContainText("PPC-POI");
    await expect(page.locator(".sheet")).toContainText("P.O. 7.4");
    await expect(page.locator(".sheet")).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(page.locator(".sheet")).toBeHidden();

    assertZeroErrors(errors);
  });

  test("serves English route /en/planta with matching budgets and zero errors", async ({ page }) => {
    const errors = await openAndWaitReady(page, "/en/planta?cap=3", ".story__headline");

    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator(".topbar__disclaimer")).toContainText("fictional");
    expect(await page.locator("[data-control]:visible").count()).toBeLessThanOrEqual(5);
    expect(await page.locator(".values__item:visible").count()).toBeLessThanOrEqual(5);

    assertZeroErrors(errors);
  });

  test("renders ISA-101 control room /sala-de-control with SLD, 4 uPlot trends, events and timeline sync", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/sala-de-control?t=14:00", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });

    await expect(page.locator(".topbar__disclaimer")).toContainText("ficticia");
    await expect(page.locator(".sld__svg")).toBeVisible();
    await expect(page.locator(".cr-kpi-card")).toHaveCount(5);
    await expect(page.locator(".cr-trend canvas")).toHaveCount(4);
    expect(await page.locator(".cr-events__row").count()).toBeGreaterThanOrEqual(8);

    const layoutCheck = await page.evaluate(() => {
      const sld = document.querySelector(".sld__svg")?.getBoundingClientRect();
      const ems = document.querySelector(".cr-ems__scroll");
      return {
        sldHeight: sld?.height ?? 0,
        emsOverflow: ems ? ems.scrollWidth > ems.clientWidth : false,
      };
    });
    expect(layoutCheck.sldHeight).toBeGreaterThanOrEqual(260);
    expect(layoutCheck.emsOverflow, "EMS table should fit without clipping").toBe(false);

    // Capture full control room screenshot at 14:00 (2D HTML/SVG/Canvas).
    await expect.soft(page).toHaveScreenshot("control-room-1400.png", {
      maxDiffPixelRatio: IS_LINUX ? 0.005 : 0.03,
    });

    // Jumping to an event moves the synchronized timeline.
    await page.locator(".cr-events__jump").last().click();
    await expect(page.locator(".cr-strip")).toContainText("26/05/2026");

    assertZeroErrors(errors);
  });

  test("control room offers a real day only when the daily index lists it (ADR 0014)", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/operacion?t=14:00&day=observed", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
    // Index without real days: the extreme day stays and the note says why.
    await expect(page.getByTestId("cr-day-note")).toContainText("se muestra el día extremo");
    await expect(page.locator('.cr-day-tab[data-day="observed"]')).toBeDisabled();

    await page.unrouteAll({ behavior: "wait" });
    await stubLiveRuns(page, true);
    await page.goto("/operacion?t=14:00&day=observed", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.cr-day-tab[data-day="observed"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("cr-day-note")).toContainText("Irradiancia observada por satélite");
    await expect(page.locator('.cr-day-tab[data-day="scheduled"]')).toBeDisabled();
    await page.locator('.cr-day-tab[data-day="extreme"]').click();
    await expect(page).toHaveURL(/\?t=14:00$/);
    await expect(page.getByTestId("cr-day-note")).toContainText("Día elegido por extremo");

    assertZeroErrors(errors);
  });

  test("organizes /historico into daily, annual and 10-year degradation horizon tabs", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/historico", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.hiw-page[data-year-status="ready"]')).toBeVisible();
    // With 0 accumulated daily rows, /historico opens directly on the full-year simulation instead of an empty panel.
    await expect(page.locator('.history-tab[data-history-tab="anual"]')).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#year-totals")).toBeVisible();

    await page.locator('.history-tab[data-history-tab="degradacion"]').click();
    await expect(page).toHaveURL(/\?tab=degradacion$/);
    await expect(page.locator("#deg-10y")).toBeVisible();

    await page.locator('.history-tab[data-history-tab="diario"]').click();
    await expect(page).toHaveURL(/\?tab=diario$/);
    await expect(page.locator("#ledger-title")).toBeVisible();

    // When daily ledger has accumulated rows, /historico opens directly on the daily ledger tab.
    await page.route("**/live-runs/history/daily-ledger.json", (route) =>
      route.fulfill({
        json: {
          schema_version: 1,
          updated_utc: "2026-12-13T07:05:00Z",
          columns: [],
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
              cycle_cost_eur: 1900,
              forecast_error_eur: 2000,
              registry_hash: "test",
              engine_version: "0.1.0",
              weather_source: "satellite",
              updated_utc: "2026-12-13T07:05:00Z",
            },
          ],
        },
      }),
    );
    await page.goto("/historico", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.hiw-page[data-year-status="ready"]')).toBeVisible();
    await expect(page.locator('.history-tab[data-history-tab="diario"]')).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#ledger-title")).toBeVisible();

    assertZeroErrors(errors);
  });

  test("serves English control room /en/sala-de-control without errors", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/en/sala-de-control?t=22:00", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator(".topbar__disclaimer")).toContainText("fictional");
    await expect(page.locator(".cr-trend canvas")).toHaveCount(4);

    assertZeroErrors(errors);
  });

  test("renders Chapter 6 RMS dynamic event (GFM vs GFL) with explicit no-EMT notice and 3D mode switch", async ({ page }) => {
    const errors = await openAndWaitReady(page, "/planta?cap=6", ".event-panel");

    await expect(page.locator(".story__number")).toHaveText("6");
    await expect(page.locator(".story__title")).toContainText("El evento");
    await expect(page.locator(".story__rms-note")).toContainText("RMS");
    await expect(page.locator(".story__rms-note")).toContainText("EMT");
    // Sources of the chapter's figures in <= 2 clicks (PRODUCT §1, PRE_LAUNCH_AUDIT 1.3).
    await expect(page.locator(".story__source")).toHaveAttribute("href", "/como-esta-hecho#hiw-validation");
    await expect(page.locator(".event-panel__scope")).toContainText("REGF2");
    await expect(page.locator(".event-panel__scope")).toContainText("REGCP1");
    await expect(page.locator(".event-plot canvas")).toHaveCount(2);

    // Toggle GFM -> GFL mode and trigger slow-motion RMS playback cleanly.
    const gflBtn = page.locator(".event-mode-btn").nth(1);
    await gflBtn.click();
    await expect(gflBtn).toHaveAttribute("aria-pressed", "true");
    // Chapter 6 reuses the persistent ruler and play button (no duplicated slider in the panel).
    await expect(page.locator(".event-panel input[type=range]")).toHaveCount(0);
    await expect(page.locator(".timeline__event-mark")).toHaveAttribute("aria-current", "step");
    const controlNames = await page
      .locator("[data-control]:visible")
      .evaluateAll((els) => els.map((el) => el.getAttribute("data-control")));
    expect(controlNames).toEqual(["view-switch", "how-it-works", "language", "chapters", "timeline"]);
    const playBtn = page.locator(".timeline__play");
    await playBtn.click();
    await expect(playBtn).toHaveAttribute("aria-pressed", "true");
    await playBtn.click();
    await expect(playBtn).toHaveAttribute("aria-pressed", "false");

    assertZeroErrors(errors);
  });

  test("opens interactive 3D cutaway from a BESS block equipment sheet and closes on Escape", async ({ page }) => {
    const errors = await openAndWaitReady(page, "/planta?cap=4&eq=BESS-B01", ".sheet");
    // The grid-forming control mode is one of the five facts of every BESS block (PRE_LAUNCH_AUDIT 1.4).
    await expect(page.locator(".sheet__facts")).toContainText("VSM");
    const cutBtn = page.locator(".sheet__cutaway-btn");
    await expect(cutBtn).toBeVisible();
    await cutBtn.click();
    await expect(cutBtn).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(cutBtn).toHaveAttribute("aria-pressed", "false");
    assertZeroErrors(errors);
  });

  test("supports mobile viewport (390x844) and deterministic video fallback (?quality=video) with zero blank screens", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/planta?cap=3&quality=video", { waitUntil: "domcontentloaded" });
    const scene = page.locator('.scene[data-run-status="ready"][data-scene-quality="video"][data-frame-ready="true"]');
    await expect(scene).toBeVisible();
    await expect(page.locator(".scene__video")).toBeVisible();
    await expect(page.locator(".topbar__disclaimer")).toContainText("ficticia");
    await expect(page.locator(".story__number")).toHaveText("3");
    await expect(page.locator(".story__title")).toContainText("Mediodía");

    // No horizontal overflow at 390px mobile width.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);

    // Chapters and equipment sheet still work identically on top of the video fallback.
    await page.locator('[data-control="chapters"] button').nth(1).click();
    await expect(page.locator(".story__number")).toHaveText("4");

    // Verify all 4 compartmentalized routes stay free of horizontal overflow on 390x844 mobile.
    for (const check of [
      { url: "/", waitFor: ".intro__enter" },
      { url: "/planta?cap=6&quality=video", waitFor: ".event-panel" },
      { url: "/operacion?quality=video", waitFor: '.cr-page[data-cr-status="ready"]' },
      { url: "/historico", waitFor: '.hiw-page[data-year-status="ready"]' },
      { url: "/como-esta-hecho", waitFor: '.hiw-page[data-hiw-status="ready"]' },
    ]) {
      await page.goto(check.url, { waitUntil: "domcontentloaded" });
      await expect(page.locator(check.waitFor)).toBeVisible();
      const mobOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(mobOverflow, `horizontal overflow at ${check.url}`).toBe(false);
    }

    assertZeroErrors(errors);
  });

  test("renders methodology page /como-esta-hecho with searchable registry and /en mirror", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/como-esta-hecho", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.hiw-page[data-hiw-status="ready"]')).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    await expect(page.locator(".hiw-title")).toContainText("Cómo está hecho");
    await expect(page.locator(".hiw-notice")).toContainText("RMS");
    await expect(page.locator(".hiw-notice")).toContainText("EMT");

    await expect.soft(page).toHaveScreenshot("how-it-works.png", {
      maxDiffPixelRatio: IS_LINUX ? 0.005 : 0.03,
    });

    // Verify any figure's source in <= 2 clicks via search filter (PRODUCT §12).
    await page.locator(".hiw-search").fill("1064/2026");
    const rows = page.locator("#hiw-registry ~ .hiw-table-wrap tbody tr");
    expect(await rows.count()).toBeGreaterThanOrEqual(1);
    await expect(page.locator("#hiw-registry ~ .hiw-table-wrap")).toContainText("BOE-A-2026-24926");
    await page.locator(".hiw-search").fill("");

    await page.goto("/en/como-esta-hecho", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.hiw-page[data-hiw-status="ready"]')).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator(".hiw-title")).toContainText("How it works");

    assertZeroErrors(errors);
  });
});

const VIEWS = [
  { name: "intro", url: "/", waitFor: ".intro__enter" },
  { name: "cap-1", url: "/planta?cap=1", waitFor: ".story__headline" },
  { name: "cap-2", url: "/planta?cap=2", waitFor: ".story__headline" },
  { name: "cap-3", url: "/planta?cap=3", waitFor: ".story__headline" },
  { name: "cap-4", url: "/planta?cap=4", waitFor: ".story__headline" },
  { name: "cap-5", url: "/planta?cap=5", waitFor: ".story__headline" },
  { name: "cap-6", url: "/planta?cap=6", waitFor: ".event-panel" },
  { name: "cap-3-eq-pv-b03", url: "/planta?cap=3&eq=PV-B03", waitFor: ".sheet" },
] as const;

/**
 * `/` in live mode (ADR 0015) without the network: the published run is served as today's run,
 * and the page clock is pinned inside that day so the capture is deterministic.
 */
async function stubTodayRun(page: Page, nowUtc: string, observedUntilUtc: string): Promise<void> {
  const manifest = JSON.parse(readFileSync(path.join(PUBLIC_RUNS, `${PUBLISHED}.manifest.json`), "utf8")) as Record<
    string,
    unknown
  > & { registry_hash: string; topology_hash: string };
  const index = {
    schema_version: 1,
    generated_utc: "2026-05-26T10:25:00Z",
    engine_version: "test",
    timezone_display: "Europe/Madrid",
    runs: [
      {
        kind: "today",
        date: PUBLISHED,
        available: true,
        file: "today",
        run_id: "test-today",
        registry_hash: manifest.registry_hash,
        topology_hash: manifest.topology_hash,
      },
    ],
  };
  await page.clock.setFixedTime(new Date(nowUtc));
  await page.route("**/live-runs/**", async (route) => {
    const name = new URL(route.request().url()).pathname.split("/").pop() ?? "";
    if (name === "index.json") return route.fulfill({ json: index });
    if (name === "daily-ledger.json") {
      return route.fulfill({ json: { schema_version: 1, updated_utc: "2026-05-26T10:25:00Z", columns: [], rows: [] } });
    }
    if (name === "today.manifest.json") {
      return route.fulfill({ json: { ...manifest, real_day_kind: "today", observed_until_utc: observedUntilUtc } });
    }
    if (name === "today.parquet") return route.fulfill({ path: path.join(PUBLIC_RUNS, `${PUBLISHED}.parquet`) });
    return route.fulfill({ status: 404 });
  });
}

test.describe("4-area separation & live link (ADR 0026)", () => {
  test("keeps / anchored to the extreme day while offering a link to /operacion?day=today when live exists", async ({ page }) => {
    await stubTodayRun(page, "2026-05-26T11:07:00Z", "2026-05-26T10:00:00Z");
    const errors = await openAndWaitReady(page, "/", ".intro__enter");

    await expect(page.locator(".intro__meta")).toBeVisible();
    await expect(page.locator(".topbar__disclaimer")).toBeVisible();
    await expect(page.locator(".intro__live-link")).toHaveAttribute("href", "/operacion?day=today");

    await page.locator(".intro__enter").click();
    await page.waitForURL("**/planta?cap=1**");
    await expect(page.locator(".story__headline")).toBeVisible();
    assertZeroErrors(errors);
  });

  test("omits the live link on / when no live run is available", async ({ page }) => {
    const errors = await openAndWaitReady(page, "/", ".intro__enter");
    await expect(page.locator(".intro__live-link")).toHaveCount(0);
    await expect(page.locator(".intro__meta")).toBeVisible();
    assertZeroErrors(errors);
  });
});

test.describe("visual reference captures", () => {
  for (const view of VIEWS) {
    test(`${view.name} (${view.url})`, async ({ page }) => {
      const errors = await openAndWaitReady(page, view.url, view.waitFor);

      // 1. HUD and texts with the 3D canvas hidden via stylePath (exact match on Linux CI).
      // Playwright's top-layer `mask` on a full-viewport canvas would cover the HUD itself;
      // hiding `.scene canvas` masks only the WebGL layer underneath the DOM.
      await expect.soft(page).toHaveScreenshot(`${view.name}-hud.png`, HUD_OPTIONS);

      // 2. Full scene (WebGL + HUD) with rasterization tolerance.
      await expect.soft(page).toHaveScreenshot(`${view.name}-scene.png`, SCENE_OPTIONS);

      assertZeroErrors(errors);
    });
  }
});

test.describe("idle rendering (frameloop=\"demand\", PRE_LAUNCH_AUDIT 1.2)", () => {
  test.use({ reducedMotion: "no-preference" });

  test("issues no WebGL draw calls at rest with the power-flow layer on", async ({ page }) => {
    const errors = await openAndWaitReady(page, "/planta?cap=3", ".story__headline");
    // Let the chapter camera flight and any pending invalidations settle.
    await page.waitForTimeout(2500);
    const drawCalls = await page.evaluate(
      (ms) =>
        new Promise<number>((resolve) => {
          const canvas = document.querySelector<HTMLCanvasElement>(".scene canvas");
          const gl = canvas?.getContext("webgl2");
          if (!gl) {
            resolve(-1);
            return;
          }
          let calls = 0;
          const wrap = (name: "drawArrays" | "drawElements" | "drawArraysInstanced" | "drawElementsInstanced") => {
            const original = gl[name].bind(gl) as (...args: unknown[]) => void;
            (gl as unknown as Record<string, unknown>)[name] = (...args: unknown[]) => {
              calls += 1;
              original(...args);
            };
            return () => {
              (gl as unknown as Record<string, unknown>)[name] = original;
            };
          };
          const restore = [
            wrap("drawArrays"),
            wrap("drawElements"),
            wrap("drawArraysInstanced"),
            wrap("drawElementsInstanced"),
          ];
          setTimeout(() => {
            restore.forEach((r) => {
              r();
            });
            resolve(calls);
          }, ms);
        }),
      2000,
    );
    expect(drawCalls, "draw calls during 2 s at rest").toBe(0);

    // Playback still renders.
    await page.locator(".timeline__play").click();
    await expect(page.locator(".timeline__play")).toHaveAttribute("aria-pressed", "true");
    await page.locator(".timeline__play").click();
    assertZeroErrors(errors);
  });
});
