/**
 * The tour: a cover, four chapters of one day told in beats, a closing on the year and an annex (ADR 0032, 0046).
 * No reference images and no scene: each test reads the page, the same on any machine.
 */
import { expect, test, type Page } from "@playwright/test";
import { withoutScene } from "./device";
import { stubLiveRuns } from "./liveRuns";
import { activeBeat, activeFigure, beatPath, beatTitles } from "./tourPage";

test.use({ reducedMotion: "reduce" });

test.beforeEach(async ({ page }) => {
  await withoutScene(page);
  await stubLiveRuns(page);
});

const BEATS = beatTitles();
/** What a quarter of an hour lasts while the day plays (×600). */
const STEP_MS = 1500;

/** How far the text stands from the top of the beat in force, in pixels. */
const offTheBeat = (page: Page): Promise<number> =>
  page.locator(".reel").evaluate((el) => {
    const slot = el.querySelector<HTMLElement>(".beat[data-active]")?.closest<HTMLElement>(".reel__slot");
    return Math.round(el.scrollTop - (slot?.offsetTop ?? Number.NaN));
  });

/** Scrolls the text to the next beat, as a finger does. */
const scrollNext = async (page: Page, back = false): Promise<void> => {
  await page.locator(".reel").evaluate((el, up) => {
    const slot = el.querySelector(".beat[data-active]")?.closest(".reel__slot");
    const target = (up ? slot?.previousElementSibling : slot?.nextElementSibling) as HTMLElement | null | undefined;
    if (target) el.scrollTo({ top: target.offsetTop });
  }, back);
};

test("the cover walks through four chapters, beat by beat, and ends in the closing about the year", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.locator(".cover__enter").click();
  await page.waitForURL("**/planta?paso=1**");
  await expect(page.locator(".reel__slot")).toHaveCount(BEATS.length);

  for (const { chapter, beat, title } of BEATS) {
    await expect(activeBeat(page).locator(".beat__title")).toHaveText(title);
    await expect(activeFigure(page)).toHaveText(/\d/);
    await expect(page).toHaveURL(new RegExp(`paso=${chapter === 5 ? "cierre" : String(chapter)}${beat > 0 ? `&plano=${String(beat + 1)}` : "(&t=|$)"}`));
    await scrollNext(page);
  }

  // The closing is the end of the walk: the last of the column, with no button to step on.
  await expect(page.locator(".reel__slot").last()).toHaveAttribute("data-chapter", "5");
  await expect(page.locator(".plinth__next")).toHaveCount(0);
  await expect(activeBeat(page).locator(".beat__link--main")).toHaveAttribute("href", "/historico?tab=anual");
});

test("«Seguir» and the wheel advance one beat each", async ({ page }) => {
  await page.goto("/planta?paso=1", { waitUntil: "domcontentloaded" });
  await expect(activeBeat(page).locator(".beat__title")).toHaveText(BEATS[0]?.title ?? "");
  await page.locator(".plinth__next").click();
  await expect(page).toHaveURL(/paso=1&plano=2/);
  await activeBeat(page).hover();
  // One notch, however long, is one beat.
  await page.mouse.wheel(0, 400);
  await expect(page).toHaveURL(/paso=1&plano=3/);
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/paso=1&plano=3/);
  await page.mouse.wheel(0, -120);
  await expect(page).toHaveURL(/paso=1&plano=2/);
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
    await expect(activeBeat(page).locator(".beat__title")).toBeVisible();
    await expect(page, from).toHaveURL(to);
    await expect(page, from).not.toHaveURL(/cap=/);
  }
  await page.goto("/planta?cap=0", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".cover__enter")).toBeVisible();
  await expect(page).not.toHaveURL(/planta/);
});

test("the main view keeps at most five persistent controls and five values (PRODUCT §3)", async ({ page }) => {
  for (const { chapter, beat } of BEATS) {
    await page.goto(beatPath(chapter, beat), { waitUntil: "domcontentloaded" });
    await expect(activeFigure(page)).toBeVisible();
    const controls = await page.locator("[data-control]:visible").evaluateAll((all) => all.map((el) => el.getAttribute("data-control")));
    const walk = ["view-switch", "how-it-works", "language", "timeline"];
    expect(controls, beatPath(chapter, beat)).toEqual(chapter === 5 ? walk : [...walk, "next"]);
    const readings = await page.locator(".readings__row:visible").count();
    expect(readings + (await activeFigure(page).count()), beatPath(chapter, beat)).toBeLessThanOrEqual(5);
  }
});

