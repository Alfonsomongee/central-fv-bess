#!/usr/bin/env node
/* global window, document, requestAnimationFrame, setTimeout, HTMLInputElement, Event */
/**
 * Pictures and videos of the web, taken from the web itself (ARCHITECTURE §7.4, PRODUCT §9–10). From the built
 * app (`apps/web/dist`):
 *   og        `apps/web/public/og.png`                 1200×627, the card of a shared link: the cover.
 *   poster    `apps/web/public/media/day-fallback-poster.jpg`, one hour of the day video.
 *   fallback  `apps/web/public/media/day-fallback.mp4`  960×540, a picture per quarter of the reference day, for
 *             whoever cannot draw the scene.
 *   film      `dist/media/pelicula-16x9.mp4`            1920×1080, the film of the web with its captions.
 *   post      `dist/media/pelicula-4x5.mp4`             1080×1350, the same film as a phone shows it.
 *
 *   pnpm render:video [--only=og|poster|fallback|film|post] [--gpu] [--lang=en] [--dist=<folder>]
 *
 * Chromium draws with the processor by default. `--gpu` uses the graphics card (Direct3D 11, Windows): the films,
 * some 2 600 pictures each, go from hours to minutes. The page runs on a clock that this script moves, so a film
 * comes out the same however long each picture takes.
 */
import { spawnSync } from "node:child_process";
import { createReadStream, existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, stat } from "node:fs/promises";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WEB_DIR = path.join(REPO_ROOT, "apps", "web");
const PUBLIC_DIR = path.join(WEB_DIR, "public");
const FILM_DIR = path.join(REPO_ROOT, "dist", "media");

const flag = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const DIST_DIR = path.resolve(flag("dist") ?? path.join(WEB_DIR, "dist"));
const PREFIX = flag("lang") === "en" ? "/en" : "";

const require = createRequire(path.join(WEB_DIR, "package.json"));
const { chromium } = require("@playwright/test");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".glb": "model/gltf-binary",
  ".wasm": "application/wasm",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".mp4": "video/mp4",
  ".svg": "image/svg+xml",
};

/** Serves the built app; a path without a file is a page of the app. */
function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const asked = decodeURIComponent((req.url ?? "/").split("?")[0] ?? "/");
      const file = path.extname(asked) === "" ? path.join(rootDir, "index.html") : path.join(rootDir, asked);
      stat(file).then(
        () => {
          res.writeHead(200, { "Content-Type": MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream" });
          createReadStream(file).pipe(res);
        },
        () => {
          res.writeHead(404);
          res.end();
        },
      );
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      resolve({ server, baseUrl: `http://127.0.0.1:${String(server.address().port)}` });
    });
  });
}

function runFfmpeg(args) {
  const res = spawnSync("ffmpeg", ["-y", ...args], { stdio: "pipe", encoding: "utf8" });
  if (res.status !== 0) throw new Error(`ffmpeg failed (${String(res.status)}):\n${res.stderr}`);
}

async function report(what, file) {
  const kb = (await stat(file)).size / 1024;
  console.log(`OK  ${what} -> ${path.relative(REPO_ROOT, file)} (${kb > 2048 ? `${(kb / 1024).toFixed(1)} MB` : `${kb.toFixed(0)} kB`})`);
}

/** A page with its scene drawn and furnished. */
async function openScene(browser, url, { width, height, scale = 1, motion = false, prepare = async () => undefined }) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    locale: PREFIX === "" ? "es-ES" : "en-GB",
    timezoneId: "Europe/Madrid",
    reducedMotion: motion ? "no-preference" : "reduce",
  });
  const page = await context.newPage();
  await prepare(page);
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('.scene[data-frame-ready="true"]', { timeout: 120000 });
  await page.waitForSelector("canvas[data-furnished]", { timeout: 120000 });
  await page.evaluate(() => document.fonts.ready);
  return page;
}

/** Lets the page draw what it has pending. */
const settle = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0)))));

