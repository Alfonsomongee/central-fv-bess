/**
 * Acceptance checks of the pre-launch fixes (T01, T06–T09, T17, T19). No reference images: each test
 * measures the page.
 */
import { expect, test, type Page } from "@playwright/test";
import { formatQuantity } from "@vega/units";
import { readFileSync } from "node:fs";
import path from "node:path";
import { withoutScene } from "./device";
import { LiveBranch, PUBLIC_RUNS, PUBLISHED, stubLiveRuns, stubRedata, stubTodayRun } from "./liveRuns";

test.use({ reducedMotion: "reduce" });

test.beforeEach(async ({ page }) => {
  await withoutScene(page);
  await stubLiveRuns(page);
});

/** Share of the pixels of a PNG with the white of a blank tab, which is not the lime of the page. */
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
      if ((data[i] ?? 0) > 253 && (data[i + 1] ?? 0) > 253 && (data[i + 2] ?? 0) > 253) white += 1;
    }
    return white / (data.length / 4);
  }, png.toString("base64"));
}

test("no white flash between the response and the first paint of the page (T01)", async ({ page, context }) => {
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
        // A table's header cells stick inside their own scroll box, and a title beside its text, in its own column.
        .filter((el) => ["fixed", "sticky"].includes(getComputedStyle(el).position) && el.tagName !== "TH")
        .filter((el) => {
          const box = el.getBoundingClientRect();
          const beside = (other: Element): boolean => {
            const { left, right, width } = other.getBoundingClientRect();
            return width === 0 || left >= box.right || right <= box.left;
          };
          return !el.matches("h2") || ![...(el.parentElement?.children ?? [])].every((other) => other === el || beside(other));
        })
        .map((el) => (el as HTMLElement).className),
    );
    expect(floating).toEqual(["topbar"]);
    // The time bar stands with the plant, in the first screen.
    await expect(page.locator(".now .timeline__group")).toBeVisible();
  });
}

for (const url of ["/operacion", "/en/operacion"]) {
  test(`with everything a day can bring, ${url} is at most 2800 px tall on a phone and folds the detail (T17)`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.setFixedTime(new Date(`${PUBLISHED}T10:30:00Z`));
    await stubRedata(page);
    // The longest page: a day that comes with the later auctions and with the air over the plant.
    (await LiveBranch.serve(page)).publish({ generatedUtc: `${PUBLISHED}T10:25:00Z`, day: "today", date: PUBLISHED, context: true });
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
    const parts = page.locator(".now__sections > section").filter({ has: page.locator("details.cr-more") });
    for (const title of ["#intraday-title", "#air-title"]) await expect(parts.locator(title)).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect.soft(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(2800);

    // What each part concludes, its figures and its sources are in sight; the detail waits folded until asked for.
    await expect(page.locator(".cr-ems__hero-figure")).toBeVisible();
    await expect(parts.locator(".year-kpis")).toHaveCount(2);
    await expect(page.locator(".now__sources")).toBeVisible();
    await expect(parts).toHaveCount(4);
    await expect(parts.locator(":is(table, canvas)")).toHaveCount(0);
    for (const part of await parts.all()) {
      await part.locator("details.cr-more > summary").first().click();
      await expect(part.locator(".cr-ems__bars, .air, canvas").first()).toBeVisible();
    }
  });
}

