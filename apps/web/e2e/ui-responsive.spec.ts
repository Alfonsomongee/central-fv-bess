import { expect, test, type Page } from "@playwright/test";
import { color } from "@vega/ui-tokens";
import { withoutScene } from "./device";
import { LiveBranch, stubLiveRuns, stubRedata } from "./liveRuns";

const VIEWPORTS = [
  { width: 1920, height: 1080 },
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
  { width: 375, height: 812 },
  { width: 320, height: 568 },
  // What a 1280×720 window has left at 200 % zoom.
  { width: 640, height: 360 },
] as const;

/** The lime of the page, as the browser writes it. */
const ground = `rgb(${[1, 3, 5].map((i) => String(parseInt(color.bg.slice(i, i + 2), 16))).join(", ")})`;

const MATRIX_ROUTES = [
  { url: "/", ready: ".cover__enter" },
  { url: "/planta", ready: ".beat[data-active] .beat__figure" },
  { url: "/planta?anexo=red", ready: ".event-panel" },
  { url: "/operacion", ready: '.cr-page[data-cr-status="ready"]' },
  { url: "/historico", ready: '.hiw-page[data-year-status="ready"]' },
  { url: "/como-esta-hecho", ready: '.hiw-page[data-hiw-status="ready"]' },
  { url: "/en", ready: ".cover__enter" },
  { url: "/?suelta=22:30", ready: ".cover__basis" },
  { url: "/en?suelta=22:30", ready: ".cover__basis" },
  { url: "/en/planta", ready: ".beat[data-active] .beat__figure" },
  { url: "/en/planta?anexo=red", ready: ".event-panel" },
  { url: "/en/operacion", ready: '.cr-page[data-cr-status="ready"]' },
  { url: "/en/historico", ready: '.hiw-page[data-year-status="ready"]' },
  { url: "/en/como-esta-hecho", ready: '.hiw-page[data-hiw-status="ready"]' },
  { url: "/sala-de-control", ready: '.cr-page[data-cr-status="ready"]' },
  { url: "/un-ano", ready: '.hiw-page[data-year-status="ready"]' },
] as const;

/** The controls whose words are lower than 24 px: their sensitive area has to make up for it. */
const MUST_ANSWER = ["beat__link", "ruler__mark", "summary", "cr-events__jump", "sheet__source", "ledger__day"];

interface Target {
  kind: string;
  text: string;
  /** Middle of the control on the page, and how far from it a click still answers. */
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The area where each control in sight answers, measured by asking what is under each point. Runs in the page. */
function targetsOf(): Target[] {
  // A link in a sentence is read as text (WCAG 2.5.8, inline exception).
  const inSentence = (el: Element): boolean => {
    const holder = el.parentElement?.matches("span") ? el.parentElement.parentElement : el.parentElement;
    return el.matches(".glossary-term") || [...(holder?.childNodes ?? [])].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim() !== "");
  };
  return [...document.querySelectorAll<HTMLElement>("button, a[href], summary, select, input[type=search]")]
    .filter((el) => el.checkVisibility({ visibilityProperty: true }) && !el.closest("[inert]") && !inSentence(el))
    .flatMap((el) => {
      el.scrollIntoView({ block: "center", behavior: "instant" });
      const box = el.getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      const answers = (px: number, py: number): boolean => el.contains(document.elementFromPoint(px, py));
      if (!answers(x, y)) return [];
      const reach = (dx: number, dy: number): number => {
        let n = 0;
        while (answers(x + dx * (n + 1), y + dy * (n + 1))) n += 1;
        return n;
      };
      return [
        {
          kind: `${el.tagName.toLowerCase()} ${el.className}`.trim(),
          text: el.textContent.trim().slice(0, 30),
          x: Math.round(x + window.scrollX),
          y: Math.round(y + window.scrollY),
          width: reach(-1, 0) + reach(1, 0) + 1,
          height: reach(0, -1) + reach(0, 1) + 1,
        },
      ];
    });
}

/** A circle of 24 px on the middle of `a` touches the area of `b`, or the circle of `b` if it is small too. */
function tooClose(a: Target, b: Target): boolean {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  if (Math.min(b.width, b.height) < 24 && Math.hypot(dx, dy) < 24) return true;
  return Math.hypot(Math.max(0, dx - b.width / 2), Math.max(0, dy - b.height / 2)) < 12;
}

