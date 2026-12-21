#!/usr/bin/env node
/* global window, document, HTMLElement, getComputedStyle, setTimeout */
/**
 * Campaign v3 — frame-by-frame capture of the production site, timed to the voiceover.
 *
 * Every shot is a real page of https://web-ekwi.vercel.app driven on a virtual page clock
 * (same technique as `scripts/render-video.mjs`): rAF-driven camera flights, playback and charts
 * render exactly as live, independent of screenshot time. Clicks, scrolls and typing happen at
 * the frame that matches the word in `docs/campaign/data/vo_v3_alignment.json`.
 *
 * The page is captured clean. Zoom, cursor and editorial labels are applied later by
 * `compose.py` from the metadata written next to the frames (crop rectangles and cursor path in
 * CSS pixels), so no element is ever injected into the product.
 *
 * Usage: node scripts/campaign/v3/capture.mjs --format=4x5|16x9 [--only=shotA,shotB]
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const require = createRequire(path.join(REPO, "apps/web/package.json"));
const { chromium } = require("@playwright/test");

const BASE = "https://web-ekwi.vercel.app";
const FPS = 30;
const FRAME_MS = 1000 / FPS;
/** Video time = audio time + LEAD (s). */
export const LEAD = 0.5;
/** Each shot is captured this much longer so `compose.py` can cross-dissolve into the next. */
const OVERLAP = 0.2;
const CUT = 0.35; // a shot starts this much before the sentence that introduces it

const arg = (name, def) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split("=")[1] : def;
};
const FORMAT = arg("format", "4x5");
const ONLY = arg("only", "")
  .split(",")
  .filter(Boolean);
const VIEW = FORMAT === "4x5" ? { width: 800, height: 1000, dpr: 2.7 } : { width: 1280, height: 720, dpr: 2.25 };
const OUT_DIR = path.join(REPO, "dist", "campaign", "v3", "frames", FORMAT);

const align = JSON.parse(await readFile(path.join(REPO, "docs", "campaign", "data", "vo_v3_alignment.json"), "utf8"));
const S = align.sentences;
const AUDIO_END = align.duration_s;
/** Start (audio time) of word `word` (n-th occurrence) in sentence `k`. */
function W(k, word, n = 1) {
  let c = 0;
  for (const w of align.words) {
    if (w.sentence === k && w.w.replace(/[,.]/g, "").toLowerCase() === word) {
      c += 1;
      if (c === n) return w.start;
    }
  }
  throw new Error(`word ${word} not in sentence ${String(k)}`);
}

const VIRTUAL_CLOCK_SCRIPT = `(() => {
  const nativeNow = performance.now.bind(performance);
  const nativeRaf = window.requestAnimationFrame.bind(window);
  const nativeCancel = window.cancelAnimationFrame.bind(window);
  let now = null; let nextId = 1; const queue = new Map();
  performance.now = () => (now === null ? nativeNow() : now);
  window.requestAnimationFrame = (cb) => { if (now === null) return nativeRaf(cb); const id = -nextId++; queue.set(id, cb); return id; };
  window.cancelAnimationFrame = (id) => { if (!queue.delete(id)) nativeCancel(id); };
  window.__vegaClock = {
    enable() { now = nativeNow(); },
    advance(ms) { const end = now + ms; while (now < end - 1e-6) { now = Math.min(end, now + 1000 / 60); const due = [...queue.values()]; queue.clear(); for (const cb of due) cb(now); } },
  };
})();`;

const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

// ---------------------------------------------------------------------------------------------
// Page helpers (all evaluated without Playwright actionability checks, which wait on rAF).

async function waitScene(page) {
  await page.waitForSelector('.scene[data-run-status="ready"][data-scene-status="ready"][data-frame-ready="true"]', {
    timeout: 60000,
  });
  await page.evaluate(() => document.fonts.ready);
}

/** Bounding rect (CSS px, viewport coords) of the n-th element matching `sel` whose text includes `text`. */
async function rectOf(page, sel, text = "", n = 0) {
  const r = await page.evaluate(
    ({ sel, text, n }) => {
      const els = [...document.querySelectorAll(sel)].filter((e) => !text || e.textContent.includes(text));
      const visible = els.filter((e) => {
        const b = e.getBoundingClientRect();
        return b.width > 0 && b.height > 0;
      });
      const el = visible[n] ?? els[n];
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { x: b.x, y: b.y, w: b.width, h: b.height };
    },
    { sel, text, n },
  );
  if (!r) throw new Error(`no element ${sel} "${text}"`);
  return r;
}

