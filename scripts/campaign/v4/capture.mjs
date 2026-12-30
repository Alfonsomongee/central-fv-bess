#!/usr/bin/env node
/* global window, document, setTimeout, HTMLInputElement, Event */
/**
 * Campaign v4: the site in use, recorded picture by picture from production, one shot per line of guion.json.
 * The page runs on a clock that this script moves, so it goes at its real pace however long a picture takes.
 * Nothing is added to the page; only the button that skips the opening is hidden.
 * The shots `portada` and `cierre` are of the cover before ADR 0049: VEGA_SITE has to be a deployment of that time.
 *
 *   node scripts/campaign/v4/capture.mjs [--only=portada,hoy] [--every=15]   (every: a picture out of n, to review)
 *
 * Output: dist/campaign/v4/tomas/<id>/00000.jpg, which montage.py joins.
 */
import { mkdir, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { REPO } from "../v3/style.mjs";

const require = createRequire(path.join(REPO, "apps/web/package.json"));
const { chromium } = require("@playwright/test");
const BASE = process.env.VEGA_SITE ?? "https://web-ekwi.vercel.app";
const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const ONLY = (arg("only") ?? "").split(",").filter(Boolean);
const EVERY = Number(arg("every") ?? 1);
const FPS = 30;
/** Pictures after the end of a shot, for the dissolve into the next one. */
const TAIL = 8;
const VIEW = { width: 640, height: 800 };
const OUT = path.join(REPO, "dist", "campaign", "v4", EVERY > 1 ? "pruebas" : "tomas");

const CLOCK = `(() => {
  const nativeNow = performance.now.bind(performance);
  const nativeRaf = window.requestAnimationFrame.bind(window);
  const nativeCancel = window.cancelAnimationFrame.bind(window);
  let now = null; let nextId = 1; const queue = new Map();
  performance.now = () => (now === null ? nativeNow() : now);
  window.requestAnimationFrame = (cb) => { if (now === null) return nativeRaf(cb); const id = -nextId++; queue.set(id, cb); return id; };
  window.cancelAnimationFrame = (id) => { if (!queue.delete(id)) nativeCancel(id); };
  window.__clock = {
    enable() { now = nativeNow(); },
    advance(ms) { const end = now + ms; while (now < end - 1e-6) { now = Math.min(end, now + 1000 / 60); const due = [...queue.values()]; queue.clear(); for (const cb of due) cb(now); } },
  };
})();`;

const ease = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const click = (selector, text = "") => (page) =>
  page.evaluate(([s, t]) => {
    const el = [...document.querySelectorAll(s)].find((e) => e.textContent.includes(t) && e.getBoundingClientRect().width > 0);
    if (!el) throw new Error(`nothing to click: ${s} ${t}`);
    el.click();
  }, [selector, text]);
const jump = (y) => (page) => page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
const topOf = (selector, text, offset = 58) => (page) =>
  page.evaluate(([s, t, o]) => {
    const el = [...document.querySelectorAll(s)].find((e) => e.textContent.includes(t));
    if (!el) throw new Error(`nothing at ${s} ${t}`);
    return Math.max(0, el.getBoundingClientRect().top + window.scrollY - o);
  }, [selector, text, offset]);
const jumpTo = (...where) => async (page) => jump(await topOf(...where)(page))(page);
const setHour = (page, quarter) =>
  page.evaluate((q) => {
    const input = document.querySelector(".timeline__range");
    if (!(input instanceof HTMLInputElement) || Number(input.value) === q) return;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, String(q));
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, quarter);

/**
 * What is done in each shot, at seconds of the shot. `run`: at once. `scroll`: eased, to a place of the page.
 * `each`: called in every picture with 0..1.
 */
const SHOTS = {
  portada: { url: "/", opening: true, from: 4.6 },
  mediodia: { url: "/planta?paso=1", acts: [{ at: 0.9, run: click(".ruler__mark", "Mediodía") }] },
  recorte: { url: "/planta?paso=2&plano=3", acts: [{ at: 0.5, run: click(".beat__compare-btn", "Sin batería") }] },
  noche: { url: "/planta?paso=2", acts: [{ at: 0.4, run: click(".ruler__mark", "Noche") }] },
  balance: { url: "/planta?paso=4", acts: [] },
  hoy: {
    url: "/operacion",
    acts: [
      { at: 0.8, dur: 5.0, each: (page, k, s) => setHour(page, Math.round(s.from + (s.to - s.from) * k)), before: async (page, s) => { s.from = 34; s.to = 76; await setHour(page, s.from); } },
      { at: 6.6, dur: 1.5, scroll: topOf("h2", "¿Cuánto añade") },
    ],
  },
  ano: {
    url: "/historico", scene: false,
    acts: [
      { at: 5.4, dur: 6.2, each: async (page, k) => {
        const box = await page.locator(".tapestry__paint").boundingBox();
        await page.mouse.move(box.x + box.width * (0.12 + 0.62 * ease(k)), box.y + box.height * (0.5 - 0.22 * Math.sin(k * Math.PI)));
      } },
    ],
  },
  precio: { url: "/historico", scene: false, setup: jumpTo("h2", "Cuánto cobra cada MWh"), acts: [{ at: 3.7, dur: 0.01, run: jumpTo("h2", "¿Por qué esta batería") }] },
  ficha: { url: "/planta?paso=2&eq=BESS-B15", acts: [] },
  registro: {
    url: "/como-esta-hecho", scene: false, setup: jumpTo("h2", "Registro completo"),
    acts: [..."reactiv"].map((letter, i) => ({ at: 1.5 + i * 0.13, run: async (page) => { if (i === 0) await page.evaluate(() => [...document.querySelectorAll(".hiw-search")].find((e) => e.placeholder.includes("clave")).focus({ preventScroll: true })); await page.keyboard.insertText(letter); } })),
  },
  pvgis: { url: "/como-esta-hecho", scene: false, setup: jumpTo("h3", "Contraste anual"), acts: [] },
  red: { url: "/planta?anexo=red", setup: (page) => page.keyboard.press("Home"), acts: [{ at: 0.6, run: click(".timeline__play") }] },
  cierre: { url: "/", acts: [] },
};

async function shoot(browser, { id, s: seconds }) {
  const shot = SHOTS[id];
  const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 2.025, locale: "es-ES", timezoneId: "Europe/Madrid", reducedMotion: "no-preference" });
  await context.addInitScript(CLOCK);
  const page = await context.newPage();
  await page.goto(BASE + shot.url, { waitUntil: "domcontentloaded" });
  await page.addStyleTag({ content: ".scene__skip { visibility: hidden !important; }" });
  if (shot.opening) {
    // The opening starts with the first picture: the clock stops there while the rest arrives.
    await page.waitForSelector(".scene__skip", { state: "attached", timeout: 60000 });
    await page.evaluate(() => window.__clock.enable());
    await page.waitForLoadState("networkidle");
    // It waits in a close-up of the glass until the equipment arrives; the shot starts `from` seconds after that.
    const tick = (ms, pause) => page.evaluate(async ([step, wait]) => { window.__clock.advance(step); await new Promise((r) => setTimeout(r, wait)); }, [ms, pause]);
    while ((await page.locator(".scene canvas[data-furnished]").count()) === 0) await tick(1, 30);
    for (let i = 0; i < shot.from * FPS; i++) await tick(1000 / FPS, 0);
  } else {
    if (shot.scene !== false) await page.waitForSelector(".scene canvas[data-furnished]", { state: "attached", timeout: 60000 });
    if (shot.url === "/") await page.keyboard.press("Escape");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(3000);
    if (shot.setup) await shot.setup(page);
    await page.waitForTimeout(700);
    await page.evaluate(() => window.__clock.enable());
  }
  await page.evaluate(() => document.fonts.ready);
  const dir = path.join(OUT, id);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const acts = (shot.acts ?? []).map((a) => ({ ...a, state: {} }));
  const total = Math.round(seconds * FPS) + TAIL;
  for (let frame = 0; frame < total; frame++) {
    const t = frame / FPS;
    for (const a of acts) {
      if (t < a.at) continue;
      if (!a.started) {
        a.started = true;
        if (a.before) await a.before(page, a.state);
        if (a.run) await a.run(page);
        if (a.scroll) { a.state.from = await page.evaluate(() => window.scrollY); a.state.to = await a.scroll(page); }
      }
      const k = a.dur ? Math.min(1, (t - a.at) / a.dur) : 1;
      if (a.each && !a.done) await a.each(page, k, a.state);
      if (a.scroll && !a.done) await jump(a.state.from + (a.state.to - a.state.from) * ease(k))(page);
      if (k === 1) a.done = true;
    }
    await page.evaluate(async (ms) => { window.__clock.advance(ms); await new Promise((r) => setTimeout(r, 0)); }, 1000 / FPS);
    if (frame % EVERY === 0) await page.screenshot({ path: path.join(dir, `${String(frame).padStart(5, "0")}.jpg`), type: "jpeg", quality: 93 });
  }
  await context.close();
  console.log("shot", id, total);
}

const lines = JSON.parse(await readFile(path.join(REPO, "scripts", "campaign", "v4", "guion.json"), "utf8")).filter((l) => !ONLY.length || ONLY.includes(l.id));
const browser = await chromium.launch({ headless: true, channel: "chromium", args: ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu", "--enable-unsafe-webgpu"] });
const queue = [...lines];
let failed = 0;
await Promise.all(Array.from({ length: 3 }, async () => {
  for (let line = queue.shift(); line; line = queue.shift()) {
    try { await shoot(browser, line); } catch (error) { failed += 1; console.error("FAILED", line.id, error.message.slice(0, 300)); }
  }
}));
await browser.close();
process.exitCode = failed ? 1 : 0;
