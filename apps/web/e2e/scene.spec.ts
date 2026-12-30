/**
 * The scene on the machines that can draw it and on those that cannot (PRODUCT §9). The level is explicit, `low`,
 * and WebGL 2: the only ones that a computer without a graphics card draws in a reasonable time.
 */
import { expect, test, type Page } from "@playwright/test";
import { countDraws, loseDevice, smallPhone, withoutAnyGraphics, withoutScene, withoutWebGPU } from "./device";
import { stubLiveRuns } from "./liveRuns";
import { activeBeat, activeFigure, FRAME_READY } from "./tourPage";

const DRAWN = 150_000;
const LOW = "quality=low&gpu=webgl";

test.beforeEach(async ({ page }) => {
  test.setTimeout(300_000);
  await stubLiveRuns(page);
});

const furnished = async (page: Page): Promise<void> => {
  await expect(page.locator(".scene canvas[data-furnished]")).toBeVisible({ timeout: DRAWN });
};

test.describe("without the life of the scene", () => {
  test.use({ reducedMotion: "reduce" });

  test("without WebGPU the plant is drawn just the same", async ({ page }) => {
    await withoutWebGPU(page);
    const drawn = await countDraws(page);
    await page.goto("/planta?paso=1&quality=low", { waitUntil: "domcontentloaded" });
    await expect(page.locator(FRAME_READY)).toBeVisible({ timeout: DRAWN });
    await expect(page.locator(".scene canvas")).toHaveAttribute("data-level", "low");
    expect(await drawn()).toBeGreaterThan(0);
    await expect(page.locator(".scene__video")).toHaveCount(0);
  });

  test("without any 3D the pages keep every text and figure, with the recorded view", async ({ page }) => {
    await withoutAnyGraphics(page);
    await page.goto("/", { waitUntil: "domcontentloaded" });
    // The cover has pictures of its own, and is played with them (cover.spec).
    await expect(page.locator(".cover__picture")).toBeVisible();
    await expect(page.locator(".cover__hold")).toBeEnabled();
    await expect(page.locator(".cover__enter")).toBeVisible();
    // There is no scene to film.
    await expect(page.locator(".cover__more button")).toHaveCount(0);

    await page.goto("/planta?paso=2", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".scene__video")).toHaveAttribute("poster", /day-fallback-poster\.jpg$/);
    await expect(page.locator(".scene__video")).toBeVisible();
    await expect(activeFigure(page)).toBeVisible();
    await expect(activeBeat(page).locator(".beat__body")).not.toBeEmpty();
    // The magnitude painted in the wall is not read again under it.
    await expect(page.locator(".readings__row")).toHaveCount(3);
    await expect(page.locator(".ruler__lane")).toHaveCount(2);

    // A recorded day would be another day here: the diagram takes the place of the scene.
    await page.goto("/operacion", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
    await expect(page.locator(".scene, .scene__video")).toHaveCount(0);
    await expect(page.locator(".sld__svg")).toBeVisible();
    await expect(page.locator(".now__readings > div")).toHaveCount(4);
    await expect(page.locator(".income dd")).toHaveCount(2);

    await page.goto("/historico", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.hiw-page[data-year-status="ready"]')).toBeVisible();
    await expect(page.locator(".tapestry__cloth")).toBeVisible();
    await expect(page.locator(".landscape .income dd")).toHaveCount(2);
  });

  test("the address accepts the five levels and forgets any other", async ({ page }) => {
    for (const quality of ["ultra", "high", "medium", "low", "video"]) {
      await page.goto(`/planta?paso=1&quality=${quality}`, { waitUntil: "domcontentloaded" });
      await expect(page.locator(".scene")).toHaveAttribute("data-scene-quality", quality);
      await expect(page).toHaveURL(new RegExp(`quality=${quality}`));
    }
    await withoutScene(page);
    await page.goto("/planta?paso=1&quality=enormous", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".scene")).toHaveAttribute("data-scene-quality", "video");
    await expect(page).not.toHaveURL(/quality/);
  });

  test("a graphics device lost once brings the scene back; lost twice, the recorded view", async ({ page }) => {
    await smallPhone(page);
    await page.goto("/planta?paso=2", { waitUntil: "domcontentloaded" });
    await expect(page.locator(FRAME_READY)).toBeVisible({ timeout: DRAWN });
    await expect(page.locator(".scene")).toHaveAttribute("data-scene-quality", "low");

    await loseDevice(page);
    await expect(page.locator(".scene canvas:not([data-lost])")).toBeVisible({ timeout: DRAWN });
    await furnished(page);
    await expect(page.locator(".scene__video")).toHaveCount(0);
    await expect(activeFigure(page)).toBeVisible();

    await loseDevice(page);
    await expect(page.locator(".scene__video")).toBeVisible();
    await expect(page.locator(".scene canvas")).toHaveCount(0);
    await expect(page.locator(".scene")).toHaveAttribute("data-scene-quality", "video");
    await expect(activeFigure(page)).toBeVisible();
  });

  test("a level asked for by hand does not leave an empty scene when the device is lost twice", async ({ page }) => {
    await page.goto(`/planta?paso=2&${LOW}`, { waitUntil: "domcontentloaded" });
    await expect(page.locator(FRAME_READY)).toBeVisible({ timeout: DRAWN });
    await loseDevice(page);
    await expect(page.locator(".scene canvas:not([data-lost])")).toBeVisible({ timeout: DRAWN });
    await furnished(page);
    await loseDevice(page);
    await expect(page.locator(".scene__video, .scene canvas:not([data-lost])")).toBeVisible();
  });

  test("a scene at rest draws nothing until the hour or the camera change", async ({ page }) => {
    const drawn = await countDraws(page);
    await page.goto(`/planta?paso=1&${LOW}`, { waitUntil: "domcontentloaded" });
    await furnished(page);
    // The last picture, with all its pixels.
    await expect
      .poll(async () => {
        const before = await drawn();
        await page.waitForTimeout(1500);
        return (await drawn()) - before;
      }, { timeout: 60_000 })
      .toBe(0);

    const rest = await drawn();
    await page.waitForTimeout(3000);
    expect(await drawn(), "draw calls in 3 s at rest").toBe(rest);
    await page.locator(".ruler__mark").nth(1).click();
    await expect.poll(drawn).toBeGreaterThan(rest);
  });

  test("the mouse and the arrow keys move the camera, and a tap opens the sheet of what is under it", async ({ page }) => {
    await page.goto(`/planta?paso=1&${LOW}`, { waitUntil: "domcontentloaded" });
    await furnished(page);
    const canvas = page.locator(".scene canvas");
    const box = await canvas.boundingBox();
    if (!box) throw new Error("the scene has no box");
    const middle = { x: box.x + box.width / 2, y: box.y + box.height * 0.7 };
    let picture = await canvas.screenshot();
    const moved = async (what: string): Promise<void> => {
      await expect.poll(async () => !(await canvas.screenshot()).equals(picture), { message: what, timeout: DRAWN }).toBe(true);
      picture = await canvas.screenshot();
    };

    await page.mouse.move(middle.x, middle.y);
    await page.mouse.down();
    await page.mouse.move(middle.x + 160, middle.y + 40, { steps: 6 });
    await page.mouse.up();
    await moved("dragged");
    // Dragging is not choosing.
    await expect(page.locator(".sheet")).toHaveCount(0);
    await canvas.focus();
    await page.keyboard.press("ArrowLeft");
    await moved("arrow key");
    // The keys that move the camera do not move the story.
    await expect(page).toHaveURL(/paso=1(?!&plano)/);

    await page.goto(`/planta?paso=1&${LOW}`, { waitUntil: "domcontentloaded" });
    await expect(page.locator(FRAME_READY)).toBeVisible({ timeout: DRAWN });
    await page.mouse.click(middle.x, middle.y);
    await expect(page.locator(".sheet")).toBeVisible();
    await expect(page).toHaveURL(/eq=/);
  });

  test("ten changes of page keep one canvas and leave nothing behind", async ({ page }) => {
    await page.goto(`/planta?paso=1&${LOW}`, { waitUntil: "domcontentloaded" });
    await furnished(page);
    await page.locator(".scene canvas").evaluate((el) => {
      el.dataset.first = "true";
    });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Performance.enable");
    const tab = (href: string) => page.locator(`.topbar__tab[href*="${href}"]`);
    const visit = async (): Promise<void> => {
      for (const { link, ready, scene } of [
        { link: page.locator(".topbar__meta"), ready: '.hiw-page[data-hiw-status="ready"]', scene: false },
        { link: tab("/planta"), ready: ".beat[data-active]", scene: true },
        { link: tab("/operacion"), ready: '.cr-page[data-cr-status="ready"]', scene: true },
        { link: tab("/historico"), ready: '.hiw-page[data-year-status="ready"]', scene: true },
        { link: tab("/planta"), ready: ".beat[data-active]", scene: true },
      ]) {
        await link.click();
        await expect(page.locator(ready)).toBeVisible();
        if (scene) await expect(page.locator(FRAME_READY)).toBeVisible({ timeout: DRAWN });
        // The same one all the visit: neither the models nor the shaders are made again.
        await expect(page.locator(".scene canvas[data-first]")).toHaveCount(scene ? 1 : 0);
        await expect(page.locator(".scene canvas")).toHaveCount(scene ? 1 : 0);
      }
    };
    const left = async (): Promise<{ nodes: number; listeners: number }> => {
      await cdp.send("HeapProfiler.collectGarbage");
      const { metrics } = await cdp.send("Performance.getMetrics");
      const of = (name: string): number => metrics.find((m) => m.name === name)?.value ?? Number.NaN;
      return { nodes: of("Nodes"), listeners: of("JSEventListeners") };
    };
    await visit();
    const before = await left();
    await visit();
    await visit();
    const after = await left();
    expect(after.listeners, `listeners, ${String(before.listeners)} before`).toBeLessThanOrEqual(before.listeners + 5);
    expect(after.nodes, `nodes, ${String(before.nodes)} before`).toBeLessThanOrEqual(before.nodes * 1.05);
  });
});

