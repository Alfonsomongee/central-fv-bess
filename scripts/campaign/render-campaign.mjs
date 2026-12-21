#!/usr/bin/env node
/* global window, document, requestAnimationFrame, setTimeout, HTMLElement */
/**
 * Reproducible v2.1 launch video & cover pipeline for Vega del Guadiana (`pnpm campaign:render`).
 *
 * Subtitle-free Apple-minimalist showcase:
 * - Captures REAL interactive web footage (`B1..B6`) natively per format (`4:5` stage and `16:9` stage,
 *   all at `deviceScaleFactor: 2`, 30 fps) with minimal vector cursor and ~0.5 s click pauses.
 * - Renders the single minimalist plate (`B7`), closing lockup (`B8`), editorial stage headers, and
 *   clean static covers (`portada_4x5.png`, `portada_16x9.png`) with Inter + JetBrains Mono (OFL 1.1).
 * - Invokes `compose-v2.py` for rounded Apple stage compositing, smooth sub-shot and block crossfades,
 *   BT.709 limited range (`tv`), and mastered 48 kHz AAC audio.
 *
 * Flags:
 *   --skip-prep    Skip running export-series.py, align-vo.py, audio-mix.py
 *   --only=4x5|16x9|covers|all
 *   --keep-frames  Keep intermediate captured frames
 *   --swiftshader  Force SwiftShader software WebGL instead of GPU D3D11
 *   --check        Verify prerequisites without rendering
 */

import { spawnSync } from "node:child_process";
import { createReadStream, existsSync, readdirSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { easeInOutQuart } from "./easing.mjs";
import {
  b7PlateHtml,
  b8ClosingHtml,
  coverV2OverlayCssAndHtml,
  topLabelV2Html,
} from "./plates-v2.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const WEB_DIR = path.join(REPO_ROOT, "apps", "web");
const DIST_WEB = path.join(WEB_DIR, "dist");
const FONTS_DIR = path.join(REPO_ROOT, "scripts", "campaign", "fonts");
const DATA_DIR = path.join(REPO_ROOT, "docs", "campaign", "data");
const OUT_DIR = path.join(REPO_ROOT, "dist", "campaign");
const WORK_DIR = path.join(OUT_DIR, ".work");
const FPS = 30;
const FRAME_MS = 1000 / FPS;
const XFADE_S = 0.22;
const SUB_XFADE_S = 0.18;

const require = createRequire(path.join(WEB_DIR, "package.json"));
const { chromium } = require("@playwright/test");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".parquet": "application/octet-stream",
  ".glb": "model/gltf-binary",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
};

const CLEAN_STAGE_CSS = `
  :root { --topbar-h: 0px !important; --topbar-live-h: 0px !important; }
  .topbar, .scene-label { display: none !important; }
  ::-webkit-scrollbar { display: none !important; }
  * { scrollbar-width: none !important; }
`;

const B2B_PURE_3D_CSS = `
  .topbar, .story, .hud, .timeline, .scene-label { display: none !important; }
  .scene, .scene--tour { top: 0 !important; bottom: 0 !important; height: 100% !important; }
`;

function findFfmpeg() {
  if (process.env.FFMPEG_BIN && existsSync(process.env.FFMPEG_BIN)) return process.env.FFMPEG_BIN;
  const probe = spawnSync("where", ["ffmpeg"], { encoding: "utf8" });
  if (probe.status === 0) {
    const first = probe.stdout.trim().split(/\r?\n/)[0];
    if (first && existsSync(first)) return first;
  }
  const localApp = process.env.LOCALAPPDATA ?? "";
  const pkgRoot = path.join(localApp, "Microsoft", "WinGet", "Packages");
  if (existsSync(pkgRoot)) {
    for (const dir of readdirSync(pkgRoot)) {
      if (!dir.startsWith("Gyan.FFmpeg") && !dir.startsWith("BtbN.FFmpeg")) continue;
      const sub = path.join(pkgRoot, dir);
      for (const inner of readdirSync(sub)) {
        const candidate = path.join(sub, inner, "bin", "ffmpeg.exe");
        if (existsSync(candidate)) return candidate;
      }
    }
  }
  throw new Error("ffmpeg not found. Install Gyan.FFmpeg or set FFMPEG_BIN.");
}

function findPython() {
  const winVenv = path.join(REPO_ROOT, "engine", ".venv", "Scripts", "python.exe");
  if (existsSync(winVenv)) return winVenv;
  const posixVenv = path.join(REPO_ROOT, "engine", ".venv", "bin", "python");
  if (existsSync(posixVenv)) return posixVenv;
  return "python";
}

function runCmd(bin, args, label) {
  const res = spawnSync(bin, args, { cwd: REPO_ROOT, stdio: "inherit" });
  if (res.status !== 0) throw new Error(`${label} failed with exit code ${String(res.status)}`);
}

