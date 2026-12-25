import { expect, test, type Page } from "@playwright/test";
import { withoutScene } from "./device";
import { LiveBranch, PUBLISHED, stubRedata } from "./liveRuns";

/** The days of `/operacion`: which one is shown, how it is renewed and what is said when it fails. */

test.use({ reducedMotion: "reduce" });

const READY = '.cr-page[data-cr-status="ready"]';
const tab = (page: Page, day: string) => page.locator(`.cr-day-tab[data-day="${day}"]`);
const figures = (page: Page) => page.locator(".now__sections .year-kpis dd");
const maxPrice = (page: Page) => figures(page).nth(1);
test.beforeEach(async ({ page }) => {
  await withoutScene(page);
});

test.describe("a day whose files come from two publications (A12)", () => {
  const NOON = { generatedUtc: "2026-05-26T10:25:00Z", day: "today", date: PUBLISHED } as const;

  async function publishMixed(page: Page): Promise<{ branch: LiveBranch; mend: () => void }> {
    await page.clock.setFixedTime(new Date("2026-05-26T10:30:00Z"));
    await stubRedata(page);
    const branch = await LiveBranch.serve(page);
    branch.publish({ ...NOON, manifest: { observed_until_utc: "2026-05-26T10:00:00Z" } });
    // The cache of the server still gives the manifest of the publication before.
    const good = branch.files.get("today.manifest.json");
    const old = JSON.stringify({ observed_until_utc: "2026-05-26T07:00:00Z" });
    branch.files.set("today.manifest.json", Buffer.from(String(good).replace("}", `,${old.slice(1)}`)));
    return {
      branch,
      mend: () => {
        if (good) branch.files.set("today.manifest.json", good);
      },
    };
  }

  test("is never shown: the page says so and keeps the way out", async ({ page }) => {
    const { branch, mend } = await publishMixed(page);
    await page.goto("/operacion", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.run-error[role="alert"]')).toContainText("dos publicaciones distintas");
    await expect(page.getByTestId("cr-day-note")).toHaveCount(0);
    await expect(figures(page)).toHaveCount(0);
    await expect(page.locator(".topbar__disclaimer")).toContainText("ficticia");
    // Asked for twice, not over and over.
    expect(branch.requested.filter((file) => file === "today.manifest.json")).toHaveLength(2);

    await tab(page, "extreme").click();
    await expect(page.locator(READY)).toBeVisible();
    await expect(page.getByTestId("cr-day-note")).toContainText("Día elegido por extremo");

    mend();
    await page.goto("/operacion", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("cr-day-note")).toContainText("Sol observado por satélite hasta las 12:00");
  });

  test("recovers by itself when the second reading is whole", async ({ page }) => {
    const { branch, mend } = await publishMixed(page);
    page.on("response", (response) => {
      if (response.url().includes("today.manifest.json")) mend();
    });
    await page.goto("/operacion", { waitUntil: "domcontentloaded" });
    await expect(page.locator(READY)).toBeVisible();
    await expect(page.getByTestId("cr-day-note")).toContainText("Sol observado por satélite hasta las 12:00");
    expect(branch.requested.filter((file) => file === "today.manifest.json")).toHaveLength(2);
  });
});

test.describe("«Hoy» keeps itself up to date (C6, A13)", () => {
  const MORNING = "2026-05-26T10:25:00Z";

  async function openToday(page: Page, now: string): Promise<LiveBranch> {
    await page.clock.install({ time: new Date(now) });
    await stubRedata(page);
    const branch = await LiveBranch.serve(page);
    branch.publish({
      generatedUtc: MORNING,
      day: "today",
      date: PUBLISHED,
      manifest: { observed_until_utc: "2026-05-26T10:00:00Z" },
    });
    await page.goto("/operacion", { waitUntil: "domcontentloaded" });
    await expect(page.locator(READY)).toBeVisible();
    await expect(page.getByTestId("cr-day-note")).toContainText("Publicado a las 12:25");
    return branch;
  }

  const checks = (branch: LiveBranch) => branch.requested.filter((file) => file === "index.json").length;

  /** Lets the clock of the page run, in steps short enough for the answers, until it checks again. */
  async function untilNextCheck(page: Page, branch: LiveBranch): Promise<number> {
    const before = checks(branch);
    let seconds = 0;
    while (checks(branch) === before) {
      await page.clock.runFor(2_000);
      seconds += 2;
    }
    return seconds / 60;
  }

  const publishAfternoon = (branch: LiveBranch) => {
    branch.publish({
      generatedUtc: "2026-05-26T13:25:00Z",
      day: "today",
      date: PUBLISHED,
      manifest: { observed_until_utc: "2026-05-26T13:00:00Z" },
    });
  };

  test("one click on the time bar takes the hour from the clock, and the hour stays", async ({ page }) => {
    await openToday(page, "2026-05-26T14:30:00Z");
    const hour = page.locator(".ruler__needle-label");
    await expect(hour).toHaveText("16:30");
    const range = page.locator(".timeline__range");
    await range.scrollIntoViewIfNeeded();
    const box = await range.boundingBox();
    if (!box) throw new Error("the time bar has no box");
    await page.mouse.click(box.x + box.width / 4, box.y + box.height / 2);
    await expect(hour).toHaveText(/^0[56]:/);
    const chosen = await hour.innerText();
    await expect(page).toHaveURL(new RegExp(`t=${chosen}`));
    // The clock goes on without it.
    await page.clock.runFor(20 * 60_000);
    await expect(hour).toHaveText(chosen);
    await expect(range).toHaveValue(String(Number(chosen.slice(0, 2)) * 4 + Number(chosen.slice(3)) / 15));
  });

  test("a new publication replaces the day in one go and keeps the hour and the place", async ({ page }) => {
    const branch = await openToday(page, "2026-05-26T10:30:00Z");
    await page.locator(".cr-events__jump").last().click();
    const hour = await page.locator(".ruler__needle-label").textContent();
    await page.evaluate(() => {
      window.scrollTo(0, 400);
      const seen: string[] = [];
      Object.assign(window, { seenStates: seen });
      const view = document.querySelector(".cr-page");
      if (!view) throw new Error("no control room");
      new MutationObserver(() => {
        const main = document.querySelector(".cr-page > main");
        seen.push(`${view.getAttribute("data-cr-status") ?? ""} ${main?.getAttribute("aria-busy") ?? "none"}`);
      }).observe(view, { subtree: true, childList: true, attributes: true });
    });
    const scroll = await page.evaluate(() => window.scrollY);
    expect(scroll).toBeGreaterThan(0);

    publishAfternoon(branch);
    expect(await untilNextCheck(page, branch)).toBeGreaterThan(9);

    await expect(page.getByTestId("cr-day-note")).toContainText("Publicado a las 15:25");
    await expect(page.getByTestId("cr-day-note")).toContainText("Sol observado por satélite hasta las 15:00");
    await expect(page.locator('main > .sr-only[role="status"]')).toContainText("Datos actualizados. Publicado a las 15:25");
    await expect(page.locator(".ruler__needle-label")).toHaveText(hour ?? "");
    expect(await page.evaluate(() => window.scrollY)).toBe(scroll);
    const states = await page.evaluate(() => (window as unknown as { seenStates: string[] }).seenStates);
    expect(new Set(states)).toEqual(new Set(["ready false"]));
  });

  test("a hidden tab asks for nothing and catches up when it is seen again", async ({ page }) => {
    const branch = await openToday(page, "2026-05-26T10:30:00Z");
    const setVisible = (state: string) =>
      page.evaluate((value) => {
        Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
        document.dispatchEvent(new Event("visibilitychange"));
      }, state);
    await setVisible("hidden");
    publishAfternoon(branch);
    const before = branch.requested.length;
    await page.clock.runFor("02:00:00");
    expect(branch.requested.length).toBe(before);

    await setVisible("visible");
    await expect(page.getByTestId("cr-day-note")).toContainText("Publicado a las 15:25");
  });

  test("at midnight it looks for the new day, and says so while there is none", async ({ page }) => {
    const branch = await openToday(page, "2026-05-26T21:55:00Z");
    await expect(page.getByTestId("cr-live-degraded")).toHaveCount(0);
    expect(await untilNextCheck(page, branch)).toBeLessThan(6);
    await expect(page.getByTestId("cr-live-degraded")).toContainText("26/05/2026");
    await expect(page.getByTestId("cr-day-note")).toContainText("Publicado el 26/05 a las 12:25");

    branch.publish({ generatedUtc: "2026-05-26T22:25:00Z", day: "today", date: "2026-05-27" });
    await untilNextCheck(page, branch);
    await expect(tab(page, "today")).toContainText("27/05/2026");
    await expect(page.getByTestId("cr-day-note")).toContainText("Publicado a las 00:25");
  });

  test("a network failure keeps the data that was there, and the next check recovers", async ({ page }) => {
    const branch = await openToday(page, "2026-05-26T10:30:00Z");
    const price = await maxPrice(page).textContent();
    publishAfternoon(branch);
    branch.down = true;
    await untilNextCheck(page, branch);
    await untilNextCheck(page, branch);
    await expect(page.locator(READY)).toBeVisible();
    await expect(maxPrice(page)).toHaveText(price ?? "");
    await expect(page.getByTestId("cr-day-note")).toContainText("Publicado a las 12:25");

    branch.down = false;
    await untilNextCheck(page, branch);
    await expect(page.getByTestId("cr-day-note")).toContainText("Publicado a las 15:25");
  });
});

test.describe("the day is in the address (A14)", () => {
  test("the extreme day can be shared, reloaded and read in both languages", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-05-26T10:30:00Z"));
    await stubRedata(page);
    const branch = await LiveBranch.serve(page);
    branch.publish({ generatedUtc: "2026-05-26T10:25:00Z", day: "today", date: PUBLISHED });
    await page.goto("/operacion?t=14:00", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\?t=14:00&day=today$/);

    await tab(page, "extreme").click();
    await expect(page).toHaveURL(/\/operacion\?t=14:00&day=extreme$/);
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(tab(page, "extreme")).toHaveAttribute("aria-pressed", "true");

    await page.locator(".topbar__lang").click();
    await expect(page).toHaveURL(/\/en\/operacion\?t=14:00&day=extreme$/);
    await expect(tab(page, "extreme")).toHaveAttribute("aria-pressed", "true");

    await page.goBack();
    await expect(page).toHaveURL(/\/operacion\?t=14:00&day=extreme$/);
    await expect(tab(page, "extreme")).toHaveAttribute("aria-pressed", "true");
    await page.goForward();
    await expect(page).toHaveURL(/\/en\/operacion\?t=14:00&day=extreme$/);
    await expect(tab(page, "extreme")).toHaveAttribute("aria-pressed", "true");
  });

  test("a day that nobody chose is not written, so «Hoy» comes back as soon as it can", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-05-26T10:30:00Z"));
    await stubRedata(page);
    const branch = await LiveBranch.serve(page);
    await page.goto("/operacion?t=14:00", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("cr-live-degraded")).toContainText("live-runs");
    await expect(page).toHaveURL(/\/operacion\?t=14:00$/);

    branch.publish({ generatedUtc: "2026-05-26T10:25:00Z", day: "today", date: PUBLISHED });
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(tab(page, "today")).toHaveAttribute("aria-pressed", "true");
    await expect(page).toHaveURL(/\?t=14:00&day=today$/);
  });
});