/** Rect of the smallest visible element whose text includes `text` (a value, a label). */
async function textRect(page, text) {
  const r = await page.evaluate((text) => {
    let best = null;
    for (const e of document.querySelectorAll("body *")) {
      if (!e.textContent.includes(text)) continue;
      const b = e.getBoundingClientRect();
      if (b.width <= 0 || b.height <= 0) continue;
      if (!best || b.width * b.height < best.w * best.h) best = { x: b.x, y: b.y, w: b.width, h: b.height };
    }
    return best;
  }, text);
  if (!r) throw new Error(`no text ${text}`);
  return r;
}

async function clickEl(page, sel, text = "", n = 0) {
  await page.evaluate(
    ({ sel, text, n }) => {
      const els = [...document.querySelectorAll(sel)].filter((e) => !text || e.textContent.includes(text));
      const visible = els.filter((e) => e.getBoundingClientRect().width > 0);
      const el = visible[n] ?? els[n];
      if (!(el instanceof HTMLElement)) throw new Error(`missing ${sel} ${text}`);
      el.click();
    },
    { sel, text, n },
  );
}

/** Scroll position of a scroll container (or the document) that puts `sel` at `offset` px from the top. */
async function scrollTargetFor(page, container, sel, text, offset) {
  return page.evaluate(
    ({ container, sel, text, offset }) => {
      const sc = container ? document.querySelector(container) : document.scrollingElement;
      const el = [...document.querySelectorAll(sel)].find((e) => !text || e.textContent.includes(text));
      if (!el || !sc) return null;
      const scTop = container ? sc.getBoundingClientRect().top : 0;
      const y = el.getBoundingClientRect().top - scTop + sc.scrollTop - offset;
      return Math.max(0, Math.min(y, sc.scrollHeight - sc.clientHeight));
    },
    { container, sel, text, offset },
  );
}

async function setScroll(page, container, y) {
  await page.evaluate(
    ({ container, y }) => {
      const sc = container ? document.querySelector(container) : document.scrollingElement;
      sc.style.scrollSnapType = "none";
      sc.style.scrollBehavior = "auto";
      sc.scrollTo({ top: y, behavior: "instant" });
    },
    { container, y },
  );
}

async function getScroll(page, container) {
  return page.evaluate((c) => (c ? document.querySelector(c) : document.scrollingElement).scrollTop, container);
}

/** Finds a point near (x, y) over the 3D scene where the cursor turns into a pointer (a pickable equipment). */
async function findPickPoint(page, x0, y0) {
  for (let r = 0; r <= 160; r += 20) {
    for (let a = 0; a < (r === 0 ? 1 : 12); a++) {
      const x = Math.round(x0 + r * Math.cos((a * Math.PI) / 6));
      const y = Math.round(y0 + r * Math.sin((a * Math.PI) / 6));
      await page.mouse.move(x, y);
      await page.waitForTimeout(120);
      const cur = await page.evaluate(() => getComputedStyle(document.querySelector(".scene canvas") ?? document.body).cursor);
      if (cur === "pointer") return { x, y };
    }
  }
  throw new Error("no pickable point");
}

// ---------------------------------------------------------------------------------------------
// Shot runner. A shot declares `t0`/`t1` in audio time, a setup and timed actions. Actions:
//   { at, run(page) }                       instant (click, type, instant scroll = cut)
//   { at, dur, scroll: { container, to } }  eased scroll over `dur` s (`to` resolved at `at`)
//   { at, dur, zoom: rectOrFn }             eased crop change, recorded for compose (rect in CSS px)
//   { at, dur, cursor: pointOrFn }          eased cursor move, recorded for compose
//   { at, cursorClick: true }               click ripple marker for compose (no halo, just a press)
//   { at, until, label: "text" }            editorial label for compose

