import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { withoutScene } from "./device";
import { LiveBranch, PUBLIC_RUNS, PUBLISHED } from "./liveRuns";

/** `/historico`: every tab lives on its own data, and says which part is missing. */

test.use({ reducedMotion: "reduce" });
test.beforeEach(async ({ page }) => {
  await withoutScene(page);
});

const LEDGER = "history/daily-ledger.json";
const SKILL = "history/forecast-skill.json";
const tab = (page: Page, name: string) => page.locator(`.history-tab[data-history-tab="${name}"]`);
const panel = (page: Page) => page.locator('[role="tabpanel"]:visible');
const ledgerRows = (page: Page) => page.locator(".ledger-table tbody tr");

const registryHash = (
  JSON.parse(readFileSync(path.join(PUBLIC_RUNS, `${PUBLISHED}.manifest.json`), "utf8")) as { registry_hash: string }
).registry_hash;

/** One day of the ledger; round figures, so that the sums can be read at a glance. */
const day = (date: string, change: object = {}) => ({
  date_local: date,
  day_kind: "observed",
  pv_forecast_mwh: 410,
  pv_observed_mwh: 420,
  poi_export_mwh: 380,
  bess_charged_mwh: 260,
  bess_discharged_mwh: 172.8,
  bess_equivalent_cycles: 0.45,
  bess_aux_mwh: 9.5,
  bess_temp_cell_max_c: 29.4,
  price_min_eur_per_mwh: 25,
  price_mean_eur_per_mwh: 85,
  price_max_eur_per_mwh: 155,
  pv_only_revenue_eur: 1000,
  revenue_rules_eur: 2000,
  revenue_mpc_eur: 2500,
  revenue_perfect_eur: 3000,
  cycle_cost_eur: 1900,
  forecast_error_eur: 500,
  registry_hash: registryHash,
  engine_version: "test",
  weather_source: "test",
  updated_utc: "2026-12-22T07:05:00Z",
  ...change,
});

const november = Array.from({ length: 30 }, (_, i) => day(`2026-11-${String(i + 1).padStart(2, "0")}`));

const ledger = (rows: readonly object[]) =>
  Buffer.from(JSON.stringify({ schema_version: 1, updated_utc: "2026-12-22T07:05:00Z", columns: [], rows }));

test.describe("the tabs of /historico do not depend on each other (A17)", () => {
  test("the daily ledger is read even when the year fails", async ({ page }) => {
    const branch = await LiveBranch.serve(page);
    branch.files.set(LEDGER, ledger([day("2026-12-20"), day("2026-12-21")]));
    await page.route("**/runs/year.json", (route) => route.fulfill({ status: 503 }));

    await page.goto("/historico?tab=diario", { waitUntil: "domcontentloaded" });
    await expect(ledgerRows(page)).toHaveCount(2);
    await expect(page.locator(".run-error")).toHaveCount(0);

    await tab(page, "anual").click();
    await expect(panel(page).getByRole("alert")).toContainText("año completo");
    await page.unroute("**/runs/year.json");
    await panel(page).getByRole("button", { name: "Volver a cargar" }).click();
    await expect(page.locator(".landscape .income__alone")).toBeVisible();
  });

  test("the year is read even when the ledger fails, and the ledger can be asked for again", async ({ page }) => {
    const branch = await LiveBranch.serve(page);
    await page.goto("/historico", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".landscape .income__alone")).toBeVisible();

    await tab(page, "diario").click();
    await expect(panel(page).getByRole("alert")).toContainText("registro diario");
    await expect(page.locator(".history-panel__empty")).toHaveCount(0);

    branch.files.set(LEDGER, ledger([day("2026-12-21")]));
    await panel(page).getByRole("button", { name: "Volver a cargar" }).click();
    await expect(ledgerRows(page)).toHaveCount(1);
    await expect(tab(page, "diario")).toContainText("(1)");
  });

  test("a ledger without days is not a failure", async ({ page }) => {
    const branch = await LiveBranch.serve(page);
    branch.files.set(LEDGER, ledger([]));
    await page.goto("/historico?tab=diario", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".history-panel__empty")).toBeVisible();
    await expect(page.locator(".run-error")).toHaveCount(0);
  });
});