test("the readings are four, in plain words: at 14:00 the battery stores, with no minus sign or acronym (T13)", async ({
  page,
}) => {
  await page.goto("/planta?paso=2", { waitUntil: "domcontentloaded" });
  await expect(activeFigure(page)).toBeVisible();
  const items = page.locator(".readings__row:visible");
  // What the battery stores is painted in the wall at this hour, so the other three are read.
  await expect(items.locator(".readings__label")).toHaveText(["Sol usado", "Red", "Precio"]);
  await expect(activeBeat(page).locator(".beat__label")).toHaveText("guarda la batería");
  await page.locator(".timeline__range").focus();
  await page.keyboard.press("ArrowRight");
  await expect(items.locator(".readings__label")).toHaveText(["Sol usado", "Batería", "Red", "Precio"]);
  const values = page.locator(".readings");
  await expect(values).toContainText("guarda");
  const text = await values.innerText();
  expect(text).not.toMatch(/\b(FV|BESS|POI)\b/);
  // The only minus sign is the price's own: the price at noon is negative.
  expect(text.match(/−/g)?.length ?? 0).toBe(1);
  await expect(page.locator('.readings__row[data-reading="price"]')).toContainText("precio negativo");
});

test("a figure that is painted large is not repeated in the paragraph", async ({ page }) => {
  for (const { chapter, beat } of BEATS) {
    await page.goto(beatPath(chapter, beat), { waitUntil: "domcontentloaded" });
    await expect(activeFigure(page)).toBeVisible();
    const big = (await activeFigure(page).innerText()).trim();
    expect(await activeBeat(page).locator(".beat__body").innerText(), beatPath(chapter, beat)).not.toContain(big);
  }
});

test("the figure says which hour it belongs to once the reader moves the clock", async ({ page }) => {
  await page.goto("/planta?paso=2", { waitUntil: "domcontentloaded" });
  const label = activeBeat(page).locator(".beat__label");
  await expect(label).toHaveText("guarda la batería");
  await page.locator(".timeline__range").focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
  await expect(page.locator(".ruler__needle-label")).toHaveText("15:00");
  await expect(label).toHaveText("guarda la batería a las 14:00");
});

test("the money of the day is one band to scale, with what the battery adds on it and the two totals under it", async ({ page }) => {
  await page.goto("/planta?paso=4", { waitUntil: "domcontentloaded" });
  const bands = activeBeat(page).locator(".bands");
  await expect(bands.locator("dt")).toHaveText(["más ingresa la planta con batería", "Sin batería (contrafactual)", "Con batería"]);
  const euros = (await bands.locator("dd").allInnerTexts()).map((text) => Number(text.replace(/\D/g, "")));
  const [added = 0, without = 0, withBattery = 0] = euros;
  expect(added).toBeGreaterThan(0);
  expect(Math.abs(without + added - withBattery)).toBeLessThanOrEqual(1);
  // The whole band is the income with the battery; the ochre at its start, what the sun alone would have earned.
  const share = await bands.evaluate((el) => parseFloat(getComputedStyle(el).getPropertyValue("--short")));
  expect(share / 100).toBeCloseTo(without / withBattery, 2);
});

test("the day stops when the reader leaves the tour while it plays", async ({ page }) => {
  await page.goto("/planta?paso=1&t=08:00", { waitUntil: "domcontentloaded" });
  const needle = page.locator(".ruler__needle-label");
  await expect(needle).toHaveText("08:00");
  await page.locator(".timeline__play").click();
  await expect(needle).not.toHaveText("08:00");
  await page.locator('.topbar a[href="/historico"]').click();
  await expect(page).toHaveURL(/\/historico/);
  // Outside the tour the way back to it carries the hour of the day.
  const tour = page.locator('.topbar a[href*="/planta"]');
  const left = await tour.getAttribute("href");
  expect(left).toMatch(/t=/);
  await page.waitForTimeout(2 * STEP_MS);
  expect(await tour.getAttribute("href")).toBe(left);
});

