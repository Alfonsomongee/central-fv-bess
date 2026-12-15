/**
 * Acceptance checks of the pre-launch fixes (T01, T05–T09). No reference images: each test
 * measures the page.
 */
import { expect, test, type Page } from "@playwright/test";
import { formatQuantity } from "@vega/units";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PUBLIC_RUNS, PUBLISHED, stubLiveRuns, stubRedata, stubTodayRun } from "./liveRuns";

test.use({ reducedMotion: "reduce" });

test.beforeEach(async ({ page }) => {
  await stubLiveRuns(page);
});

/** Share of near-white pixels of a PNG, decoded by the browser itself. */
async function whiteShare(page: Page, png: Buffer): Promise<number> {
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const canvas = new OffscreenCanvas(img.width, img.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no 2d context");
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, img.width, img.height);
    let white = 0;
    for (let i = 0; i < data.length; i += 4) {
      if ((data[i] ?? 0) > 240 && (data[i + 1] ?? 0) > 240 && (data[i + 2] ?? 0) > 240) white += 1;
    }
    return white / (data.length / 4);
  }, png.toString("base64"));
}

test("no white flash between the response and the first dark paint (T01)", async ({ page, context }) => {
  const analyser = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  // Slow 3G: the stylesheet arrives well after the HTML.
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 400,
    downloadThroughput: 50_000,
    uploadThroughput: 50_000,
  });
  const frames: string[] = [];
  cdp.on("Page.screencastFrame", (frame) => {
    frames.push(frame.data);
    void cdp.send("Page.screencastFrameAck", { sessionId: frame.sessionId });
  });
  // The blank tab before navigating is white whatever the site does: record from the response on.
  await page.goto("/", { waitUntil: "commit" });
  await cdp.send("Page.startScreencast", { format: "png", everyNthFrame: 1 });
  await page.waitForTimeout(2000);
  await cdp.send("Page.stopScreencast");

  expect(frames.length, "captured frames").toBeGreaterThan(0);
  const shares: number[] = [];
  for (const data of frames) shares.push(await whiteShare(analyser, Buffer.from(data, "base64")));
  expect(Math.max(...shares), `white share per frame: ${shares.map((s) => s.toFixed(2)).join(" ")}`).toBeLessThanOrEqual(0.05);
});

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`nothing floats over today's page but the top bar at ${String(viewport.width)}×${String(viewport.height)} (T17)`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/operacion", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
    const floating = await page.evaluate(() =>
      [...document.querySelectorAll(".cr-page *")]
        // A table's header cells stick inside their own scroll box; nothing else may stay on screen.
        .filter((el) => ["fixed", "sticky"].includes(getComputedStyle(el).position) && el.tagName !== "TH")
        .map((el) => (el as HTMLElement).className),
    );
    expect(floating).toEqual(["topbar"]);
    // The timeline is part of the curves' block.
    await expect(page.locator(".cr-trends-panel .timeline__group")).toBeVisible();
  });
}

test("today's page is at most 2200 px tall on a phone and shows the EMS comparison without scrolling on a laptop (T17)", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/operacion", { waitUntil: "domcontentloaded" });
  await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(2200);
  // The diagram becomes a list of equipment with its power.
  await expect(page.locator(".sld__svg")).toBeHidden();
  await expect(page.locator(".sld__list-item")).toHaveCount(8);

  await page.setViewportSize({ width: 1440, height: 900 });
  const bars = await page.locator(".cr-ems__bars").boundingBox();
  expect((bars?.y ?? 9999) + (bars?.height ?? 0)).toBeLessThanOrEqual(900);
  await expect(page.locator(".cr-ems__hero-figure")).toBeVisible();
  // Left to right: yesterday, today, tomorrow and the day the tour tells.
  const days = await page.locator(".cr-day-tab").evaluateAll((els) => els.map((el) => el.getAttribute("data-day")));
  expect(days).toEqual(["observed", "today", "scheduled", "extreme"]);
  await expect(page.locator('.cr-day-tab[data-day="extreme"] .cr-day-tab__name')).toHaveText("El día del recorrido");
});

test("the event list shows five rows until asked for all of them (T17)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/operacion", { waitUntil: "domcontentloaded" });
  await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
  await expect(page.locator(".cr-events__row")).toHaveCount(5);
  await page.locator(".cr-events__more").click();
  expect(await page.locator(".cr-events__row").count()).toBeGreaterThan(5);
  await page.locator(".cr-events__more").click();
  await expect(page.locator(".cr-events__row")).toHaveCount(5);
});

test("in the evening the first row of today's operation still shows the day (T07)", async ({ page }) => {
  // 21:45 in Madrid on the published day, served as today's run.
  await stubTodayRun(page, "2026-05-26T19:45:00Z", "2026-05-26T19:00:00Z");
  await page.goto("/operacion?day=today", { waitUntil: "domcontentloaded" });
  await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
  await expect(page.locator('.cr-day-tab[data-day="today"]')).toHaveAttribute("aria-pressed", "true");
  const summary = page.locator(".cr-today");
  await expect(summary).toBeVisible();
  // The energies are those of the served run, checked against the totals the engine wrote for it.
  const { kpis } = JSON.parse(
    readFileSync(path.join(PUBLIC_RUNS, `${PUBLISHED}.manifest.json`), "utf8"),
  ) as { kpis: { pv_ac_generated_mwh: number; bess_discharged_mwh: number } };
  const mwh = (v: number) => formatQuantity(v, "MWh", { digits: 1, locale: "es" });
  const values = (await summary.locator("dd").allTextContents()).map((v) => v.trim());
  expect(values).toHaveLength(4);
  expect(values[0]).toBe(mwh(kpis.pv_ac_generated_mwh));
  expect(values[1]).toBe(mwh(kpis.bess_discharged_mwh));
  const top = (await summary.boundingBox())?.y ?? 0;
  const cards = (await page.locator(".cr-strip__kpis").boundingBox())?.y ?? 0;
  expect(top).toBeLessThan(cards);
});

