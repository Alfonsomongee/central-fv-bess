import { expect, test } from "@playwright/test";
import { activeFigure } from "./tourPage";
import { withoutScene } from "./device";
import { stubLiveRuns, stubRedata } from "./liveRuns";

test.use({ reducedMotion: "reduce" });

test.beforeEach(async ({ page }) => {
  await withoutScene(page);
  await stubLiveRuns(page);
});

test.describe("Block F keyboard navigation, focus restoration and i18n continuity", () => {
  test("Flow 1: completes cover -> tour -> closing -> year using only the keyboard", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const enterBtn = page.locator(".cover__enter");
    await expect(enterBtn).toBeVisible();
    await enterBtn.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/planta\?paso=1/);
    await expect(page.locator(".beat[data-active] .beat__figure")).toBeVisible();

    // ArrowRight steps forward cleanly without pushing onto browser history; ArrowLeft steps back.
    await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(/paso=1&plano=2/);
    await page.keyboard.press("ArrowLeft");
    await expect(page).toHaveURL(/paso=1&t=/);

    // PageDown steps a whole chapter from anywhere; activating a ruler mark moves focus to the title (ADR 0041 §6).
    await page.locator(".timeline__play").focus();
    await page.keyboard.press("PageDown");
    await expect(page).toHaveURL(/paso=2/);

    const morningMark = page.locator(".ruler__mark").nth(0);
    await morningMark.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/paso=1/);
    await expect(morningMark).toHaveAttribute("aria-current", "step");
    await expect(page.locator(".beat[data-active] .beat__title")).toBeFocused();

    // Walk beat by beat to the closing and activate the year CTA via Enter, then Back leaves the tour cleanly.
    for (let i = 0; i < 10; i++) await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(/paso=cierre/);
    const yearCta = page.locator(".beat[data-active] .beat__link--main");
    await yearCta.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/historico\?tab=anual$/);

    await page.goBack();
    await expect(page).toHaveURL(/paso=cierre/);
    await page.goBack();
    await expect(page).toHaveURL(/:\d+\/$/);
  });

  test("Flow 2: operates midday comparator by keyboard and syncs cf=1 in URL and readings", async ({ page }) => {
    await page.goto("/planta?paso=2&plano=3", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".beat[data-active] .beat__figure")).toBeVisible();

    const withBess = page.locator(".beat[data-active] .beat__compare-btn").nth(0);
    const withoutBess = page.locator(".beat[data-active] .beat__compare-btn").nth(1);
    await withoutBess.focus();
    await page.keyboard.press("Enter");
    await expect(withoutBess).toHaveAttribute("aria-pressed", "true");
    await expect(page).toHaveURL(/cf=1/);
    await expect(page.locator(".readings")).toContainText("Parada");
    await expect(page.locator(".readings")).toContainText("contrafactual");

    await withBess.focus();
    await page.keyboard.press("Enter");
    await expect(withBess).toHaveAttribute("aria-pressed", "true");
    await expect(page).not.toHaveURL(/cf=1/);
    await expect(page.locator(".readings")).not.toContainText("contrafactual");
  });

  test("Flow 3 (A-23): traps directory focus, restores focus to in-reel opener on Escape and handles invalid ?eq=", async ({
    page,
  }) => {
    await page.goto("/planta?paso=1", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".beat[data-active] .beat__figure")).toBeVisible();

    const hintLink = page.locator(".beat[data-active]").getByRole("button", { name: /^Ver los \d+ equipos$/ });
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
    await page.goto("/planta?paso=2&eq=PV-B03", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".sheet")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".sheet")).toBeHidden();
    await expect(page.locator(".beat[data-active] .beat__title")).toBeFocused();

    // Unknown ?eq= drops invalid parameter without opening a broken sheet.
    await page.goto("/planta?paso=2&eq=NO-EXISTE", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".beat[data-active] .beat__figure")).toBeVisible();
    await expect(page.locator(".sheet")).toHaveCount(0);
    await expect(page).not.toHaveURL(/eq=/);
  });

  test("Flow 4: completes closing -> grid annex -> weak grid -> play/pause -> closing by keyboard", async ({ page }) => {
    await page.goto("/planta?paso=cierre", { waitUntil: "domcontentloaded" });
    await expect(activeFigure(page)).toBeVisible();

    const annexBtn = page.getByRole("button", { name: "Un evento de red (anexo)" });
    await annexBtn.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/anexo=red/);
    await expect(page.locator(".event-panel")).toBeVisible();
    await expect(page.locator(".beat[data-active] .beat__body")).toContainText(/RMS.*EMT/);

    const eventPlots = page.locator(".event-plot__canvas");
    await expect(eventPlots).toHaveCount(1);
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
    // It waits, disabled, for the data of the other grid.
    await expect(playBtn).toBeEnabled();
    await playBtn.focus();
    await page.keyboard.press("Enter");
    await expect(playBtn).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Enter");
    await expect(playBtn).toHaveAttribute("aria-pressed", "false");

    const backMark = page.getByRole("button", { name: "Volver al recorrido" });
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
    await expect(trendPlots).toHaveCount(6);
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
    await expect(trendPlots).toHaveCount(5);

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
    await expect(page.locator(".now__time")).toHaveText(expectedTime);
    await expect(page.locator(".now__title")).toContainText(/May|26/);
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
    await page.goto("/planta?cap=3", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/paso=2/);
    await page.goto("/planta?cap=0", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".cover__enter")).toBeVisible();
  });
});

