/**
 * The cover (PRODUCT §4, ADR 0049): the visitor holds the sun of midday and sells it when they want. The day is
 * played with pictures, so these tests need no graphics card; those of the scene that comes later are at the end.
 */
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { countDraws, withoutAnyGraphics, withoutScene } from "./device";
import { stubLiveRuns } from "./liveRuns";

interface Plans {
  readonly plans: readonly { readonly release_step: number; readonly revenue_eur: readonly number[] }[];
}

const PLANS = "**/runs/*.hold-plans.json";
const PUBLISHED = readFileSync(new URL("../public/runs/2026-05-26.hold-plans.json", import.meta.url), "utf8");

const hold = (page: Page) => page.locator(".cover__hold");
const clock = (page: Page) => page.locator(".cover__clock");
const sentence = (page: Page) => page.locator(".cover__sentence");
const amounts = (page: Page) => page.locator(".cover__amount");

const openCover = async (page: Page, path = "/"): Promise<void> => {
  await page.goto(path, { waitUntil: "domcontentloaded" });
  await expect(hold(page)).toBeEnabled();
};

/** Waits until the clock of the cover is at an hour or past it. */
const reach = (page: Page, hour: string) =>
  page.waitForFunction((at) => (document.querySelector(".cover__clock")?.textContent ?? "") >= at, hour, { polling: "raf", timeout: 30_000 });

const pressHold = async (page: Page): Promise<void> => {
  const box = await hold(page).boundingBox();
  if (!box) throw new Error("the button has no box");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
};

/** An amount as it is written, in euros. */
const euros = (text: string): number => Number(text.replace(/\D/g, ""));

test.beforeEach(async ({ page }) => {
  await stubLiveRuns(page);
});