test.describe("a day from the archive (C3, ADR 0044)", () => {
  async function openArchive(page: Page, search: string, change?: Parameters<LiveBranch["publishArchive"]>[0]) {
    await page.clock.setFixedTime(new Date("2026-12-10T09:00:00Z"));
    await stubRedata(page);
    const branch = await LiveBranch.serve(page);
    branch.publish({ generatedUtc: "2026-12-10T08:25:00Z", day: "observed", date: "2026-12-09" });
    branch.publishArchive(change);
    await page.goto(`/operacion${search}`, { waitUntil: "domcontentloaded" });
    return branch;
  }

  test("opens a loose day from its link, after a reload, in English and on a phone", async ({ page }) => {
    const branch = await openArchive(page, "?day=2026-12-08");
    await expect(page.locator(READY)).toBeVisible();
    await expect(tab(page, "archived")).toHaveAttribute("aria-pressed", "true");
    await expect(tab(page, "archived")).toContainText("08/12/2026");
    await expect(page.getByTestId("cr-day-note")).toContainText("Día cerrado del archivo");
    await expect(page).toHaveURL(/&day=2026-12-08$/);
    const price = await maxPrice(page).textContent();

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(maxPrice(page)).toHaveText(price ?? "");
    await page.locator(".topbar__lang").click();
    await expect(page).toHaveURL(/\/en\/operacion\?t=\d\d:\d\d&day=2026-12-08$/);
    await expect(tab(page, "archived")).toContainText("2026-12-08");

    await page.setViewportSize({ width: 375, height: 812 });
    await expect(tab(page, "archived")).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    expect((await tab(page, "archived").boundingBox())?.height).toBeGreaterThanOrEqual(44);

    // The other days are the way out, and the archive is read only when it is needed.
    await tab(page, "observed").click();
    await expect(tab(page, "observed")).toHaveAttribute("aria-pressed", "true");
    await expect(tab(page, "archived")).toHaveCount(0);
    const asked = branch.requested.filter((file) => file === "history/index.json").length;
    await page.goto("/operacion", { waitUntil: "domcontentloaded" });
    await expect(page.locator(READY)).toBeVisible();
    expect(branch.requested.filter((file) => file === "history/index.json")).toHaveLength(asked);
  });

  test("takes only its own quarters from a compacted month", async ({ page }) => {
    await openArchive(page, "?day=2026-11-29");
    await expect(page.locator(READY)).toBeVisible();
    const first = await maxPrice(page).textContent();
    await page.goto("/operacion?day=2026-11-30", { waitUntil: "domcontentloaded" });
    await expect(tab(page, "archived")).toContainText("30/11/2026");
    await expect(maxPrice(page)).not.toHaveText(first ?? "");
    await expect(page.locator(".cr-events__jump").first()).toBeVisible();
  });

  const NOTICES = [
    ["2026-12-07", /07\/12\/2026 no está en el archivo de días\. El archivo empieza el 29\/11\/2026/],
    ["2026-12-31", /31\/12\/2026 todavía no se ha calculado/],
    ["2026-02-30", /«2026-02-30» no es un día del calendario/],
  ] as const;
  for (const [date, message] of NOTICES) {
    test(`says why ${date} cannot be opened and offers a way back`, async ({ page }) => {
      await openArchive(page, `?day=${date}`);
      const notice = page.locator('.run-error[role="alert"]');
      await expect(notice).toContainText(message);
      await expect(figures(page)).toHaveCount(0);
      await expect(page).toHaveURL(new RegExp(`day=${date}$`));
      await notice.getByRole("button", { name: "Ver hoy" }).click();
      await expect(page.locator(READY)).toBeVisible();
      await expect(tab(page, "observed")).toHaveAttribute("aria-pressed", "true");
      await expect(page).toHaveURL(/day=observed$/);
    });
  }

  test("does not open a day whose manifest was not kept, nor one of other parameters", async ({ page }) => {
    const branch = await openArchive(page, "?day=2026-12-08", (index) => {
      for (const day of index.days) day.manifest = null;
    });
    await expect(page.locator('.run-error[role="alert"]')).toContainText("todavía no la ficha de su simulación");

    branch.publishArchive((index) => {
      const file = "days/2026-12-08.manifest.json";
      const old = Buffer.from(
        String(branch.files.get(`history/${file}`)).replace(/"registry_hash":"[^"]+"/, '"registry_hash":"000000000000"'),
      );
      branch.files.set(`history/${file}`, old);
      index.files = {};
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator('.run-error[role="alert"]')).toContainText("otra versión de los parámetros");
    await expect(figures(page)).toHaveCount(0);
    await expect(tab(page, "extreme")).toBeEnabled();
  });

  test("says that the archive could not be read, as with the branch published until now", async ({ page }) => {
    const branch = await openArchive(page, "?day=2026-12-08");
    branch.files.delete("history/index.json");
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator('.run-error[role="alert"]')).toContainText("No se ha podido leer el archivo");
    await expect(tab(page, "observed")).toBeEnabled();
  });
});