test.describe("the other instruments, from the keyboard", () => {
  test("the time bar moves by quarters and goes to both ends of the day", async ({ page }) => {
    await page.goto("/planta?paso=1", { waitUntil: "domcontentloaded" });
    const range = page.locator(".timeline__range");
    const needle = page.locator(".ruler__needle-label");
    await range.focus();
    await expect(needle).toHaveText("09:00");
    await page.keyboard.press("ArrowRight");
    await expect(needle).toHaveText("09:15");
    await page.keyboard.press("ArrowLeft");
    await expect(needle).toHaveText("09:00");
    await page.keyboard.press("End");
    await expect(needle).toHaveText("23:45");
    await page.keyboard.press("Home");
    await expect(needle).toHaveText("00:00");
    await expect(range).toHaveAttribute("aria-valuetext", /^00:00, /);
    // Moving the hour is not walking the story.
    await expect(page).toHaveURL(/paso=1(?!&plano)/);
  });

  test("each machine of the single-line diagram can be chosen, opened and left", async ({ page }) => {
    await page.goto("/operacion", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
    const parts = page.locator(".sld__interactive");
    await expect(parts).toHaveCount(12);
    for (const part of await parts.all()) await expect(part).toHaveAttribute("aria-label", /\S/);
    const transformer = page.getByRole("button", { name: /^TR-30-220/ });
    await transformer.focus();
    await page.keyboard.press("Enter");
    await expect(transformer).toHaveAttribute("aria-pressed", "true");
    const chosen = page.locator(".now__equipment");
    await expect(chosen).toContainText("TR-30-220");
    await page.keyboard.press("Escape");
    await expect(chosen).toHaveCount(0);
    await expect(transformer).toBeFocused();
    await expect(transformer).toHaveAttribute("aria-pressed", "false");

    await page.keyboard.press("Space");
    await chosen.getByRole("link", { name: "Ver su ficha" }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/planta\?.*eq=TR-30-220/);
    await expect(page.locator(".sheet")).toContainText("TR-30-220");
  });

  test("the year on the field is read day by day and quarter by quarter", async ({ page }) => {
    await page.goto("/historico", { waitUntil: "domcontentloaded" });
    const cloth = page.locator(".tapestry__cloth");
    const reading = page.locator("#year-reading");
    await expect(cloth).toBeVisible();
    await cloth.focus();
    const when = async (key: string): Promise<string> => {
      const before = await reading.innerText();
      await page.keyboard.press(key);
      await expect(reading).not.toHaveText(before);
      return page.locator(".landscape__when").innerText();
    };
    const start = await when("ArrowRight");
    expect(start).toMatch(/12:00$/);
    const nextDay = await when("ArrowRight");
    expect(nextDay).toMatch(/12:00$/);
    expect(nextDay).not.toBe(start);
    expect(await when("ArrowUp")).toMatch(/12:15$/);
    expect(await when("PageDown")).not.toBe(nextDay);
    const first = await when("Home");
    const last = await when("End");
    expect(first).not.toBe(last);
  });
});

for (const reducedMotion of ["reduce", "no-preference"] as const) {
  test.describe(`a change of page, motion: ${reducedMotion}`, () => {
    test.use({ reducedMotion });

    test("the focus goes to the title of the new page, which starts at its top", async ({ page }) => {
      await page.goto("/planta?paso=1", { waitUntil: "domcontentloaded" });
      await expect(page.locator(".beat[data-active] .beat__title")).toBeVisible();
      for (const [link, path] of [
        ['.topbar__tab[href*="/operacion"]', /\/operacion/],
        ['.topbar__tab[href*="/historico"]', /\/historico/],
        [".topbar__meta", /\/como-esta-hecho/],
        ['.topbar__tab[href*="/planta"]', /\/planta/],
      ] as const) {
        await page.evaluate(() => {
          window.scrollTo(0, 400);
        });
        await page.locator(link).focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(path);
        await expect(page.locator("h1"), String(path)).toBeFocused();
        expect(await page.evaluate(() => window.scrollY)).toBe(0);
      }
    });
  });
}

test.describe("A-25 a touch interrupts the lock of a programmatic scroll at once", () => {
  test.use({ reducedMotion: "no-preference" });

  test.beforeEach(async ({ page }) => {
    await stubLiveRuns(page);
  });

  test("Flow 9 (A-25): a touch on the text unlocks the detection of the beat before the 1500 ms of the settle timeout", async ({
    page,
  }) => {
    await page.goto("/planta?paso=1", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".beat[data-active] .beat__figure")).toBeVisible();

    await page.keyboard.press("PageDown");
    await expect(page).toHaveURL(/paso=2/);

    // The reader takes over while the text is still on its way: it follows the finger, not the lock.
    await page.locator(".reel").evaluate((el) => {
      const slot = el.querySelector<HTMLElement>('[data-slot="3.0"]');
      el.dispatchEvent(new Event("touchstart", { bubbles: true }));
      if (slot) el.scrollTo({ top: slot.offsetTop, behavior: "auto" });
    });
    await expect(page.locator('.beat[data-active][data-chapter-id="3"]')).toBeVisible({ timeout: 500 });
    await expect(page).toHaveURL(/paso=3/);
  });
});