test("today's page is at most 2800 px tall on a phone and tells the hour and the income without scrolling on a laptop (T17)", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/operacion", { waitUntil: "domcontentloaded" });
  await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect.soft(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(2800);
  // The curves wait folded, and all of them come when asked for.
  await expect(page.locator(".cr-trend")).toHaveCount(0);
  await page.getByText("Ver las curvas del día").click();
  await expect(page.locator(".cr-trend canvas")).toHaveCount(5);
  // The diagram becomes a list of equipment with its power.
  await expect(page.locator(".sld__svg")).toBeHidden();
  await expect(page.locator(".sld__list-item")).toHaveCount(8);

  await page.setViewportSize({ width: 1440, height: 900 });
  for (const selector of [".now__readings", ".now__chart", ".income__alone", ".income__added"]) {
    const box = await page.locator(selector).boundingBox();
    expect.soft((box?.y ?? 9999) + (box?.height ?? 0), selector).toBeLessThanOrEqual(900);
  }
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

test("in the evening the first figures after the plant are still those of the day (T07)", async ({ page }) => {
  // 21:45 in Madrid on the published day, served as today's run.
  await stubTodayRun(page, "2026-05-26T19:45:00Z", "2026-05-26T19:00:00Z");
  await page.goto("/operacion?day=today", { waitUntil: "domcontentloaded" });
  await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
  await expect(page.locator('.cr-day-tab[data-day="today"]')).toHaveAttribute("aria-pressed", "true");
  const summary = page.locator(".now__sections .year-kpis");
  await expect(summary).toBeVisible();
  // The energies are those of the served run, checked against the totals the engine wrote for it.
  const { kpis } = JSON.parse(
    readFileSync(path.join(PUBLIC_RUNS, `${PUBLISHED}.manifest.json`), "utf8"),
  ) as { kpis: { pv_ac_generated_mwh: number; bess_discharged_mwh: number } };
  const mwh = (v: number) => formatQuantity(v, "MWh", { digits: 1, locale: "es" });
  await expect(summary.locator("dd")).toHaveCount(3);
  await expect(summary.locator("dd").first()).toContainText(mwh(kpis.pv_ac_generated_mwh));
  await expect(summary.locator(".year-kpi__sub").first()).toContainText(mwh(kpis.bess_discharged_mwh));
  const top = (await summary.boundingBox())?.y ?? 0;
  const curves = (await page.locator(".cr-trends").boundingBox())?.y ?? 0;
  expect(top).toBeLessThan(curves);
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
  await expect(page.locator(".readings__row:visible")).toHaveCount(0);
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
    // A taller neighbour stretches the block of the diagram.
    await page.addStyleTag({ content: ".now__plant { min-height: 1400px; }" });
    const gap = await page.evaluate(() => {
      const header = document.querySelector("#sld-title");
      const drawn = [...document.querySelectorAll(".sld__svg :is(rect, line, text, circle, polyline, polygon, path)")];
      if (!header || drawn.length === 0) return Number.NaN;
      return Math.min(...drawn.map((el) => el.getBoundingClientRect().top)) - header.getBoundingClientRect().bottom;
    });
    expect(gap).toBeLessThanOrEqual(24);
  });
}

// The drawing shrinks on a short window and its texts do not: at full power the figures are at their widest.
for (const viewport of [
  { width: 1280, height: 720 },
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
]) {
  test(`no text of the single-line diagram runs into another or a breaker at ${String(viewport.width)}×${String(viewport.height)}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await stubTodayRun(page, "2026-05-26T14:30:00Z", "2026-05-26T14:00:00Z");
    await stubRedata(page);
    await page.goto("/operacion?day=today&t=14:00", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
    await expect(page.locator(".sld__svg")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const texts = [...document.querySelectorAll(".sld__svg text")].map((el) => ({
            says: el.textContent.trim(),
            box: el.getBoundingClientRect(),
          }));
          const breakers = [...document.querySelectorAll(".sld__svg rect.sld__breaker")].map((el) => ({
            says: "breaker",
            box: el.getBoundingClientRect(),
          }));
          return texts.flatMap((a, i) =>
            [...texts.slice(i + 1), ...breakers]
              .filter(
                (b) =>
                  Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left) > 1 &&
                  Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top) > 2,
              )
              .map((b) => `${a.says} | ${b.says}`),
          );
        }),
      )
      .toEqual([]);
  });
}

test("the video fallback poster is a frame of the scene, not the social card (T06)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/planta?quality=video", { waitUntil: "domcontentloaded" });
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
  test(`today's charts keep their notes inside their block, above the next one at ${String(size.width)}×${String(size.height)}`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await stubTodayRun(page, "2026-05-26T14:30:00Z", "2026-05-26T14:00:00Z");
    await stubRedata(page);
    await page.goto("/operacion?day=today", { waitUntil: "domcontentloaded" });
    const note = page.locator(".cr-trend__footnote");
    await expect(note).toBeVisible();
    const noteBox = await note.boundingBox();
    const panelBox = await page.locator("section:has(> .cr-trends), .cr-trends").first().boundingBox();
    const nextBox = await page.locator("section:has(> .cr-trends) + section").boundingBox();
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

  test("every view keeps the notice, the three tabs and the language", async ({ page }) => {
    for (const route of ["/planta?paso=1", "/operacion", "/historico"]) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await expect(page.locator(".topbar__disclaimer")).toBeVisible();
      await expect(page.locator(".topbar__tab:visible")).toHaveText(["El día", "Hoy", "El año"]);
      await expect(page.locator(".topbar__lang")).toBeVisible();
    }
  });
});

test("the three views are called El día, Hoy and El año on a desktop bar (T19)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/historico", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".topbar__tab")).toHaveText(["El día", "Hoy", "El año"]);
  await expect(page.getByRole("link", { name: "Cómo está hecho", exact: true })).toBeVisible();
  await expect(page.locator(".topbar__lang")).toHaveText("EN");
});