/** The parts of the beat in force that no scroll brings whole into its frame. */
const unreadable = (page: Page): Promise<string[]> =>
  page.evaluate(async () => {
    const beat = document.querySelector<HTMLElement>(".beat[data-active], .plinth > .beat");
    const frame = document.querySelector<HTMLElement>(".reel") ?? beat;
    if (!beat || !frame) return ["no beat"];
    const settled = () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      });
    const missing: string[] = [];
    for (const part of beat.querySelectorAll<HTMLElement>(
      ".beat__number, .beat__label, .beat__title, .beat__body, .beat__compare, .beat__links > *, .bands > *",
    )) {
      const within = (y: number): boolean => {
        const { top, bottom } = frame.getBoundingClientRect();
        return y >= top - 1 && y <= Math.min(bottom, window.innerHeight) + 1;
      };
      // Only a part taller than its frame needs two looks: the least scroll keeps the beat in force.
      const tall = part.offsetHeight > frame.clientHeight;
      part.scrollIntoView({ block: tall ? "start" : "nearest", behavior: "instant" });
      await settled();
      const top = within(part.getBoundingClientRect().top);
      part.scrollIntoView({ block: tall ? "end" : "nearest", behavior: "instant" });
      await settled();
      if (!top || !within(part.getBoundingClientRect().bottom)) missing.push(part.className || part.textContent.slice(0, 30));
    }
    return missing;
  });

test.use({ reducedMotion: "reduce" });

test.beforeEach(async ({ page }) => {
  await withoutScene(page);
});