test.describe("without a scene", () => {
  test.beforeEach(async ({ page }) => {
    await withoutScene(page);
  });

  test("says what is seen and what can be done, with no money yet", async ({ page }) => {
    await openCover(page);
    await expect(page.locator(".cover__title")).toHaveText("¿Qué gana una planta solar por tener una batería?");
    await expect(sentence(page)).toHaveText("En rojo, el sol por el que nadie paga a mediodía. De noche sí pagan.");
    await expect(clock(page)).toHaveText("12:00");
    await expect(hold(page)).toContainText("Mantén pulsado para guardarlo");
    await expect(amounts(page)).toHaveCount(0);
    await expect(page.locator(".topbar__disclaimer")).toHaveText("planta ficticia");
    await expect(page.locator(".cover__plot")).toHaveAttribute("aria-label", /de 12:00 a 24:00/);
    // There is no scene to film.
    await expect(page.locator(".cover__more button")).toHaveCount(0);
  });

  test("holding stores the sun, letting go sells it, and the day ends with both plants", async ({ page }) => {
    await openCover(page);
    const before = await hold(page).boundingBox();
    const chart = await page.locator(".cover__chart").boundingBox();
    await pressHold(page);
    await reach(page, "13:15");
    await expect(sentence(page)).toHaveText("La batería guarda sol que se perdía. Suelta cuando quieras venderlo.");
    await expect(page.locator(".cover__price")).toContainText("€/MWh");
    await reach(page, "20:30");
    await expect(page.locator(".cover__charge")).toHaveText(/^9\d\s%$/);
    await page.mouse.up();
    await expect(sentence(page)).toHaveText(/^Vendes desde las 2\d:\d\d\.$/);

    await expect(amounts(page)).toHaveText([/€$/, /€$/]);
    await expect(clock(page)).toHaveText("24:00");
    const hour = /suelta=(\d\d):(\d\d)$/.exec(page.url());
    expect(hour, page.url()).not.toBeNull();
    const release = Number(hour?.[1]) * 4 + Number(hour?.[2]) / 15;
    const plan = (JSON.parse(PUBLISHED) as Plans).plans.find((p) => p.release_step === release);
    const [without = "", yours = ""] = await amounts(page).allInnerTexts();
    expect(euros(yours)).toBe(Math.round(plan?.revenue_eur.at(-1) ?? Number.NaN));
    expect(euros(without)).toBeLessThan(euros(yours));
    // The counterfactual is told as such, and so is the money of a simulation.
    await expect(page.locator(".cover__basis")).toContainText("simulado");
    await expect(page.locator(".cover__basis")).toContainText("Ingreso bruto");
    await expect(page.locator(".cover__bar--without")).toContainText("contrafactual");
    // The result takes its room from the picture: what is under the finger does not move.
    expect(await hold(page).boundingBox()).toEqual(before);
    expect(await page.locator(".cover__chart").boundingBox()).toEqual(chart);
  });

  test("a short tap never sells: the day goes on until the next one", async ({ page }) => {
    await openCover(page);
    await hold(page).click();
    await expect(hold(page)).toContainText("Toca para vender");
    await expect(sentence(page)).toContainText("Toca cuando quieras venderlo");
    await reach(page, "19:00");
    await hold(page).click();
    await expect(page).toHaveURL(/suelta=/);
    await expect(amounts(page)).toHaveCount(2);
    await expect(hold(page)).toContainText("prueba otra hora");

    // Another day begins from midday, and the hour of the first one stays on the chart.
    await hold(page).click();
    await expect(amounts(page)).toHaveCount(0);
    await expect(page).not.toHaveURL(/suelta=/);
    await expect(page.locator(".cover__try")).toHaveCount(1);
  });

  test("the space bar holds like the finger, and a click without a pointer is a tap", async ({ page }) => {
    await openCover(page);
    await hold(page).focus();
    await page.keyboard.down("Space");
    await reach(page, "19:30");
    await page.keyboard.up("Space");
    await expect(amounts(page)).toHaveCount(2);
    await expect(hold(page)).toBeFocused();

    // What a screen reader or a switch sends.
    const click = () => hold(page).evaluate((el: HTMLButtonElement) => {
      el.click();
    });
    await click();
    await expect(hold(page)).toContainText("Toca para vender");
    await click();
    await expect(amounts(page)).toHaveCount(2);
  });

  test("when the system takes the finger away the day waits, and nothing is sold", async ({ page }) => {
    await openCover(page);
    await pressHold(page);
    await reach(page, "14:00");
    await hold(page).dispatchEvent("pointercancel");
    await expect(hold(page)).toContainText("En pausa");
    const at = await clock(page).innerText();
    await page.waitForTimeout(600);
    await expect(clock(page)).toHaveText(at);
    await page.mouse.up();
    await expect(amounts(page)).toHaveCount(0);

    // It goes on from the same hour.
    await hold(page).click();
    await expect(hold(page)).toContainText("Toca para vender");
    expect((await clock(page).innerText()) >= at).toBe(true);
  });

  test("a second finger on the button changes nothing", async ({ page }) => {
    await openCover(page);
    await pressHold(page);
    await reach(page, "13:30");
    const second = { pointerId: 7, isPrimary: false, button: 0, pointerType: "touch" };
    await hold(page).dispatchEvent("pointerdown", second);
    await hold(page).dispatchEvent("pointerup", second);
    await reach(page, "15:00");
    await expect(hold(page)).toHaveAttribute("data-phase", "storing");
    await page.mouse.up();
    await expect(hold(page)).toHaveAttribute("data-phase", "selling");
  });

  test("a day that is never let go ends with the battery full and says so", async ({ page }) => {
    await openCover(page);
    await pressHold(page);
    await expect(sentence(page)).toHaveText("No vendiste. La batería acaba el día llena.", { timeout: 30_000 });
    await expect(page).toHaveURL(/suelta=24:00$/);
    await page.mouse.up();
  });

  test("a shared address opens the same day, in both languages, and any other is the cover", async ({ page }) => {
    await openCover(page, "/?suelta=20:45");
    await expect(sentence(page)).toHaveText("Vendiste a las 20:45. Ninguna otra hora da más.");
    const spanish = (await amounts(page).allInnerTexts()).map(euros);
    await page.locator(".topbar__lang").click();
    await expect(sentence(page)).toHaveText("You sold at 20:45. No other time gives more.");
    await expect(page).toHaveURL(/\/en\?suelta=20:45$/);
    expect((await amounts(page).allInnerTexts()).map(euros)).toEqual(spanish);

    for (const wrong of ["25:99", "11:00", "20:40", "", "x"]) {
      await openCover(page, `/?suelta=${wrong}`);
      await expect(clock(page), wrong).toHaveText("12:00");
      await expect(amounts(page), wrong).toHaveCount(0);
    }
  });

  test("the day stays as it was left when the visitor comes back", async ({ page }) => {
    await openCover(page, "/?suelta=19:00");
    const seen = await amounts(page).allInnerTexts();
    await page.locator(".cover__enter").click();
    await expect(page).toHaveURL(/\/planta\?paso=1/);
    await page.goBack();
    await expect(amounts(page)).toHaveText(seen);
  });

  test("without its data the cover keeps the question, the picture and the ways on, and can ask again", async ({ page }) => {
    let broken = true;
    await page.route(PLANS, (route) => (broken ? route.fulfill({ status: 503, body: "" }) : route.fulfill({ contentType: "application/json", body: PUBLISHED })));
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(sentence(page)).toHaveText("No se han podido cargar los datos de esta simulación.", { timeout: 60_000 });
    await expect(page.locator(".cover__title")).toBeVisible();
    await expect(page.locator(".cover__enter")).toBeVisible();
    await expect(page.locator(".cover__picture")).toBeVisible();
    broken = false;
    await hold(page).click();
    await expect(sentence(page)).toContainText("En rojo");
    await expect(hold(page)).toBeEnabled();
  });

  test("the pictures follow the day, and with no pictures the figures still do", async ({ page }) => {
    await openCover(page);
    const canvas = page.locator(".cover__canvas");
    const seen = () => canvas.evaluate((el: HTMLCanvasElement) => {
      const { data } = el.getContext("2d")?.getImageData(0, 0, el.width, Math.round(el.height / 3)) ?? { data: new Uint8ClampedArray() };
      return data.reduce((sum, value) => sum + value, 0) / data.length;
    });
    await hold(page).click();
    await expect(canvas).toHaveAttribute("data-drawn", "true");
    const noon = await seen();
    await reach(page, "23:00");
    // The sky of the night is darker than the one of midday.
    expect(await seen()).toBeLessThan(noon * 0.8);

    await page.route("**/media/cover/*.bin", (route) => route.abort());
    await openCover(page);
    await pressHold(page);
    await reach(page, "20:00");
    await page.mouse.up();
    await expect(amounts(page)).toHaveCount(2);
  });

  test("asks for the pictures of one shape only, and for the first alone when saving data", async ({ browser }) => {
    for (const [width, height, shape, saveData] of [
      [390, 844, "tall", false],
      [1440, 900, "wide", false],
      [390, 844, "tall", true],
    ] as const) {
      const page = await browser.newPage({ viewport: { width, height } });
      await page.addInitScript((value) => {
        Object.defineProperty(navigator, "connection", { value: { saveData: value } });
      }, saveData);
      await withoutScene(page);
      await stubLiveRuns(page);
      const asked: string[] = [];
      page.on("request", (request) => {
        const { pathname } = new URL(request.url());
        if (pathname.startsWith("/media/cover/")) asked.push(pathname.slice("/media/cover/".length));
      });
      await page.goto("/", { waitUntil: "networkidle" });
      const files = saveData ? [`${shape}.webp`, `${shape}-0.bin`] : [`${shape}.webp`, `${shape}-0.bin`, `${shape}-1.bin`, `${shape}-2.bin`];
      expect(asked, `${String(width)} px, saveData ${String(saveData)}`).toEqual(files);
      await page.close();
    }
  });
});