test("the event step shows the battery's starting power instead of the day's readings (T08)", async ({ page }) => {
  const manifest = JSON.parse(
    readFileSync(path.join(import.meta.dirname, "..", "public", "runs", "event-gfm-vs-gfl.manifest.json"), "utf8"),
  ) as { kpis: { bess_initial_power_mw: number } };
  const p0 = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(
    manifest.kpis.bess_initial_power_mw,
  );
  await page.goto("/planta?anexo=red", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".event-panel")).toBeVisible();
  await expect(page.locator(".values__item:visible")).toHaveCount(0);
  await expect(page.locator(".hud__event-start")).toHaveText(
    new RegExp(`^Antes del evento, la batería entrega ${p0}\\sMW$`),
  );
});

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
]) {
  test(`single-line diagram starts right under its header at ${String(viewport.width)}×${String(viewport.height)} (T09)`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/operacion", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
    await expect(page.locator(".sld__svg")).toBeVisible();
    // A taller neighbour (today's run adds the demand chart) stretches the diagram's block.
    await page.addStyleTag({ content: ".cr-trends-panel { min-height: 1400px; }" });
    const gap = await page.evaluate(() => {
      const header = document.querySelector(".cr-panel--sld .cr-panel__header");
      const drawn = [...document.querySelectorAll(".sld__svg :is(rect, line, text, circle, polyline, polygon, path)")];
      if (!header || drawn.length === 0) return Number.NaN;
      return Math.min(...drawn.map((el) => el.getBoundingClientRect().top)) - header.getBoundingClientRect().bottom;
    });
    expect(gap).toBeLessThanOrEqual(24);
  });
}

test("the video fallback poster is a frame of the scene, not the social card (T06)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?quality=video", { waitUntil: "domcontentloaded" });
  const video = page.locator(".scene__video");
  await expect(video).toHaveAttribute("poster", /media\/day-fallback-poster\.jpg$/);
  const res = await page.request.get((await video.getAttribute("poster")) ?? "");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("image/jpeg");
});

for (const size of [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
]) {
  test(`today's charts keep their notes inside the panel, above the next block at ${String(size.width)}×${String(size.height)}`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await stubTodayRun(page, "2026-05-26T14:30:00Z", "2026-05-26T14:00:00Z");
    await stubRedata(page);
    await page.goto("/operacion?day=today", { waitUntil: "domcontentloaded" });
    const note = page.locator(".cr-trend__footnote");
    await expect(note).toBeVisible();
    const noteBox = await note.boundingBox();
    const panelBox = await page.locator(".cr-trends-panel").boundingBox();
    const nextBox = await page.locator(".cr-panel--events").boundingBox();
    if (!noteBox || !panelBox || !nextBox) throw new Error("layout boxes not found");
    const noteBottom = noteBox.y + noteBox.height;
    expect(noteBottom, "source line bottom vs trends panel bottom").toBeLessThanOrEqual(panelBox.y + panelBox.height + 1);
    expect(noteBottom, "source line bottom vs next block top").toBeLessThanOrEqual(nextBox.y);
    // No chart card lets its content (legend, plot or note) hang out of the card.
    const overflow = await page.locator(".cr-trend").evaluateAll((cards) =>
      cards
        .map((card) => {
          const cardBottom = card.getBoundingClientRect().bottom;
          const last = card.lastElementChild?.getBoundingClientRect().bottom ?? cardBottom;
          return Math.round(last - cardBottom);
        })
        .filter((px) => px > 1),
    );
    expect(overflow).toEqual([]);
  });
}

test.describe("top bar in one row on a phone (T19)", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  for (const route of ["/", "/planta?paso=1", "/operacion", "/historico", "/como-esta-hecho", "/en/operacion"]) {
    test(`${route} keeps a bar of at most 44 px with the fictional-plant notice`, async ({ page }) => {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await expect(page.locator(".topbar__disclaimer")).toBeVisible();
      const bar = await page.locator(".topbar").boundingBox();
      expect(bar?.height ?? 99).toBeLessThanOrEqual(44);
      // Nothing of the bar spills out of the screen.
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }

  test("the tour keeps only the name, the notice and the language; the other views keep their three tabs", async ({ page }) => {
    await page.goto("/planta?paso=1", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".topbar__switch")).toBeHidden();
    await expect(page.locator(".topbar__lang")).toBeVisible();
    await page.goto("/operacion", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".topbar__tab")).toHaveText(["El día", "Hoy", "El año"]);
  });
});

test("the three views are called El día, Hoy and El año on a desktop bar (T19)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/historico", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".topbar__tab")).toHaveText(["El día", "Hoy", "El año"]);
  await expect(page.locator(".topbar__meta")).toHaveText("Cómo está hecho");
  await expect(page.locator(".topbar__lang")).toHaveText("EN");
});