test("the annex is reached from the closing and goes back to it", async ({ page }) => {
  await page.goto("/planta?paso=cierre", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Un evento de red (anexo)" }).click();
  await expect(page).toHaveURL(/anexo=red/);
  await expect(activeBeat(page)).toHaveAttribute("data-chapter-id", "6");
  await page.getByRole("button", { name: "Volver al recorrido" }).click();
  await expect(page).toHaveURL(/paso=cierre/);
});

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`the cover has one thing to do and every way on in view at ${String(viewport.width)}x${String(viewport.height)}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/?suelta=20:45", { waitUntil: "domcontentloaded" });
    const enter = page.locator(".cover__enter");
    await expect(enter).toHaveText("Ver el día por pasos");
    await expect(enter).toHaveAttribute("href", "/planta?paso=1");
    // The other ways on are quieter than the gesture: the plant now, and the film where there is a scene to film.
    await expect(page.locator(".cover__more a").nth(1)).toHaveAttribute("href", "/operacion?day=today");
    await expect(page.locator(".cover__more button")).toHaveCount(0);

    const amounts = page.locator(".cover__amount");
    await expect(amounts).toHaveCount(2);
    for (const element of [...(await amounts.all()), page.locator(".cover__title"), page.locator(".cover__hold"), enter]) {
      const box = await element.boundingBox();
      expect(box, "it has a box").not.toBeNull();
      expect((box?.y ?? 0) + (box?.height ?? 0), "visible without scrolling").toBeLessThanOrEqual(viewport.height);
    }
    await expect(amounts).toHaveText([/€/, /€/]);
    // The place is written in lower case, not in capitals (ADR 0021).
    expect(await page.locator(".cover").evaluate((el) => [...el.querySelectorAll("*")].filter((e) => getComputedStyle(e).textTransform !== "none").length)).toBe(0);
    await expect(page.locator(".cover__bar--without")).toContainText("contrafactual");
    await expect(page.locator(".topbar__disclaimer")).toContainText("ficticia");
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
    await expect(activeFigure(page)).toBeVisible();

    const bar = await page.locator(".timeline").boundingBox();
    expect(bar?.height ?? 0, "height of the time bar").toBeLessThanOrEqual(120);

    await expect(page.locator(".ruler__label")).toHaveText([/^Precio, €\/MWh de .+ a .+$/, /^Potencia, MW de 0 a .+/]);
    const lanes = page.locator(".ruler__lane");
    await expect(lanes).toHaveCount(2);
    await expect(lanes.nth(0)).toHaveAttribute("role", "img");
    await expect(lanes.nth(0)).toHaveAttribute("aria-label", /Precio, €\/MWh\. Precio del mercado diario de .* a .*/);
    await expect(lanes.nth(1)).toHaveAttribute("aria-label", /Potencia, MW\..*La batería guarda hasta .* entre .* y .*/);
    // The hatch of the hours at or below zero lives in the price lane only.
    await expect(lanes.nth(0).locator("pattern")).toHaveCount(1);
    await expect(lanes.nth(1).locator("pattern")).toHaveCount(0);
    // The play button says how long a day takes.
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

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 1024, height: 768 },
]) {
  test(`every beat fits whole on the plinth, under the scene, at ${String(viewport.width)}x${String(viewport.height)} (ADR 0046)`, async ({ page }) => {
    await page.setViewportSize(viewport);
    for (const url of ["/planta?paso=1", "/en/planta?paso=1"]) {
      await page.goto(url, { waitUntil: "domcontentloaded" });
      await expect(activeFigure(page)).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const topbar = await page.locator(".topbar").boundingBox();
      const scene = await page.locator(".scene").boundingBox();
      const hud = await page.locator(".hud").boundingBox();
      // Bar, scene and plinth, edge to edge.
      expect(Math.abs((scene?.y ?? 0) - ((topbar?.y ?? 0) + (topbar?.height ?? 0)))).toBeLessThanOrEqual(1);
      expect(Math.abs((scene?.y ?? 0) + (scene?.height ?? 0) - (hud?.y ?? 0))).toBeLessThanOrEqual(1);
      expect(Math.abs((hud?.y ?? 0) + (hud?.height ?? 0) - viewport.height)).toBeLessThanOrEqual(1);
      expect((scene?.height ?? 0) / viewport.height, "share of the window for the scene").toBeGreaterThanOrEqual(0.4);
      const tall = await page.locator(".reel").evaluate((reel) =>
        [...reel.querySelectorAll<HTMLElement>(".reel__slot")]
          .filter((slot) => Math.abs(slot.offsetHeight - reel.clientHeight) > 1)
          .map((slot) => `${slot.dataset.slot ?? ""}: ${String(slot.offsetHeight)} of ${String(reel.clientHeight)} px`),
      );
      expect(tall, url).toEqual([]);
    }
  });
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`the terms and the sources of the annex open and close at ${String(viewport.width)}x${String(viewport.height)}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/planta?anexo=red", { waitUntil: "domcontentloaded" });
    const note = page.locator(".plinth-note");

    const sources = activeBeat(page).getByRole("button", { name: "Fuentes de estas cifras" });
    await expect(sources).toHaveAttribute("aria-expanded", "false");
    await sources.click();
    await expect(sources).toHaveAttribute("aria-expanded", "true");
    // What opens says where the figures of the annex come from.
    await expect(note.locator("a[href]").first()).toBeVisible();
    await note.getByRole("button", { name: "Cerrar" }).click();
    await expect(note).toHaveCount(0);
    await expect(sources).toHaveAttribute("aria-expanded", "false");

    const term = activeBeat(page).locator(".glossary-term").first();
    await expect(term).toHaveAttribute("aria-expanded", "false");
    await term.click();
    await expect(term).toHaveAttribute("aria-expanded", "true");
    await expect(note.locator(".glossary-def__body")).toContainText(/\S{3}/);
    await page.keyboard.press("Escape");
    await expect(note).toHaveCount(0);
    await expect(term).toHaveAttribute("aria-expanded", "false");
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
  // The page says what kind of model it is, beside the charts and in the text.
  await expect(activeBeat(page).locator(".beat__body")).toContainText(/RMS.*EMT/);
});