test.describe("focus order of the plant view", () => {
  test("on a phone, Tab stays in the equipment sheet while it covers the page", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/planta?paso=2&eq=PV-B03", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".sheet")).toBeFocused();
    const stops = await page.locator(".sheet :is(a, button)").count();
    for (let i = 0; i <= stops; i++) {
      await page.keyboard.press("Tab");
      expect(await page.evaluate(() => document.activeElement?.closest(".sheet") !== null)).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(page.locator(".beat[data-active] .beat__title")).toBeFocused();
  });

  test("Tab goes from the beat in force to the way on, and back, without turning the page", async ({ page }) => {
    for (const url of ["/planta?paso=1", "/planta?paso=2&plano=3"]) {
      await page.goto(url, { waitUntil: "domcontentloaded" });
      const title = page.locator(".beat[data-active] .beat__title");
      await expect(title).toBeVisible();
      const hour = page.locator(".timeline__range");
      const at = (await hour.getAttribute("aria-valuetext")) ?? "";
      const place = page.url();
      const next = page.locator(".plinth__next");
      const stops = page.locator(".beat[data-active] :is(a, button)");
      await expect(stops.first()).toBeVisible();
      const count = await stops.count();
      expect(count, url).toBeGreaterThan(1);

      await title.focus();
      for (let i = 0; i < count; i++) {
        await page.keyboard.press("Tab");
        await expect(stops.nth(i), url).toBeFocused();
      }
      await page.keyboard.press("Tab");
      await expect(next, url).toBeFocused();
      for (let i = count - 1; i >= 0; i--) {
        await page.keyboard.press("Shift+Tab");
        await expect(stops.nth(i), url).toBeFocused();
      }
      // The observer of the reel answers a frame or two later.
      await page.waitForTimeout(300);
      expect(page.url()).toBe(place);
      await expect(hour).toHaveAttribute("aria-valuetext", at);
      // The other beats are still there for whoever reads the page and does not look at it.
      await expect(page.locator(".reel").getByRole("button", { name: "Fuentes de estas cifras" })).toHaveCount(await page.locator(".beat").count());
    }
  });

  test("the scene takes the focus only where the arrow keys move it, and says so", async ({ page }) => {
    test.setTimeout(240_000);
    // With a day already closed the scene comes to the cover by itself.
    await page.goto("/?suelta=20:45&quality=low&gpu=webgl", { waitUntil: "domcontentloaded" });
    const canvas = page.locator(".scene canvas");
    await expect(page.locator(".cover__sky")).toHaveAttribute("data-live", "true", { timeout: 200_000 });
    await expect(canvas).not.toHaveAttribute("tabindex");
    await page.locator(".cover__enter").click();
    await expect(page.locator(".beat[data-active] .beat__title")).toBeVisible();
    await expect(canvas).toHaveAttribute("tabindex", "0");
    await expect(page.getByRole("application", { name: "las flechas del teclado" })).toBeVisible();
  });
});
