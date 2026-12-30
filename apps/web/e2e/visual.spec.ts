import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { withoutScene } from "./device";
import { stubLiveRuns, stubRedata, stubTodayRun } from "./liveRuns";
import { activeBeat, beatPath, FRAME_READY } from "./tourPage";

const MASK_CANVAS_CSS = path.join(import.meta.dirname, "mask-canvas.css");
const IS_LINUX = process.platform === "linux";

// Reference snapshots are generated on CI Linux: a page with its scene hidden is exact there;
// the few captures of the scene keep a small tolerance of the software renderer.
const HUD_OPTIONS = {
  stylePath: MASK_CANVAS_CSS,
  ...(IS_LINUX ? { maxDiffPixels: 0 } : { maxDiffPixelRatio: 0.03 }),
} as const;

const SCENE_OPTIONS = {
  maxDiffPixelRatio: IS_LINUX ? 0.02 : 0.05,
  threshold: 0.1,
} as const;

// Deterministic captures: no camera flights, no CSS transitions.
test.use({ reducedMotion: "reduce" });

test.beforeEach(async ({ page }) => {
  await withoutScene(page);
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

async function settle(page: Page): Promise<void> {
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
}

async function open(page: Page, url: string, waitForSelector: string): Promise<ErrorLog> {
  const errors = trackErrors(page);
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await expect(page.locator(waitForSelector).first()).toBeVisible();
  await settle(page);
  return errors;
}

const BEAT = ".beat[data-active] .beat__title";

test.describe("main view budgets and interactions (PRODUCT §3, §5, §12)", () => {
  test("has <= 5 persistent control groups, <= 5 values, disclaimer, and zero errors", async ({ page }) => {
    const errors = await open(page, beatPath(2, 2), BEAT);

    // Fictional-plant disclaimer is always visible (CLAUDE.md rule 5, PRODUCT §5).
    await expect(page.locator(".topbar__disclaimer")).toBeVisible();
    await expect(page.locator(".topbar__disclaimer")).toContainText("ficticia");

    // Persistent logical control groups (PRODUCT §3.2): <= 5 groups marked with data-control.
    const controls = page.locator("[data-control]:visible");
    const controlNames = await controls.evaluateAll((els) => els.map((el) => el.getAttribute("data-control")));
    expect(controlNames.length).toBeGreaterThanOrEqual(1);
    expect(controlNames.length).toBeLessThanOrEqual(5);
    expect(controlNames).toEqual(["view-switch", "how-it-works", "language", "timeline", "next"]);

    // Every visible persistent interactive element on /planta belongs to a counted data-control group
    // (inline prose glossary terms per PRODUCT §5 and sr-only skip links per DESIGN §8 are not toolbar controls).
    const uncounted = await page.evaluate(() => {
      const interactive = [...document.querySelectorAll("button, a[href], input, select, textarea")];
      return interactive
        .filter((el) => {
          if (el.closest(".sheet") || el.closest(".directory")) return false;
          // The other beats of the column (ADR 0041): their content, not persistent controls.
          if (el.closest(".beat:not([data-active])")) return false;
          if (el.classList.contains("glossary-term")) return false;
          // Brand wordmark returns to `/` (PRODUCT §3.4); not a separate toolbar control.
          if (el.classList.contains("topbar__name")) return false;
          // Contextual comparator of noon (PRODUCT §3.2, §5): not a persistent control.
          if (el.closest(".beat[data-active] .beat__compare")) return false;
          // Step references and the «sources of these figures» disclosure are lookup, not story
          // controls (PRODUCT §2.2 amendment proposed in ADR 0033 §4).
          if (el.closest(".beat[data-active] .beat__links")) return false;
          const style = window.getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          return style.visibility !== "hidden" && style.display !== "none" && rect.width > 1 && rect.height > 1;
        })
        .filter((el) => !el.closest("[data-control]"))
        .map((el) => `${el.tagName}.${el.className}`);
    });
    expect(uncounted, "persistent interactive elements outside [data-control]").toEqual([]);

    // Persistent values (PRODUCT §3.6): <= 5 values.
    const valuesCount = await page.locator(".readings__row:visible").count();
    expect(valuesCount).toBeGreaterThanOrEqual(1);
    expect(valuesCount).toBeLessThanOrEqual(5);

    // Counterfactual comparator (PRODUCT §5): «Sin batería» swaps text and values, and the URL keeps it.
    await page.locator(".beat[data-active] .beat__compare-btn").nth(1).click();
    await expect(activeBeat(page).locator(".beat__body")).toContainText("contrafactual");
    await expect(page.locator(".readings")).toContainText("Parada");
    await expect(page).toHaveURL(/cf=1/);
    await page.locator(".beat[data-active] .beat__compare-btn").nth(0).click();
    await expect(page.locator(".readings")).not.toContainText("contrafactual");

    // Chapter navigation works cleanly without errors: the arrow keys still step (ADR 0041).
    await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(/paso=3/);

    // Named marks on the ruler (Mañana, Mediodía, Noche) are clickable and lead to their step (PRE_LAUNCH_AUDIT 1.1).
    const marks = page.locator(".ruler__mark");
    await expect(marks).toHaveCount(3);
    await marks.nth(1).click();
    await expect(page).toHaveURL(/paso=2/);
    await expect(marks.nth(1)).toHaveAttribute("aria-current", "step");

    assertZeroErrors(errors);
  });

  test("opens equipment sheet via ?eq=PV-B03, shows readable code labels, and closes on Escape", async ({ page }) => {
    const errors = await open(page, "/planta?paso=2&eq=PV-B03", ".sheet");

    await expect(page.locator(".sheet__ids")).toContainText("PV-B03");
    await expect(page.locator(".sheet")).toContainText("Seguidor 1P eje N–S con backtracking");
    await expect(page.locator(".sheet")).not.toContainText("1p_single_axis_ns_backtracking");
    // Fact budget of PRODUCT §5: 3–5 facts.
    const factsCount = await page.locator(".sheet__fact").count();
    expect(factsCount).toBeGreaterThanOrEqual(3);
    expect(factsCount).toBeLessThanOrEqual(5);

    await page.keyboard.press("Escape");
    await expect(page.locator(".sheet")).toBeHidden();

    assertZeroErrors(errors);
  });

  test("reveals one-line inline glossary definition on tap and supports keyboard equipment directory (PRODUCT §5, DESIGN §8)", async ({ page }) => {
    const errors = await open(page, beatPath(1, 1), BEAT);

    // Inline technical term in the prose reveals a one-line definition on click and closes on Escape.
    const firstTerm = page.locator(".beat[data-active] .glossary-term").first();
    await expect(firstTerm).toBeVisible();
    await firstTerm.click();
    await expect(page.locator(".plinth .glossary-def")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".plinth .glossary-def")).toBeHidden();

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
    const errors = await open(page, "/en/planta?paso=2", BEAT);

    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator(".topbar__disclaimer")).toContainText("fictional");
    expect(await page.locator("[data-control]:visible").count()).toBeLessThanOrEqual(5);
    expect(await page.locator(".readings__row:visible").count()).toBeLessThanOrEqual(5);

    assertZeroErrors(errors);
  });

  test("renders /sala-de-control with SLD, readings, income, 5 uPlot trends, events and timeline sync", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/sala-de-control?t=14:00", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });

    await expect(page.locator(".topbar__disclaimer")).toContainText("ficticia");
    await expect(page.locator(".sld__svg")).toBeVisible();
    await expect(page.locator(".now__readings > div")).toHaveCount(4);
    await expect(page.locator(".income dd")).toHaveCount(2);
    await expect(page.locator(".cr-trend canvas")).toHaveCount(5);
    await page.locator(".cr-events__more").click();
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

    // Jumping to an event moves the synchronized timeline.
    await page.locator(".cr-events__jump").last().click();
    await expect(page.locator(".now__time")).not.toHaveText("14:00");
    await expect(page.locator(".now__title")).toContainText("26/05/2026");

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
    await expect(page).toHaveURL(/\?t=14:00&day=extreme$/);
    await expect(page.getByTestId("cr-day-note")).toContainText("Día elegido por extremo");

    assertZeroErrors(errors);
  });

  test("organizes /historico into daily, annual and 10-year degradation horizon tabs", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/historico", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.hiw-page[data-year-status="ready"]')).toBeVisible();
    // With 0 accumulated daily rows, /historico opens directly on the full-year simulation instead of an empty panel.
    await expect(page.locator('.history-tab[data-history-tab="anual"]')).toHaveAttribute("aria-selected", "true");
    // T18: the page opens on the question, the leading figure with its basis, and the monthly bars.
    await expect(page.locator("h1#year-title")).toContainText("?");
    await expect(page.locator(".landscape .income__alone dd")).toHaveText(/€/);
    await expect(page.locator(".landscape .income__added dd")).toHaveText(/€/);
    await expect(page.locator("main")).toContainText(/previsión perfecta/);
    await expect(page.locator(".year-bars svg rect:not(.year-bars__hit)")).toHaveCount(24);
    await expect(page.locator("details.year-how")).not.toHaveAttribute("open", "");
    // The capture section (ADR 0038) reuses the class: count only the "more" block's KPIs.
    await expect(page.locator(".year-kpis--3").first().locator(".year-kpi")).toHaveCount(3);
    await expect(page.locator("main")).not.toContainText(/\bneto\b/i);

    await page.locator('.history-tab[data-history-tab="degradacion"]').click();
    await expect(page).toHaveURL(/\?tab=degradacion$/);
    await expect(page.locator("#deg-10y")).toBeVisible();

    await page.locator('.history-tab[data-history-tab="diario"]').click();
    await expect(page).toHaveURL(/\?tab=diario$/);
    await expect(page.locator("#ledger-title")).toBeVisible();

    // Even with accumulated daily rows, /historico opens on the full year (T18); the ledger is one tab away.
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
    await expect(page.locator('.history-tab[data-history-tab="anual"]')).toHaveAttribute("aria-selected", "true");
    await page.locator('.history-tab[data-history-tab="diario"]').click();
    await expect(page.locator("#ledger-title")).toBeVisible();

    assertZeroErrors(errors);
  });

  test("serves English control room /en/sala-de-control without errors", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/en/sala-de-control?t=22:00", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator(".topbar__disclaimer")).toContainText("fictional");
    await expect(page.locator(".cr-trend canvas")).toHaveCount(5);

    assertZeroErrors(errors);
  });

  test("renders the annex RMS dynamic event (GFM vs GFL) with explicit no-EMT notice and the grid-strength selector", async ({ page }) => {
    const errors = await open(page, "/planta?anexo=red", ".event-panel");

    await expect(activeBeat(page).locator(".beat__title")).toContainText("La red pierde una central de golpe");
    await expect(activeBeat(page).locator(".beat__body")).toContainText(/RMS.*EMT/);
    // Sources of the chapter's figures in <= 2 clicks (PRODUCT §1, PRE_LAUNCH_AUDIT 1.3).
    await expect(activeBeat(page).locator('a[href="/como-esta-hecho#hiw-validation"]')).toBeVisible();
    await expect(page.locator(".event-panel__scope")).toContainText("REGF2");
    await expect(page.locator(".event-panel__scope")).toContainText("REGCP1");
    await expect(page.locator(".event-plot canvas")).toHaveCount(1);

    // The charts already show both controls: the only selector left is the grid's strength (T16).
    await expect(page.locator(".event-mode-btn")).toHaveCount(2);
    const weakBtn = page.locator(".event-mode-btn").nth(1);
    await weakBtn.click();
    await expect(weakBtn).toHaveAttribute("aria-pressed", "true");
    // The annex reuses the persistent ruler and play button (no duplicated slider in the panel).
    await expect(page.locator(".event-panel input[type=range]")).toHaveCount(0);
    await expect(page.locator(".timeline--event")).toBeVisible();
    const controlNames = await page
      .locator("[data-control]:visible")
      .evaluateAll((els) => els.map((el) => el.getAttribute("data-control")));
    expect(controlNames).toEqual(["view-switch", "how-it-works", "language", "timeline"]);
    const playBtn = page.locator(".timeline__play");
    await playBtn.click();
    await expect(playBtn).toHaveAttribute("aria-pressed", "true");
    await playBtn.click();
    await expect(playBtn).toHaveAttribute("aria-pressed", "false");

    assertZeroErrors(errors);
  });

  test("a BESS block sheet does not offer the 3D interior while its parts have no sourced text (T23)", async ({ page }) => {
    const errors = await open(page, "/planta?paso=3&eq=BESS-B01", ".sheet");
    // The grid-forming control mode is one of the five facts of every BESS block (PRE_LAUNCH_AUDIT 1.4).
    await expect(page.locator(".sheet__facts")).toContainText("VSM");
    await expect(page.locator(".sheet__cutaway-btn")).toHaveCount(0);
    assertZeroErrors(errors);
  });

  test("supports mobile viewport (390x844) and the recorded view (?quality=video) with zero blank screens", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/planta?paso=2&quality=video", { waitUntil: "domcontentloaded" });
    const scene = page.locator('.scene[data-run-status="ready"][data-scene-quality="video"][data-frame-ready="true"]');
    await expect(scene).toBeVisible();
    await expect(page.locator(".scene__video")).toBeVisible();
    await expect(page.locator(".topbar__disclaimer")).toContainText("ficticia");
    await expect(page).toHaveURL(/paso=2/);
    await expect(activeBeat(page).locator(".beat__title")).toContainText("A mediodía");

    // No horizontal overflow at 390px mobile width.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);

    // Chapters and equipment sheet still work identically on top of the video fallback.
    await page.keyboard.press("PageDown");
    await expect(page).toHaveURL(/paso=3/);

    // Verify all 4 compartmentalized routes stay free of horizontal overflow on 390x844 mobile.
    for (const check of [
      { url: "/", waitFor: ".cover__enter" },
      { url: "/planta?anexo=red&quality=video", waitFor: ".event-panel" },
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
    const scope = page.locator(".hiw-notice__text", { hasText: "ANDES" });
    await expect(scope).toContainText("RMS");
    await expect(scope).toContainText("EMT");

    // Verify any figure's source in <= 2 clicks via search filter (PRODUCT §12).
    await page.getByRole("searchbox", { name: /Buscar por clave/ }).fill("1064/2026");
    const rows = page.locator("#hiw-registry ~ .hiw-table-wrap tbody tr");
    expect(await rows.count()).toBeGreaterThanOrEqual(1);
    await expect(page.locator("#hiw-registry ~ .hiw-table-wrap")).toContainText("BOE-A-2026-24926");
    await page.getByRole("searchbox", { name: /Buscar por clave/ }).fill("");

    await page.goto("/en/como-esta-hecho", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.hiw-page[data-hiw-status="ready"]')).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator(".hiw-title")).toContainText("How it works");

    assertZeroErrors(errors);
  });
});