test.describe("before and without the code", () => {
  test.use({ javaScriptEnabled: false });

  test("the picture, the question and the ways on are in the HTML", async ({ page }) => {
    for (const [path, tour, question] of [
      ["/", "/planta?paso=1", "¿Qué gana una planta solar por tener una batería?"],
      ["/en", "/en/planta?paso=1", "What does a solar plant gain from having a battery?"],
    ] as const) {
      await page.goto(path);
      await expect(page.locator(".cover__title")).toHaveText(question);
      await expect(page.locator(".cover__picture")).toBeVisible();
      await expect(page.locator(".cover__picture")).toHaveAttribute("fetchpriority", "high");
      await expect(page.locator(".cover__enter")).toHaveAttribute("href", tour);
      await expect(hold(page)).toBeDisabled();
    }
  });
});

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the button does not move by itself, and the sale goes straight to midnight", async ({ page }) => {
    await withoutScene(page);
    await openCover(page);
    expect(await hold(page).evaluate((el) => getComputedStyle(el, "::after").animationName)).toBe("none");
    await pressHold(page);
    await reach(page, "20:00");
    await page.mouse.up();
    await expect(clock(page)).toHaveText("24:00", { timeout: 1000 });
    await expect(amounts(page)).toHaveCount(2);
  });
});

test("a browser that draws nothing in three dimensions plays the same day", async ({ page }) => {
  await withoutAnyGraphics(page);
  await openCover(page);
  await pressHold(page);
  await reach(page, "20:00");
  await page.mouse.up();
  await expect(amounts(page)).toHaveCount(2);
  await expect(page.locator(".scene canvas, .scene__video")).toHaveCount(0);
});

test("the scene comes after a day, takes the place of the pictures and gives it back", async ({ page }) => {
  test.setTimeout(300_000);
  const drawn = await countDraws(page);
  const models: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith(".glb")) models.push(request.url());
  });
  await openCover(page, "/?quality=low&gpu=webgl");
  await page.waitForTimeout(3000);
  expect(models, "nobody has asked for the scene yet").toEqual([]);
  await openCover(page, "/?quality=low&gpu=webgl&suelta=20:45");
  const sky = page.locator(".cover__sky");
  await expect(sky).toHaveAttribute("data-live", "true", { timeout: 200_000 });
  await expect(page.locator(".cover__picture")).toHaveCSS("opacity", "0");
  expect(await drawn()).toBeGreaterThan(0);

  // Another day is played with the pictures at once, and the scene under them stops drawing.
  await hold(page).click();
  await expect(sky).not.toHaveAttribute("data-live");
  await expect(page.locator(".cover__canvas")).toHaveCSS("opacity", "1");
  await page.waitForTimeout(500);
  const before = await drawn();
  await page.waitForTimeout(500);
  expect(await drawn()).toBe(before);
});
