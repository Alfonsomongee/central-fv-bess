/**
 * The tour of ADR 0032 (T11): four steps of one day, a closing on the year and an annex.
 * No reference images: each test reads the page.
 */
import { expect, test } from "@playwright/test";
import { stubLiveRuns } from "./liveRuns";

test.use({ reducedMotion: "reduce" });

test.beforeEach(async ({ page }) => {
  await stubLiveRuns(page);
});

/** What a quarter of an hour lasts while the day plays (×600). */
const STEP_MS = 1500;

/** Scrolls the tour's column to the next chapter's section, as a reader does (ADR 0041). */
const scrollNext = async (page: import("@playwright/test").Page, back = false): Promise<void> => {
  await page.locator(".story-reel").evaluate((el, up) => {
    const slot = el.querySelector(".story--active")?.closest(".story-reel__slot");
    const target = (up ? slot?.previousElementSibling : slot?.nextElementSibling) as HTMLElement | null | undefined;
    if (target) el.scrollTo({ top: target.offsetTop });
  }, back);
};

test("the intro walks through four steps and ends in the closing about the year", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.locator(".intro__enter").click();
  await page.waitForURL("**/planta?paso=1**");

  for (const [n, title] of [
    [1, "Mañana"],
    [2, "Mediodía"],
    [3, "Noche"],
    [4, "El día"],
  ] as const) {
    await expect(page).toHaveURL(new RegExp(`paso=${String(n)}`));
    // Each section opens with the moment it looks at; the balance is about the whole day.
    if (n < 4) await expect(page.locator(".story--active .story__time")).toHaveText(/^\d\d:\d\d$/);
    await expect(page.locator(".story--active .story__title")).toContainText(title);
    await expect(page.locator(".story--active .story__headline")).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`paso=${String(n)}`));
    await scrollNext(page);
  }

  await expect(page).toHaveURL(/paso=cierre/);
  await expect(page.locator(".story--active .story__step")).toHaveText("Cierre");
  await expect(page.locator(".story--active .story__headline")).toBeVisible();
  await expect(page.locator(".story--active .story__points li")).toHaveCount(3);
  await expect(page.locator(".story--active .story__cta")).toHaveAttribute("href", "/historico?tab=anual");
  // The closing is the end of the walk: the last section of the column, with no buttons to step on.
  await expect(page.locator(".story-reel__slot").last()).toHaveAttribute("data-chapter", "5");
  await expect(page.locator(".story--active .story__nav")).toHaveCount(0);
});

test("old ?cap= links land on the step that now tells the same thing", async ({ page }) => {
  const table: Array<[string, RegExp]> = [
    ["/planta?cap=1", /paso=1/],
    ["/planta?cap=2", /paso=1/],
    ["/planta?cap=3", /paso=2/],
    ["/planta?cap=4", /paso=3/],
    ["/planta?cap=5", /paso=4/],
    ["/planta?cap=6", /anexo=red/],
  ];
  for (const [from, to] of table) {
    await page.goto(from, { waitUntil: "domcontentloaded" });
    await expect(page.locator(".story--active .story__title")).toBeVisible();
    await expect(page, from).toHaveURL(to);
    await expect(page, from).not.toHaveURL(/cap=/);
  }
  await page.goto("/planta?cap=0", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".intro__enter")).toBeVisible();
  await expect(page).not.toHaveURL(/planta/);
});

test("the main view keeps four persistent controls at a step (ADR 0041 drops Previous / Next)", async ({ page }) => {
  await page.goto("/planta?paso=2", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".story--active .story__headline")).toBeVisible();
  expect(await page.locator("[data-control]:visible").count()).toBe(4);
});

test("the readings are four, in plain words: at 14:00 the battery stores, with no minus sign or acronym (T13)", async ({
  page,
}) => {
  await page.goto("/planta?paso=2", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".story--active .story__headline")).toBeVisible();
  const items = page.locator(".values__item:visible");
  await expect(items).toHaveCount(4);
  await expect(items.locator(".values__label")).toHaveText(["Sol", "Batería", "Red", "Precio"]);
  const values = page.locator(".values");
  await expect(values).toContainText("guarda");
  const text = await values.innerText();
  expect(text).not.toMatch(/\b(FV|BESS|POI)\b/);
  // The only minus sign is the price's own: the price at noon is negative.
  expect(text.match(/−/g)?.length ?? 0).toBe(1);
  await expect(page.locator(".values__item", { hasText: "Precio" })).toContainText("precio negativo");
});