test.describe("with the life of the scene", () => {
  test.use({ reducedMotion: "no-preference" });

  test("a hidden tab, which gets no frames from the browser, does no work and goes on when it is seen", async ({ page }) => {
    const drawn = await countDraws(page);
    // Playwright keeps every tab visible: the frames are held here as the browser holds them, also the one that was
    // already asked for. Drawn by software, that one comes seconds later.
    await page.addInitScript(() => {
      const w = Object.assign(window, { hidden: false, held: [] as FrameRequestCallback[] });
      const ask = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (callback) =>
        w.hidden
          ? w.held.push(callback)
          : ask((time) => {
              if (w.hidden) w.held.push(callback);
              else callback(time);
            });
    });
    const hide = (hidden: boolean): Promise<void> =>
      page.evaluate((value) => {
        const w = window as unknown as { hidden: boolean; held: FrameRequestCallback[] };
        w.hidden = value;
        Object.defineProperty(document, "visibilityState", { value: value ? "hidden" : "visible", configurable: true });
        document.dispatchEvent(new Event("visibilitychange"));
        if (!value) for (const callback of w.held.splice(0)) requestAnimationFrame(callback);
      }, hidden);

    await page.goto(`/?suelta=20:45&${LOW}`, { waitUntil: "domcontentloaded" });
    await expect(page.locator(FRAME_READY)).toBeVisible({ timeout: DRAWN });
    await furnished(page);
    const alive = await drawn();
    await expect.poll(drawn).toBeGreaterThan(alive);

    await hide(true);
    const still = await drawn();
    await page.waitForTimeout(3000);
    expect(await drawn(), "draw calls while hidden").toBe(still);
    await hide(false);
    await expect.poll(drawn).toBeGreaterThan(still);
  });

  test("the button of the scene stops all that moves by itself, also on the next pages", async ({ page }) => {
    const drawn = await countDraws(page);
    await page.goto(`/?suelta=20:45&${LOW}`, { waitUntil: "domcontentloaded" });
    await expect(page.locator(FRAME_READY)).toBeVisible({ timeout: DRAWN });
    await furnished(page);
    const button = page.locator(".scene__still");
    const moving = await button.innerText();
    await button.click();
    await expect(button).not.toHaveText(moving);
    await expect
      .poll(async () => {
        const before = await drawn();
        await page.waitForTimeout(1500);
        return (await drawn()) - before;
      }, { timeout: 60_000 })
      .toBe(0);
    await page.locator('.topbar__tab[href*="/operacion"]').click();
    await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
    await expect(button).not.toHaveText(moving);
    await button.click();
    await expect(button).toHaveText(moving);
  });

  test("the scene goes on from the cover to the tour and while the day plays", async ({ page }) => {
    await page.goto(`/?suelta=20:45&${LOW}`, { waitUntil: "domcontentloaded" });
    await expect(page.locator(FRAME_READY)).toBeVisible({ timeout: DRAWN });
    await page.locator(".scene canvas").evaluate((el) => {
      el.dataset.first = "true";
    });
    await page.locator(".cover__enter").click();
    await page.waitForURL("**/planta**");
    await expect(page.locator(".scene canvas[data-first]")).toHaveCount(1);
    await expect(page.locator(".scene__video")).toHaveCount(0);
    const play = page.locator(".timeline__play");
    await play.click();
    await expect(play).toHaveAttribute("aria-pressed", "true");
    await page.waitForTimeout(2000);
    await play.click();
    await expect(play).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator(".scene canvas[data-first]")).toBeVisible();
    await expect(page.locator(".scene")).toHaveAttribute("data-scene-quality", "low");
  });
});