async function runShot(browser, shot) {
  const ctx = await browser.newContext({
    viewport: { width: VIEW.width, height: VIEW.height },
    deviceScaleFactor: VIEW.dpr,
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
  });
  await ctx.addInitScript(VIRTUAL_CLOCK_SCRIPT);
  const page = await ctx.newPage();
  await page.goto(BASE + shot.url, { waitUntil: "domcontentloaded" });
  if (shot.scene !== false) await waitScene(page);
  else await page.waitForLoadState("networkidle");
  await page.waitForTimeout(shot.settle ?? 2500);
  if (shot.setup) await shot.setup(page);
  await page.mouse.move(-10, -10);
  await page.evaluate(() => window.__vegaClock.enable());

  const dir = path.join(OUT_DIR, shot.name);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const meta = {
    name: shot.name,
    fps: FPS,
    view: VIEW,
    t0: shot.t0,
    t1: shot.t1,
    video_t0: shot.t0 + LEAD,
    zoom: [],
    cursor: [],
    clicks: [],
    labels: [],
    frames: 0,
  };
  const pending = [...(shot.actions ?? [])].sort((a, b) => a.at - b.at);
  const active = [];
  const n = Math.round((shot.t1 - shot.t0 + OVERLAP) * FPS);
  for (let i = 0; i < n; i++) {
    const t = shot.t0 + i / FPS;
    while (pending.length && pending[0].at <= t) {
      const a = pending.shift();
      if (a.run) await a.run(page);
      if (a.scroll) {
        const from = await getScroll(page, a.scroll.container);
        const to = typeof a.scroll.to === "function" ? await a.scroll.to(page) : a.scroll.to;
        active.push({ kind: "scroll", t0: a.at, dur: a.dur, from, to, container: a.scroll.container });
      }
      if (a.zoom !== undefined) {
        const rect = a.zoom === null ? null : typeof a.zoom === "function" ? await a.zoom(page) : a.zoom;
        meta.zoom.push({ t: a.at, dur: a.dur ?? 0.7, rect });
      }
      if (a.cursor !== undefined) {
        const p = a.cursor === null ? null : typeof a.cursor === "function" ? await a.cursor(page) : a.cursor;
        meta.cursor.push({ t: a.at, dur: a.dur ?? 0.6, p });
      }
      if (a.cursorClick) meta.clicks.push({ t: a.at });
      if (a.label) meta.labels.push({ t: a.at, until: a.until, text: a.label });
    }
    for (const s of active) {
      const x = Math.min(1, Math.max(0, (t - s.t0) / s.dur));
      await setScroll(page, s.container, s.from + (s.to - s.from) * ease(x));
    }
    for (let k = active.length - 1; k >= 0; k--) if (t - active[k].t0 > active[k].dur) active.splice(k, 1);

    await page.evaluate((ms) => window.__vegaClock.advance(ms), FRAME_MS);
    await page.evaluate(() => new Promise((r) => setTimeout(r, 0)));
    await page.screenshot({ path: path.join(dir, `f_${String(i).padStart(5, "0")}.jpg`), type: "jpeg", quality: 93 });
    if (i % 60 === 0) process.stdout.write(`\r${shot.name} ${String(i)}/${String(n)}   `);
  }
  meta.frames = n;
  await writeFile(path.join(OUT_DIR, `${shot.name}.json`), JSON.stringify(meta, null, 1));
  process.stdout.write(`\r${shot.name} ${String(n)}/${String(n)} done\n`);
  await ctx.close();
}

// Rect helpers -------------------------------------------------------------------------------------
const pad = (r, p) => ({ x: r.x - p, y: r.y - p, w: r.w + 2 * p, h: r.h + 2 * p });
const union = (...rs) => {
  const x = Math.min(...rs.map((r) => r.x));
  const y = Math.min(...rs.map((r) => r.y));
  const x2 = Math.max(...rs.map((r) => r.x + r.w));
  const y2 = Math.max(...rs.map((r) => r.y + r.h));
  return { x, y, w: x2 - x, h: y2 - y };
};
const center = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
const portrait = FORMAT === "4x5";

// ---------------------------------------------------------------------------------------------
// The storyboard (docs/campaign/v3/PLAN.md §3.2), timed by sentence (S[k]) and word (W()).

const REEL = ".story-reel";
const slotTop = (title) => async (page) => scrollTargetFor(page, REEL, ".story-reel__slot", title, 0);

