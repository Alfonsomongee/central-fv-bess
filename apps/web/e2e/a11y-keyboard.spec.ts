import { expect, test } from "@playwright/test";
import { stubLiveRuns, stubRedata } from "./liveRuns";

test.use({ reducedMotion: "reduce" });

test.beforeEach(async ({ page }) => {
  await stubLiveRuns(page);
});

test.describe("Block F keyboard navigation, focus restoration and i18n continuity", () => {
  test("Flow 1: completes cover -> tour -> closing -> year using only the keyboard", async ({ page }) => {
    await page.goto("/?quality=video", { waitUntil: "domcontentloaded" });
    const enterBtn = page.locator(".intro__enter");
    await expect(enterBtn).toBeVisible();
    await enterBtn.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/planta\?paso=1/);
    await expect(page.locator(".story--active .story__headline")).toBeVisible();

    // ArrowRight steps forward cleanly without pushing onto browser history; ArrowLeft steps back.
    await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(/paso=2/);
    await page.keyboard.press("ArrowLeft");
    await expect(page).toHaveURL(/paso=1/);

    // PageDown from outside .story-reel steps forward; activating a ruler mark moves focus to .story__title (ADR 0041 §6).
    await page.locator(".timeline__play").focus();
    await page.keyboard.press("PageDown");
    await expect(page).toHaveURL(/paso=2/);

    const morningMark = page.locator(".ruler__mark").nth(0);
    await morningMark.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/paso=1/);
    await expect(morningMark).toHaveAttribute("aria-current", "step");
    await expect(page.locator(".story--active .story__title")).toBeFocused();

    // Walk to closing and activate the year CTA via Enter, then Back leaves the tour cleanly.
    for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(/paso=cierre/);
    const yearCta = page.locator(".story--active .story__cta");
    await yearCta.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/historico\?tab=anual$/);

    await page.goBack();
    await expect(page).toHaveURL(/paso=cierre/);
    await page.goBack();
    await expect(page).toHaveURL(/\/(\?quality=video)?$/);
  });

  test("Flow 2: operates midday comparator by keyboard and syncs cf=1 in URL and readings", async ({ page }) => {
    await page.goto("/planta?paso=2&quality=video", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".story--active .story__headline")).toBeVisible();

    const withBess = page.locator(".story--active .story__compare-btn").nth(0);
    const withoutBess = page.locator(".story--active .story__compare-btn").nth(1);
    await withoutBess.focus();
    await page.keyboard.press("Enter");
    await expect(withoutBess).toHaveAttribute("aria-pressed", "true");
    await expect(page).toHaveURL(/cf=1/);
    await expect(page.locator(".values")).toContainText("Parada");
    await expect(page.locator(".values")).toContainText("contrafactual");

    await withBess.focus();
    await page.keyboard.press("Enter");
    await expect(withBess).toHaveAttribute("aria-pressed", "true");
    await expect(page).not.toHaveURL(/cf=1/);
    await expect(page.locator(".values")).not.toContainText("contrafactual");
  });

  test("Flow 3 (A-23): traps directory focus, restores focus to in-reel opener on Escape and handles invalid ?eq=", async ({
    page,
  }) => {
    await page.goto("/planta?paso=1&quality=video", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".story--active .story__headline")).toBeVisible();

    const hintLink = page.locator(".story--active .story__hint-link");
    await hintLink.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".directory")).toBeVisible();
    await expect(page.locator(".directory__search")).toBeFocused();

    // Shift+Tab wraps inside the modal directory.
    await page.keyboard.press("Shift+Tab");
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest(".directory")))).toBe(true);

    // Escape closes directory and restores focus back to the exact trigger inside the reel (A-23).
    await page.keyboard.press("Escape");
    await expect(page.locator(".directory")).toBeHidden();
    await expect(hintLink).toBeFocused();

    // Reopen, filter by keyboard, open EquipmentSheet via Enter, then press Escape -> returns to hintLink.
    await page.keyboard.press("Enter");
    await expect(page.locator(".directory__search")).toBeFocused();
    await page.keyboard.type("PV-B03");
    await expect(page.locator(".directory__item")).toHaveCount(1);
    await page.locator(".directory__item").first().focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".sheet")).toBeVisible();
    await expect(page.locator(".sheet")).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(page.locator(".sheet")).toBeHidden();
    await expect(hintLink).toBeFocused();

    // Direct deep link ?eq=PV-B03 returns focus to the active chapter title on Escape.
    await page.goto("/planta?paso=2&eq=PV-B03&quality=video", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".sheet")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".sheet")).toBeHidden();
    await expect(page.locator(".story--active .story__title")).toBeFocused();

    // Unknown ?eq= drops invalid parameter without opening a broken sheet.
    await page.goto("/planta?paso=2&eq=NO-EXISTE&quality=video", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".story--active .story__headline")).toBeVisible();
    await expect(page.locator(".sheet")).toHaveCount(0);
    await expect(page).not.toHaveURL(/eq=/);
  });

  test("Flow 4: completes closing -> grid annex -> weak grid -> play/pause -> closing by keyboard", async ({ page }) => {
    await page.goto("/planta?paso=cierre&quality=video", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".story--active .story__headline")).toBeVisible();

    const annexBtn = page.getByRole("button", { name: "Un evento de red (anexo)" });
    await annexBtn.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/anexo=red/);
    await expect(page.locator(".event-panel")).toBeVisible();
    await expect(page.locator(".story--active .story__rms-note")).toContainText(/RMS.*EMT/);

    const eventPlots = page.locator(".event-plot__canvas");
    await expect(eventPlots).toHaveCount(2);
    for (const plot of await eventPlots.all()) {
      await expect(plot).toHaveAttribute("role", "img");
      const label = (await plot.getAttribute("aria-label")) ?? "";
      expect(label.trim().length).toBeGreaterThan(5);
    }

    const weakBtn = page.locator(".event-mode-btn").nth(1);
    await weakBtn.focus();
    await page.keyboard.press("Enter");
    await expect(weakBtn).toHaveAttribute("aria-pressed", "true");

    const playBtn = page.locator(".timeline__play");
    await playBtn.focus();
    await page.keyboard.press("Enter");
    await expect(playBtn).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Enter");
    await expect(playBtn).toHaveAttribute("aria-pressed", "false");

    const backMark = page.locator(".timeline__event-mark");
    await backMark.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/paso=cierre/);
  });

  test("Flow 5 (A-18): preserves chosen extreme day across ES<->EN switch in /operacion and labels trends", async ({
    page,
  }) => {
    await stubLiveRuns(page, true);
    await stubRedata(page);
    await page.goto("/operacion?t=14:00&day=observed", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();

    const trendPlots = page.locator(".cr-trend__plot");
    await expect(trendPlots).toHaveCount(5);
    for (const plot of await trendPlots.all()) {
      await expect(plot).toHaveAttribute("role", "img");
      const label = (await plot.getAttribute("aria-label")) ?? "";
      expect(label.trim().length).toBeGreaterThan(5);
    }

    const extremeTab = page.locator('.cr-day-tab[data-day="extreme"]');
    await extremeTab.focus();
    await page.keyboard.press("Enter");
    await expect(extremeTab).toHaveAttribute("aria-pressed", "true");
    await expect(page).toHaveURL(/\?t=14:00&day=extreme$/);
    await expect(trendPlots).toHaveCount(4);

    // Switch language via TopBar keyboard activation -> must keep extreme day active on /en/operacion.
    await page.locator(".topbar__lang").focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/en\/operacion\?t=14:00&day=extreme$/);
    await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
    await expect(page.locator('.cr-day-tab[data-day="extreme"]')).toHaveAttribute("aria-pressed", "true");

    // Keyboard jump to an event updates the active timestamp on both the URL/KPI and timeline needle.
    const jump = page.locator(".cr-events__jump").last();
    const expectedTime = ((await jump.textContent()) ?? "").trim();
    await jump.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".ruler__needle-label")).toHaveText(expectedTime);
    await expect(page.locator(".cr-strip")).toContainText("2026-05-26");
  });

  test("Flow 6: switches /historico tabs and reads CursorPlot points via arrow keys", async ({ page }) => {
    await page.goto("/historico", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.hiw-page[data-year-status="ready"]')).toBeVisible();

    const degTab = page.locator('.history-tab[data-history-tab="degradacion"]');
    await degTab.focus();
    await page.keyboard.press("Enter");
    await expect(degTab).toHaveAttribute("aria-selected", "true");

    const plot = page.locator("#deg-10y ~ .year-chart .year-chart__plot, .year-chart__plot").first();
    await plot.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator(".year-chart__readout").first()).toContainText("SoH");

    const dailyTab = page.locator('.history-tab[data-history-tab="diario"]');
    await dailyTab.focus();
    await page.keyboard.press("Enter");
    await expect(dailyTab).toHaveAttribute("aria-selected", "true");
  });

  test("Flow 7 (A-18, A-26): handles search edge cases, preserves #hash across ES<->EN and renders Verified in EN", async ({
    page,
  }) => {
    await page.goto("/como-esta-hecho#hiw-validation", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.hiw-page[data-hiw-status="ready"]')).toBeVisible();
    expect(await page.evaluate(() => window.location.hash)).toBe("#hiw-validation");

    const search = page.getByRole("searchbox", { name: /Buscar por clave/ });
    for (const q of ["tensión", "%", "<script>", '"', "zzzz-no-match"]) {
      await search.fill(q);
      await expect(search).toHaveValue(q);
    }
    await search.fill("");

    // Switch language via TopBar -> keeps #hiw-validation and shows English column label "Verified".
    await page.locator(".topbar__lang").focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/en\/como-esta-hecho#hiw-validation$/);
    await expect(page.locator('.hiw-page[data-hiw-status="ready"]')).toBeVisible();
    await expect(page.locator("#hiw-registry ~ .hiw-table-wrap thead")).toContainText("Verified");
    await expect(page.locator("#hiw-registry ~ .hiw-table-wrap thead")).not.toContainText("Verif.");
  });

  test("Flow 8: normalizes legacy ?cap= links to new steps", async ({ page }) => {
    await page.goto("/planta?cap=3&quality=video", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/paso=2/);
    await page.goto("/planta?cap=0&quality=video", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".intro__enter")).toBeVisible();
  });
});

