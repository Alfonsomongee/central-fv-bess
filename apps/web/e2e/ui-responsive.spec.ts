import { expect, test } from "@playwright/test";
import { stubLiveRuns, stubRedata } from "./liveRuns";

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

const MATRIX_ROUTES = [
  { url: "/", ready: ".intro__enter" },
  { url: "/planta", ready: ".story--active .story__headline" },
  { url: "/planta?anexo=red", ready: ".event-panel" },
  { url: "/operacion", ready: '.cr-page[data-cr-status="ready"]' },
  { url: "/historico", ready: '.hiw-page[data-year-status="ready"]' },
  { url: "/como-esta-hecho", ready: '.hiw-page[data-hiw-status="ready"]' },
  { url: "/en", ready: ".intro__enter" },
  { url: "/en/planta", ready: ".story--active .story__headline" },
  { url: "/en/planta?anexo=red", ready: ".event-panel" },
  { url: "/en/operacion", ready: '.cr-page[data-cr-status="ready"]' },
  { url: "/en/historico", ready: '.hiw-page[data-year-status="ready"]' },
  { url: "/en/como-esta-hecho", ready: '.hiw-page[data-hiw-status="ready"]' },
  { url: "/sala-de-control", ready: '.cr-page[data-cr-status="ready"]' },
  { url: "/un-ano", ready: '.hiw-page[data-year-status="ready"]' },
] as const;

test.use({ reducedMotion: "reduce" });

test.describe("Block E UI finish, responsive overflow, touch targets and interactive states", () => {
  for (const vp of VIEWPORTS) {
    test(`zero horizontal overflow across all 14 routes at ${String(vp.width)}×${String(vp.height)}`, async ({
      page,
    }) => {
      await page.setViewportSize(vp);
      await stubLiveRuns(page);
      await stubRedata(page);

      for (const route of MATRIX_ROUTES) {
        await page.goto(route.url, { waitUntil: "domcontentloaded" });
        await expect(page.locator(route.ready).first()).toBeVisible({ timeout: 30_000 });
        await page.evaluate(() => document.fonts.ready);
        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));
        expect(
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
    test(`closing chapter fits inside the story reel without clipping CTA or bottom links at ${String(vp.width)}×${String(vp.height)} in ES & EN (A-17)`, async ({
      page,
    }) => {
      await stubLiveRuns(page);
      await page.setViewportSize(vp);
      for (const url of ["/planta?paso=cierre", "/en/planta?paso=cierre"]) {
        await page.goto(url, { waitUntil: "domcontentloaded" });
        await expect(page.locator('.story-section[data-chapter-id="5"] .story__cta')).toBeVisible({ timeout: 30_000 });
        await page.evaluate(() => document.fonts.ready);

        const metrics = await page.evaluate(() => {
          const reel = document.querySelector(".story-reel");
          const reelRect = reel?.getBoundingClientRect();
          const reelClientHeight = reel ? reel.clientHeight : 0;
          const sections = [...document.querySelectorAll(".story-section")].map((el) => ({
            id: el.getAttribute("data-chapter-id"),
            scrollHeight: el.scrollHeight,
          }));
          const cta = document.querySelector('.story-section[data-chapter-id="5"] .story__cta');
          const ctaRect = cta?.getBoundingClientRect();
          const links = [...document.querySelectorAll('.story-section[data-chapter-id="5"] .story__links > *')];
          const lastLinkBottom = Math.max(...links.map((l) => l.getBoundingClientRect().bottom), 0);
          return {
            reelClientHeight,
            reelTop: reelRect?.top ?? 0,
            reelBottom: reelRect?.bottom ?? 0,
            sections,
            ctaBottom: ctaRect?.bottom ?? 0,
            lastLinkBottom,
          };
        });

        for (const s of metrics.sections) {
          expect(
            s.scrollHeight,
            `section ${String(s.id)} height on ${url} at ${String(vp.width)}×${String(vp.height)}`,
          ).toBeLessThanOrEqual(metrics.reelClientHeight + 1);
        }
        expect(metrics.ctaBottom, `CTA visible inside reel on ${url} at ${String(vp.height)}`).toBeLessThanOrEqual(
          metrics.reelBottom + 1,
        );
        expect(metrics.lastLinkBottom, `bottom links visible inside reel on ${url} at ${String(vp.height)}`).toBeLessThanOrEqual(
          metrics.reelBottom + 1,
        );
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
    for (const sel of [".event-mobile-tabs__btn", ".event-mode-btn", ".timeline__play", ".timeline__event-mark"]) {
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
      ["/", ".intro__enter"],
      ["/planta?paso=2&quality=video", ".story--active .story__headline"],
      ["/planta?paso=cierre&quality=video", ".story--active .story__headline"],
      ["/planta?paso=2&eq=PV-B03&quality=video", ".sheet"],
      ["/planta?anexo=red&quality=video", ".event-panel"],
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
    await page.goto("/planta?paso=2&eq=PV-B03&quality=video", { waitUntil: "domcontentloaded" });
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
        url: "/planta?paso=2&quality=video",
        chosen: '.story--active .story__compare-btn[aria-pressed="true"]',
        other: '.story--active .story__compare-btn[aria-pressed="false"]',
        chart: ".ruler__track",
      },
      {
        url: "/planta?paso=2&quality=video",
        chosen: '.ruler__mark[aria-current="step"]',
        other: ".ruler__mark:not([aria-current])",
        chart: ".ruler__track",
      },
      {
        url: "/planta?anexo=red&quality=video",
        chosen: ".event-mode-btn--active",
        other: ".event-mode-btn:not(.event-mode-btn--active)",
        chart: ".uplot",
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
      expect(await highlighted(chosen), chosen).toBe(true);
      expect(await highlighted(other), other).toBe(false);
      const colours = await page
        .locator(chart)
        .first()
        .evaluate((el) => {
          const style = getComputedStyle(el);
          return { adjust: style.getPropertyValue("forced-color-adjust"), background: style.backgroundColor };
        });
      expect(colours, chart).toEqual({ adjust: "none", background: "rgb(21, 25, 28)" });
    }
  });

  test("stylesheet defines coherent :active rules for all 8 interactive component groups (A-21)", async ({
    page,
  }) => {
    await stubLiveRuns(page);
    await page.goto("/planta", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".topbar__tab").first()).toBeVisible({ timeout: 30_000 });

    const requiredTargets = [
      ".topbar__tab",
      ".story__compare-btn",
      ".ruler__mark",
      ".timeline__button",
      ".sheet__close",
      ".history-tab",
      ".hiw-pill",
      ".story__source",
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
    await expect(page.locator(".story--active .story__headline")).toBeVisible({ timeout: 30_000 });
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
      await expect(page.locator(".story--active .story__title")).toBeVisible({ timeout: 30_000 });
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