/** The cover laid out for a card that is read small: half for the plant and half for the two bands. */
const CARD = `
  .topbar, .cover__enter, .cover__more, .skip-directory, .scene__note { display: none !important; }
  .stage-main { inset: 0 !important; grid-template-rows: 204px 214px !important; }
  .cover { height: 214px !important; grid-template-rows: 112px 102px !important; }
  .cover__label { font-size: 17px !important; }
  .cover__with .cover__amount { font-size: 82px !important; }
  .cover__without { padding-left: 14px !important; }
  .cover__without .cover__amount { font-size: 50px !important; }
  .cover__wall { grid-template-columns: 1fr !important; padding: 0 24px !important; }
  .cover__title { font-size: 31px !important; text-wrap: balance; }
  .cover__about { font-size: 17px !important; }
`;

/** The cover as it rests, without its bar and its buttons: the question, the two figures and the plant. */
async function renderCard(browser, baseUrl) {
  const out = path.join(PUBLIC_DIR, "og.png");
  const page = await openScene(browser, `${baseUrl}${PREFIX}/?quality=ultra`, { width: 800, height: 418, scale: 1.5 });
  await page.addStyleTag({ content: CARD });
  // The plant is named, and said to be fictional, where the card has room for it.
  await page.evaluate(() => {
    const find = (selector) => {
      const el = document.querySelector(selector);
      if (!el?.textContent) throw new Error(`The card needs the text of ${selector}`);
      return el;
    };
    find(".cover__about").textContent = `${find(".topbar__name").textContent}, ${find(".topbar__disclaimer").textContent}`;
  });
  await settle(page);
  await page.screenshot({ path: out, type: "png" });
  await page.context().close();
  await report("Card of a shared link (1200x627)", out);
}

const DAY = { width: 1280, height: 720 };
/** The scene of the reference day alone, as large as the window; the slider goes on under it. */
const ONLY_SCENE = ".topbar { visibility: hidden !important; } .now__scene { position: fixed !important; inset: 0 !important; width: auto !important; height: auto !important; z-index: 999 !important; }";

async function openDay(browser, baseUrl) {
  const page = await openScene(browser, `${baseUrl}/operacion?day=extreme&t=00:00&quality=high`, DAY);
  await page.addStyleTag({ content: ONLY_SCENE });
  await settle(page);
  return page;
}

const SETTLE_FRAMES = 150;

async function goToQuarter(page, index) {
  await page.evaluate((i) => {
    const input = document.querySelector(".timeline__range");
    if (!(input instanceof HTMLInputElement)) throw new Error("the day has no slider");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, String(i));
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, index);
  // The clouds and the reflections of a new hour are drawn strip by strip, over some two seconds.
  await page.evaluate((frames) => new Promise((resolve) => {
    let left = frames;
    const next = () => { left -= 1; if (left > 0) requestAnimationFrame(next); else resolve(); };
    next();
  }), SETTLE_FRAMES);
}

/** Quarter of the poster, 20:00: the modules follow the sun to the west and show their glass to the camera. */
const POSTER_QUARTER = 80;

