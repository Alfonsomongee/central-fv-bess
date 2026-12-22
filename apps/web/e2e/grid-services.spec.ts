import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { formatQuantity, type Unit } from "@vega/units";
import { PUBLIC_RUNS, stubLiveRuns } from "./liveRuns";

/** «Servicios de red» in `/como-esta-hecho` (ADR 0045): figures from the artifacts, and each part on its own data. */

interface DipManifest {
  readonly scr_ratio: number;
  readonly kpis: Readonly<Record<string, number>>;
}
interface VoltageControl {
  readonly totals: Readonly<Record<"tr" | "fixed", { readonly net_eur: number }>>;
}
const read = (file: string): unknown => JSON.parse(readFileSync(path.join(PUBLIC_RUNS, file), "utf8"));
const normal = read("event-dip.manifest.json") as DipManifest;
const weak = read("event-dip-weak-grid.manifest.json") as DipManifest;
const control = read("voltage_control.json") as VoltageControl;

const section = (page: Page) => page.locator(".grid-services");
const show = async (page: Page, url = "/como-esta-hecho#hiw-grid-services") => {
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await expect(section(page).getByRole("heading", { level: 2 })).toBeInViewport();
};
const es = (value: number, unit: Unit, digits: number) => formatQuantity(value, unit, { digits, locale: "es" });

test.use({ reducedMotion: "reduce" });
test.beforeEach(async ({ page }) => {
  await stubLiveRuns(page);
});

test("asks for its data only when the reader comes near", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (request) => {
    if (/event-dip|voltage_control|GridServicesBody/.test(request.url())) asked.push(request.url());
  });
  await page.goto("/como-esta-hecho", { waitUntil: "networkidle" });
  expect(asked).toEqual([]);
  await page.locator('.hiw-toc a[href="#hiw-grid-services"]').click();
  await expect(section(page).locator(".year-chart")).toHaveCount(4);
  expect(asked.some((url) => url.includes("event-dip-weak-grid.parquet"))).toBe(true);
});

test("every figure is the one of its artifact, and the limits are in sight", async ({ page }) => {
  await show(page);
  const table = section(page).getByRole("region", { name: "Cifras del hueco de tensión con cada red" });
  for (const [key, unit, digits] of [
    ["v_poi_residual_pu", "pu", 3],
    ["iq_response_time_ms", "ms", 1],
    ["i_max_pu", "pu", 3],
    ["v_poi_max_after_clear_pu", "pu", 3],
  ] as const) {
    const cells = [normal, weak].map((run) => es(run.kpis[key] ?? NaN, unit, digits));
    await expect(table.locator("tr", { hasText: cells[0] ?? "" }).filter({ hasText: cells[1] ?? "" })).toHaveCount(1);
  }
  await expect(table.locator("tr", { hasText: "Tensión máxima tras despejar la falta" })).toContainText("no validada");

  await expect(section(page)).toContainText("Ingreso potencial bajo consigna de tensión ilustrativa");
  await expect(section(page)).toContainText(es(control.totals.tr.net_eur, "€", 0));
  await expect(section(page)).toContainText(es(control.totals.fixed.net_eur, "€", 0));
  for (const limit of [
    "No es un estudio EMT ni un ensayo de conformidad",
    "Los modelos no llevan protecciones",
    "potencia de cortocircuito cinco veces la máxima",
    "sobretensión breve",
    "Solo aparece el control grid-following",
    "Red Eléctrica no publica tensiones ni consignas por nudo",
  ]) {
    await expect(section(page).getByText(limit), limit).toBeVisible();
  }
  await expect(section(page)).not.toContainText(/cumple/i);
});

test("the charts are read with the keyboard, the three of the dip at once", async ({ page }) => {
  await show(page);
  const charts = section(page).locator(".year-chart");
  await expect(charts).toHaveCount(4);
  await charts.nth(0).locator(".year-chart__plot").focus();
  await page.keyboard.press("End");
  for (const [i, unit] of ["pu", "MW", "Mvar"].entries()) {
    await expect(charts.nth(i).locator(".year-chart__readout")).toContainText(/Red normal .* · Red débil/);
    await expect(charts.nth(i).locator(".year-chart__readout")).toContainText(unit);
  }
  await expect(charts.nth(3).locator(".year-chart__readout")).not.toContainText("Mvar");
});

test("a part that cannot be read says so, leaves the other in place and is read again on request", async ({ page }) => {
  let broken = true;
  await page.route("**/runs/event-dip-weak-grid.manifest.json", (route) =>
    broken ? route.fulfill({ status: 404 }) : route.continue(),
  );
  await show(page);
  const alert = section(page).getByRole("alert");
  await expect(alert).toContainText("No se han podido cargar los datos del hueco de tensión.");
  await expect(section(page)).toContainText(es(control.totals.tr.net_eur, "€", 0));
  await expect(section(page).locator(".year-chart")).toHaveCount(1);

  broken = false;
  await alert.getByRole("button", { name: "Volver a cargar" }).click();
  await expect(section(page).locator(".year-chart")).toHaveCount(4);
  await expect(alert).toHaveCount(0);
});

test("results of another registry are not shown", async ({ page }) => {
  await page.route("**/runs/voltage_control.json", (route) =>
    route.fulfill({ json: { ...control, registry_hash: "another" } }),
  );
  await show(page);
  await expect(section(page).getByRole("alert")).toContainText("No se han podido cargar los datos del control de tensión.");
  await expect(section(page)).not.toContainText(es(control.totals.tr.net_eur, "€", 0));
});

test("has the same content in English and fits a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await show(page, "/en/como-esta-hecho#hiw-grid-services");
  await expect(section(page).locator(".year-chart")).toHaveCount(4);
  await expect(section(page).getByRole("region", { name: "Voltage dip figures on each grid" })).toBeVisible();
  await expect(section(page)).toContainText("Potential income under an illustrative voltage setpoint");
  await expect(section(page)).not.toContainText(/Red normal|hueco|consigna/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