test.describe("A-25 wheel interrupts programmatic scroll lock immediately", () => {
  test.use({ reducedMotion: "no-preference" });

  test.beforeEach(async ({ page }) => {
    await stubLiveRuns(page);
  });

  test("Flow 9 (A-25): wheel scroll immediately unlocks chapter detection before 1500 ms settle timeout", async ({
    page,
  }) => {
    await page.goto("/planta?paso=1&quality=video", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".story--active .story__headline")).toBeVisible();

    await page.keyboard.press("ArrowRight");
    await expect(page.locator(".story--active .story__title")).toContainText("Mediodía");

    // Immediately interrupt the 1500 ms programmatic scroll settle lock with a wheel event + scroll forward to slot 3.
    await page.locator(".story-reel").evaluate((el) => {
      const slot3 = el.querySelector<HTMLElement>('[data-chapter="3"]');
      el.dispatchEvent(new WheelEvent("wheel", { deltaY: 400, bubbles: true }));
      if (slot3) el.scrollTo({ top: slot3.offsetTop, behavior: "auto" });
    });

    await expect(page.locator(".story--active .story__title")).toContainText("Noche", { timeout: 500 });
    await expect(page).toHaveURL(/paso=3/);
  });
});

test.describe("focus order of the plant view", () => {
  test("on a phone, Tab stays in the equipment sheet while it covers the page", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/planta?paso=2&eq=PV-B03&quality=video", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".sheet")).toBeFocused();
    const stops = await page.locator(".sheet :is(a, button)").count();
    for (let i = 0; i <= stops; i++) {
      await page.keyboard.press("Tab");
      expect(await page.evaluate(() => document.activeElement?.closest(".sheet") !== null)).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(page.locator(".story--active .story__title")).toBeFocused();
  });

  test("the scene takes the focus only where the arrow keys move it, and says so", async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const canvas = page.locator(".scene canvas");
    await expect(page.getByTestId("scene-loading")).toHaveCount(0, { timeout: 60_000 });
    await expect(canvas).not.toHaveAttribute("tabindex");
    await page.locator(".intro__enter").click();
    await expect(page.locator(".story--active .story__title")).toBeVisible();
    await expect(canvas).toHaveAttribute("tabindex", "0");
    await expect(page.getByRole("application", { name: "las flechas del teclado" })).toBeVisible();
  });
});
