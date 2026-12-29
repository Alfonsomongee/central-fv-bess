import { expect, test } from "@playwright/test";
import { withoutScene } from "./device";
import { stubLiveRuns, stubRedata } from "./liveRuns";

test.describe("tables and charts for the keyboard and the screen reader", () => {
  test.beforeEach(async ({ page }) => {
    await withoutScene(page);
  });

  const PAGES = [
    "/operacion",
    "/historico",
    "/historico?tab=degradacion",
    "/historico?tab=diario",
    "/como-esta-hecho",
  ];

  for (const width of [375, 1280]) {
    test(`at ${String(width)} px, a box is a named stop of the keyboard only while it scrolls`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await stubLiveRuns(page);
      await stubRedata(page);
      for (const url of PAGES) {
        await page.goto(url, { waitUntil: "networkidle" });
        // On a phone a fold brings its own folds with it: open until none is left.
        const closed = page.locator("details:not([open])");
        await expect(async () => {
          await closed.evaluateAll((all) => {
            for (const details of all) (details as HTMLDetailsElement).open = true;
          });
          await expect(closed).toHaveCount(0, { timeout: 250 });
        }).toPass();
        const wrong = (): Promise<string[]> =>
          page.evaluate(() => {
            const visible = [...document.querySelectorAll<HTMLElement>("main *")].filter((el) => el.offsetWidth > 0);
            const scrolls = (el: HTMLElement): boolean => {
              const { overflowX, overflowY } = getComputedStyle(el);
              const can = (overflow: string): boolean => overflow === "auto" || overflow === "scroll";
              return (can(overflowX) && el.scrollWidth > el.clientWidth) || (can(overflowY) && el.scrollHeight > el.clientHeight);
            };
            const named = (el: HTMLElement): boolean =>
              el.tabIndex === 0 && el.getAttribute("role") === "group" && Boolean(el.getAttribute("aria-label"));
            return [
              ...visible.filter((el) => scrolls(el) && !named(el)).map((el) => `no stop: ${el.className}`),
              ...visible
                .filter((el) => el.matches('[role="group"][tabindex="0"]:has(table)') && !scrolls(el))
                .map((el) => `idle stop: ${el.className}`),
            ];
          });
        await expect.poll(wrong, { message: url }).toEqual([]);
      }
    });
  }

  test("every table says what it is, its columns and its rows", async ({ page }) => {
    await stubLiveRuns(page);
    await stubRedata(page);
    for (const url of PAGES) {
      await page.goto(url, { waitUntil: "networkidle" });
      const wrong = await page.locator("table").evaluateAll((tables) =>
        tables.flatMap((table) => [
          ...(table.closest('[role="group"][aria-label]') ? [] : [`name: ${table.getAttribute("class") ?? "table"}`]),
          ...[...table.querySelectorAll('thead th:not([scope="col"]), thead td')].map((cell) => `column: ${cell.outerHTML}`),
          ...[...table.querySelectorAll("tbody tr")]
            .filter((row) => row.querySelectorAll('th[scope="row"]').length !== 1)
            .slice(0, 1)
            .map((row) => `row: ${row.textContent}`),
        ]),
      );
      expect(wrong, url).toEqual([]);
    }
  });

  test("nothing that answers to the keyboard hides inside an image", async ({ page }) => {
    await stubLiveRuns(page);
    await stubRedata(page);
    for (const url of ["/", "/planta?paso=2", "/planta?anexo=red", ...PAGES]) {
      await page.goto(url, { waitUntil: "domcontentloaded" });
      await expect(page.locator("main")).toBeVisible();
      if (url.startsWith("/planta")) await expect(page.locator(".beat[data-active] .beat__title")).toBeVisible();
      if (url === "/operacion") await expect(page.locator(".sld__interactive").first()).toBeVisible();
      await expect(page.locator('[role="img"] :is(a, button, input, [tabindex="0"])'), url).toHaveCount(0);
    }
  });

  test("the curves of the day can be read as a table, hour by hour", async ({ page }) => {
    await stubLiveRuns(page);
    await stubRedata(page);
    await page.goto("/operacion", { waitUntil: "domcontentloaded" });
    await page.getByText("Valores de cada hora").click();
    const table = page.getByRole("table", { name: "Valores de cada hora" });
    await expect(table.locator("tbody tr")).toHaveCount(24);
    await expect(table.locator("thead th")).toHaveText([
      "Hora",
      "P POI",
      "P FV",
      "AC disp.",
      "P BESS (+ descarga)",
      "SoC (%)",
      "Precio",
    ]);
    const noon = table.locator("tbody tr").filter({ has: page.getByRole("rowheader", { name: "12:00" }) });
    await expect(noon.locator("td").first()).toHaveText(/MW$/);
    await expect(noon.locator("td").last()).toHaveText(/€\/MWh$/);
  });

  test("no two curves of a legend differ only by their colour", async ({ page }) => {
    await stubLiveRuns(page);
    await stubRedata(page);
    await page.goto("/operacion", { waitUntil: "domcontentloaded" });
    const legends = page.locator(".cr-trend__legend");
    await expect(legends.first()).toBeVisible();
    const lines = await legends.evaluateAll((all) =>
      all.map((legend) =>
        [...legend.querySelectorAll(".cr-trend__swatch")].map((swatch) => {
          const style = getComputedStyle(swatch);
          return style.borderTopWidth === "0px" ? "fill" : style.borderTopStyle;
        }),
      ),
    );
    for (const styles of lines) expect(new Set(styles).size, styles.join(", ")).toBe(styles.length);
  });
});
