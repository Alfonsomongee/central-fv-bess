/** The opening of the cover and the film of the day (PRODUCT §6): what they show, how they stop and how to leave. */
import { expect, test, type Page } from "@playwright/test";
import { countDraws } from "./device";
import { stubLiveRuns } from "./liveRuns";
import { FRAME_READY } from "./tourPage";

const LOW = "quality=low&gpu=webgl";
const DRAWN = 150_000;

test.beforeEach(async ({ page }) => {
  test.setTimeout(300_000);
  await stubLiveRuns(page);
});

/**
 * True when the scene stops drawing for a second and a half before the subtitle of now gives way. A camera on the move draws in
 * every frame, however slow the machine; a fixed wait would only tell whether the machine is fast.
 */
const holdsStill = (page: Page): Promise<boolean> =>
  page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        const now = () => ({ caption: document.querySelector(".film__text")?.textContent, draws: (window as unknown as { draws: number }).draws });
        const { caption } = now();
        let since = { draws: -1, at: 0, frames: 0 };
        const look = (at: number): void => {
          const seen = now();
          if (seen.caption !== caption) {
            resolve(false);
            return;
          }
          if (seen.draws !== since.draws) since = { draws: seen.draws, at, frames: 0 };
          since.frames += 1;
          if (at - since.at > 1500 && since.frames > 20) resolve(true);
          else requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      }),
  );

const startFilm = async (page: Page): Promise<void> => {
  await page.goto(`/?cine=1&${LOW}`, { waitUntil: "domcontentloaded" });
  await expect(page.locator(FRAME_READY)).toBeVisible({ timeout: DRAWN });
  await expect(page.locator(".film__strip")).toBeVisible();
};

test.describe("with motion", () => {
  test.use({ reducedMotion: "no-preference" });

  test("the film starts from its address, stops with its button and the space bar, and Escape leaves it", async ({ page }) => {
    await startFilm(page);
    // The subtitle has a figure, a sentence and the hour, and the notice of the fictional plant stays.
    await expect(page.locator(".film__figure")).toHaveText(/\d/);
    await expect(page.locator(".film__text")).not.toBeEmpty();
    await expect(page.locator(".film__caption")).toHaveAttribute("aria-live", "polite");
    await expect(page.locator(".film__time")).toHaveText(/^\d{2}:\d{2}$/);
    await expect(page.locator(".film__note")).toContainText("ficticia");
    await expect(page.locator(".film__strip")).toBeFocused();

    const button = page.locator(".film__button").first();
    await expect(button).toHaveText("Pausa");
    await page.keyboard.press("Space");
    await expect(button).toHaveText("Seguir");
    const stopped = await page.locator(".film__strip").innerText();
    await page.waitForTimeout(1500);
    expect(await page.locator(".film__strip").innerText()).toBe(stopped);
    await page.keyboard.press("Space");
    await expect(button).toHaveText("Pausa");
    await button.click();
    await expect(button).toHaveText("Seguir");
    // On the button, the space bar does what the button says, once.
    await page.keyboard.press("Space");
    await expect(button).toHaveText("Pausa");

    await page.keyboard.press("Escape");
    await expect(page.locator(".film__strip")).toHaveCount(0);
    await expect(page.locator(".cover__enter")).toBeVisible();
    await expect(page.locator(".topbar__disclaimer")).toBeVisible();
  });

  test("the wheel neither leaves the film nor moves its page", async ({ page }) => {
    await startFilm(page);
    const box = await page.locator(".scene").boundingBox();
    if (!box) throw new Error("the scene has no box");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 3);
    for (let i = 0; i < 4; i++) {
      await page.mouse.wheel(0, 400);
      await page.waitForTimeout(250);
    }
    await expect(page.locator(".film__strip")).toBeVisible();
    await expect(page).not.toHaveURL(/planta/);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test("a browser without full screen starts the film in the page", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() => {
      Reflect.deleteProperty(Element.prototype, "requestFullscreen");
    });
    await page.goto(`/?${LOW}`, { waitUntil: "domcontentloaded" });
    await expect(page.locator(FRAME_READY)).toBeVisible({ timeout: DRAWN });
    expect(await page.evaluate(() => "requestFullscreen" in document.documentElement)).toBe(false);
    await page.keyboard.press("ArrowDown");
    await page.locator(".cover__more button").click();
    await expect(page.locator(".film__strip")).toBeVisible();
    await expect(page.locator(".film__figure")).toHaveText(/\d/);
    expect(errors).toEqual([]);
  });

  for (const [how, skip] of [
    ["a key", (page: Page) => page.keyboard.press("ArrowDown")],
    ["a click on the scene", (page: Page) => page.locator(".scene canvas").click({ position: { x: 400, y: 120 } })],
    ["its button", (page: Page) => page.locator(".scene__skip").click()],
  ] as const) {
    test(`the opening can be skipped with ${how}, and the question never waits for it`, async ({ page }) => {
      await page.goto(`/?${LOW}`, { waitUntil: "domcontentloaded" });
      await expect(page.locator(".cover__title")).toBeVisible();
      await expect(page.locator(".cover__amount")).toHaveText([/€/, /€/]);
      const button = page.locator(".scene__skip");
      await expect(button).toBeVisible({ timeout: DRAWN });
      await skip(page);
      await expect(button).toHaveCount(0);
      // Skipping is not entering.
      await expect(page.locator(".cover__enter")).toBeVisible();
    });
  }
});

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("there is no opening, and the film goes by cuts", async ({ page }) => {
    const drawn = await countDraws(page);
    await page.goto(`/?${LOW}`, { waitUntil: "domcontentloaded" });
    await expect(page.locator(FRAME_READY)).toBeVisible({ timeout: DRAWN });
    await expect(page.locator(".scene__skip")).toHaveCount(0);
    const hour = page.locator(".film__time");

    await startFilm(page);
    await expect(page.locator(".scene canvas[data-furnished]")).toBeVisible({ timeout: DRAWN });
    // From one subtitle to the next the picture and the hour hold still, and then change at once.
    const caption = page.locator(".film__text");
    const first = await caption.innerText();
    await expect(caption).not.toHaveText(first, { timeout: 60_000 });
    const time = await hour.innerText();
    const second = await caption.innerText();
    expect(await holdsStill(page), "the camera holds still").toBe(true);
    await expect(hour).toHaveText(time);
    const still = await drawn();
    await expect(caption).not.toHaveText(second, { timeout: 60_000 });
    await expect.poll(drawn, "the next shot is drawn").toBeGreaterThan(still);
    await page.keyboard.press("Escape");
    await expect(page.locator(".film__strip")).toHaveCount(0);
  });
});