test("the annex is reached from the closing, from Hoy and from Cómo está hecho (T16)", async ({ page }) => {
  await page.goto("/operacion", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".now__annex a")).toHaveAttribute("href", "/planta?anexo=red");
  await page.goto("/como-esta-hecho", { waitUntil: "domcontentloaded" });
  await expect(page.locator('a[href="/planta?anexo=red"]')).toHaveCount(1);
  await page.goto("/en/como-esta-hecho", { waitUntil: "domcontentloaded" });
  await expect(page.locator('a[href="/en/planta?anexo=red"]')).toHaveCount(1);
  await page.goto("/planta?cap=6", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/anexo=red/);
});

test.describe("the tour on a phone (T21)", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("scene on top, chart, text and readings below, nothing wider than the screen", async ({ page }) => {
    await page.goto(beatPath(2, 2), { waitUntil: "domcontentloaded" });
    await expect(activeFigure(page)).toBeVisible();

    const scene = await page.locator(".scene").boundingBox();
    expect((scene?.height ?? 0) / 844).toBeGreaterThanOrEqual(0.4);

    // Order from the top: bar, scene, chart, and the plinth with its text.
    const chart = await page.locator(".ruler__track--lanes").boundingBox();
    const plinth = await page.locator(".plinth").boundingBox();
    const title = await activeBeat(page).locator(".beat__title").boundingBox();
    expect(chart?.y ?? 0).toBeGreaterThanOrEqual((scene?.y ?? 0) + (scene?.height ?? 0) - 1);
    expect(plinth?.y ?? 0).toBeGreaterThanOrEqual((chart?.y ?? 0) + (chart?.height ?? 0));
    expect(title?.y ?? 0).toBeGreaterThanOrEqual((plinth?.y ?? 0) - 1);

    // Price above and power below, as on a wide screen (PRODUCT §9).
    const lanes = await page.locator(".ruler__lane").evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().y)));
    expect(new Set(lanes).size).toBe(2);
    // At most five values, in no more than two lines.
    const ys = await page.locator(".readings__row:visible").evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().y)));
    expect(ys.length).toBeLessThanOrEqual(4);
    expect(new Set(ys).size).toBeLessThanOrEqual(2);
    // On the phone of reference every sentence of the day is read whole, with no need to scroll the plinth.
    for (const path of ["/planta", "/en/planta"]) {
      await page.goto(path, { waitUntil: "domcontentloaded" });
      await expect(activeFigure(page)).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const cut = await page.locator(".reel").evaluate((reel) =>
        [...reel.querySelectorAll<HTMLElement>(".reel__slot")]
          .filter((slot) => (slot.querySelector(".beat__body")?.getBoundingClientRect().bottom ?? 0) - slot.getBoundingClientRect().top > reel.clientHeight)
          .map((slot) => slot.dataset.slot),
      );
      expect(cut, path).toEqual([]);
    }
    // The plinth clips what does not fit, so the page never tells that the way on is cut.
    for (const width of [390, 360, 320]) {
      await page.setViewportSize({ width, height: 844 });
      for (const place of [0, 1, 2]) {
        await page.goto(beatPath(2, place), { waitUntil: "domcontentloaded" });
        await expect(activeFigure(page)).toBeVisible();
        const next = await page.locator(".plinth__next").boundingBox();
        expect((next?.x ?? 0) + (next?.width ?? 0), `${String(width)} px, shot ${String(place + 1)}`).toBeLessThanOrEqual(width);
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(beatPath(2, 2), { waitUntil: "domcontentloaded" });
    await expect(activeFigure(page)).toBeVisible();

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    // Buttons the thumb presses are at least 44 px tall.
    for (const selector of [".timeline__play", ".ruler__mark", ".beat[data-active] .beat__compare button", ".plinth__next"]) {
      const heights = await page.locator(selector).evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
      expect(heights.length, selector).toBeGreaterThan(0);
      for (const height of heights) expect(height, selector).toBeGreaterThanOrEqual(43.5);
    }
  });

  test("scrolling the text changes the beat, and the scene stays where it is (ADR 0041)", async ({ page }) => {
    await page.goto("/planta?paso=1", { waitUntil: "domcontentloaded" });
    await expect(activeFigure(page)).toBeVisible();
    const sceneBefore = await page.locator(".scene").boundingBox();
    await scrollNext(page);
    await expect(page).toHaveURL(/paso=1&plano=2/);
    await expect(activeBeat(page).locator(".beat__title")).toHaveText(BEATS[1]?.title ?? "");
    expect(await page.locator(".scene").boundingBox()).toEqual(sceneBefore);
    await scrollNext(page, true);
    await expect(page).toHaveURL(/paso=1&t=/);
  });

  test("the beat stays in its place when the plinth changes height", async ({ page }) => {
    await page.goto(beatPath(3), { waitUntil: "domcontentloaded" });
    await expect(activeFigure(page)).toBeVisible();
    await expect.poll(() => offTheBeat(page)).toBe(0);
    const title = await activeBeat(page).locator(".beat__title").innerText();
    // Whoever reads the page as it changes makes the browser snap, and tell it, before the beats are known to have moved.
    await page.evaluate(() => {
      window.addEventListener("resize", () => document.querySelector(".reel")?.scrollTop);
    });
    // The bar of the browser comes and goes, and the phone is turned to its side and back.
    for (const size of [{ width: 390, height: 744 }, { width: 390, height: 844 }, { width: 844, height: 390 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      await page.waitForTimeout(400);
      expect(await offTheBeat(page), `${String(size.width)} × ${String(size.height)}`).toBe(0);
      await expect(activeBeat(page).locator(".beat__title")).toHaveText(title);
    }
  });

  test("whoever reads the foot of a tall beat is not taken back to its top", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(beatPath(2), { waitUntil: "domcontentloaded" });
    await page.locator(".plinth__next").click();
    await expect.poll(() => offTheBeat(page)).toBe(0);
    // A key or a reader for the blind moves the text with no finger and no wheel.
    const down = await page.locator(".reel").evaluate((el) => {
      el.style.scrollSnapType = "none";
      el.scrollBy({ top: 30, behavior: "instant" });
      return 30;
    });
    await expect.poll(() => offTheBeat(page)).toBe(down);
    await page.setViewportSize({ width: 320, height: 608 });
    await page.waitForTimeout(400);
    expect(await offTheBeat(page)).toBe(down);
  });

  test.describe("with motion", () => {
    test.use({ reducedMotion: "no-preference" });

    test("«Seguir» shows every beat, one by one and whole", async ({ page }) => {
      await page.goto("/planta?paso=1", { waitUntil: "domcontentloaded" });
      await expect(activeFigure(page)).toBeVisible();
      for (const { chapter, beat, title } of BEATS.slice(1)) {
        await page.locator(".plinth__next").click();
        await expect(activeBeat(page).locator(".beat__title")).toHaveText(title);
        // The hour slides to the one of the beat, and the readings change their number of lines on the way.
        await page.waitForTimeout(1600);
        await expect(activeBeat(page).locator(".beat__title"), `after ${String(chapter)}.${String(beat)}`).toHaveText(title);
        expect(await offTheBeat(page), `beat ${String(chapter)}.${String(beat)}`).toBe(0);
      }
    });
  });
});