test.describe("Block E UI finish, responsive overflow, touch targets and interactive states", () => {
  for (const vp of VIEWPORTS) {
    test(`zero horizontal overflow across all 14 routes at ${String(vp.width)}×${String(vp.height)}`, async ({
      page,
    }) => {
      await page.setViewportSize(vp);
      await stubLiveRuns(page);
      await stubRedata(page);
      // Noon, when the readings of Today are longest: a negative price says so beside its figure.
      const noon = new Date();
      noon.setHours(12, 45, 0, 0);
      await page.clock.setFixedTime(noon);

      for (const route of MATRIX_ROUTES) {
        await page.goto(route.url, { waitUntil: "domcontentloaded" });
        await expect(page.locator(route.ready).first()).toBeVisible({ timeout: 30_000 });
        await page.evaluate(() => document.fonts.ready);
        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));
        expect.soft(
          overflow.scrollWidth,
          `horizontal overflow on ${route.url} at ${String(vp.width)}×${String(vp.height)}`,
        ).toBeLessThanOrEqual(overflow.innerWidth);
      }
    });
  }

  for (const vp of [
    { width: 1280, height: 720 },
    { width: 1440, height: 900 },
    { width: 768, height: 1024 },
  ]) {
    test(`the closing fits on its plinth without clipping its links at ${String(vp.width)}×${String(vp.height)} in ES & EN (A-17)`, async ({
      page,
    }) => {
      await stubLiveRuns(page);
      await page.setViewportSize(vp);
      for (const url of ["/planta?paso=cierre", "/en/planta?paso=cierre"]) {
        await page.goto(url, { waitUntil: "domcontentloaded" });
        const closing = page.locator('.beat[data-active][data-chapter-id="5"]');
        await expect(closing.locator(".beat__link--main")).toBeVisible({ timeout: 30_000 });
        await page.evaluate(() => document.fonts.ready);
        const reel = await page.locator(".reel").boundingBox();
        const bottom = (reel?.y ?? 0) + (reel?.height ?? 0);
        const height = await closing.evaluate((el) => el.scrollHeight);
        expect.soft(height, `closing on ${url}`).toBeLessThanOrEqual((reel?.height ?? 0) + 1);
        for (const link of await closing.locator(".beat__links > *").all()) {
          const box = await link.boundingBox();
          expect.soft((box?.y ?? 0) + (box?.height ?? 0), `${await link.innerText()} on ${url}`).toBeLessThanOrEqual(bottom + 1);
        }
      }
    });
  }

  test("grid annex event caption wraps cleanly without ellipsis truncation on 390×844 mobile in ES & EN (A-19)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await stubLiveRuns(page);

    for (const url of ["/planta?anexo=red", "/en/planta?anexo=red"]) {
      await page.goto(url, { waitUntil: "domcontentloaded" });
      await expect(page.locator(".ruler__event-caption")).toBeVisible({ timeout: 30_000 });
      const check = await page.locator(".ruler__event-caption").evaluate((el) => {
        const st = getComputedStyle(el);
        return {
          whiteSpace: st.whiteSpace,
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
        };
      });
      expect(check.whiteSpace, `whiteSpace on ${url}`).not.toBe("nowrap");
      expect(check.scrollWidth, `no horizontal clipping on ${url}`).toBeLessThanOrEqual(check.clientWidth + 1);
    }
  });

  test("mobile interactive controls outside the top bar meet >= 44 px touch-target height at 390×844 (A-20)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await stubLiveRuns(page);
    await stubRedata(page);

    const minHeightOf = async (selector: string): Promise<number[]> =>
      page.locator(selector).evaluateAll((els) =>
        els
          .filter((el) => {
            const st = getComputedStyle(el);
            return st.display !== "none" && st.visibility !== "hidden" && el.getBoundingClientRect().width > 0;
          })
          .map((el) => Math.round(el.getBoundingClientRect().height * 10) / 10),
      );

    await page.goto("/planta?anexo=red", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".event-panel")).toBeVisible({ timeout: 30_000 });
    await expect(page.locator(".event-mobile-tabs")).toBeVisible();
    for (const sel of [".event-mobile-tabs__btn", ".event-mode-btn", ".timeline__play", ".plinth .beat[data-active] .beat__link"]) {
      const heights = await minHeightOf(sel);
      expect(heights.length, `${sel} visible on annex`).toBeGreaterThan(0);
      for (const h of heights) expect(h, `${sel} height`).toBeGreaterThanOrEqual(44);
    }

    await page.goto("/operacion", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible({ timeout: 30_000 });
    for (const sel of [".cr-day-tab", ".timeline__play", ".cr-prio-filter__btn", ".cr-events__more"]) {
      const heights = await minHeightOf(sel);
      expect(heights.length, `${sel} visible on /operacion`).toBeGreaterThan(0);
      for (const h of heights) expect(h, `${sel} height`).toBeGreaterThanOrEqual(44);
    }

    await page.goto("/historico", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.hiw-page[data-year-status="ready"]')).toBeVisible({ timeout: 30_000 });
    for (const sel of [".history-tab", ".year-btn"]) {
      const heights = await minHeightOf(sel);
      expect(heights.length, `${sel} visible on /historico`).toBeGreaterThan(0);
      for (const h of heights) expect(h, `${sel} height`).toBeGreaterThanOrEqual(44);
    }

    await page.goto("/como-esta-hecho", { waitUntil: "domcontentloaded" });
    await expect(page.locator('.hiw-page[data-hiw-status="ready"]')).toBeVisible({ timeout: 30_000 });
    for (const sel of [".hiw-pill", ".hiw-back-link"]) {
      const heights = await minHeightOf(sel);
      expect(heights.length, `${sel} visible on /como-esta-hecho`).toBeGreaterThan(0);
      for (const h of heights) expect(h, `${sel} height`).toBeGreaterThanOrEqual(44);
    }

    await page.goto("/planta?paso=2&eq=PV-B03", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".sheet")).toBeVisible({ timeout: 30_000 });
    for (const h of await minHeightOf(".sheet__close")) {
      expect(h, ".sheet__close height").toBeGreaterThanOrEqual(44);
    }
  });

  test("on a phone, every control that is not part of a text answers in 44 px of height", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await stubLiveRuns(page);
    await stubRedata(page);
    const short: Record<string, string[]> = {};
    for (const [url, ready] of [
      ["/", ".cover__enter"],
      ["/planta?paso=2", ".beat[data-active] .beat__figure"],
      ["/planta?paso=cierre", ".beat[data-active] .bands"],
      ["/planta?paso=2&eq=PV-B03", ".sheet"],
      ["/planta?anexo=red", ".event-panel"],
      ["/operacion", '.cr-page[data-cr-status="ready"]'],
      ["/historico", '.hiw-page[data-year-status="ready"]'],
      ["/historico?tab=degradacion", '.hiw-page[data-year-status="ready"]'],
      ["/historico?tab=diario", "#history-panel-diario"],
      ["/como-esta-hecho", '.hiw-page[data-hiw-status="ready"]'],
      ["/nada", ".error-page"],
    ] as const) {
      await page.goto(url, { waitUntil: "domcontentloaded" });
      await expect(page.locator(ready).first()).toBeVisible({ timeout: 30_000 });
      await page.evaluate(() => document.fonts.ready);
      const found = await page.evaluate(() => {
        // A reference in a sentence, a table or a list is read as text (WCAG 2.5.8, inline exception).
        const inText = (el: Element): boolean =>
          el.matches(":is(td, th, dd, li) a, .glossary-term") ||
          [...(el.parentElement?.childNodes ?? [])].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim() !== "");
        const controls = document.querySelectorAll<HTMLElement>("button, a[href], summary, select, input[type=search]");
        return [...controls]
          .filter((el) => el.checkVisibility({ visibilityProperty: true }) && !el.closest("[inert]") && !inText(el))
          .flatMap((el) => {
            el.scrollIntoView({ block: "center", behavior: "instant" });
            const box = el.getBoundingClientRect();
            const x = box.left + Math.min(box.width / 2, 40);
            const middle = box.top + box.height / 2;
            const answers = (y: number): boolean => el.contains(document.elementFromPoint(x, y));
            if (!answers(middle)) return [];
            let top = middle;
            let bottom = middle;
            while (answers(top - 1)) top -= 1;
            while (answers(bottom + 1)) bottom += 1;
            return bottom - top < 42 ? [`${el.tagName} ${el.className} ${String(Math.round(bottom - top))} px: ${el.textContent.trim().slice(0, 30)}`] : [];
          });
      });
      if (found.length > 0) short[url] = [...new Set(found)];
    }
    expect(short).toEqual({});
  });

  test("on a desktop, every control answers in 24 px or stands apart from the rest (WCAG 2.2, 2.5.8)", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await stubRedata(page);
    (await LiveBranch.serve(page)).publishArchive();
    const wrong: Record<string, string[]> = {};
    const measured = new Set<string>();
    for (const [url, ready] of [
      ["/", ".cover__enter"],
      ["/planta?paso=1", ".beat[data-active] .beat__figure"],
      ["/planta?paso=2&plano=3", ".beat[data-active] .beat__figure"],
      ["/planta?paso=cierre", ".beat[data-active] .bands"],
      ["/planta?paso=2&eq=PV-B03", ".sheet__source"],
      ["/planta?anexo=red", ".event-panel"],
      ["/operacion", '.cr-page[data-cr-status="ready"]'],
      ["/historico", '.hiw-page[data-year-status="ready"]'],
      ["/historico?tab=degradacion", '.hiw-page[data-year-status="ready"]'],
      ["/historico?tab=diario", "#history-panel-diario tbody a"],
      ["/como-esta-hecho", '.hiw-page[data-hiw-status="ready"]'],
      ["/nada", ".error-page"],
    ] as const) {
      await page.goto(url, { waitUntil: "domcontentloaded" });
      await expect(page.locator(ready).first()).toBeVisible({ timeout: 30_000 });
      await page.evaluate(() => document.fonts.ready);
      const targets = await page.evaluate(targetsOf);
      for (const { kind } of targets) for (const name of kind.split(" ")) measured.add(name);
      const named = targets.filter(({ kind, height }) => MUST_ANSWER.some((name) => kind.split(" ").includes(name)) && height < 24);
      const crowded = targets.filter((t) => Math.min(t.height, t.width) < 24 && targets.some((other) => other !== t && tooClose(t, other)));
      const found = [...named, ...crowded].map((t) => `${t.kind} ${String(t.width)}×${String(t.height)} px: ${t.text}`);
      if (found.length > 0) wrong[url] = [...new Set(found)];
    }
    expect(wrong).toEqual({});
    expect(MUST_ANSWER.filter((name) => !measured.has(name)), "controls that the test did not find").toEqual([]);
  });

  for (const vp of [
    { width: 844, height: 390 },
    { width: 740, height: 360 },
  ]) {
    test(`a phone on its side has the plant on one side and the words on the other at ${String(vp.width)}×${String(vp.height)}`, async ({
      page,
    }) => {
      test.setTimeout(150_000);
      await page.setViewportSize(vp);
      await stubLiveRuns(page);
      const topbar = 44;
      const stands = async (where: string) => {
        const scene = await page.locator(".scene").boundingBox();
        expect.soft((scene?.height ?? 0) / (vp.height - topbar), `share of the scene on ${where}`).toBeGreaterThanOrEqual(0.4);
        const wide = await page.evaluate(() => {
          const parts = [document.documentElement, ...document.querySelectorAll<HTMLElement>(".stage-main, .hud, .reel, .plinth, .cover, .event-panel")];
          return parts.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.className || el.tagName);
        });
        expect.soft(wide, `horizontal overflow on ${where}`).toEqual([]);
      };

      for (const language of ["", "/en"]) {
        // With a day closed, which is when it has most to say.
        await page.goto(`${language || "/"}?suelta=20:45`, { waitUntil: "domcontentloaded" });
        await expect(page.locator(".cover__basis")).toBeInViewport({ ratio: 1 });
        await expect(page.locator(".cover__hold")).toBeInViewport({ ratio: 1 });
        await page.evaluate(() => document.fonts.ready);
        await stands(`the cover ${language}`);
        for (const link of await page.locator(".cover__more > *").all()) await expect(link).toBeInViewport({ ratio: 1 });
        await expect(page.locator(".cover__title")).toBeInViewport({ ratio: 1 });

        await page.goto(`${language}/planta?paso=1`, { waitUntil: "domcontentloaded" });
        await expect(page.locator(".beat[data-active] .beat__figure")).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const slots = await page.locator(".reel__slot").evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.slot ?? ""));
        for (const [i, slot] of slots.entries()) {
          await expect(page.locator(`.reel__slot[data-slot="${slot}"] .beat[data-active]`)).toBeVisible();
          await stands(`beat ${slot} ${language}`);
          expect.soft(await unreadable(page), `text of beat ${slot} ${language} out of reach`).toEqual([]);
          if (i === slots.length - 1) break;
          await expect(page.locator(".plinth__next")).toBeInViewport({ ratio: 1 });
          await page.locator(".plinth__next").click();
        }

        await page.goto(`${language}/planta?anexo=red`, { waitUntil: "domcontentloaded" });
        await expect(page.locator(".event-panel")).toBeVisible();
        await stands(`the annex ${language}`);
        expect.soft(await unreadable(page), `text of the annex ${language} out of reach`).toEqual([]);
        // With the words chosen, the panel of charts leaves that share of the plant in sight.
        const panel = await page.locator(".event-panel").boundingBox();
        const tabs = await page.locator(".event-mobile-tabs").boundingBox();
        const seen = (panel?.y ?? 0) - ((tabs?.y ?? 0) + (tabs?.height ?? 0));
        expect.soft(seen / (vp.height - topbar), "plant in sight in the annex").toBeGreaterThanOrEqual(0.4);
      }
    });
  }

  test("on the narrowest phone every beat can be read whole at 320×640", async ({ page }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width: 320, height: 640 });
    await stubLiveRuns(page);
    for (const url of ["/planta?paso=1", "/en/planta?paso=1"]) {
      await page.goto(url, { waitUntil: "domcontentloaded" });
      await expect(page.locator(".beat[data-active] .beat__figure")).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const slots = await page.locator(".reel__slot").evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.slot ?? ""));
      for (const [i, slot] of slots.entries()) {
        await expect(page.locator(`.reel__slot[data-slot="${slot}"] .beat[data-active]`)).toBeVisible();
        expect.soft(await unreadable(page), `text of beat ${slot} on ${url} out of reach`).toEqual([]);
        if (i < slots.length - 1) await page.locator(".plinth__next").click();
      }
    }
  });

  test("on a phone, the short list of events shows its rows whole", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await stubLiveRuns(page);
    await page.goto("/operacion", { waitUntil: "domcontentloaded" });
    const list = page.locator(".cr-events__scroll--collapsed");
    await expect(list.locator("tbody tr").first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(await list.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0);
  });

  test("the equipment sheet keeps every label apart from its value on the narrowest phone", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await stubLiveRuns(page);
    await page.goto("/planta?paso=2&eq=PV-B03", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".sheet__fact").first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const touching = await page.locator(".sheet__fact").evaluateAll((facts) =>
      facts
        .filter((fact) => {
          const label = fact.querySelector(".sheet__fact-label");
          const value = fact.querySelector(".sheet__fact-value");
          if (!label || !value) return true;
          const text = document.createRange();
          text.selectNodeContents(label);
          return value.getBoundingClientRect().left - text.getBoundingClientRect().right < 8;
        })
        .map((fact) => fact.textContent),
    );
    expect(touching).toEqual([]);
  });

  test("with forced colours the chosen option stands out and the charts keep their own colours", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1280, height: 800 });
    await stubLiveRuns(page);
    await stubRedata(page);
    for (const { url, chosen, other, chart } of [
      {
        url: "/planta?paso=2&plano=3",
        chosen: '.beat[data-active] .beat__compare-btn[aria-pressed="true"]',
        other: '.beat[data-active] .beat__compare-btn[aria-pressed="false"]',
        chart: ".ruler__track",
      },
      {
        url: "/planta?paso=2",
        chosen: '.ruler__mark[aria-current="step"]',
        other: ".ruler__mark:not([aria-current])",
        chart: ".ruler__track",
      },
      {
        url: "/planta?anexo=red",
        chosen: ".event-mode-btn--active",
        other: ".event-mode-btn:not(.event-mode-btn--active)",
        chart: ".ruler__track",
      },
      {
        url: "/operacion",
        chosen: '.cr-day-tab[aria-pressed="true"]',
        other: '.cr-day-tab[aria-pressed="false"]',
        chart: ".uplot",
      },
      {
        url: "/historico",
        chosen: '.history-tab[aria-selected="true"]',
        other: '.history-tab[aria-selected="false"]',
        chart: ".year-bars svg",
      },
      {
        url: "/como-esta-hecho",
        chosen: ".topbar__meta--active",
        other: ".topbar__tab",
        chart: ".hiw-strip__svg",
      },
    ]) {
      await page.goto(url, { waitUntil: "domcontentloaded" });
      await expect(page.locator(chart).first()).toBeVisible({ timeout: 30_000 });
      const highlighted = (selector: string): Promise<boolean> =>
        page
          .locator(selector)
          .first()
          .evaluate((el) => {
            const sample = document.createElement("i");
            sample.style.cssText = "background: Highlight; forced-color-adjust: none";
            document.body.append(sample);
            const highlight = getComputedStyle(sample).backgroundColor;
            sample.remove();
            return getComputedStyle(el).backgroundColor === highlight;
          });
      expect.soft(await highlighted(chosen), chosen).toBe(true);
      expect(await highlighted(other), other).toBe(false);
      const colours = await page
        .locator(chart)
        .first()
        .evaluate((el) => {
          const style = getComputedStyle(el);
          return { adjust: style.getPropertyValue("forced-color-adjust"), background: style.backgroundColor };
        });
      expect(colours, chart).toEqual({ adjust: "none", background: ground });
    }
  });

  test("stylesheet defines coherent :active rules for every interactive component group (A-21)", async ({
    page,
  }) => {
    await stubLiveRuns(page);
    await page.goto("/planta", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".topbar__tab").first()).toBeVisible({ timeout: 30_000 });

    const requiredTargets = [
      ".topbar__tab",
      ".beat__compare-btn",
      ".ruler__mark",
      ".timeline__button",
      ".sheet__close",
      ".history-tab",
      ".hiw-pill",
      ".beat__link",
      ".plinth__next",
      ".cover__link",
      ".cover__hold",
    ];

    const matched = await page.evaluate((targets) => {
      const activeSelectors: string[] = [];
      const walk = (rules: CSSRuleList) => {
        for (const r of rules) {
          if (r instanceof CSSStyleRule) {
            if (r.selectorText.includes(":active") && r.style.length > 0) activeSelectors.push(r.selectorText);
          } else if ("cssRules" in r && r.cssRules) {
            walk(r.cssRules as CSSRuleList);
          }
        }
      };
      for (const sheet of document.styleSheets) {
        try {
          walk(sheet.cssRules);
        } catch {
          // Skip external sheets if any.
        }
      }
      return targets.filter((t) => activeSelectors.some((sel) => sel.includes(`${t}:active`)));
    }, requiredTargets);

    expect(matched).toEqual(requiredTargets);
  });

  test("mobile tour ruler marks stay inside HUD below 3D scene and needle labels never clip or collide with ticks at 390×844 (Phase 3 design-critic)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await stubLiveRuns(page);

    await page.goto("/planta?paso=2", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".beat[data-active] .beat__figure")).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.ruler__mark[aria-current="step"]')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);

    const paso2Geometry = await page.evaluate(() => {
      const scene = document.querySelector(".scene")?.getBoundingClientRect();
      const hud = document.querySelector(".hud")?.getBoundingClientRect();
      const marks = [...document.querySelectorAll(".ruler__mark")].map((el) => {
        const r = el.getBoundingClientRect();
        return { text: el.textContent.trim(), top: r.top, bottom: r.bottom, height: r.height };
      });
      const needle = document.querySelector(".ruler__needle-label")?.getBoundingClientRect();
      const ticks = [...document.querySelectorAll(".ruler__tick")].map((el) => {
        const r = el.getBoundingClientRect();
        return { text: el.textContent.trim(), left: r.left, right: r.right };
      });
      return {
        sceneBottom: scene?.bottom ?? 0,
        hudTop: hud?.top ?? 0,
        marks,
        needle: needle
          ? { text: document.querySelector(".ruler__needle-label")?.textContent.trim() ?? "", left: needle.left, right: needle.right }
          : null,
        ticks,
      };
    });

    expect(paso2Geometry.marks.length).toBeGreaterThan(0);
    for (const mark of paso2Geometry.marks) {
      expect(mark.height, `${mark.text} height`).toBeGreaterThanOrEqual(43.5);
      expect(mark.top, `${mark.text} top >= hud top`).toBeGreaterThanOrEqual(paso2Geometry.hudTop - 0.5);
      expect(mark.top, `${mark.text} top >= scene bottom`).toBeGreaterThanOrEqual(paso2Geometry.sceneBottom - 0.5);
    }
    expect(paso2Geometry.needle).not.toBeNull();
    if (paso2Geometry.needle) {
      for (const tick of paso2Geometry.ticks) {
        const gap = Math.max(tick.left - paso2Geometry.needle.right, paso2Geometry.needle.left - tick.right);
        expect(gap, `gap between needle (${paso2Geometry.needle.text}) and tick (${tick.text}) on paso=2`).toBeGreaterThanOrEqual(2);
      }
    }

    for (const url of ["/planta?paso=1", "/planta?paso=3", "/planta?paso=cierre"]) {
      await page.goto(url, { waitUntil: "domcontentloaded" });
      await expect(page.locator(".beat[data-active] .beat__title")).toBeVisible({ timeout: 30_000 });
      await page.evaluate(() => document.fonts.ready);

      const geom = await page.evaluate(() => {
        const hud = document.querySelector(".hud")?.getBoundingClientRect();
        const needleEl = document.querySelector(".ruler__needle-label");
        const needle = needleEl?.getBoundingClientRect();
        const ticks = [...document.querySelectorAll(".ruler__tick")].map((el) => {
          const r = el.getBoundingClientRect();
          return { text: el.textContent.trim(), left: r.left, right: r.right };
        });
        return {
          hudRight: hud?.right ?? 390,
          needle: needle ? { text: needleEl?.textContent.trim() ?? "", left: needle.left, right: needle.right } : null,
          ticks,
        };
      });

      expect(geom.needle, `needle on ${url}`).not.toBeNull();
      if (geom.needle) {
        expect(geom.needle.left, `needle left >= 0 on ${url}`).toBeGreaterThanOrEqual(0);
        expect(geom.needle.right, `needle right <= 382 on ${url}`).toBeLessThanOrEqual(390 - 8);
        expect(geom.needle.right, `needle right <= hudRight - 8 on ${url}`).toBeLessThanOrEqual(geom.hudRight - 8);
        for (const tick of geom.ticks) {
          const gap = Math.max(tick.left - geom.needle.right, geom.needle.left - tick.right);
          expect(gap, `gap between needle (${geom.needle.text}) and tick (${tick.text}) on ${url}`).toBeGreaterThanOrEqual(2);
        }
      }
    }
  });
});