test.describe("the daily ledger tells the whole story (A16, A17)", () => {
  test("lists every day, adds up only the closed ones and counts what it could not read", async ({ page }) => {
    const branch = await LiveBranch.serve(page);
    branch.files.set(
      LEDGER,
      ledger([
        ...november,
        day("2026-12-20"),
        day("2026-12-21", { price_mean_eur_per_mwh: "n/a" }),
        day("2026-12-22", { day_kind: "today", pv_only_revenue_eur: 77_777 }),
      ]),
    );
    await page.goto("/historico?tab=diario", { waitUntil: "domcontentloaded" });

    await expect(ledgerRows(page)).toHaveCount(32);
    await expect(ledgerRows(page).first()).toContainText("22/12/2026");
    await expect(ledgerRows(page).last()).toContainText("01/11/2026");
    const figures = page.locator(".history-panel .year-kpi dd");
    await expect(figures.nth(0)).toHaveText("31");
    await expect(figures.nth(1)).toHaveText(/^31\.000\s€$/);
    await expect(page.getByTestId("ledger-open-days")).toContainText("22/12/2026");
    await expect(page.getByTestId("ledger-discarded")).toContainText("1");
  });

  test("gives the cycles of every day over the usable energy, whoever wrote the row (A2)", async ({ page }) => {
    const branch = await LiveBranch.serve(page);
    // 172.8 MWh are 0.45 cycles of the nominal energy and 0.50 of the usable one.
    branch.files.set(
      LEDGER,
      ledger([day("2026-12-20"), day("2026-12-21", { bess_equivalent_cycles: 0.5, cycle_basis: "usable" })]),
    );
    await page.goto("/historico?tab=diario", { waitUntil: "domcontentloaded" });
    const cycles = ledgerRows(page).locator("[data-col=cycles]");
    await expect(cycles).toHaveText(["0,50", "0,50"]);
  });

  test("links to the control room only the days it can open (C3)", async ({ page }) => {
    const branch = await LiveBranch.serve(page);
    branch.publishArchive();
    branch.files.set(LEDGER, ledger([day("2026-12-08"), day("2026-12-09")]));
    await page.goto("/historico?tab=diario", { waitUntil: "domcontentloaded" });
    await expect(ledgerRows(page)).toHaveCount(2);
    const links = ledgerRows(page).getByRole("link");
    await expect(links).toHaveCount(1);
    await links.click();
    await expect(page).toHaveURL(/\/operacion\?.*day=2026-12-08/);
    await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
  });
});

test("the tabs work with the keyboard and name their panel (A17)", async ({ page }) => {
  const branch = await LiveBranch.serve(page);
  branch.files.set(LEDGER, ledger([day("2026-12-21")]));
  await page.goto("/historico", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".landscape .income__alone")).toBeVisible();

  const selected = async (name: string) => {
    await expect(tab(page, name)).toBeFocused();
    await expect(tab(page, name)).toHaveAttribute("aria-selected", "true");
    await expect(page.locator('.history-tab[tabindex="0"]')).toHaveCount(1);
    await expect(tab(page, name)).toHaveAttribute("tabindex", "0");
    const id = (await tab(page, name).getAttribute("id")) ?? "";
    await expect(panel(page)).toHaveAttribute("aria-labelledby", id);
    expect(await tab(page, name).getAttribute("aria-controls")).toBe(await panel(page).getAttribute("id"));
    await expect(page).toHaveURL(new RegExp(`tab=${name}$`));
  };
  await tab(page, "anual").focus();
  await page.keyboard.press("ArrowRight");
  await selected("degradacion");
  await page.keyboard.press("End");
  await selected("diario");
  await page.keyboard.press("ArrowRight");
  await selected("anual");
  await page.keyboard.press("ArrowLeft");
  await selected("diario");
  await page.keyboard.press("Home");
  await selected("anual");
});