function runFfmpeg(ffmpeg, args, label = "ffmpeg") {
  const res = spawnSync(ffmpeg, ["-y", "-hide_banner", "-loglevel", "warning", ...args], {
    stdio: "pipe",
    encoding: "utf8",
  });
  if (res.status !== 0) throw new Error(`${label} failed (${String(res.status)}):\n${res.stderr}`);
}

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      try {
        const reqPath = decodeURIComponent((req.url ?? "/").split("?")[0] ?? "/");
        if (reqPath.startsWith("/__campaign_fonts/")) {
          const fname = path.basename(reqPath);
          const fpath = path.join(FONTS_DIR, fname);
          if (existsSync(fpath)) {
            res.writeHead(200, { "Content-Type": "font/woff2", "Access-Control-Allow-Origin": "*" });
            createReadStream(fpath).pipe(res);
            return;
          }
          res.writeHead(404);
          res.end("Font not found");
          return;
        }
        let filePath = path.join(rootDir, reqPath === "/" ? "index.html" : reqPath);
        let ok = false;
        try {
          ok = (await stat(filePath)).isFile();
        } catch {
          ok = false;
        }
        if (!ok) filePath = path.join(rootDir, "index.html");
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
          "Content-Type": MIME[ext] ?? "application/octet-stream",
          "Access-Control-Allow-Origin": "*",
        });
        createReadStream(filePath).pipe(res);
      } catch (err) {
        res.writeHead(500);
        res.end(String(err));
      }
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${String(addr.port)}` });
    });
  });
}

const VIRTUAL_CLOCK_SCRIPT = `(() => {
  const nativeNow = performance.now.bind(performance);
  const nativeRaf = window.requestAnimationFrame.bind(window);
  const nativeCancel = window.cancelAnimationFrame.bind(window);
  let now = null;
  let nextId = 1;
  const queue = new Map();
  performance.now = () => (now === null ? nativeNow() : now);
  window.requestAnimationFrame = (cb) => {
    if (now === null) return nativeRaf(cb);
    const id = -nextId++;
    queue.set(id, cb);
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    if (!queue.delete(id)) nativeCancel(id);
  };
  window.__vegaClock = {
    enable() { now = nativeNow(); },
    advance(ms) {
      const end = now + ms;
      while (now < end - 1e-6) {
        now = Math.min(end, now + 1000 / 60);
        const due = [...queue.values()];
        queue.clear();
        for (const cb of due) cb(now);
      }
    },
  };
})();`;

async function waitFontsAndRaf(page, count = 3) {
  await page.evaluate(async (n) => {
    await document.fonts.ready;
    for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(r));
  }, count);
}

async function waitSceneReady(page) {
  await page.waitForSelector(
    '.scene[data-run-status="ready"][data-scene-status="ready"][data-frame-ready="true"]',
    { timeout: 60000 },
  );
  await waitFontsAndRaf(page, 4);
}

async function installCursor(page) {
  await page.evaluate(() => {
    if (document.getElementById("vega-cap-cursor")) return;
    const style = document.createElement("style");
    style.textContent = `
      #vega-cap-cursor {
        position: fixed;
        left: 0; top: 0;
        width: 24px; height: 24px;
        pointer-events: none;
        z-index: 999999;
        transform: translate(-100px, -100px);
        filter: drop-shadow(0 2px 5px rgba(0,0,0,0.55));
      }
      #vega-cap-ring {
        position: fixed;
        left: 0; top: 0;
        width: 44px; height: 44px;
        border-radius: 50%;
        border: 2px solid #88C888;
        pointer-events: none;
        z-index: 999998;
        opacity: 0;
        transform: translate(-100px, -100px) scale(0.4);
      }
    `;
    document.head.appendChild(style);
    const ring = document.createElement("div");
    ring.id = "vega-cap-ring";
    document.body.appendChild(ring);
    const cur = document.createElement("div");
    cur.id = "vega-cap-cursor";
    cur.innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24"><path d="M4 2.5L20 12.2L12.6 13.7L9.3 20.8L4 2.5Z" fill="#F5F5F7" stroke="#0A0A0C" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
    document.body.appendChild(cur);
    window.__vegaCursor = { x: -100, y: -100 };
    window.__setCursor = (x, y) => {
      window.__vegaCursor.x = x;
      window.__vegaCursor.y = y;
      cur.style.transform = `translate(${x - 4}px, ${y - 3}px)`;
    };
    window.__setClickRing = (x, y, p) => {
      if (p <= 0 || p >= 1) {
        ring.style.opacity = "0";
        return;
      }
      const scale = 0.45 + 0.9 * p;
      ring.style.opacity = String(Math.max(0, (1 - p) * 0.95));
      ring.style.transform = `translate(${x - 22}px, ${y - 22}px) scale(${scale.toFixed(3)})`;
    };
  });
}

async function getRect(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  }, selector);
}

function centerOf(r) {
  return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : { x: 400, y: 400 };
}

async function captureFrame(page, dir, idx, useClock = false, clockMs = FRAME_MS) {
  if (useClock) {
    await page.evaluate((ms) => window.__vegaClock.advance(ms), clockMs);
    await page.evaluate(() => new Promise((r) => setTimeout(r, 0)));
  } else {
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
  }
  await page.screenshot({
    path: path.join(dir, `f_${String(idx).padStart(5, "0")}.jpg`),
    type: "jpeg",
    quality: 94,
  });
}

async function capturePlateFrames(browser, html, width, height, outDir, nFrames, durationSec) {
  await mkdir(outDir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.setContent(html, { waitUntil: "networkidle" });
  await waitFontsAndRaf(page, 3);
  for (let i = 0; i < nFrames; i++) {
    await page.evaluate(({ t, d }) => window.__setTime(t, d), { t: i / FPS, d: durationSec });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.screenshot({ path: path.join(outDir, `f_${String(i).padStart(5, "0")}.jpg`), type: "jpeg", quality: 94 });
  }
  await ctx.close();
}

async function renderTransparentPng(browser, html, width, height, outPath) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.setContent(html, { waitUntil: "networkidle" });
  await waitFontsAndRaf(page, 2);
  await page.screenshot({ path: outPath, type: "png", omitBackground: true });
  await ctx.close();
}

async function renderCoverV2(browser, baseUrl, interUrl, monoUrl, width, height, outPath) {
  const isPortrait = height > width;
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto(`${baseUrl}/planta?paso=1&t=10:00&quality=high&render=clean`, { waitUntil: "domcontentloaded" });
  await waitSceneReady(page);
  await page.addStyleTag({ content: ".scene-label { display: none !important; }" });
  const { css, html } = coverV2OverlayCssAndHtml(isPortrait, interUrl, monoUrl);
  await page.addStyleTag({ content: css });
  await page.evaluate((m) => {
    const d = document.createElement("div");
    d.innerHTML = m;
    document.body.appendChild(d);
  }, html);
  await waitFontsAndRaf(page, 3);
  const raw = outPath.replace(/\.png$/, "_2x.png");
  await page.screenshot({ path: raw, type: "png" });
  await ctx.close();
  return raw;
}

async function captureLiveShotsForFormat(browser, baseUrl, rawDir, align, isPortrait) {
  const tag = isPortrait ? "4x5" : "16x9";
  const shotMap = Object.fromEntries(align.shots.map((s) => [s.id, s]));
  const sents = align.sentences;
  const meta = {};

  const vp = isPortrait
    ? {
        B1: { width: 540, height: 675 },
        B2a: { width: 780, height: 827 },
        B2b: { width: 800, height: 1000 },
        B3: { width: 820, height: 869 },
        B4: { width: 820, height: 869 },
        B5a1: { width: 820, height: 869 },
        B5a2: { width: 840, height: 890 },
        B5b: { width: 860, height: 912 },
        B6a: { width: 820, height: 869 },
        B6bc: { width: 920, height: 975 },
      }
    : {
        B1: { width: 1440, height: 810 },
        B2a: { width: 1440, height: 810 },
        B2b: { width: 1440, height: 810 },
        B3: { width: 1320, height: 742 },
        B4: { width: 1320, height: 742 },
        B5a1: { width: 1320, height: 742 },
        B5a2: { width: 1440, height: 810 },
        B5b: { width: 1440, height: 810 },
        B6a: { width: 1440, height: 810 },
        B6bc: { width: 1280, height: 720 },
      };

  const durations = {
    B1: shotMap.B1.duration + XFADE_S / 2,
    B2: shotMap.B2.duration + XFADE_S,
    B3: shotMap.B3.duration + XFADE_S,
    B4: shotMap.B4.duration + XFADE_S,
    B5: shotMap.B5.duration + XFADE_S,
    B6: shotMap.B6.duration + XFADE_S,
    B7: shotMap.B7.duration + XFADE_S,
    B8: shotMap.B8.duration + XFADE_S / 2,
  };

  const b2NightStart = sents[4].start - 0.18;
  const b2aTarget = Math.max(4.5, b2NightStart - (shotMap.B2.start - XFADE_S / 2));
  const b4aTarget = Math.max(3.6, sents[8].start - 0.15 - (shotMap.B4.start - XFADE_S / 2));
  const b5RmsStart = sents[10].start - 0.18;
  const b5aTotal = Math.max(2.3, b5RmsStart - (shotMap.B5.start - XFADE_S / 2));
  const b5a1Target = 1.05;
  const b5a2Target = b5aTotal - b5a1Target;
  const b6RegStart = sents[12].start - 0.15;
  const b6aTarget = Math.max(2.0, b6RegStart - (shotMap.B6.start - XFADE_S / 2));
  const b6bTarget = 4.05;

  const subDurations = {
    B2aTarget: b2aTarget,
    B4aTarget: b4aTarget,
    B5a1Target: b5a1Target,
    B5a2Target: b5a2Target,
    B6aTarget: b6aTarget,
    B6bTarget: b6bTarget,
  };

  const nCap = (d) => Math.max(1, Math.round(d * FPS)) + 3;

  // --- B1: Homepage `/` ---
  {
    const dir = path.join(rawDir, "B1");
    await mkdir(dir, { recursive: true });
    const n = nCap(durations.B1);
    console.log(`  [${tag} B1] / homepage (${vp.B1.width}x${vp.B1.height}@2x, ${n} f)`);
    const ctx = await browser.newContext({ viewport: vp.B1, deviceScaleFactor: 2, reducedMotion: "no-preference" });
    await ctx.addInitScript(VIRTUAL_CLOCK_SCRIPT);
    const page = await ctx.newPage();
    await page.goto(`${baseUrl}/?quality=high`, { waitUntil: "domcontentloaded" });
    await waitSceneReady(page);
    await page.waitForSelector(".intro__enter", { timeout: 20000 });
    await page.addStyleTag({
      content: isPortrait
        ? `${CLEAN_STAGE_CSS} .intro__actions, .intro__footnote { display: none !important; } .intro__panel { padding-top: 36px !important; }`
        : `${CLEAN_STAGE_CSS} .intro__footnote { display: none !important; }`,
    });
    await waitFontsAndRaf(page, 4);
    meta.B1 = { introRect: await getRect(page, ".intro") };
    await page.evaluate(() => window.__vegaClock.enable());
    for (let i = 0; i < n; i++) await captureFrame(page, dir, i, true, FRAME_MS);
    await ctx.close();
  }

  // --- B2a: Midday 14:00 comparator switch ---
  {
    const dir = path.join(rawDir, "B2a");
    await mkdir(dir, { recursive: true });
    const n = nCap(b2aTarget + SUB_XFADE_S / 2);
    console.log(`  [${tag} B2a] /planta?paso=2 switch (${vp.B2a.width}x${vp.B2a.height}@2x, ${n} f)`);
    const ctx = await browser.newContext({ viewport: vp.B2a, deviceScaleFactor: 2, reducedMotion: "no-preference" });
    await ctx.addInitScript(VIRTUAL_CLOCK_SCRIPT);
    const page = await ctx.newPage();
    await page.goto(`${baseUrl}/planta?paso=2&t=14:00&quality=high`, { waitUntil: "domcontentloaded" });
    await waitSceneReady(page);
    await page.waitForSelector(".story--active .story__compare-btn", { timeout: 20000 });
    await page.addStyleTag({ content: CLEAN_STAGE_CSS });
    await waitFontsAndRaf(page, 3);
    await installCursor(page);
    const withBtn = await page.evaluate(() => {
      const r = document.querySelectorAll(".story--active .story__compare-btn")[0].getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    });
    const withoutBtn = await page.evaluate(() => {
      const r = document.querySelectorAll(".story--active .story__compare-btn")[1].getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    });
    meta.B2a = { compareRect: await getRect(page, ".story--active .story__compare-wrap"), withBtn, withoutBtn };
    const pWith = centerOf(withBtn);
    const pWithout = centerOf(withoutBtn);

    const tGlide1S = 12, tGlide1E = 27, tClick1 = 42;
    const tGlide2S = Math.max(tClick1 + 60, n - 92), tGlide2E = tGlide2S + 15, tClick2 = tGlide2E + 15;
    await page.evaluate(() => window.__vegaClock.enable());
    for (let i = 0; i < n; i++) {
      let cx = pWith.x, cy = pWith.y;
      if (i >= tGlide1S && i < tGlide1E) {
        const k = easeInOutQuart((i - tGlide1S) / (tGlide1E - tGlide1S));
        cx = pWith.x + (pWithout.x - pWith.x) * k;
        cy = pWith.y + (pWithout.y - pWith.y) * k;
      } else if (i >= tGlide1E && i < tGlide2S) {
        cx = pWithout.x; cy = pWithout.y;
      } else if (i >= tGlide2S && i < tGlide2E) {
        const k = easeInOutQuart((i - tGlide2S) / (tGlide2E - tGlide2S));
        cx = pWithout.x + (pWith.x - pWithout.x) * k;
        cy = pWithout.y + (pWith.y - pWithout.y) * k;
      }
      if (i === tClick1) {
        await page.evaluate(() => document.querySelectorAll(".story--active .story__compare-btn")[1].click());
      } else if (i === tClick2) {
        await page.evaluate(() => document.querySelectorAll(".story--active .story__compare-btn")[0].click());
      }
      const ring1 = i >= tClick1 && i < tClick1 + 14 ? (i - tClick1) / 14 : 0;
      const ring2 = i >= tClick2 && i < tClick2 + 14 ? (i - tClick2) / 14 : 0;
      await page.evaluate(({ x, y, r1, r2, wx, wy }) => {
        window.__setCursor(x, y);
        if (r1 > 0) window.__setClickRing(wx.x, wx.y, r1);
        else if (r2 > 0) window.__setClickRing(wy.x, wy.y, r2);
        else window.__setClickRing(0, 0, 0);
      }, { x: cx, y: cy, r1: ring1, r2: ring2, wx: pWithout, wy: pWith });
      await captureFrame(page, dir, i, true, FRAME_MS);
    }
    await ctx.close();
  }

  // --- B2b: Night 22:00 pure 3D discharging ---
  {
    const dir = path.join(rawDir, "B2b");
    await mkdir(dir, { recursive: true });
    const d = durations.B2 - b2aTarget + SUB_XFADE_S / 2;
    const n = nCap(d);
    console.log(`  [${tag} B2b] /planta?paso=3 pure 3D night (${vp.B2b.width}x${vp.B2b.height}@2x, ${n} f)`);
    const ctx = await browser.newContext({ viewport: vp.B2b, deviceScaleFactor: 2, reducedMotion: "no-preference" });
    await ctx.addInitScript(VIRTUAL_CLOCK_SCRIPT);
    const page = await ctx.newPage();
    await page.goto(`${baseUrl}/planta?paso=3&t=21:45&quality=high`, { waitUntil: "domcontentloaded" });
    await waitSceneReady(page);
    await page.evaluate(() => {
      const btn = document.querySelector(".timeline__play");
      if (btn instanceof HTMLElement) btn.click();
    });
    await page.addStyleTag({ content: B2B_PURE_3D_CSS });
    await waitFontsAndRaf(page, 3);
    await page.evaluate(() => window.__vegaClock.enable());
    for (let i = 0; i < n; i++) await captureFrame(page, dir, i, true, FRAME_MS * 1.4);
    await ctx.close();
  }

  // --- B3: /historico year + capture price ---
  {
    const dir = path.join(rawDir, "B3");
    await mkdir(dir, { recursive: true });
    const n = nCap(durations.B3);
    console.log(`  [${tag} B3] /historico (${vp.B3.width}x${vp.B3.height}@2x, ${n} f)`);
    const ctx = await browser.newContext({ viewport: vp.B3, deviceScaleFactor: 2, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto(`${baseUrl}/historico?tab=anual`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#year-hero-figure", { timeout: 30000 });
    await page.waitForSelector("[data-capture-section]", { timeout: 30000 });
    await page.waitForFunction(() => !document.body.innerText.includes("Cargando"), { timeout: 30000 });
    await page.addStyleTag({ content: CLEAN_STAGE_CSS });
    await waitFontsAndRaf(page, 4);

    const pos = await page.evaluate(() => {
      const hero = document.querySelector(".year-hero");
      const cap = document.querySelector("[data-capture-section]");
      const hy = hero ? Math.max(0, hero.getBoundingClientRect().top + window.scrollY - 24) : 0;
      const cy = cap ? Math.max(0, cap.getBoundingClientRect().top + window.scrollY - 24) : 700;
      return { hy, cy };
    });
    await page.evaluate((y) => window.scrollTo(0, y), pos.hy);
    await waitFontsAndRaf(page, 2);
    const tScrollS = Math.round(n * 0.44);
    const tScrollE = Math.round(n * 0.62);
    for (let i = 0; i < n; i++) {
      let y = pos.hy;
      if (i >= tScrollS && i < tScrollE) {
        const k = easeInOutQuart((i - tScrollS) / Math.max(1, tScrollE - tScrollS));
        y = pos.hy + (pos.cy - pos.hy) * k;
      } else if (i >= tScrollE) {
        y = pos.cy;
      }
      await page.evaluate((scrollY) => window.scrollTo(0, scrollY), y);
      await captureFrame(page, dir, i, false);
    }
    await ctx.close();
  }

  // --- B4a & B4b: /operacion?day=today&t=14:00 (single live session) ---
  {
    const dirA = path.join(rawDir, "B4a");
    const dirB = path.join(rawDir, "B4b");
    await mkdir(dirA, { recursive: true });
    await mkdir(dirB, { recursive: true });
    const nA = nCap(b4aTarget + SUB_XFADE_S / 2);
    const nB = nCap(durations.B4 - b4aTarget + SUB_XFADE_S / 2);
    console.log(`  [${tag} B4a+B4b] /operacion?day=today (${vp.B4.width}x${vp.B4.height}@2x, ${nA}+${nB} f)`);
    const ctx = await browser.newContext({ viewport: vp.B4, deviceScaleFactor: 2, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto(`${baseUrl}/operacion?day=today&t=14:00`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-cr-status="ready"]', { timeout: 30000 });
    await page.waitForSelector(".sld__svg", { timeout: 30000 });
    await page.waitForSelector(".cr-events__jump", { timeout: 30000 });

    // Wait up to 12 s for live today + EMS panel + REData demand chart
    await page
      .waitForFunction(
        () =>
          Boolean(document.querySelector('[data-day="today"][aria-pressed="true"]')) &&
          Boolean(document.querySelector(".cr-band--ems")) &&
          Boolean(document.querySelector(".cr-trend--wide")),
        { timeout: 12000 },
      )
      .catch(() => {});
    await page.waitForTimeout(800);
    const statusInfo = await page.evaluate(() => {
      const activeTab = document.querySelector('.cr-day-tab[aria-pressed="true"]');
      return {
        activeDay: activeTab?.getAttribute("data-day") ?? "unknown",
        activeText: (activeTab?.textContent ?? "").replace(/\s+/g, " ").trim(),
        hasEms: Boolean(document.querySelector(".cr-band--ems")),
        hasRedata: Boolean(document.querySelector(".cr-trend--wide")),
      };
    });
    console.log(`    /operacion state: day=${statusInfo.activeDay} ("${statusInfo.activeText}") ems=${statusInfo.hasEms} redata=${statusInfo.hasRedata}`);

    await page.addStyleTag({
      content: isPortrait
        ? `${CLEAN_STAGE_CSS}
           .cr-band--instant .cr-strip__kpis { display: grid !important; grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
           .cr-band--instant .cr-kpi-card { padding: 6px 10px !important; }
           .cr-band--instant .cr-kpi-card__sub { display: none !important; }
           .cr-panel--sld .sld__svg { max-height: 360px !important; }`
        : CLEAN_STAGE_CSS,
    });
    await waitFontsAndRaf(page, 4);

    // B4a: SLD + evening event click
    const ySldInit = await page.evaluate(() => {
      const instant = document.querySelector(".cr-band--instant");
      return instant ? Math.max(0, instant.getBoundingClientRect().top + window.scrollY - 12) : 0;
    });
    await page.evaluate((y) => window.scrollTo(0, y), ySldInit);
    await waitFontsAndRaf(page, 3);

    let evBtn = await page.evaluate(() => {
      const btns = [...document.querySelectorAll(".cr-events__jump")];
      let target = btns.find((b) => (b.textContent || "").trim() === "19:30");
      if (!target) target = btns.find((b) => /^(18|19|20|21|22):/.test((b.textContent || "").trim()));
      if (!target) target = btns[0];
      if (!target) return null;
      const r = target.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height, text: (target.textContent || "").trim() };
    });
    if (evBtn && (evBtn.y + evBtn.height > vp.B4.height - 16 || evBtn.y < 16)) {
      const delta = evBtn.y + evBtn.height - (vp.B4.height - 48);
      await page.evaluate((y) => window.scrollTo(0, Math.max(0, y)), ySldInit + delta);
      await waitFontsAndRaf(page, 2);
      evBtn = await page.evaluate((txt) => {
        const btns = [...document.querySelectorAll(".cr-events__jump")];
        const target = btns.find((b) => (b.textContent || "").trim() === txt) || btns[0];
        if (!target) return null;
        const r = target.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height, text: (target.textContent || "").trim() };
      }, evBtn.text);
    }
    await installCursor(page);
    const pEv = centerOf(evBtn);
    const pStart = { x: Math.max(24, pEv.x - 140), y: Math.max(24, pEv.y - 80) };
    const tGlideS = 14, tGlideE = 30, tClick = 45;
    for (let i = 0; i < nA; i++) {
      let cx = pStart.x, cy = pStart.y;
      if (i >= tGlideS && i < tGlideE) {
        const k = easeInOutQuart((i - tGlideS) / (tGlideE - tGlideS));
        cx = pStart.x + (pEv.x - pStart.x) * k;
        cy = pStart.y + (pEv.y - pStart.y) * k;
      } else if (i >= tGlideE) {
        cx = pEv.x; cy = pEv.y;
      }
      if (i === tClick && evBtn) {
        await page.evaluate((txt) => {
          const btns = [...document.querySelectorAll(".cr-events__jump")];
          const t = btns.find((b) => (b.textContent || "").trim() === txt) || btns[0];
          if (t instanceof HTMLElement) t.click();
        }, evBtn.text);
      }
      const ring = i >= tClick && i < tClick + 14 ? (i - tClick) / 14 : 0;
      await page.evaluate(({ x, y, r, px, py }) => {
        window.__setCursor(x, y);
        window.__setClickRing(px, py, r);
      }, { x: cx, y: cy, r: ring, px: pEv.x, py: pEv.y });
      await captureFrame(page, dirA, i, false);
    }

    // B4b: Hide cursor, hold REData -> smooth scroll to EMS panel
    await page.evaluate(() => {
      const c = document.getElementById("vega-cap-cursor");
      const r = document.getElementById("vega-cap-ring");
      if (c) c.style.opacity = "0";
      if (r) r.style.opacity = "0";
    });
    const b4bPos = await page.evaluate(() => {
      const redata = document.querySelector(".cr-trend--wide") || document.querySelector(".cr-band--curves");
      const ems = document.querySelector(".cr-band--ems");
      const yRedata = redata ? Math.max(0, redata.getBoundingClientRect().top + window.scrollY - 24) : 0;
      const yEms = ems ? Math.max(0, ems.getBoundingClientRect().top + window.scrollY - 16) : 0;
      return { yRedata, yEms };
    });
    const tScrollS = Math.round(nB * 0.42);
    const tScrollE = Math.round(nB * 0.58);
    for (let i = 0; i < nB; i++) {
      let y = b4bPos.yRedata;
      if (i >= tScrollS && i < tScrollE) {
        const k = easeInOutQuart((i - tScrollS) / Math.max(1, tScrollE - tScrollS));
        y = b4bPos.yRedata + (b4bPos.yEms - b4bPos.yRedata) * k;
      } else if (i >= tScrollE) {
        y = b4bPos.yEms;
      }
      await page.evaluate((scrollY) => window.scrollTo(0, scrollY), y);
      await captureFrame(page, dirB, i, false);
    }
    await ctx.close();
  }

  // --- B5a1: /operacion click TR-30-220 ---
  {
    const dir = path.join(rawDir, "B5a1");
    await mkdir(dir, { recursive: true });
    const n = nCap(b5a1Target + SUB_XFADE_S / 2);
    console.log(`  [${tag} B5a1] /operacion click TR-30-220 (${vp.B5a1.width}x${vp.B5a1.height}@2x, ${n} f)`);
    const ctx = await browser.newContext({ viewport: vp.B5a1, deviceScaleFactor: 2, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto(`${baseUrl}/operacion?day=today&t=14:00`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".sld__svg", { timeout: 30000 });
    await page.addStyleTag({ content: CLEAN_STAGE_CSS });
    await page.waitForTimeout(800);
    await page.evaluate(() => {
      const sld = document.querySelector(".sld__svg");
      if (sld) window.scrollTo(0, Math.max(0, sld.getBoundingClientRect().top + window.scrollY - 24));
    });
    await waitFontsAndRaf(page, 3);
    await installCursor(page);
    const tRect = await getRect(page, 'g[aria-label^="TR-30-220"]');
    meta.B5a1 = { trafoRect: tRect };
    const pT = centerOf(tRect);
    const pS = { x: Math.max(20, pT.x - 110), y: Math.max(20, pT.y - 60) };
    for (let i = 0; i < n; i++) {
      const k = easeInOutQuart(Math.min(1, i / 12));
      const cx = pS.x + (pT.x - pS.x) * k;
      const cy = pS.y + (pT.y - pS.y) * k;
      const clickAt = Math.round(n * 0.65);
      const ring = i >= clickAt && i < clickAt + 12 ? (i - clickAt) / 12 : 0;
      await page.evaluate(({ x, y, r, px, py }) => {
        window.__setCursor(x, y);
        window.__setClickRing(px, py, r);
      }, { x: cx, y: cy, r: ring, px: pT.x, py: pT.y });
      await captureFrame(page, dir, i, false);
    }
    await ctx.close();
  }

  // --- B5a2: /planta?t=14:00&eq=TR-30-220 ---
  {
    const dir = path.join(rawDir, "B5a2");
    await mkdir(dir, { recursive: true });
    const n = nCap(b5a2Target + SUB_XFADE_S);
    console.log(`  [${tag} B5a2] /planta?eq=TR-30-220 (${vp.B5a2.width}x${vp.B5a2.height}@2x, ${n} f)`);
    const ctx = await browser.newContext({ viewport: vp.B5a2, deviceScaleFactor: 2, reducedMotion: "no-preference" });
    await ctx.addInitScript(VIRTUAL_CLOCK_SCRIPT);
    const page = await ctx.newPage();
    await page.goto(`${baseUrl}/planta?t=14:00&eq=TR-30-220&quality=high`, { waitUntil: "domcontentloaded" });
    await waitSceneReady(page);
    await page.waitForSelector(".sheet", { timeout: 20000 });
    await page.addStyleTag({ content: `${CLEAN_STAGE_CSS} .hud, .story--dimmed { display: none !important; }` });
    await waitFontsAndRaf(page, 4);
    meta.B5a2 = { sheetRect: await getRect(page, ".sheet") };
    await page.evaluate(() => window.__vegaClock.enable());
    for (let i = 0; i < n; i++) await captureFrame(page, dir, i, true, FRAME_MS);
    await ctx.close();
  }

  // --- B5b: /planta?anexo=red (RMS GFM vs GFL, SCR 4,5 -> 1,6) ---
  {
    const dir = path.join(rawDir, "B5b");
    await mkdir(dir, { recursive: true });
    const d = durations.B5 - b5aTotal + SUB_XFADE_S / 2;
    const n = nCap(d);
    console.log(`  [${tag} B5b] /planta?anexo=red (${vp.B5b.width}x${vp.B5b.height}@2x, ${n} f)`);
    const ctx = await browser.newContext({ viewport: vp.B5b, deviceScaleFactor: 2, reducedMotion: "no-preference" });
    await ctx.addInitScript(VIRTUAL_CLOCK_SCRIPT);
    const page = await ctx.newPage();
    await page.goto(`${baseUrl}/planta?anexo=red&quality=high`, { waitUntil: "domcontentloaded" });
    await waitSceneReady(page);
    await page.waitForSelector(".event-panel__modes button", { timeout: 20000 });
    await page.addStyleTag({ content: `${CLEAN_STAGE_CSS} .story--event, .hud, .event-mobile-tabs { display: none !important; } .event-panel { top: 0 !important; }` });
    await waitFontsAndRaf(page, 4);
    await installCursor(page);
    const weakBtn = await page.evaluate(() => {
      const r = document.querySelectorAll(".event-panel__modes button")[1].getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    });
    const strongBtn = await page.evaluate(() => {
      const r = document.querySelectorAll(".event-panel__modes button")[0].getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    });
    meta.B5b = { panelRect: await getRect(page, ".event-panel"), weakBtn };
    const pS = centerOf(strongBtn);
    const pW = centerOf(weakBtn);
    const tGlideS = Math.round(n * 0.25), tGlideE = tGlideS + 14, tClick = tGlideE + 15;
    await page.evaluate(() => window.__vegaClock.enable());
    for (let i = 0; i < n; i++) {
      let cx = pS.x, cy = pS.y;
      if (i >= tGlideS && i < tGlideE) {
        const k = easeInOutQuart((i - tGlideS) / (tGlideE - tGlideS));
        cx = pS.x + (pW.x - pS.x) * k;
        cy = pS.y + (pW.y - pS.y) * k;
      } else if (i >= tGlideE) {
        cx = pW.x; cy = pW.y;
      }
      if (i === tClick) {
        await page.evaluate(() => document.querySelectorAll(".event-panel__modes button")[1].click());
        await page
          .waitForFunction(
            () => document.querySelector(".event-panel__modes")?.getAttribute("aria-busy") !== "true",
            { timeout: 10000 },
          )
          .catch(() => {});
      }
      const ring = i >= tClick && i < tClick + 14 ? (i - tClick) / 14 : 0;
      await page.evaluate(({ x, y, r, px, py }) => {
        window.__setCursor(x, y);
        window.__setClickRing(px, py, r);
      }, { x: cx, y: cy, r: ring, px: pW.x, py: pW.y });
      await captureFrame(page, dir, i, true, FRAME_MS);
    }
    await ctx.close();
  }

  // --- B6a: /planta?paso=4 SourcePanel ---
  {
    const dir = path.join(rawDir, "B6a");
    await mkdir(dir, { recursive: true });
    const n = nCap(b6aTarget + SUB_XFADE_S / 2);
    console.log(`  [${tag} B6a] /planta?paso=4 SourcePanel (${vp.B6a.width}x${vp.B6a.height}@2x, ${n} f)`);
    const ctx = await browser.newContext({ viewport: vp.B6a, deviceScaleFactor: 2, reducedMotion: "no-preference" });
    await ctx.addInitScript(VIRTUAL_CLOCK_SCRIPT);
    const page = await ctx.newPage();
    await page.goto(`${baseUrl}/planta?paso=4&quality=high`, { waitUntil: "domcontentloaded" });
    await waitSceneReady(page);
    await page.waitForSelector(".story--active .story__source--button", { timeout: 20000 });
    await page.addStyleTag({ content: `${CLEAN_STAGE_CSS} .hud, .story--dimmed { display: none !important; }` });
    await waitFontsAndRaf(page, 3);
    await installCursor(page);
    const srcBtn = await getRect(page, ".story--active .story__source--button");
    const pBtn = centerOf(srcBtn);
    const pStart = { x: pBtn.x + 110, y: Math.max(20, pBtn.y - 60) };
    const tGlideS = 6, tGlideE = 18, tClick = 32;
    meta.B6a = { sourcePanelRect: srcBtn };
    await page.evaluate(() => window.__vegaClock.enable());
    for (let i = 0; i < n; i++) {
      let cx = pStart.x, cy = pStart.y;
      if (i >= tGlideS && i < tGlideE) {
        const k = easeInOutQuart((i - tGlideS) / (tGlideE - tGlideS));
        cx = pStart.x + (pBtn.x - pStart.x) * k;
        cy = pStart.y + (pBtn.y - pStart.y) * k;
      } else if (i >= tGlideE) {
        cx = pBtn.x; cy = pBtn.y;
      }
      if (i === tClick) {
        await page.evaluate(() => document.querySelector(".story--active .story__source--button").click());
        await page.waitForSelector(".sources__list", { timeout: 10000 }).catch(() => {});
        const sp = await getRect(page, ".sources");
        if (sp) meta.B6a.sourcePanelRect = sp;
      }
      const ring = i >= tClick && i < tClick + 14 ? (i - tClick) / 14 : 0;
      await page.evaluate(({ x, y, r, px, py }) => {
        window.__setCursor(x, y);
        window.__setClickRing(px, py, r);
      }, { x: cx, y: cy, r: ring, px: pBtn.x, py: pBtn.y });
      await captureFrame(page, dir, i, true, FRAME_MS);
    }
    await ctx.close();
  }

  // --- B6b & B6c: /como-esta-hecho ---
  {
    const dirB = path.join(rawDir, "B6b");
    const dirC = path.join(rawDir, "B6c");
    await mkdir(dirB, { recursive: true });
    await mkdir(dirC, { recursive: true });
    const nB = nCap(b6bTarget + SUB_XFADE_S);
    const nC = nCap(durations.B6 - b6aTarget - b6bTarget + SUB_XFADE_S / 2);
    console.log(`  [${tag} B6b+B6c] /como-esta-hecho (${vp.B6bc.width}x${vp.B6bc.height}@2x, ${nB}+${nC} f)`);
    const ctx = await browser.newContext({ viewport: vp.B6bc, deviceScaleFactor: 2, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto(`${baseUrl}/como-esta-hecho`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector('.hiw-page[data-hiw-status="ready"]', { timeout: 30000 });
    await page.addStyleTag({ content: CLEAN_STAGE_CSS });
    await waitFontsAndRaf(page, 4);
    await page.evaluate(() => {
      const h = document.getElementById("hiw-registry");
      if (h) window.scrollTo(0, Math.max(0, h.getBoundingClientRect().top + window.scrollY - 24));
    });
    await waitFontsAndRaf(page, 3);
    await installCursor(page);
    const searchSel = 'section[aria-labelledby="hiw-registry"] .hiw-search';
    const srchRect = await getRect(page, searchSel);
    meta.B6b = { searchRect: srchRect };
    const pSrch = centerOf(srchRect);
    const pStart = { x: pSrch.x - 140, y: Math.max(20, pSrch.y - 50) };
    const queryStr = "poi.reactive_q_over_p_min_ratio";
    const tGlideE = 12, tClick = 20, tTypeS = 26, tTypeE = 64;
    for (let i = 0; i < nB; i++) {
      let cx = pSrch.x, cy = pSrch.y;
      if (i < tGlideE) {
        const k = easeInOutQuart(i / tGlideE);
        cx = pStart.x + (pSrch.x - pStart.x) * k;
        cy = pStart.y + (pSrch.y - pStart.y) * k;
      }
      if (i === tClick) await page.click(searchSel);
      if (i >= tTypeS && i <= tTypeE) {
        const count = Math.round(((i - tTypeS) / Math.max(1, tTypeE - tTypeS)) * queryStr.length);
        await page.fill(searchSel, queryStr.slice(0, count));
      }
      const ring = i >= tClick && i < tClick + 12 ? (i - tClick) / 12 : 0;
      await page.evaluate(({ x, y, r, px, py }) => {
        window.__setCursor(x, y);
        window.__setClickRing(px, py, r);
      }, { x: cx, y: cy, r: ring, px: pSrch.x, py: pSrch.y });
      await captureFrame(page, dirB, i, false);
    }

    await page.evaluate(() => {
      const h = document.getElementById("hiw-pvgis");
      if (h) window.scrollTo(0, Math.max(0, h.getBoundingClientRect().top + window.scrollY - 24));
      const c = document.getElementById("vega-cap-cursor");
      const r = document.getElementById("vega-cap-ring");
      if (c) c.style.opacity = "0";
      if (r) r.style.opacity = "0";
    });
    await waitFontsAndRaf(page, 4);
    meta.B6c = { pvgisRect: await getRect(page, "#hiw-pvgis") };
    for (let i = 0; i < nC; i++) await captureFrame(page, dirC, i, false);
    await ctx.close();
  }

  return { meta, durations, subDurations };
}

async function renderFormat({
  browser,
  python,
  baseUrl,
  interUrl,
  monoUrl,
  tmpDir,
  width,
  height,
  label,
  align,
  dailyRuns,
  bgDataUrl,
  audioWav,
  cut15Wav,
  doCut15,
}) {
  const isPortrait = height > width;
  const rawDir = path.join(tmpDir, `raw_${label}`);
  const fmtDir = path.join(tmpDir, label);
  const platesDir = path.join(fmtDir, "plates");
  const labelsDir = path.join(fmtDir, "labels");
  await mkdir(rawDir, { recursive: true });
  await mkdir(platesDir, { recursive: true });
  await mkdir(labelsDir, { recursive: true });

  console.log(`\n=== Capturing & composing ${label} (${width}x${height}, subtitle-free) ===`);
  const { meta, durations, subDurations } = await captureLiveShotsForFormat(browser, baseUrl, rawDir, align, isPortrait);

  await capturePlateFrames(
    browser,
    b7PlateHtml({ interUrl, monoUrl, width, height, dailyRuns, duration: durations.B7 }),
    width, height, path.join(platesDir, "B7"), Math.max(1, Math.round(durations.B7 * FPS)), durations.B7,
  );
  await capturePlateFrames(
    browser,
    b8ClosingHtml({ interUrl, monoUrl, width, height, bgDataUrl, duration: durations.B8 }),
    width, height, path.join(platesDir, "B8"), Math.max(1, Math.round(durations.B8 * FPS)), durations.B8,
  );
  if (doCut15) {
    const d3 = align.cut15.segments[2].out_end - align.cut15.segments[2].out_start + XFADE_S / 2;
    await capturePlateFrames(
      browser,
      b8ClosingHtml({ interUrl, monoUrl, width, height, bgDataUrl, duration: d3 }),
      width, height, path.join(platesDir, "B8_15s"), Math.max(1, Math.round(d3 * FPS)), d3,
    );
  }

  const labelSpecs = {
    B2a: ["Mediodía · 14:00 · −0,39 €/MWh", "Sin batería → Con batería (96 MW)", "stage"],
    B2b: ["Noche · 22:00 · 167,20 €/MWh", "Entrega 96 MW a la red", "overlay"],
    B3: ["Año real · 365 días", "+12,84 M€ · 60,84 → 104,21 €/MWh", "stage"],
    B4a: ["Sala de control · /operacion", "Unifilar ISA-101 y eventos", "stage"],
    B4b: ["Sala de control · /operacion", "Demanda REData y comparativa EMS", "stage"],
    B5a: ["Equipo sobre escena 3D", "TR-30-220 · 150 MVA · YNd11", "stage"],
    B5b: ["Anexo RMS · Sin EMT", "Red fuerte SCR 4,5 → débil SCR 1,6", "stage"],
    B6a: ["Trazabilidad", "Fuentes de estas cifras", "stage"],
    B6b: ["Registro verificable", "259 parámetros · BOE-A-2020-8965", "stage"],
    B6c: ["Contraste PVGIS 5.3", "Anual: +3,57 % (fuera de tolerancia)", "stage"],
  };
  const labelPaths = {};
  for (const [k, [tag, headline, variant]] of Object.entries(labelSpecs)) {
    const p = path.join(labelsDir, `${k}.png`);
    await renderTransparentPng(browser, topLabelV2Html({ interUrl, monoUrl, width, height, tag, headline, variant }), width, height, p);
    labelPaths[k] = p;
  }

  const cfg = {
    label, width, height,
    workDir: fmtDir,
    rawDir,
    platesDir,
    labels: labelPaths,
    meta,
    durations,
    subDurations,
    audioWav,
    outMp4: path.join(OUT_DIR, `vega_lanzamiento_${label}.mp4`),
  };
  if (doCut15) {
    const c = align.cut15;
    cfg.cut15 = {
      d1: c.segments[0].out_end - c.segments[0].out_start + XFADE_S / 2,
      d2: c.segments[1].out_end - c.segments[1].out_start + XFADE_S,
      d3: c.segments[2].out_end - c.segments[2].out_start + XFADE_S / 2,
      audioWav: cut15Wav,
      outMp4: path.join(OUT_DIR, "vega_15s_4x5.mp4"),
    };
  }
  const cfgPath = path.join(fmtDir, "compose_cfg.json");
  await writeFile(cfgPath, JSON.stringify(cfg, null, 2), "utf8");
  runCmd(python, ["scripts/campaign/compose-v2.py", "--config", cfgPath], `compose-v2.py (${label})`);
}

async function main() {
  const args = process.argv.slice(2);
  const skipPrep = args.includes("--skip-prep");
  const keepFrames = args.includes("--keep-frames");
  const forceSwift = args.includes("--swiftshader");
  const checkOnly = args.includes("--check");
  const onlyArg = args.find((a) => a.startsWith("--only="))?.slice(7) ?? "all";

  if (!existsSync(path.join(DIST_WEB, "index.html"))) {
    throw new Error("apps/web/dist not found; run `pnpm --filter @vega/web build` first.");
  }
  const ffmpeg = findFfmpeg();
  const python = findPython();
  const interOk = existsSync(path.join(FONTS_DIR, "inter-latin-wght-normal.woff2"));
  const monoOk = existsSync(path.join(FONTS_DIR, "jetbrains-mono-latin-wght-normal.woff2"));

  if (checkOnly) {
    console.log(`OK  ffmpeg: ${ffmpeg}`);
    console.log(`OK  python: ${python}`);
    console.log(`OK  fonts:  inter=${interOk} mono=${monoOk}`);
    console.log(`OK  vo_es:  ${existsSync(path.join(REPO_ROOT, "media", "campaign", "vo_es.mp3"))}`);
    console.log(`OK  align:  ${existsSync(path.join(DATA_DIR, "vo_es_alignment.json"))}`);
    console.log(`OK  series: ${existsSync(path.join(DATA_DIR, "campaign_series.json"))}`);
    return;
  }
  if (!interOk || !monoOk) throw new Error("Missing local OFL fonts in scripts/campaign/fonts/");

  await mkdir(OUT_DIR, { recursive: true });
  await mkdir(WORK_DIR, { recursive: true });

  if (!skipPrep) {
    console.log("=== Step 1: Exporting series, aligning VO v2, mastering audio ===");
    runCmd(python, ["scripts/campaign/export-series.py"], "export-series.py");
    runCmd(python, ["scripts/campaign/align-vo.py"], "align-vo.py");
    runCmd(python, ["scripts/campaign/audio-mix.py"], "audio-mix.py");
  }

  const align = JSON.parse(await readFile(path.join(DATA_DIR, "vo_es_alignment.json"), "utf8"));
  const dailyRuns = JSON.parse(await readFile(path.join(DATA_DIR, "daily_runs.json"), "utf8"));
  const audioWav = path.join(WORK_DIR, "master_es_48k.wav");
  const cut15Wav = path.join(WORK_DIR, "master_15s_48k.wav");

  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "vega-campaign-v21-"));
  const { server, baseUrl } = await startStaticServer(DIST_WEB);
  const interUrl = `${baseUrl}/__campaign_fonts/inter-latin-wght-normal.woff2`;
  const monoUrl = `${baseUrl}/__campaign_fonts/jetbrains-mono-latin-wght-normal.woff2`;

  const launchArgs = forceSwift
    ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    : ["--use-angle=d3d11", "--ignore-gpu-blocklist"];
  let browser;
  try {
    browser = await chromium.launch({ headless: true, args: launchArgs });
  } catch (err) {
    if (forceSwift) throw err;
    console.warn("GPU Chromium launch failed, falling back to SwiftShader:", err.message);
    browser = await chromium.launch({
      headless: true,
      args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    });
  }

  try {
    const bgCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: "reduce" });
    const bgPage = await bgCtx.newPage();
    await bgPage.goto(`${baseUrl}/planta?paso=1&t=10:00&quality=high&render=clean`, { waitUntil: "domcontentloaded" });
    await waitSceneReady(bgPage);
    await bgPage.addStyleTag({ content: ".scene-label { display: none !important; }" });
    await waitFontsAndRaf(bgPage, 2);
    const bgBuf = await bgPage.screenshot({ type: "jpeg", quality: 90 });
    await bgCtx.close();
    const bgDataUrl = `data:image/jpeg;base64,${bgBuf.toString("base64")}`;

    if (onlyArg === "all" || onlyArg === "covers") {
      console.log("=== Rendering v2.1 static covers (4:5 and 16:9) ===");
      const p45 = path.join(OUT_DIR, "portada_4x5.png");
      const raw45 = await renderCoverV2(browser, baseUrl, interUrl, monoUrl, 1080, 1350, p45);
      runFfmpeg(ffmpeg, ["-i", raw45, "-vf", "scale=1080:1350:flags=lanczos", p45], "downscale cover 4x5");
      await rm(raw45, { force: true });
      const p169 = path.join(OUT_DIR, "portada_16x9.png");
      const raw169 = await renderCoverV2(browser, baseUrl, interUrl, monoUrl, 1920, 1080, p169);
      runFfmpeg(ffmpeg, ["-i", raw169, "-vf", "scale=1920:1080:flags=lanczos", p169], "downscale cover 16x9");
      await rm(raw169, { force: true });
      console.log("OK  dist/campaign/portada_4x5.png & portada_16x9.png");
    }

    if (onlyArg === "all" || onlyArg === "4x5") {
      await renderFormat({
        browser, python, baseUrl, interUrl, monoUrl, tmpDir,
        width: 1080, height: 1350, label: "4x5", align, dailyRuns, bgDataUrl, audioWav, cut15Wav, doCut15: true,
      });
    }
    if (onlyArg === "all" || onlyArg === "16x9") {
      await renderFormat({
        browser, python, baseUrl, interUrl, monoUrl, tmpDir,
        width: 1920, height: 1080, label: "16x9", align, dailyRuns, bgDataUrl, audioWav, cut15Wav, doCut15: false,
      });
    }
  } finally {
    await browser.close();
    server.close();
    if (!keepFrames) {
      await rm(tmpDir, { recursive: true, force: true });
    } else {
      console.log(`Kept temporary frames in: ${tmpDir}`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