test.describe("4-area separation (ADR 0026)", () => {
  test("the cover tells the day of the tour, whatever the plant does today", async ({ page }) => {
    const asked: string[] = [];
    page.on("request", (request) => asked.push(new URL(request.url()).pathname));
    await stubTodayRun(page, "2026-05-26T11:07:00Z", "2026-05-26T10:00:00Z");
    const errors = await open(page, "/?suelta=20:45", ".cover__basis");

    await expect(page.locator(".topbar__disclaimer")).toBeVisible();
    // Today is one link away and no figure of the cover comes from it.
    expect(asked.filter((path) => path.endsWith("today.parquet"))).toEqual([]);

    await page.locator(".cover__enter").click();
    await page.waitForURL("**/planta?paso=1**");
    await expect(page.locator(BEAT)).toBeVisible();
    assertZeroErrors(errors);
  });
});

interface View {
  readonly name: string;
  readonly url: string;
  readonly ready: string;
}

const DAY_READY = '.cr-page[data-cr-status="ready"]';
const YEAR_READY = '.hiw-page[data-year-status="ready"]';
const HOW_READY = '.hiw-page[data-hiw-status="ready"]';

const PAGES: readonly View[] = [
  { name: "cover", url: "/", ready: ".cover__plot" },
  { name: "cover-vendida", url: "/?suelta=20:45", ready: ".cover__basis" },
  { name: "paso-1", url: beatPath(1), ready: BEAT },
  { name: "paso-2", url: beatPath(2), ready: BEAT },
  { name: "paso-2-sin-bateria", url: beatPath(2, 2, "&cf=1"), ready: BEAT },
  { name: "paso-3", url: beatPath(3), ready: BEAT },
  { name: "paso-4", url: beatPath(4), ready: BEAT },
  { name: "cierre", url: beatPath(5), ready: ".beat[data-active] .bands__added dd" },
  { name: "ficha-pv-b03", url: beatPath(2, 0, "&eq=PV-B03"), ready: ".sheet" },
  { name: "anexo-red", url: "/planta?anexo=red", ready: ".event-panel" },
  { name: "hoy", url: "/operacion?day=today&t=14:00", ready: DAY_READY },
  { name: "el-ano", url: "/historico", ready: YEAR_READY },
  { name: "como-esta-hecho", url: "/como-esta-hecho", ready: HOW_READY },
];