test.describe("does the forecast hit? (C1, ADR 0043)", () => {
  const hours = Array.from({ length: 24 }, () => null);
  const compared = (date: string, forecast: number, observed: number) => ({
    date_local: date,
    excluded_reason: null,
    forecast_issued_utc: null,
    forecast_mwh: forecast,
    observed_mwh: observed,
    error_mwh: forecast - observed,
    net_cost_eur: null,
    forecast_hourly_mw: hours,
    observed_hourly_mw: hours,
  });
  const excluded = (date: string, reason: string) => ({
    ...compared(date, 0, 0),
    excluded_reason: reason,
    forecast_mwh: null,
    observed_mwh: null,
    error_mwh: null,
  });
  const skill = (minDays: number) =>
    Buffer.from(
      JSON.stringify({
        schema_version: 1,
        updated_utc: "2026-12-22T07:05:00Z",
        engine_version: "test",
        min_days_count: minDays,
        summary: {
          days_count: 2,
          excluded_count: 1,
          bias_mwh: -25,
          mae_mwh: 75,
          rmse_mwh: 79.057,
          mae_relative_pct: 18.75,
          persistence_days_count: 1,
          hourly_rmse_mw: 6,
          persistence_hourly_rmse_mw: 10,
          skill_vs_persistence: 0.4,
          net_cost_eur: null,
          net_cost_days_count: 0,
        },
        days: [excluded("2026-12-19", "no_snapshot"), compared("2026-12-20", 300, 400), compared("2026-12-21", 450, 400)],
      }),
    );

  test("shows forecast and observed per day, and draws no conclusion from a short sample", async ({ page }) => {
    const branch = await LiveBranch.serve(page);
    branch.files.set(LEDGER, ledger([day("2026-12-21")]));
    branch.files.set(SKILL, skill(30));
    await page.goto("/historico?tab=diario", { waitUntil: "domcontentloaded" });
    const section = page.locator("[data-forecast-skill]");
    await expect(section.locator(".year-kpi dd")).toHaveText([/75,0\sMWh/, /−25,0\sMWh/, /40\s%/]);
    await expect(section.getByRole("img")).toHaveCount(2);
    await expect(section.getByTestId("bars-scale")).toHaveText(/^450,0\sMWh$/);
    await expect(section.getByTestId("skill-verdict")).toContainText("Muestra corta: 2 días");
    await expect(section.getByTestId("skill-excluded")).toContainText("1");
    await section.getByRole("img").last().focus();
    await expect(section.locator(".year-chart__readout")).toContainText("450,0");
  });

  test("with enough days it says whether the forecast beats repeating the day before", async ({ page }) => {
    const branch = await LiveBranch.serve(page);
    branch.files.set(LEDGER, ledger([day("2026-12-21")]));
    branch.files.set(SKILL, skill(2));
    await page.goto("/en/historico?tab=diario", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("skill-verdict")).toContainText("better than repeating the day before");
  });

  test("says when the comparison is not published yet, and keeps the ledger", async ({ page }) => {
    const branch = await LiveBranch.serve(page);
    branch.files.set(LEDGER, ledger([day("2026-12-21")]));
    await page.goto("/historico?tab=diario", { waitUntil: "domcontentloaded" });
    await expect(ledgerRows(page)).toHaveCount(1);
    await expect(page.locator("[data-forecast-skill]")).toContainText("no está publicada");
    await expect(page.locator(".run-error")).toHaveCount(0);
  });
});

test("the quarters of the year are downloaded whole: 35,040 rows and no empty cell", async ({ page }) => {
  await LiveBranch.serve(page);
  await page.goto("/historico", { waitUntil: "domcontentloaded" });
  const button = page.locator("#year-flows + button");
  await expect(button).toBeVisible();
  const arriving = page.waitForEvent("download");
  await button.click();
  const file = await (await arriving).path();
  const lines = readFileSync(file, "utf8").trimEnd().split("\n");
  // The credits of the sources go first, as comments.
  expect(lines.filter((line) => line.startsWith("#")).join("\n")).toContain("Open-Meteo");
  const [header, ...rows] = lines.filter((line) => !line.startsWith("#"));
  expect(rows).toHaveLength(35_040);
  const columns = header?.split(",").length;
  expect(rows.filter((row) => row.split(",").length !== columns || row.split(",").some((cell) => cell === "" || cell === "NaN"))).toEqual([]);
});
