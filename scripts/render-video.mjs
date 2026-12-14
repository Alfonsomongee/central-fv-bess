#!/usr/bin/env node
/* global window, document, requestAnimationFrame, setTimeout, HTMLInputElement, HTMLElement, Event */
/**
 * Deterministic Playwright + ffmpeg media pipeline (ARCHITECTURE §7.4, PRODUCT §9–10).
 *
 * Produces from the built app (`apps/web/dist`):
 *   1. `apps/web/public/og.png`                — 1200×627 Open Graph preview (sunrise overview).
 *   2. `apps/web/public/media/day-fallback.mp4` — 960×540 H.264 day timelapse (96 steps, mobile/no-WebGL fallback).
 *   3. `dist/media/post-vega-4x5.mp4`           — 1080×1350 4:5 portrait launch video (~41 s at 30 fps, Spanish
 *      subtitles): real camera moves and playback captured frame by frame on a faked page clock.
 *
 * Usage:
 *   pnpm render:video
 *   node scripts/render-video.mjs --only=og|poster|fallback|post [--gpu]
 *
 * By default Chromium renders with SwiftShader (deterministic, like the visual tests). `--gpu`
 * uses the local GPU instead (ANGLE on Direct3D 11, Windows): the 4:5 post (~1 200 frames at 1080×1350) goes from hours to minutes.
 */
import { spawnSync } from "node:child_process";
import { createReadStream, existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WEB_DIR = path.join(REPO_ROOT, "apps", "web");
const DIST_DIR = path.join(WEB_DIR, "dist");
const PUBLIC_DIR = path.join(WEB_DIR, "public");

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
  ".mp4": "video/mp4",
  ".svg": "image/svg+xml",
};

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      try {
        const reqPath = decodeURIComponent((req.url ?? "/").split("?")[0] ?? "/");
        let filePath = path.join(rootDir, reqPath === "/" ? "index.html" : reqPath);
        let ok = false;
        try {
          const st = await stat(filePath);
          ok = st.isFile();
        } catch {
          ok = false;
        }
        if (!ok) {
          filePath = path.join(rootDir, "index.html");
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { "Content-Type": MIME[ext] ?? "application/octet-stream" });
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

function runFfmpeg(args) {
  const res = spawnSync("ffmpeg", ["-y", ...args], { stdio: "pipe", encoding: "utf8" });
  if (res.status !== 0) {
    throw new Error(`ffmpeg failed (${String(res.status)}):\n${res.stderr}`);
  }
}

async function waitSceneReady(page, selector = ".scene") {
  await page.waitForSelector('.scene[data-run-status="ready"][data-scene-status="ready"][data-frame-ready="true"]', {
    timeout: 30000,
  });
  await page.waitForSelector(selector, { timeout: 15000 });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
}

function fmtEs(n, digits = 0) {
  return new Intl.NumberFormat("es-ES", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: true,
  })
    .format(n)
    .replace("-", "−");
}

/** Local time of the Open Graph frame: about an hour after sunrise on the published day. */
const OG_LOCAL_TIME = "08:00";