const ON_A_PHONE = ["cover", "cover-vendida", "paso-2", "ficha-pv-b03", "anexo-red", "hoy", "el-ano"];

/** «Hoy» needs a day of its own: the published one, with its clock stopped at half past four. */
async function openView(page: Page, view: View): Promise<ErrorLog> {
  if (view.name === "hoy") {
    await stubTodayRun(page, "2026-05-26T14:30:00Z", "2026-05-26T14:00:00Z");
    await stubRedata(page);
  }
  const errors = await open(page, view.url, view.ready);
  // On a phone the curves wait folded.
  if (view.name === "hoy") await expect(page.locator(".cr-trend canvas")).toHaveCount((page.viewportSize()?.width ?? 0) < 768 ? 0 : 6);
  return errors;
}

test.describe("visual reference captures", () => {
  // Texts, charts and layout: what is behind them, scene or recorded picture, is hidden via stylePath.
  for (const view of PAGES) {
    test(`${view.name} (${view.url})`, async ({ page }) => {
      const errors = await openView(page, view);
      await expect(page).toHaveScreenshot(`${view.name}-hud.png`, HUD_OPTIONS);
      assertZeroErrors(errors);
    });
  }

  for (const view of PAGES.filter(({ name }) => ON_A_PHONE.includes(name))) {
    test(`${view.name} on a phone`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      const errors = await openView(page, view);
      await expect(page).toHaveScreenshot(`${view.name}-phone-hud.png`, HUD_OPTIONS);
      assertZeroErrors(errors);
    });
  }

  // The scene itself, at the level that a processor can draw: morning, noon with its flows, and night.
  for (const view of [
    { name: "cover", url: "/?suelta=20:45&quality=low&gpu=webgl" },
    { name: "paso-2", url: beatPath(2, 0, "&quality=low&gpu=webgl") },
    { name: "paso-3", url: beatPath(3, 0, "&quality=low&gpu=webgl") },
  ]) {
    test(`the scene of ${view.name}`, async ({ page }) => {
      test.setTimeout(240_000);
      const errors = trackErrors(page);
      await page.goto(view.url, { waitUntil: "domcontentloaded" });
      await expect(page.locator(FRAME_READY)).toBeVisible({ timeout: 120_000 });
      // The stars, the ground and the trees come after the first picture.
      await expect(page.locator(".scene canvas[data-furnished]")).toBeVisible({ timeout: 90_000 });
      if (view.name === "cover") await expect(page.locator(".cover__picture")).toHaveCSS("opacity", "0");
      await settle(page);
      await expect(page).toHaveScreenshot(`${view.name}-scene.png`, { ...SCENE_OPTIONS, timeout: 60_000 });
      assertZeroErrors(errors);
    });
  }
});