test("a figure that is the headline is not repeated in the paragraph", async ({ page }) => {
  for (const paso of ["1", "2", "3", "4", "cierre"]) {
    await page.goto(`/planta?paso=${paso}`, { waitUntil: "domcontentloaded" });
    const headline = page.locator(".story--active .story__headline-value");
    await expect(headline).toBeVisible();
    const big = (await headline.innerText()).trim();
    expect(await page.locator(".story--active .story__body").innerText(), `paso ${paso}`).not.toContain(big);
  }
});

test("the balance draws two bars and a text alternative", async ({ page }) => {
  await page.goto("/planta?paso=4", { waitUntil: "domcontentloaded" });
  const balance = page.locator(".story--active .balance");
  await expect(balance).toBeVisible();
  await expect(balance).toHaveAttribute("role", "img");
  await expect(balance.locator(".balance__row")).toHaveCount(2);
  const aria = (await balance.getAttribute("aria-label")) ?? "";
  expect(aria).toContain("Con batería");
  expect(aria).toContain("Sin batería");
});

test("the day stops when the reader leaves the tour while it plays", async ({ page }) => {
  await page.goto("/planta?paso=1&t=08:00&quality=video", { waitUntil: "domcontentloaded" });
  await page.locator(".timeline__play").click();
  // The link to «Hoy» carries the time on screen: it moves with the day.
  const today = page.locator('.topbar a[href*="/operacion"]');
  await expect(today).not.toHaveAttribute("href", /t=08(:|%3A)00$/);
  await page.locator('.topbar a[href="/historico"]').click();
  await expect(page).toHaveURL(/\/historico/);
  const left = await today.getAttribute("href");
  await page.waitForTimeout(2 * STEP_MS);
  expect(await today.getAttribute("href")).toBe(left);
});