async function renderOgImage(browser, baseUrl) {
  const outPath = path.join(PUBLIC_DIR, "og.png");
  const reg = JSON.parse(await readFile(path.join(PUBLIC_DIR, "registry", "registry.json"), "utf8")).parameters;
  const pvMwp = fmtEs(reg["pv.dc_power_mwp"].value, 0);
  const bessMw = fmtEs(reg["bess.power_mw"].value, 0);
  const bessMwh = fmtEs(reg["bess.energy_mwh"].value, 0);
  const accessMw = fmtEs(reg["poi.access_capacity_mw"].value, 0);

  const context = await browser.newContext({
    viewport: { width: 1200, height: 627 },
    reducedMotion: "reduce",
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  // Sunrise from the chapter 2 camera (DESIGN §9): low sun, trackers still backtracking toward
  // the east, long shadows between rows. No web chrome.
  await page.goto(`${baseUrl}/planta?cap=2&t=${OG_LOCAL_TIME}&quality=high`, { waitUntil: "domcontentloaded" });
  await waitSceneReady(page, ".story");
  await page.addStyleTag({
    content: ".topbar, .story, .hud, .skip-directory { display: none !important; }",
  });
  await page.evaluate(
    ({ pv, bMw, bMwh, acc }) => {
      const card = document.createElement("div");
      card.setAttribute(
        "style",
        [
          "position:fixed",
          "left:36px",
          "bottom:36px",
          "z-index:10",
          "padding:18px 24px",
          "background:var(--color-veil)",
          "border-left:2px solid var(--color-text-secondary)",
          "font-family:var(--font-sans)",
          "color:var(--color-text)",
          "max-width:680px",
        ].join(";"),
      );
      card.innerHTML =
        `<div style="font-size:13px;letter-spacing:0.06em;text-transform:uppercase;color:var(--color-text-secondary);margin-bottom:6px">Planta híbrida ficticia · Mérida (Badajoz)</div>` +
        `<div style="font-size:32px;font-weight:500;line-height:1.15;margin-bottom:8px">Vega del Guadiana</div>` +
        `<div style="font-size:16px;color:var(--color-text-secondary);font-family:var(--font-mono)">${pv} MWp FV · ${bMw} MW / ${bMwh} MWh BESS grid-forming · ${acc} MW POI</div>`;
      document.body.appendChild(card);
    },
    { pv: pvMwp, bMw: bessMw, bMwh: bessMwh, acc: accessMw },
  );
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.screenshot({ path: outPath, type: "png" });
  await context.close();
  const sz = (await stat(outPath)).size;
  console.log(`OK  OG image (1200x627) -> ${path.relative(REPO_ROOT, outPath)} (${(sz / 1024).toFixed(1)} kB)`);
}

/** Local time of the poster of the day video: daylight, trackers facing the morning sun. */
const POSTER_LOCAL_TIME = "09:00";

/**
 * Still shown while (and, on some phones, instead of) the day video: the same camera without any
 * chrome or text, unlike the social card `og.png`.
 */
async function renderPoster(browser, baseUrl) {
  const outDir = path.join(PUBLIC_DIR, "media");
  await mkdir(outDir, { recursive: true });
  const outPath = path.join(outDir, "day-fallback-poster.jpg");
  const context = await browser.newContext({
    viewport: { width: 960, height: 540 },
    reducedMotion: "reduce",
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  await page.goto(`${baseUrl}/planta?cap=3&t=${POSTER_LOCAL_TIME}&quality=high&render=clean`, {
    waitUntil: "domcontentloaded",
  });
  await waitSceneReady(page);
  await page.screenshot({ path: outPath, type: "jpeg", quality: 82 });
  await context.close();
  const sz = (await stat(outPath)).size;
  console.log(`OK  Fallback poster (960x540) -> ${path.relative(REPO_ROOT, outPath)} (${(sz / 1024).toFixed(1)} kB)`);
}

async function renderDayFallback(browser, baseUrl, tmpDir) {
  const framesDir = path.join(tmpDir, "fallback-frames");
  await mkdir(framesDir, { recursive: true });
  const outDir = path.join(PUBLIC_DIR, "media");
  await mkdir(outDir, { recursive: true });
  const outPath = path.join(outDir, "day-fallback.mp4");

  const context = await browser.newContext({
    viewport: { width: 960, height: 540 },
    reducedMotion: "reduce",
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  await page.goto(`${baseUrl}/planta?cap=3&quality=high`, { waitUntil: "domcontentloaded" });
  await waitSceneReady(page, ".timeline__range");
  // Visually hide HUD overlays while keeping the real range slider interactive in the DOM.
  await page.addStyleTag({
    content: ".topbar, .story, .hud, .skip-directory { opacity: 0 !important; pointer-events: none !important; }",
  });

  const steps = await page.evaluate(() => {
    const input = document.querySelector(".timeline__range");
    return input ? Number(input.getAttribute("max")) + 1 : 96;
  });

  for (let i = 0; i < steps; i++) {
    await page.evaluate((idx) => {
      const input = document.querySelector(".timeline__range");
      if (!(input instanceof HTMLInputElement)) return;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(input, String(idx));
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }, i);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const frameFile = path.join(framesDir, `frame_${String(i).padStart(4, "0")}.png`);
    await page.screenshot({ path: frameFile, type: "png" });
  }
  await context.close();

  runFfmpeg([
    "-framerate",
    "8",
    "-i",
    path.join(framesDir, "frame_%04d.png"),
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-profile:v",
    "main",
    "-crf",
    "25",
    "-preset",
    "medium",
    "-movflags",
    "+faststart",
    outPath,
  ]);
  const sz = (await stat(outPath)).size;
  console.log(`OK  Day fallback MP4 (960x540, ${String(steps)} frames) -> ${path.relative(REPO_ROOT, outPath)} (${(sz / 1024).toFixed(1)} kB)`);
}

function buildAssSubtitles(segments) {
  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1350
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Sub,IBM Plex Sans,34,&H00F0EEEC,&H00F0EEEC,&H20101214,&HB8101214,0,0,0,0,100,100,0,0,3,12,0,2,56,56,190,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;
  const fmtTs = (sec) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    const cs = Math.round((sec - Math.floor(sec)) * 100);
    return `${String(h)}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
  };
  let cur = 0;
  const lines = segments.map((seg) => {
    const start = cur + 0.25;
    const end = cur + seg.durationSec - 0.25;
    cur += seg.durationSec;
    return `Dialogue: 0,${fmtTs(start)},${fmtTs(end)},Sub,,0,0,0,,${seg.subtitle}`;
  });
  return header + lines.join("\n") + "\n";
}

const FPS = 30;
const FRAME_MS = 1000 / FPS;

/**
 * Virtual clock for the page's main world: once enabled, `performance.now()` and
 * `requestAnimationFrame` advance only when the script says so. Playwright's own clock
 * (`page.clock`) also freezes the frames its screenshots wait for, so it cannot be used here.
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

/** Runs `fn` on the page without Playwright actionability checks (they wait on rAF, which is faked). */
async function pageClick(page, selector, index = 0) {
  await page.evaluate(
    ({ sel, i }) => {
      const el = document.querySelectorAll(sel)[i];
      if (!(el instanceof HTMLElement)) throw new Error(`missing ${sel}[${String(i)}]`);
      el.click();
    },
    { sel: selector, i: index },
  );
}

/**
 * Captures `seconds` of video at 30 fps from a page whose clock is faked: every frame advances
 * the virtual page clock by `speed` frame periods, so rAF-driven playback and camera flights render
 * exactly as they would live, independent of how long each screenshot takes.
 */
async function captureFrames(page, framesDir, state, seconds, speed = 1) {
  const n = Math.round(seconds * FPS);
  for (let i = 0; i < n; i++) {
    await page.evaluate((ms) => window.__vegaClock.advance(ms), FRAME_MS * speed);
    await page.evaluate(() => new Promise((r) => setTimeout(r, 0)));
    const file = path.join(framesDir, `f_${String(state.frame).padStart(5, "0")}.jpg`);
    await page.screenshot({ path: file, type: "jpeg", quality: 92 });
    state.frame += 1;
  }
}

/** Holds a still page for `seconds` (repeats one screenshot). */
async function captureStill(page, framesDir, state, seconds) {
  const first = path.join(framesDir, `f_${String(state.frame).padStart(5, "0")}.jpg`);
  await page.screenshot({ path: first, type: "jpeg", quality: 92 });
  state.frame += 1;
  const data = await readFile(first);
  for (let i = 1; i < Math.round(seconds * FPS); i++) {
    await writeFile(path.join(framesDir, `f_${String(state.frame).padStart(5, "0")}.jpg`), data);
    state.frame += 1;
  }
}

async function renderPostVideo(browser, baseUrl, tmpDir) {
  const reg = JSON.parse(await readFile(path.join(PUBLIC_DIR, "registry", "registry.json"), "utf8")).parameters;
  const runMf = JSON.parse(await readFile(path.join(PUBLIC_DIR, "runs", "2026-05-26.manifest.json"), "utf8"));
  const evMf = JSON.parse(await readFile(path.join(PUBLIC_DIR, "runs", "event-gfm-vs-gfl.manifest.json"), "utf8"));

  const pvMwp = fmtEs(reg["pv.dc_power_mwp"].value, 0);
  const bessMw = fmtEs(reg["bess.power_mw"].value, 0);
  const bessMwh = fmtEs(reg["bess.energy_mwh"].value, 0);
  const accessMw = fmtEs(reg["poi.access_capacity_mw"].value, 0);
  const spread = fmtEs(runMf.kpis.bess_captured_spread_eur_per_mwh, 0);
  const shifted = fmtEs(runMf.kpis.bess_discharged_mwh, 0);
  const avoided = fmtEs(runMf.kpis.curtailment_avoided_by_bess_mwh, 0);
  const fGfm = fmtEs(evMf.kpis.f_nadir_gfm_hz, 2);
  const fGfl = fmtEs(evMf.kpis.f_nadir_gfl_hz, 2);
  const bessDelta = fmtEs(evMf.kpis.p_bess_gfm_delta_mw, 1);

  // Seconds per segment: a chapter is a 1.5 s camera move at real speed plus 4.5 s of playback
  // at 4x (one video second = 40 simulated minutes at the app's x600).
  const FLY_S = 1.5;
  const PLAY_S = 4.5;
  const segments = [
    { durationSec: 3, subtitle: `Vega del Guadiana (planta ficticia en Mérida): ${pvMwp} MWp FV + ${bessMw} MW / ${bessMwh} MWh BESS en ${accessMw} MW de acceso.` },
    { durationSec: FLY_S + PLAY_S, subtitle: "Amanecer del 26 de mayo de 2026: meteorología real y seguidores a un eje con backtracking." },
    { durationSec: FLY_S + PLAY_S, subtitle: "Mediodía con precios negativos en OMIE: la batería absorbe la energía solar en lugar de verter." },
    { durationSec: FLY_S + PLAY_S, subtitle: `Atardecer: la batería descarga hacia la red y capta un diferencial medio de ${spread} €/MWh.` },
    { durationSec: FLY_S + PLAY_S, subtitle: `Balance diario: ${shifted} MWh desplazados y ${avoided} MWh de recorte evitados frente a solo FV (contrafactual).` },
    { durationSec: FLY_S + PLAY_S, subtitle: `Evento RMS (ANDES, no EMT): en grid-forming el BESS aporta +${bessDelta} MW y la frecuencia baja a ${fGfm} Hz frente a ${fGfl} Hz en grid-following.` },
    { durationSec: 5, subtitle: "Sala de control ISA-101: unifilar generado desde la topología, tendencias y eventos sincronizados." },
    { durationSec: 3, subtitle: "Planta ficticia; física, datos y código abiertos, con validación reproducible." },
  ];

  const framesDir = path.join(tmpDir, "post-frames");
  await mkdir(framesDir, { recursive: true });
  const outDir = path.join(REPO_ROOT, "dist", "media");
  await mkdir(outDir, { recursive: true });
  const outPath = path.join(outDir, "post-vega-4x5.mp4");
  const state = { frame: 0 };
  const viewport = { width: 1080, height: 1350 };

  // 1. Intro (still).
  {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
    const page = await context.newPage();
    await page.goto(`${baseUrl}/`, { waitUntil: "domcontentloaded" });
    await waitSceneReady(page, ".intro__enter");
    await captureStill(page, framesDir, state, segments[0].durationSec);
    await context.close();
  }

  // 2–6. The story: real camera moves (motion allowed) and real playback on a faked clock.
  {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: "no-preference" });
    await context.addInitScript(VIRTUAL_CLOCK_SCRIPT);
    const page = await context.newPage();
    await page.goto(`${baseUrl}/planta?cap=1&quality=high`, { waitUntil: "domcontentloaded" });
    await waitSceneReady(page, ".ruler__mark");
    await page.evaluate(() => window.__vegaClock.enable());
    for (const chapter of [2, 3, 4, 5]) {
      await pageClick(page, ".ruler__mark", chapter - 1);
      await captureFrames(page, framesDir, state, FLY_S);
      if (chapter === 5) {
        // The balance sits at the end of the day: playing from there would wrap to midnight.
        await captureFrames(page, framesDir, state, PLAY_S);
        continue;
      }
      await pageClick(page, ".timeline__play");
      await captureFrames(page, framesDir, state, PLAY_S, 4);
      await pageClick(page, ".timeline__play");
    }
    await pageClick(page, ".timeline__event-mark");
    await captureFrames(page, framesDir, state, FLY_S);
    await pageClick(page, ".timeline__play");
    await captureFrames(page, framesDir, state, PLAY_S, 2);
    await context.close();
  }

  // 7. Control room: the afternoon in playback.
  {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
    await context.addInitScript(VIRTUAL_CLOCK_SCRIPT);
    const page = await context.newPage();
    await page.goto(`${baseUrl}/sala-de-control?t=12:00`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".sld__svg", { timeout: 20000 });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    });
    await page.evaluate(() => window.__vegaClock.enable());
    await pageClick(page, ".timeline__play");
    await captureFrames(page, framesDir, state, segments[6].durationSec, 4);
    await context.close();
  }

  // 8. How it is made (still).
  {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
    const page = await context.newPage();
    await page.goto(`${baseUrl}/como-esta-hecho`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".hiw-title", { timeout: 20000 });
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    await captureStill(page, framesDir, state, segments[7].durationSec);
    await context.close();
  }

  const assPath = path.join(framesDir, "subtitles.ass");
  await writeFile(assPath, buildAssSubtitles(segments), "utf8");
  // Escape path for ffmpeg ass filter on Windows (forward slashes + escaped drive colon).
  const assFilterPath = assPath.replace(/\\/g, "/").replace(/^([A-Za-z]):/, "$1\\:");

  runFfmpeg([
    "-framerate",
    String(FPS),
    "-i",
    path.join(framesDir, "f_%05d.jpg"),
    "-vf",
    `ass='${assFilterPath}'`,
    "-r",
    String(FPS),
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-profile:v",
    "high",
    "-crf",
    "20",
    "-preset",
    "slow",
    "-movflags",
    "+faststart",
    outPath,
  ]);

  const sz = (await stat(outPath)).size;
  const totalSec = state.frame / FPS;
  console.log(
    `OK  Post video 4:5 (1080x1350, ${totalSec.toFixed(1)} s at ${String(FPS)} fps, subtitled) -> ${path.relative(REPO_ROOT, outPath)} (${(sz / 1024 / 1024).toFixed(2)} MB)`,
  );
}

async function main() {
  if (!existsSync(path.join(DIST_DIR, "index.html"))) {
    throw new Error("apps/web/dist not found; run `pnpm build` before `pnpm render:video`.");
  }
  const onlyArg = process.argv.find((a) => a.startsWith("--only="))?.slice(7) ?? "all";
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "vega-render-"));
  const { server, baseUrl } = await startStaticServer(DIST_DIR);
  const useGpu = process.argv.includes("--gpu");
  const browser = await chromium.launch({
    headless: true,
    args: useGpu ? ["--use-angle=d3d11", "--ignore-gpu-blocklist"] : ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  try {
    if (onlyArg === "all" || onlyArg === "og") await renderOgImage(browser, baseUrl);
    if (onlyArg === "all" || onlyArg === "fallback" || onlyArg === "poster") await renderPoster(browser, baseUrl);
    if (onlyArg === "all" || onlyArg === "fallback") await renderDayFallback(browser, baseUrl, tmpDir);
    if (onlyArg === "all" || onlyArg === "post") await renderPostVideo(browser, baseUrl, tmpDir);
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
