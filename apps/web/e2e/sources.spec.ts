/** Each source that a page reads can fail by itself: the page stays usable and says what is missing (PRODUCT §7, §8). */
import { expect, test, type Page } from "@playwright/test";
import { withoutScene } from "./device";
import { LiveBranch, PUBLISHED, stubRedata } from "./liveRuns";

test.use({ reducedMotion: "reduce" });

test.beforeEach(async ({ page }) => {
  await withoutScene(page);
  await stubRedata(page);
});

/** A whole day published as today's, with its air and its history. */
async function serveDay(page: Page): Promise<LiveBranch> {
  const live = await LiveBranch.serve(page);
  live.publish({ generatedUtc: `${PUBLISHED}T10:25:00Z`, day: "today", date: PUBLISHED, context: true });
  live.publishArchive();
  await page.clock.setFixedTime(new Date(`${PUBLISHED}T14:30:00Z`));
  return live;
}

const DAY_READY = '.cr-page[data-cr-status="ready"]';

/** The first screen of a day, whole, and a time bar that answers. */
async function dayIsUsable(page: Page): Promise<void> {
  await expect(page.locator(DAY_READY)).toBeVisible();
  await expect(page.locator(".now__readings > div")).toHaveCount(4);
  await expect(page.locator(".income dd")).toHaveCount(2);
  await expect(page.locator(".sld__svg")).toBeVisible();
  const hour = page.locator(".now__time");
  const before = await hour.innerText();
  await page.locator(".timeline__range").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(hour).not.toHaveText(before);
}

test("a whole day shows its curves, its auctions and its air", async ({ page }) => {
  await serveDay(page);
  await page.goto("/operacion?day=today", { waitUntil: "domcontentloaded" });
  await dayIsUsable(page);
  await expect(page.locator("#intraday-title")).toBeVisible();
  await expect(page.locator("#air-title")).toBeVisible();
  await expect(page.locator(".cr-trend")).toHaveCount(6);
  await expect(page.getByTestId("cr-live-degraded")).toHaveCount(0);
});

test("without the index of the days, /operacion shows the day of the tour and says why", async ({ page }) => {
  const live = await serveDay(page);
  live.files.delete("index.json");
  await page.goto("/operacion", { waitUntil: "domcontentloaded" });
  await dayIsUsable(page);
  await expect(page.locator('.cr-day-tab[data-day="extreme"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("cr-live-degraded")).toContainText("live-runs");
});

for (const file of ["today.parquet", "today.manifest.json"]) {
  test(`without ${file}, /operacion says that the day could not be read and offers another`, async ({ page }) => {
    const live = await serveDay(page);
    live.files.delete(file);
    await page.goto("/operacion", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("alert")).toContainText("No se han podido cargar los datos del día");
    await expect(page.getByRole("button", { name: "Volver a cargar" })).toBeVisible();
    await expect(page.locator(".topbar__disclaimer")).toBeVisible();
    await page.locator('.cr-day-tab[data-day="extreme"]').click();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await dayIsUsable(page);
  });
}

test("without the air and the auctions, the rest of the day goes on and the page says so", async ({ page }) => {
  const live = await serveDay(page);
  live.files.delete("today.context.json");
  await page.goto("/operacion?day=today", { waitUntil: "domcontentloaded" });
  await dayIsUsable(page);
  await expect(page.locator('.cr-day-tab[data-day="today"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#intraday-title, #air-title")).toHaveCount(0);
  await expect(page.getByTestId("air-missing").locator("p")).toHaveText([/visibilidad/, /polvo/, /subastas intradiarias/]);
});

test("without the demand of Red Eléctrica, the curves of the plant go on and a note says so", async ({ page }) => {
  await serveDay(page);
  await page.unroute("**/apidatos.ree.es/**");
  await page.route("**/apidatos.ree.es/**", (route) => route.abort());
  await page.goto("/operacion?day=today", { waitUntil: "domcontentloaded" });
  await dayIsUsable(page);
  await expect(page.getByTestId("cr-redata-note")).toContainText("Red Eléctrica (REData) no ha respondido");
  await expect(page.locator(".cr-trend")).toHaveCount(5);
});

test("without the quarters of the year, its money and its months stay and a note says so", async ({ page }) => {
  await serveDay(page);
  await page.route("**/runs/year-raster.bin", (route) => route.fulfill({ status: 404 }));
  await page.goto("/historico", { waitUntil: "domcontentloaded" });
  await expect(page.locator('.hiw-page[data-year-status="ready"]')).toBeVisible();
  await expect(page.locator(".landscape__failed")).toContainText("No se ha podido leer el año por cuartos de hora");
  await expect(page.locator(".tapestry__cloth")).toHaveCount(0);
  await expect(page.locator(".landscape .income dd")).toHaveText([/€/, /€/]);
  await expect(page.locator(".year-bars svg").first()).toBeVisible();
});

for (const { route, ready } of [
  { route: "/operacion?day=extreme", ready: DAY_READY },
  { route: "/historico", ready: '.hiw-page[data-year-status="ready"]' },
]) {
  test(`without the plan of the plant, ${route} says that there is no scene and keeps the rest`, async ({ page }) => {
    await serveDay(page);
    await page.route("**/layout/layout.json", (answer) => answer.fulfill({ status: 404 }));
    await page.goto(`${route}${route.includes("?") ? "&" : "?"}quality=low&gpu=webgl`, { waitUntil: "domcontentloaded" });
    await expect(page.locator(ready)).toBeVisible();
    await expect(page.getByTestId("scene-failed")).toHaveText(/No se ha podido cargar la escena 3D/);
    await expect(page.locator(".scene")).toHaveCount(0);
    await expect(page.locator(".income dd")).toHaveText([/€/, /€/]);
  });
}

test("without the history, the ledger and the forecast say so and the year stays one tab away", async ({ page }) => {
  const live = await serveDay(page);
  for (const file of [...live.files.keys()]) if (file.startsWith("history/")) live.files.delete(file);
  // The table that some deployments read first is down too.
  await page.route("**/rest/v1/**", (route) => route.fulfill({ status: 503 }));
  await page.goto("/historico?tab=diario", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#history-panel-diario").getByRole("alert").first()).toContainText("No se ha podido leer");
  await expect(page.locator("#history-panel-diario").getByRole("button", { name: "Volver a cargar" }).first()).toBeVisible();
  await page.locator('.history-tab[data-history-tab="anual"]').click();
  await expect(page.locator(".year-bars svg").first()).toBeVisible();
});