async function renderDay(browser, baseUrl, tmpDir, { onlyPoster }) {
  const media = path.join(PUBLIC_DIR, "media");
  await mkdir(media, { recursive: true });
  const page = await openDay(browser, baseUrl);
  await goToQuarter(page, POSTER_QUARTER);
  const poster = path.join(media, "day-fallback-poster.jpg");
  await page.screenshot({ path: poster, type: "jpeg", quality: 80 });
  await report("Poster of the day (1280x720)", poster);
  if (!onlyPoster) {
    const quarters = await page.locator(".timeline__range").evaluate((el) => Number(el.getAttribute("max")) + 1);
    for (let i = 0; i < quarters; i++) {
      await goToQuarter(page, i);
      await page.screenshot({ path: path.join(tmpDir, `day_${String(i).padStart(3, "0")}.png`), type: "png" });
    }
    const out = path.join(media, "day-fallback.mp4");
    // The page seeks a quarter at a time: key pictures close together make each jump immediate.
    runFfmpeg(["-framerate", "8", "-i", path.join(tmpDir, "day_%03d.png"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-profile:v", "main", "-vf", "scale=960:-2:flags=lanczos", "-crf", "28", "-preset", "veryslow", "-g", "4", "-movflags", "+faststart", out]);
    await report(`Video of the day (960x540, ${String(quarters)} quarters)`, out);
  }
  await page.context().close();
}

const FPS = 30;

/**
 * Clock of the page: once enabled, `performance.now()` and `requestAnimationFrame` advance only when the script
 * says so. Playwright's own clock (`page.clock`) also stops the frames that its screenshots wait for.
 */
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

/** Longest film that makes sense, in case it never ends. */
const LONGEST_S = 180;

/** The film as the web plays it, picture by picture, from its first shot until it goes back to the cover. */
async function renderFilm(browser, baseUrl, tmpDir, { name, width, height, scale }) {
  await mkdir(FILM_DIR, { recursive: true });
  const page = await openScene(browser, `${baseUrl}${PREFIX}/?quality=ultra`, {
    width,
    height,
    scale,
    motion: true,
    prepare: (p) => p.addInitScript(VIRTUAL_CLOCK_SCRIPT),
  });
  // With everything already loaded, the film starts from the button of the cover on the clock of the script.
  await page.keyboard.press("Escape");
  await page.waitForSelector("button.cover__film");
  await page.addStyleTag({ content: ".film__controls { visibility: hidden !important; }" });
  await page.evaluate(() => {
    document.documentElement.requestFullscreen = () => Promise.reject(new Error("not in a recording"));
    window.__vegaClock.enable();
    document.querySelector("button.cover__film").click();
  });
  // The waits of Playwright count frames, and there are none until the script moves the clock.
  await page.evaluate(async () => {
    for (let i = 0; i < 200 && document.querySelector(".film__strip") === null; i++) await new Promise((r) => setTimeout(r, 20));
  });
  let frame = 0;
  for (; frame < LONGEST_S * FPS; frame++) {
    const rolling = await page.evaluate(async (ms) => {
      window.__vegaClock.advance(ms);
      await new Promise((r) => setTimeout(r, 0));
      return document.querySelector(".film__strip") !== null;
    }, 1000 / FPS);
    if (!rolling) break;
    await page.screenshot({ path: path.join(tmpDir, `${name}_${String(frame).padStart(5, "0")}.jpg`), type: "jpeg", quality: 94 });
    if (frame % 300 === 0) console.log(`    ${name}: ${String(frame / FPS)} s`);
  }
  await page.context().close();
  const out = path.join(FILM_DIR, `${name}${PREFIX.replace("/", "-")}.mp4`);
  const end = frame / FPS;
  runFfmpeg(["-framerate", String(FPS), "-i", path.join(tmpDir, `${name}_%05d.jpg`), "-vf", `fade=in:0:12,fade=out:st=${String(end - 0.6)}:d=0.6`, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-profile:v", "high", "-crf", "19", "-preset", "slow", "-movflags", "+faststart", out]);
  await report(`Film ${name} (${String(width * scale)}x${String(height * scale)}, ${end.toFixed(1)} s at ${String(FPS)} fps)`, out);
}

async function main() {
  if (!existsSync(path.join(DIST_DIR, "index.html"))) throw new Error(`${DIST_DIR} has no built app; run \`pnpm build\` before \`pnpm render:video\`.`);
  const only = flag("only") ?? "all";
  const wants = (name) => only === "all" || only === name;
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "vega-render-"));
  const { server, baseUrl } = await startStaticServer(DIST_DIR);
  const browser = await chromium.launch({
    headless: true,
    channel: "chromium",
    args: process.argv.includes("--gpu")
      ? ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu", "--enable-unsafe-webgpu"]
      : ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  try {
    if (wants("og")) await renderCard(browser, baseUrl);
    if (wants("fallback") || only === "poster") await renderDay(browser, baseUrl, tmpDir, { onlyPoster: only === "poster" });
    if (wants("film")) await renderFilm(browser, baseUrl, tmpDir, { name: "pelicula-16x9", width: 1280, height: 720, scale: 1.5 });
    if (wants("post")) await renderFilm(browser, baseUrl, tmpDir, { name: "pelicula-4x5", width: 720, height: 900, scale: 1.5 });
  } finally {
    await browser.close();
    server.close();
    await rm(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