test("the annex is reached from the closing and goes back to it", async ({ page }) => {
  await page.goto("/planta?paso=cierre", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Un evento de red (anexo)" }).click();
  await expect(page).toHaveURL(/anexo=red/);
  await expect(page.locator(".story--active .story__step")).toHaveText("Anexo");
  await page.locator(".timeline__event-mark").click();
  await expect(page).toHaveURL(/paso=cierre/);
});

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`the cover has one primary button and the day's income in view at ${String(viewport.width)}x${String(viewport.height)}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const enter = page.locator(".intro__enter");
    await expect(enter).toBeVisible();
    await expect(enter).toHaveText(/Ver el día en 4 pasos/);
    // One primary button; the only other link on the panel is the quiet one to «Cómo está hecho».
    await expect(page.locator(".intro button, .intro a.intro__enter")).toHaveCount(1);
    await expect(page.locator(".intro__how")).toHaveAttribute("href", "/como-esta-hecho");

    const figures = page.locator(".intro__body .figure");
    await expect(figures).toHaveCount(2);
    for (const figure of await figures.all()) {
      await expect(figure).toContainText("€");
      const box = await figure.boundingBox();
      expect(box, "the figure has a box").not.toBeNull();
      expect((box?.y ?? 0) + (box?.height ?? 0), "visible without scrolling").toBeLessThanOrEqual(viewport.height);
    }
    const buttonBox = await enter.boundingBox();
    expect((buttonBox?.y ?? 0) + (buttonBox?.height ?? 0)).toBeLessThanOrEqual(viewport.height);
    // «Mérida» is written in lower case, not in capitals (ADR 0021).
    expect(await page.locator(".intro__kicker-place").evaluate((el) => getComputedStyle(el).textTransform)).toBe("none");
    // No range of prices and no live-run link on the cover.
    await expect(page.locator(".intro__meta-price")).toHaveCount(0);
    await expect(page.locator(".intro__live-link")).toHaveCount(0);
  });
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
]) {
  test(`the chart has two named lanes, named marks and fits in 120 px at ${String(viewport.width)}x${String(viewport.height)} (T14)`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/planta?paso=1", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".story--active .story__headline")).toBeVisible();

    const bar = await page.locator(".timeline").boundingBox();
    expect(bar?.height ?? 0, "height of the time bar").toBeLessThanOrEqual(120);

    await expect(page.locator(".ruler__label")).toHaveText(["Precio, €/MWh", "Potencia, MW"]);
    const lanes = page.locator(".ruler__lane");
    await expect(lanes).toHaveCount(2);
    await expect(lanes.nth(0)).toHaveAttribute("role", "img");
    await expect(lanes.nth(0)).toHaveAttribute("aria-label", /Precio, €\/MWh\. Precio del mercado diario de .* a .*/);
    await expect(lanes.nth(1)).toHaveAttribute("aria-label", /Potencia, MW\..*La batería guarda hasta .* entre .* y .*/);
    // The hatch of the hours at or below zero lives in the price lane only.
    await expect(lanes.nth(0).locator("pattern")).toHaveCount(1);
    await expect(lanes.nth(1).locator("pattern")).toHaveCount(0);

    // No corner legend, no numerals, no «Evento» button; the play button says how long a day takes.
    await expect(page.locator(".ruler__legend")).toHaveCount(0);
    await expect(page.locator(".timeline__event-mark")).toHaveCount(0);
    await expect(page.locator(".timeline__play")).toContainText(/24 h en 2,4 min/);

    // The three named marks lead to 09:00, 14:00 and 22:00, and the needle says the hour.
    const marks = page.locator(".ruler__mark");
    await expect(marks).toHaveText(["Mañana", "Mediodía", "Noche"]);
    for (const [i, hour] of ["09:00", "14:00", "22:00"].entries()) {
      await marks.nth(i).click();
      await expect(page.locator(".ruler__needle-label")).toHaveText(hour);
      await expect(page.locator(".timeline__range")).toHaveAttribute("aria-valuetext", new RegExp(`^${hour}, precio .*, batería `));
    }
  });
}

const SUBJECTS: Record<string, string | null> = {
  "1": "Seguidores",
  "2": "Batería",
  "3": "Subestación · salida a la red",
  "4": null,
};

for (const viewport of [
  { width: 1440, height: 900, column: 400 },
  { width: 1280, height: 720, column: 360 },
]) {
  test(`the text column is fixed: ${String(viewport.column)} px wide, one chapter per screen, one subject label at ${String(viewport.width)}x${String(viewport.height)} (T15, ADR 0041)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const labels: (string | null)[] = [];
    for (const paso of ["1", "2", "3", "4"]) {
      await page.goto(`/planta?paso=${paso}`, { waitUntil: "domcontentloaded" });
      await expect(page.locator(".story--active .story__headline")).toBeVisible();
      const panel = await page.locator(".story").boundingBox();
      const topbar = await page.locator(".topbar").boundingBox();
      const hud = await page.locator(".hud").boundingBox();
      expect(panel?.width).toBe(viewport.column);
      // From the edge of the top bar to the edge of the bottom bar.
      expect(Math.abs((panel?.y ?? 0) - ((topbar?.y ?? 0) + (topbar?.height ?? 0)))).toBeLessThanOrEqual(1);
      expect(Math.abs((panel?.y ?? 0) + (panel?.height ?? 0) - (hud?.y ?? 0))).toBeLessThanOrEqual(1);
      // Each chapter is one screen of the column: its section fits in it and is as tall as it.
      const fit = await page.locator(".story-reel").evaluate((el) => {
        const slot = el.querySelector(".story--active")?.closest<HTMLElement>(".story-reel__slot");
        return { section: slot?.offsetHeight ?? 0, box: el.clientHeight };
      });
      expect(Math.abs(fit.section - fit.box), `paso ${paso} section height`).toBeLessThanOrEqual(1);
      const label = page.getByTestId("subject-label");
      if (SUBJECTS[paso] === null) {
        await expect(label).toHaveCount(0);
        labels.push(null);
      } else {
        // Appears once the 3D scene has drawn its first frame.
        await expect(label).toHaveText(SUBJECTS[paso] ?? "", { timeout: 60_000 });
        labels.push(await label.textContent());
      }
    }
    expect(labels).toEqual(["Seguidores", "Batería", "Subestación · salida a la red", null]);
  });
}

test("the annex has one selector, two indicators and no dotted figures; the rest is for engineers (T16)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/planta?anexo=red", { waitUntil: "domcontentloaded" });
  const panel = page.locator(".event-panel");
  await expect(panel).toBeVisible();
  // One selector: how strong the grid is (the charts show both controls at once).
  await expect(panel.locator(".event-panel__control-row")).toHaveCount(1);
  await expect(panel.locator(".event-mode-btn")).toHaveText([/Red fuerte/, /Red débil/]);
  // Two indicators in view; the other two inside a closed <details>.
  await expect(panel.locator("> .event-kpis .event-kpi")).toHaveCount(2);
  const engineers = panel.locator("details.event-engineers");
  await expect(engineers).not.toHaveAttribute("open", "");
  await expect(engineers.locator(".event-kpi")).toHaveCount(2);
  // A single note, and no figure underlined as illustrative.
  await expect(panel.locator(".figure--illustrative")).toHaveCount(0);
  await expect(panel.locator(".event-panel__note")).toHaveCount(1);
  // The 3D scene stays behind, dimmed.
  await expect(page.locator(".scene")).toHaveClass(/scene--annex/);
});

test("the annex is reached from the closing, from Hoy and from Cómo está hecho (T16)", async ({ page }) => {
  await page.goto("/operacion", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".cr-annex-link a")).toHaveAttribute("href", "/planta?anexo=red");
  await page.goto("/como-esta-hecho", { waitUntil: "domcontentloaded" });
  await expect(page.locator('a[href="/planta?anexo=red"]')).toHaveCount(1);
  await page.goto("/en/como-esta-hecho", { waitUntil: "domcontentloaded" });
  await expect(page.locator('a[href="/en/planta?anexo=red"]')).toHaveCount(1);
  await page.goto("/planta?cap=6", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/anexo=red/);
});