const shots = [
  {
    name: "01_portada",
    url: "/",
    t0: -LEAD,
    t1: S[3].start - CUT,
    settle: 4000,
    actions: [
      { at: S[1].start - 0.2, dur: 1.6, zoom: async (p) => pad(await rectOf(p, "main h1"), portrait ? 140 : 220) },
      { at: S[3].start - CUT - 1.3, dur: 1.0, zoom: null },
    ],
  },
  {
    name: "02_seguidores",
    url: "/planta?paso=1",
    t0: S[3].start - CUT,
    t1: W(3, "batería") - 0.25,
    actions: [{ at: S[3].start - CUT, until: S[3].end, label: "162 MWp · 96 MW / 384 MWh · 120 MW en 220 kV" }],
  },
  {
    name: "03_dia",
    url: "/planta?paso=2",
    t0: W(3, "batería") - 0.25,
    t1: S[11].start - CUT,
    actions: [
      { at: W(3, "batería") - 0.25, until: S[3].end, label: "162 MWp · 96 MW / 384 MWh · 120 MW en 220 kV" },
      { at: S[4].start, until: S[7].start - 0.6, label: "26 de mayo de 2026" },
      // 14:00: the price, then the switch.
      {
        at: S[4].start + 0.4,
        dur: 0.9,
        zoom: async (p) => pad(union(await rectOf(p, ".story--active .story__title"), await rectOf(p, ".story__compare-btn", "Sin batería")), 40),
      },
      { at: S[5].start - 1.3, dur: 0.7, cursor: async (p) => center(await rectOf(p, ".story__compare-btn", "Sin batería")) },
      { at: S[5].start - 0.15, cursorClick: true, run: (p) => clickEl(p, ".story__compare-btn", "Sin batería") },
      { at: S[5].start + 0.25, dur: 0.9, zoom: null },
      { at: S[6].start - 0.9, dur: 0.6, cursor: async (p) => center(await rectOf(p, ".story__compare-btn", "Con batería")) },
      { at: S[6].start - 0.15, cursorClick: true, run: (p) => clickEl(p, ".story__compare-btn", "Con batería") },
      { at: S[6].end, dur: 0.5, cursor: null },
      // 22:00.
      { at: S[7].start - 0.7, dur: 1.4, scroll: { container: REEL, to: slotTop("Noche") } },
      // Balance of the day.
      { at: S[8].start - 0.7, dur: 1.4, scroll: { container: REEL, to: slotTop("El día") } },
      {
        at: W(8, "cincuenta") - 0.4,
        dur: 0.9,
        zoom: async (p) => pad(await rectOf(p, ".story--active", "Con batería"), 8),
      },
      { at: S[9].end, dur: 0.8, zoom: null },
      // The year.
      { at: S[10].start - 0.7, dur: 1.4, scroll: { container: REEL, to: slotTop("Un año entero") } },
      {
        at: W(10, "doce") - 0.5,
        dur: 0.9,
        zoom: async (p) => pad(await rectOf(p, ".story--active", "Un año entero"), 8),
      },
    ],
  },
  {
    name: "04_precio_capturado",
    url: "/historico",
    scene: false,
    t0: S[11].start - CUT,
    t1: S[12].start - CUT,
    setup: async (p) => setScroll(p, null, await scrollTargetFor(p, null, "h2", "Cuánto cobra cada MWh", 90)),
    actions: [
      {
        at: W(11, "ciento") - 0.6,
        dur: 0.9,
        zoom: async (p) => pad(union(await textRect(p, "90,00"), await textRect(p, "104,21")), 28),
      },
      {
        at: W(11, "sesenta") - 0.5,
        dur: 0.8,
        zoom: async (p) => pad(union(await textRect(p, "60,84"), await textRect(p, "104,21")), 28),
      },
    ],
  },
  {
    name: "05_operacion",
    url: "/operacion",
    scene: false,
    settle: 6000,
    t0: S[12].start - CUT,
    t1: S[14].start - CUT,
    actions: [
      {
        at: S[12].start - CUT + 0.6,
        dur: 0.9,
        zoom: async (p) => pad(union(await rectOf(p, ".cr-day-tab", "Ayer"), await rectOf(p, ".cr-day-tab", "recorrido")), 40),
      },
      { at: W(12, "ayer") - 0.9, dur: 0.6, cursor: async (p) => center(await rectOf(p, ".cr-day-tab", "Ayer")) },
      { at: W(12, "ayer") - 0.2, cursorClick: true, run: (p) => clickEl(p, ".cr-day-tab", "Ayer") },
      { at: W(12, "mañana") + 0.6, dur: 0.6, cursor: async (p) => center(await rectOf(p, ".cr-day-tab", "Hoy")) },
      { at: W(12, "mañana") + 1.3, cursorClick: true, run: (p) => clickEl(p, ".cr-day-tab", "Hoy") },
      { at: W(12, "mañana") + 1.8, dur: 0.5, cursor: null },
      {
        at: S[13].start - 0.3,
        dur: 0.9,
        zoom: async (p) => {
          const r = await rectOf(p, ".cr-panel", "Motor EMS sombra");
          return { x: r.x - 8, y: r.y - 8, w: r.w * (portrait ? 0.74 : 0.8), h: r.h * 0.8 };
        },
      },
      { at: W(13, "demanda") - 0.9, dur: 0.7, zoom: null },
      {
        at: W(13, "demanda") - 0.9,
        dur: 1.3,
        scroll: { container: null, to: async (p) => scrollTargetFor(p, null, "h3", "Demanda peninsular", portrait ? 260 : 150) },
      },
      {
        at: W(13, "demanda") + 0.5,
        dur: 0.8,
        zoom: async (p) => {
          const h = await rectOf(p, "h3", "Demanda peninsular");
          return { x: 0, y: h.y - 24, w: VIEW.width, h: portrait ? 330 : 260 };
        },
      },
    ],
  },
  {
    name: "06_ficha",
    url: "/planta?paso=2",
    t0: S[14].start - CUT,
    t1: S[15].start - CUT,
    settle: 6000,
    setup: async (p) => {
      const pt = await findPickPoint(p, portrait ? 560 : 900, portrait ? 520 : 440);
      p.__pick = pt;
      await p.mouse.move(-10, -10);
    },
    actions: [
      { at: S[14].start - CUT, dur: 0.6, cursor: async (p) => ({ x: p.__pick.x - 160, y: p.__pick.y + 120 }) },
      { at: S[14].start - CUT + 0.2, dur: 0.8, cursor: async (p) => p.__pick },
      {
        at: S[14].start + 0.6,
        cursorClick: true,
        run: async (p) => {
          await p.mouse.click(p.__pick.x, p.__pick.y);
          await p.mouse.move(-10, -10);
        },
      },
      { at: S[14].start + 1.1, dur: 0.5, cursor: null },
      {
        at: W(14, "ficha") + 0.4,
        dur: 0.9,
        zoom: async (p) => pad(await rectOf(p, ".sheet, [class*=sheet]", "Bloque BESS"), 4),
      },
    ],
  },
  {
    name: "07_registro",
    url: "/como-esta-hecho",
    scene: false,
    t0: S[15].start - CUT,
    t1: S[17].start - CUT,
    setup: async (p) => setScroll(p, null, await scrollTargetFor(p, null, "h2", "Registro completo", 80)),
    actions: [
      { at: W(16, "boletín") - 1.4, until: W(16, "ochenta") - 0.6, label: "21 de 34 normativos: propuesta de REE, no vinculante" },
      {
        at: S[15].start - CUT + 0.3,
        dur: 0.8,
        zoom: async (p) => {
          const h = await rectOf(p, "h2", "Registro completo");
          return { x: 8, y: h.y - 16, w: portrait ? 520 : 760, h: portrait ? 650 : 430 };
        },
      },
      { at: S[15].start + 0.6, dur: 0.6, cursor: async (p) => center(await rectOf(p, "input.hiw-search", "", 0)) },
      {
        at: S[15].start + 1.2,
        cursorClick: true,
        run: async (p) => {
          await p.evaluate(() => {
            const el = [...document.querySelectorAll("input.hiw-search")].find((e) => e.placeholder.includes("clave"));
            el.focus();
          });
        },
      },
      { at: S[15].start + 1.5, dur: 0.4, cursor: null },
      ...[..."reactive"].map((ch, i) => ({
        at: S[15].start + 1.6 + i * 0.11,
        run: async (p) => p.keyboard.type(ch),
      })),
      {
        at: W(16, "boletín") - 1.6,
        run: async (p) => setScroll(p, null, await scrollTargetFor(p, null, "h3", "Marco normativo español", 80)),
        zoom: async (p) => {
          const h = await rectOf(p, "h3", "Marco normativo español");
          return { x: 8, y: h.y - 16, w: portrait ? 520 : 760, h: portrait ? 650 : 430 };
        },
        dur: 0,
      },
      {
        at: W(16, "ochenta") - 0.5,
        run: async (p) => setScroll(p, null, await scrollTargetFor(p, null, "h2", "Parámetros ilustrativos", 80)),
        zoom: async (p) => {
          const h = await rectOf(p, "h2", "Parámetros ilustrativos");
          return { x: 8, y: h.y - 16, w: portrait ? 520 : 760, h: portrait ? 650 : 430 };
        },
        dur: 0,
      },
    ],
  },
  {
    name: "08_pvgis",
    url: "/como-esta-hecho",
    scene: false,
    t0: S[17].start - CUT,
    t1: S[20].start - CUT,
    setup: async (p) => setScroll(p, null, await scrollTargetFor(p, null, "h2", "Modelos, herramientas y validación", 80)),
    actions: [
      { at: W(18, "producción") - 0.2, until: S[19].end, label: "Seguidor aislado · año tipo de PVGIS" },
      {
        at: S[18].start - 0.6,
        dur: 1.3,
        scroll: { container: null, to: async (p) => scrollTargetFor(p, null, "h3", "Contraste anual de la FV", portrait ? 240 : 140) },
      },
      {
        at: W(18, "producción") - 0.3,
        dur: 0.9,
        zoom: async (p) => {
          const h = await rectOf(p, "h3", "Contraste anual de la FV");
          const t = await rectOf(p, "table.hiw-table", "PVGIS 5.3");
          const u = pad(union(h, t), 16);
          // Portrait: the table spans the full width, so frame the label and value columns instead.
          return portrait ? { ...u, x: t.x, w: t.w * 0.62 } : u;
        },
      },
      {
        at: W(19, "tolerancia") - 0.4,
        dur: 0.8,
        zoom: async (p) => {
          const t = await rectOf(p, "table.hiw-table", "PVGIS 5.3");
          const row = await rectOf(p, "table.hiw-table tr", "3,57");
          const x0 = t.x + t.w * 0.36;
          return { x: x0, y: t.y - 10, w: t.x + t.w - x0 + 12, h: row.y + row.h - t.y + 20 };
        },
      },
    ],
  },
  {
    name: "09_anexo",
    url: "/planta?anexo=red",
    settle: 5000,
    t0: S[20].start - CUT,
    t1: S[24].start - CUT,
    actions: [
      { at: S[23].start - 0.2, until: S[23].end + 0.3, label: "Simulación RMS, no EMT" },
      { at: S[20].start + 0.2, dur: 0.6, cursor: async (p) => center(await rectOf(p, ".timeline__play")) },
      { at: S[20].start + 0.9, cursorClick: true, run: (p) => clickEl(p, ".timeline__play") },
      { at: S[20].start + 1.4, dur: 0.5, cursor: null },
      {
        at: S[21].start - 0.3,
        dur: 0.9,
        zoom: async (p) => {
          const a = await rectOf(p, ".event-panel__title");
          return { x: 0, y: a.y - 12, w: portrait ? 500 : 700, h: portrait ? 560 : 360 };
        },
      },
      {
        at: S[23].start - 0.3,
        dur: 0.9,
        zoom: async (p) => {
          const a = await rectOf(p, ".event-panel__title");
          return { x: 0, y: a.y - 12, w: portrait ? 420 : 660, h: 90 };
        },
      },
    ],
  },
];

const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] });
for (const shot of shots) {
  if (ONLY.length && !ONLY.includes(shot.name)) continue;
  await runShot(browser, shot);
}
await browser.close();
await writeFile(
  path.join(OUT_DIR, "_timeline.json"),
  JSON.stringify({ lead: LEAD, audio_end: AUDIO_END, overlap: OVERLAP, shots: shots.map((s) => ({ name: s.name, t0: s.t0, t1: s.t1 })) }, null, 1),
);