test.describe("the tour on a phone (T21)", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("scene on top, chart, readings and the scrolling text below, nothing wider than the screen", async ({ page }) => {
    await page.goto("/planta?paso=2", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".story--active .story__headline")).toBeVisible();

    const scene = await page.locator(".scene").boundingBox();
    expect((scene?.height ?? 0) / 844).toBeGreaterThanOrEqual(0.4);

    // Order from the top: bar, scene, chart, readings, then the column that scrolls (ADR 0041).
    const chart = await page.locator(".ruler__track--lanes").boundingBox();
    const readings = await page.locator(".hud .values--compact").boundingBox();
    const title = await page.locator(".story--active .story__title").boundingBox();
    expect(chart?.y ?? 0).toBeGreaterThanOrEqual((scene?.y ?? 0) + (scene?.height ?? 0) - 1);
    expect(readings?.y ?? 0).toBeGreaterThanOrEqual((chart?.y ?? 0) + (chart?.height ?? 0));
    expect(title?.y ?? 0).toBeGreaterThanOrEqual((readings?.y ?? 0) + (readings?.height ?? 0) - 1);

    // Three readings on one line, one lane for the chart.
    const items = page.locator(".values__item:visible");
    await expect(items).toHaveCount(3);
    const ys = await items.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().y)));
    expect(new Set(ys).size).toBe(1);
    const lanes = await page.locator(".ruler__lane").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().y));
    expect(new Set(lanes.map(Math.round)).size).toBe(1);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    // Buttons the thumb presses are at least 44 px tall.
    for (const selector of [".timeline__play", ".ruler__mark", ".story--active .story__compare button"]) {
      for (const box of await page.locator(selector).evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))) {
        expect(box, selector).toBeGreaterThanOrEqual(43.5);
      }
    }
  });

  test("scrolling the text changes the step, and the scene stays where it is (ADR 0041)", async ({ page }) => {
    await page.goto("/planta?paso=1", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".story--active .story__headline")).toBeVisible();
    const sceneBefore = await page.locator(".scene").boundingBox();
    await scrollNext(page);
    await expect(page).toHaveURL(/paso=2/);
    await expect(page.locator(".story--active .story__title")).toContainText("Mediodía");
    expect(await page.locator(".scene").boundingBox()).toEqual(sceneBefore);
    await scrollNext(page, true);
    await expect(page).toHaveURL(/paso=1/);
  });
});

test("dragging the scene pans along the ground and the view stays inside the plant's limits", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/planta?paso=3&quality=low", { waitUntil: "domcontentloaded" });
  await page.waitForSelector('.scene[data-frame-ready="true"]', { timeout: 120000 });
  await page.waitForTimeout(1500);
  const shot = () => page.screenshot({ clip: { x: 400, y: 60, width: 880, height: 470 }, animations: "allow", caret: "initial" });
  const before = await shot();
  await page.mouse.move(900, 360);
  await page.mouse.down();
  await page.mouse.move(700, 300, { steps: 2 });
  await page.mouse.up();
  await page.waitForTimeout(800);
  const afterPan = await shot();
  expect(afterPan.equals(before)).toBe(false);
  // A huge drag must not lose the plant: the canvas still shows scene content, not a flat sky/ground fill.
  for (let i = 0; i < 3; i++) {
    await page.mouse.move(900, 360);
    await page.mouse.down();
    await page.mouse.move(100, 360, { steps: 2 });
    await page.mouse.up();
  }
  await page.waitForTimeout(500);
  const far = await shot();
  expect(far.length).toBeGreaterThan(20_000);
});

test("double-clicking the ground flies the view there, and the wheel zooms toward the cursor", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/planta?paso=3&quality=low", { waitUntil: "domcontentloaded" });
  await page.waitForSelector('.scene[data-frame-ready="true"]', { timeout: 120000 });
  await page.waitForTimeout(1500);
  const shot = () => page.screenshot({ clip: { x: 400, y: 60, width: 880, height: 470 }, animations: "allow", caret: "initial" });
  const before = await shot();
  await page.mouse.dblclick(1000, 450);
  await page.waitForTimeout(1500);
  const afterFly = await shot();
  expect(afterFly.equals(before)).toBe(false);
  await page.mouse.move(1000, 450);
  await page.mouse.wheel(0, -400);
  await page.waitForTimeout(1200);
  expect((await shot()).equals(afterFly)).toBe(false);
});
