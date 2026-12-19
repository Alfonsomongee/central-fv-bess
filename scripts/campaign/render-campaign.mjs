#!/usr/bin/env node
/* global window, document, requestAnimationFrame, setTimeout, HTMLElement */
/**
 * Reproducible launch video & cover pipeline for Vega del Guadiana (`pnpm campaign:render`).
 *
 * Uses Playwright virtual clock (`__vegaClock`) + deterministic HTML/SVG plates with
 * `@vega/ui-tokens` & auto-hosted `Archivo Variable` + FFmpeg 2× Lanczos downscale.
 *
 * Outputs in `dist/campaign/` (gitignored):
 *   - vega_lanzamiento_4x5.mp4       (1080×1350, ES burned subs + ES VO)
 *   - vega_lanzamiento_16x9.mp4      (1920×1080, ES burned subs + ES VO)
 *   - vega_lanzamiento_4x5_en.mp4    (1080×1350, EN burned subs + ES VO)
 *   - vega_lanzamiento_16x9_en.mp4   (1920×1080, EN burned subs + ES VO)
 *   - vega_15s_4x5.mp4               (1080×1350, 15 s cut, ES burned subs + ES VO)
 *   - portada_4x5.png                (1080×1350)
 *   - portada_16x9.png               (1920×1080)
 *   - vega_{lanzamiento,15s}_{es,en}.srt (via align-vo.py)
 *
 * Flags:
 *   --skip-prep    Skip running export-series.py, align-vo.py, audio-mix.py
 *   --only=4x5|16x9|covers|all
 *   --keep-frames  Do not remove temporary frame directory
 *   --swiftshader  Force SwiftShader software WebGL instead of GPU D3D11
 *   --check        Verify inputs & tooling without rendering frames
 */

import { spawnSync } from "node:child_process";
import { createReadStream, existsSync, readdirSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  TOKENS,
  chartOverlayHtml,
  coverOverlayCssAndHtml,
  p10Html,
  p11OverlayCssAndHtml,
  p1OverlayCssAndHtml,
  p4Html,
  p5Html,
  p6Html,
  p7Html,
  p8Html,
  p9Html,
  subtitleHtml,
} from "./plates.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const WEB_DIR = path.join(REPO_ROOT, "apps", "web");
const DIST_WEB = path.join(WEB_DIR, "dist");
const DATA_DIR = path.join(REPO_ROOT, "docs", "campaign", "data");
const OUT_DIR = path.join(REPO_ROOT, "dist", "campaign");
const WORK_DIR = path.join(OUT_DIR, ".work");
const FPS = 30;
const FRAME_MS = 1000 / FPS;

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
  const res = spawnSync(bin, args, { cwd: REPO_ROOT, stdio: "pipe", encoding: "utf8" });
  if (res.status !== 0) {
    throw new Error(`${label} failed (${String(res.status)}):\n${res.stderr}\n${res.stdout}`);
  }
  return res.stdout;
}

function runFfmpeg(ffmpeg, args, label = "ffmpeg") {
  const res = spawnSync(ffmpeg, ["-y", "-hide_banner", "-loglevel", "warning", ...args], {
    stdio: "pipe",
    encoding: "utf8",
  });
  if (res.status !== 0) {
    throw new Error(`${label} failed (${String(res.status)}):\n${res.stderr}`);
  }
}

function findArchivoFont() {
  const assetsDir = path.join(DIST_WEB, "assets");
  const files = readdirSync(assetsDir);
  const match = files.find((f) => f.startsWith("archivo-latin-wdth-normal") && f.endsWith(".woff2"));
  if (!match) throw new Error("Archivo Variable .woff2 not found in apps/web/dist/assets");
  return `/assets/${match}`;
}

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

async function waitSceneReady(page) {
  await page.waitForSelector(
    '.scene[data-run-status="ready"][data-scene-status="ready"][data-frame-ready="true"]',
    { timeout: 60000 },
  );
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
}

async function waitFontsAndRaf(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
}

/** Captures N frames of a 3D page driven by `__vegaClock`. */
async function capture3dFrames(page, outDir, nFrames, speed = 1, onBeforeShot = null) {
  await mkdir(outDir, { recursive: true });
  for (let i = 0; i < nFrames; i++) {
    await page.evaluate((ms) => window.__vegaClock.advance(ms), FRAME_MS * speed);
    if (onBeforeShot) await onBeforeShot(i, nFrames);
    await page.evaluate(() => new Promise((r) => setTimeout(r, 0)));
    const file = path.join(outDir, `f_${String(i).padStart(5, "0")}.jpg`);
    await page.screenshot({ path: file, type: "jpeg", quality: 94 });
  }
}

/** Captures N frames of an HTML/SVG motion plate driven by `window.__setTime(tLocal, dur)`. */
async function capturePlateFrames(browser, html, width, height, outDir, nFrames, durationSec, transparent = false) {
  await mkdir(outDir, { recursive: true });
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
  });
  const page = await ctx.newPage();
  await page.setContent(html, { waitUntil: "networkidle" });
  await waitFontsAndRaf(page);
  for (let i = 0; i < nFrames; i++) {
    const tLocal = i / FPS;
    await page.evaluate(({ t, d }) => window.__setTime(t, d), { t: tLocal, d: durationSec });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const ext = transparent ? "png" : "jpg";
    const file = path.join(outDir, `f_${String(i).padStart(5, "0")}.${ext}`);
    if (transparent) {
      await page.screenshot({ path: file, type: "png", omitBackground: true });
    } else {
      await page.screenshot({ path: file, type: "jpeg", quality: 94 });
    }
  }
  await ctx.close();
}

/** Renders a static plate HTML at 2× and downscales to target dimensions with Lanczos. */
async function renderCoverPng(browser, baseUrl, fontUrl, width, height, outPath) {
  const isPortrait = height > width;
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
  });
  const page = await ctx.newPage();
  await page.goto(`${baseUrl}/planta?paso=1&t=08:00&quality=high&render=clean`, { waitUntil: "domcontentloaded" });
  await waitSceneReady(page);
  const { css, html } = coverOverlayCssAndHtml(isPortrait, fontUrl);
  await page.addStyleTag({ content: css });
  await page.evaluate((markup) => {
    const div = document.createElement("div");
    div.innerHTML = markup;
    document.body.appendChild(div);
  }, html);
  await waitFontsAndRaf(page);
  const rawPath = outPath.replace(/\.png$/, "_2x.png");
  await page.screenshot({ path: rawPath, type: "png" });
  await ctx.close();
  return rawPath;
}

/** Renders transparent 2× PNG cards for every subtitle cue in `cues`. */
async function renderSubtitlePngs(browser, baseUrl, fontUrl, width, height, cues, langKey, subDir) {
  await mkdir(subDir, { recursive: true });
  const absFont = `${baseUrl}${fontUrl}`;
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
  });
  const page = await ctx.newPage();
  const outputs = [];
  for (const cue of cues) {
    const html = subtitleHtml({ fontUrl: absFont, width, height, text: cue[langKey] });
    await page.setContent(html, { waitUntil: "networkidle" });
    await waitFontsAndRaf(page);
    const out = path.join(subDir, `cue_${String(cue.id).padStart(2, "0")}.png`);
    await page.screenshot({ path: out, type: "png", omitBackground: true });
    outputs.push({ path: out, start: cue.start, end: cue.end });
  }
  await ctx.close();
  return outputs;
}

/** Encodes a shot's frame sequence directly to a clean intermediate MP4 (yuv420p, crf 16). */
function encodeSegmentMp4(ffmpeg, inputPattern, outMp4, width, height, nFrames, extraFilter = "") {
  const vf = [`scale=${width}:${height}:flags=lanczos:in_range=full:out_range=limited`, extraFilter, "format=yuv420p"].filter(Boolean).join(",");
  runFfmpeg(
    ffmpeg,
    [
      "-framerate", String(FPS),
      "-i", inputPattern,
      "-frames:v", String(nFrames),
      "-vf", vf,
      "-color_range", "tv",
      "-c:v", "libx264",
      "-profile:v", "high",
      "-crf", "16",
      "-preset", "medium",
      "-an",
      outMp4,
    ],
    `encode segment ${path.basename(outMp4)}`,
  );
}

/** Composites 3D sub-viewport MP4 + animated chart transparent PNG sequence onto full frame. */
function encodeSplit3dChartMp4(ffmpeg, sceneFramesDir, chartFramesDir, outMp4, width, height, isPortrait, nFrames) {
  const filter = isPortrait
    ? `[0:v]scale=2160:1380:flags=lanczos:in_range=full:out_range=limited[sc];color=c=${TOKENS.bg}:s=2160x2700:r=${FPS}[bg];[bg][sc]overlay=0:0[b1];[1:v]scale=2160:2700:flags=lanczos[ch];[b1][ch]overlay=0:0[m];[m]scale=${width}:${height}:flags=lanczos,format=yuv420p[out]`
    : `[0:v]scale=2360:2160:flags=lanczos:in_range=full:out_range=limited[sc];color=c=${TOKENS.bg}:s=3840x2160:r=${FPS}[bg];[bg][sc]overlay=0:0[b1];[1:v]scale=3840:2160:flags=lanczos[ch];[b1][ch]overlay=0:0[m];[m]scale=${width}:${height}:flags=lanczos,format=yuv420p[out]`;
  runFfmpeg(
    ffmpeg,
    [
      "-framerate", String(FPS),
      "-i", path.join(sceneFramesDir, "f_%05d.jpg"),
      "-framerate", String(FPS),
      "-i", path.join(chartFramesDir, "f_%05d.png"),
      "-filter_complex", filter,
      "-map", "[out]",
      "-frames:v", String(nFrames),
      "-color_range", "tv",
      "-c:v", "libx264",
      "-profile:v", "high",
      "-crf", "16",
      "-preset", "medium",
      "-an",
      outMp4,
    ],
    `encode split ${path.basename(outMp4)}`,
  );
}

/** Concatenates segment MP4s, burns subtitle PNG overlays, mixes mastered audio -> final MP4. */
function muxFinalVideo(ffmpeg, segmentPaths, subtitleCards, audioWav, outMp4, width, height) {
  const listFile = outMp4 + ".concat.txt";
  const listBody = segmentPaths.map((p) => `file '${p.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n") + "\n";
  // Synchronous write via fs not needed if done with spawn? Let's write cleanly.
  return writeFile(listFile, listBody, "utf8").then(() => {
    const baseConcat = outMp4 + ".base.mp4";
    runFfmpeg(
      ffmpeg,
      [
        "-f", "concat", "-safe", "0", "-i", listFile,
        "-c", "copy",
        baseConcat,
      ],
      "concat segments",
    );

    const inputs = ["-i", baseConcat, "-i", audioWav];
    let chain = `[0:v]`;
    const filters = [];
    subtitleCards.forEach((sc, idx) => {
      inputs.push("-loop", "1", "-i", sc.path);
      const inLabel = `[${idx + 2}:v]`;
      const scaledLabel = `[s${idx}]`;
      const outLabel = idx === subtitleCards.length - 1 ? `[vout]` : `[v${idx}]`;
      filters.push(`${inLabel}scale=${width}:${height}:flags=lanczos${scaledLabel}`);
      filters.push(
        `${chain}${scaledLabel}overlay=0:0:shortest=1:enable='between(t,${sc.start.toFixed(3)},${sc.end.toFixed(3)})'${outLabel}`,
      );
      chain = outLabel;
    });
    if (subtitleCards.length === 0) {
      filters.push(`[0:v]null[vout]`);
    }

    runFfmpeg(
      ffmpeg,
      [
        ...inputs,
        "-filter_complex", filters.join(";"),
        "-map", "[vout]",
        "-map", "1:a",
        "-c:v", "libx264",
        "-profile:v", "high",
        "-pix_fmt", "yuv420p",
        "-color_range", "tv",
        "-crf", "18",
        "-preset", "slow",
        "-r", String(FPS),
        "-c:a", "aac",
        "-b:a", "192k",
        "-ar", "48000",
        "-shortest",
        "-movflags", "+faststart",
        outMp4,
      ],
      `mux final ${path.basename(outMp4)}`,
    );
  });
}

async function renderFormat({
  browser,
  ffmpeg,
  baseUrl,
  fontUrl,
  tmpDir,
  width,
  height,
  label,
  align,
  series,
  dailyRuns,
  audioWav,
  cut15Wav,
  doCut15,
}) {
  const isPortrait = height > width;
  const absFont = `${baseUrl}${fontUrl}`;
  const fmtDir = path.join(tmpDir, label);
  await mkdir(fmtDir, { recursive: true });
  const shotMap = Object.fromEntries(align.shots.map((s) => [s.id, s]));
  const nOf = (id) => Math.max(1, Math.round(shotMap[id].duration * FPS));

  const reg = JSON.parse(await readFile(path.join(WEB_DIR, "public", "registry", "registry.json"), "utf8")).parameters;
  const p1Kpis = {
    pvDc: reg["pv.dc_power_mwp"].value,
    bessMw: reg["bess.power_mw"].value,
    bessMwh: reg["bess.energy_mwh"].value,
    accessMw: reg["poi.access_capacity_mw"].value,
  };

  console.log(`\n=== Rendering ${label} (${width}×${height}, 2× internal → Lanczos ${FPS} fps) ===`);
  const segPaths = [];
  const segMap = {};

  // --- P1: 3D sunrise hook ---
  {
    const n = nOf("P1");
    console.log(`  P1 (${n} f, ${(n / FPS).toFixed(2)}s)`);
    const p1Dir = path.join(fmtDir, "P1");
    const ctx = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 2,
      reducedMotion: "no-preference",
    });
    await ctx.addInitScript(VIRTUAL_CLOCK_SCRIPT);
    const page = await ctx.newPage();
    await page.goto(`${baseUrl}/?quality=high&render=clean`, { waitUntil: "domcontentloaded" });
    await waitSceneReady(page);
    const { css, html } = p1OverlayCssAndHtml(isPortrait, absFont, p1Kpis);
    await page.addStyleTag({ content: css });
    await page.evaluate((m) => {
      const d = document.createElement("div");
      d.innerHTML = m;
      document.body.appendChild(d);
    }, html);
    await waitFontsAndRaf(page);
    await page.evaluate(() => window.__vegaClock.enable());
    await capture3dFrames(page, p1Dir, n, 1.0);
    await ctx.close();
    const mp4 = path.join(fmtDir, "seg_P1.mp4");
    encodeSegmentMp4(ffmpeg, path.join(p1Dir, "f_%05d.jpg"), mp4, width, height, n, "fade=t=in:st=0:d=0.30");
    segPaths.push(mp4);
    segMap.P1 = mp4;
  }

  // --- Helper for P2 & P3 split 3D + animated chart ---
  const renderSplitShot = async (id, url, playSpeed) => {
    const n = nOf(id);
    console.log(`  ${id} (${n} f, ${(n / FPS).toFixed(2)}s)`);
    const scW = isPortrait ? 1080 : 1180;
    const scH = isPortrait ? 690 : 1080;
    const scDir = path.join(fmtDir, `${id}_3d`);
    const chDir = path.join(fmtDir, `${id}_ch`);

    const ctx = await browser.newContext({
      viewport: { width: scW, height: scH },
      deviceScaleFactor: 2,
      reducedMotion: "no-preference",
    });
    await ctx.addInitScript(VIRTUAL_CLOCK_SCRIPT);
    const page = await ctx.newPage();
    await page.goto(`${baseUrl}${url}`, { waitUntil: "domcontentloaded" });
    await waitSceneReady(page);
    await page.addStyleTag({
      content: `
        .topbar, .story, .story-reel, .skip-directory, .scene-label { display: none !important; }
        .hud { height: 0 !important; min-height: 0 !important; padding: 0 !important; border: 0 !important; opacity: 0 !important; overflow: hidden !important; pointer-events: none !important; }
      `,
    });
    await page.evaluate(() => {
      window.dispatchEvent(new Event("resize"));
      window.__vegaClock.enable();
      const btn = document.querySelector(".timeline__play");
      if (btn instanceof HTMLElement) btn.click();
    });
    await capture3dFrames(page, scDir, n, playSpeed);
    await ctx.close();

    const chHtml = chartOverlayHtml({
      fontUrl: absFont,
      width,
      height,
      mode: id,
      rows: series.launch_day.rows,
      kpis: series.launch_day.kpis,
    });
    await capturePlateFrames(browser, chHtml, width, height, chDir, n, n / FPS, true);

    const mp4 = path.join(fmtDir, `seg_${id}.mp4`);
    encodeSplit3dChartMp4(ffmpeg, scDir, chDir, mp4, width, height, isPortrait, n);
    segPaths.push(mp4);
    segMap[id] = mp4;
  };

  await renderSplitShot("P2", "/planta?paso=2&t=13:15&quality=high", 2.0);
  await renderSplitShot("P3", "/planta?paso=3&t=21:15&quality=high", 2.0);

  // --- P4: Balance bars over 3D aerial still ---
  {
    const n = nOf("P4");
    console.log(`  P4 (${n} f, ${(n / FPS).toFixed(2)}s)`);
    const bgCtx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: "reduce" });
    const bgPage = await bgCtx.newPage();
    await bgPage.goto(`${baseUrl}/planta?paso=4&t=10:00&quality=high&render=clean`, { waitUntil: "domcontentloaded" });
    await waitSceneReady(bgPage);
    await bgPage.addStyleTag({ content: ".scene-label { display: none !important; }" });
    await waitFontsAndRaf(bgPage);
    const bgBuf = await bgPage.screenshot({ type: "jpeg", quality: 90 });
    await bgCtx.close();
    const bgDataUrl = `data:image/jpeg;base64,${bgBuf.toString("base64")}`;

    const fcHyb = align.figure_cues["56.653 €"];
    const fcPv = align.figure_cues["11.918 €"];
    const onsetHybrid = fcHyb ? fcHyb.word_start_s - shotMap.P4.start : 3.2;
    const onsetPvOnly = fcPv ? fcPv.word_start_s - shotMap.P4.start : 6.8;

    const html = p4Html({
      fontUrl: absFont,
      width,
      height,
      bgDataUrl,
      kpis: series.launch_day.kpis,
      yearKpis: series.year.kpis,
      onsetHybrid,
      onsetPvOnly,
    });
    const dir = path.join(fmtDir, "P4");
    await capturePlateFrames(browser, html, width, height, dir, n, n / FPS, false);
    const mp4 = path.join(fmtDir, "seg_P4.mp4");
    encodeSegmentMp4(ffmpeg, path.join(dir, "f_%05d.jpg"), mp4, width, height, n, "fade=t=in:st=0:d=0.22");
    segPaths.push(mp4);
    segMap.P4 = mp4;
  }

  // --- P5..P10: Real backing plates ---
  const plateDefs = [
    ["P5", () => p5Html({ fontUrl: absFont, width, height, series })],
    ["P6", () => p6Html({ fontUrl: absFont, width, height, dailyRuns })],
    ["P7", () => p7Html({ fontUrl: absFont, width, height, series })],
    ["P8", () => p8Html({ fontUrl: absFont, width, height, series })],
    ["P9", () => p9Html({ fontUrl: absFont, width, height, series })],
    ["P10", () => p10Html({ fontUrl: absFont, width, height, series })],
  ];
  for (const [id, builder] of plateDefs) {
    const n = nOf(id);
    console.log(`  ${id} [BACKING] (${n} f, ${(n / FPS).toFixed(2)}s)`);
    const dir = path.join(fmtDir, id);
    await capturePlateFrames(browser, builder(), width, height, dir, n, n / FPS, false);
    const mp4 = path.join(fmtDir, `seg_${id}.mp4`);
    encodeSegmentMp4(ffmpeg, path.join(dir, "f_%05d.jpg"), mp4, width, height, n);
    segPaths.push(mp4);
    segMap[id] = mp4;
  }

  // --- P11: Closing lockup over sunrise orbit ---
  {
    const n = nOf("P11");
    console.log(`  P11 (${n} f, ${(n / FPS).toFixed(2)}s)`);
    const p11Dir = path.join(fmtDir, "P11");
    const ctx = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 2,
      reducedMotion: "no-preference",
    });
    await ctx.addInitScript(VIRTUAL_CLOCK_SCRIPT);
    const page = await ctx.newPage();
    await page.goto(`${baseUrl}/?quality=high&render=clean`, { waitUntil: "domcontentloaded" });
    await waitSceneReady(page);
    const { css, html } = p11OverlayCssAndHtml(isPortrait, absFont);
    await page.addStyleTag({ content: css });
    await page.evaluate((m) => {
      const d = document.createElement("div");
      d.innerHTML = m;
      document.body.appendChild(d);
    }, html);
    await waitFontsAndRaf(page);
    await page.evaluate(() => {
      window.__vegaClock.enable();
      window.__vegaClock.advance(7200);
    });
    const fadeFrames = Math.round(0.45 * FPS);
    await capture3dFrames(page, p11Dir, n, 1.0, async (idx, total) => {
      const remain = total - idx;
      const op = remain < fadeFrames ? Math.min(1, 1 - remain / fadeFrames) : 0;
      await page.evaluate((v) => {
        const el = document.getElementById("vega-p11-fade");
        if (el) el.style.opacity = String(v);
      }, op);
    });
    await ctx.close();
    const mp4 = path.join(fmtDir, "seg_P11.mp4");
    encodeSegmentMp4(ffmpeg, path.join(p11Dir, "f_%05d.jpg"), mp4, width, height, n, "fade=t=in:st=0:d=0.30");
    segPaths.push(mp4);
    segMap.P11 = mp4;
  }

  // --- Subtitles (ES + EN) ---
  console.log(`  Rendering ES & EN subtitle overlays...`);
  const subEs = await renderSubtitlePngs(browser, baseUrl, fontUrl, width, height, align.cues, "es", path.join(fmtDir, "sub_es"));
  const subEn = await renderSubtitlePngs(browser, baseUrl, fontUrl, width, height, align.cues, "en", path.join(fmtDir, "sub_en"));

  const outEs = path.join(OUT_DIR, `vega_lanzamiento_${label}.mp4`);
  const outEn = path.join(OUT_DIR, `vega_lanzamiento_${label}_en.mp4`);
  await muxFinalVideo(ffmpeg, segPaths, subEs, audioWav, outEs, width, height);
  await muxFinalVideo(ffmpeg, segPaths, subEn, audioWav, outEn, width, height);
  console.log(`OK  ${path.relative(REPO_ROOT, outEs)} (${((await stat(outEs)).size / 1048576).toFixed(2)} MB)`);
  console.log(`OK  ${path.relative(REPO_ROOT, outEn)} (${((await stat(outEn)).size / 1048576).toFixed(2)} MB)`);

  // --- 15 s cut (4:5 only) ---
  if (doCut15) {
    console.log(`\n=== Rendering vega_15s_4x5.mp4 (1080×1350, real P9 backing + disclaimer) ===`);
    const cut = align.cut15;
    const s1 = cut.segments[0];
    const s2 = cut.segments[1];
    const s3 = cut.segments[2];
    const d1 = s1.out_end - s1.out_start;
    const d2 = s2.out_end - s2.out_start;
    const d3 = s3.out_end - s3.out_start;

    // Trim cleanly from already rendered segments (last 1.4s of s1 shows P4 balance flash)
    const c1a = path.join(fmtDir, "cut15_1a.mp4");
    const c1b = path.join(fmtDir, "cut15_1b.mp4");
    const c2 = path.join(fmtDir, "cut15_2.mp4");
    const c3 = path.join(fmtDir, "cut15_3.mp4");
    const d1a = Math.max(2.0, d1 - 1.4);
    const d1b = d1 - d1a;

    runFfmpeg(ffmpeg, ["-i", segMap.P1, "-t", d1a.toFixed(3), "-c:v", "libx264", "-profile:v", "high", "-crf", "16", "-pix_fmt", "yuv420p", "-an", c1a]);
    runFfmpeg(ffmpeg, ["-ss", "3.0", "-i", segMap.P4, "-t", d1b.toFixed(3), "-c:v", "libx264", "-profile:v", "high", "-crf", "16", "-pix_fmt", "yuv420p", "-an", c1b]);
    // Re-render P9 at exact d2 duration for crisp full 4-station rail sweep
    const p9CutDir = path.join(fmtDir, "cut15_P9");
    const nCutP9 = Math.max(1, Math.round(d2 * FPS));
    await capturePlateFrames(browser, p9Html({ fontUrl: absFont, width, height, series }), width, height, p9CutDir, nCutP9, d2, false);
    encodeSegmentMp4(ffmpeg, path.join(p9CutDir, "f_%05d.jpg"), c2, width, height, nCutP9);
    // Closing shot trimmed to d3 (use tail of P11 so fade-out lands at end)
    const p11Start = Math.max(0, shotMap.P11.duration - d3);
    runFfmpeg(ffmpeg, ["-ss", p11Start.toFixed(3), "-i", segMap.P11, "-t", d3.toFixed(3), "-c:v", "libx264", "-profile:v", "high", "-crf", "16", "-pix_fmt", "yuv420p", "-an", c3]);

    const sub15Es = await renderSubtitlePngs(browser, baseUrl, fontUrl, width, height, cut.cues, "es", path.join(fmtDir, "sub15_es"));
    const out15 = path.join(OUT_DIR, "vega_15s_4x5.mp4");
    await muxFinalVideo(ffmpeg, [c1a, c1b, c2, c3], sub15Es, cut15Wav, out15, width, height);
    console.log(`OK  ${path.relative(REPO_ROOT, out15)} (${((await stat(out15)).size / 1048576).toFixed(2)} MB)`);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const skipPrep = args.includes("--skip-prep");
  const keepFrames = args.includes("--keep-frames");
  const forceSwift = args.includes("--swiftshader");
  const checkOnly = args.includes("--check");
  const onlyArg = args.find((a) => a.startsWith("--only="))?.slice(7) ?? "all";

  if (!existsSync(path.join(DIST_WEB, "index.html"))) {
    throw new Error("apps/web/dist not found; run `pnpm build` first.");
  }
  const ffmpeg = findFfmpeg();
  const python = findPython();
  const fontUrl = findArchivoFont();

  if (checkOnly) {
    console.log(`OK  ffmpeg: ${ffmpeg}`);
    console.log(`OK  python: ${python}`);
    console.log(`OK  font:   ${fontUrl}`);
    console.log(`OK  vo_es:  ${existsSync(path.join(REPO_ROOT, "media", "campaign", "vo_es.mp3"))}`);
    console.log(`OK  align:  ${existsSync(path.join(DATA_DIR, "vo_es_alignment.json"))}`);
    console.log(`OK  series: ${existsSync(path.join(DATA_DIR, "campaign_series.json"))}`);
    return;
  }

  await mkdir(OUT_DIR, { recursive: true });
  await mkdir(WORK_DIR, { recursive: true });

  if (!skipPrep) {
    console.log("=== Step 1: Exporting series, aligning VO, mastering audio ===");
    runCmd(python, ["scripts/campaign/export-series.py"], "export-series.py");
    runCmd(python, ["scripts/campaign/align-vo.py"], "align-vo.py");
    runCmd(python, ["scripts/campaign/audio-mix.py"], "audio-mix.py");
  }

  const align = JSON.parse(await readFile(path.join(DATA_DIR, "vo_es_alignment.json"), "utf8"));
  const series = JSON.parse(await readFile(path.join(DATA_DIR, "campaign_series.json"), "utf8"));
  const dailyRuns = JSON.parse(await readFile(path.join(DATA_DIR, "daily_runs.json"), "utf8"));
  const audioWav = path.join(WORK_DIR, "master_es_48k.wav");
  const cut15Wav = path.join(WORK_DIR, "master_15s_48k.wav");

  if (!align.backing_ok) {
    throw new Error(`Backing proportion ${align.backing_pct}% < 50.0% — refusing render.`);
  }

  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "vega-campaign-"));
  const { server, baseUrl } = await startStaticServer(DIST_WEB);

  let browser;
  const launchArgs = forceSwift
    ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    : ["--use-angle=d3d11", "--ignore-gpu-blocklist"];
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
    if (onlyArg === "all" || onlyArg === "covers") {
      console.log("=== Rendering static covers (4:5 and 16:9) ===");
      const p45 = path.join(OUT_DIR, "portada_4x5.png");
      const raw45 = await renderCoverPng(browser, baseUrl, fontUrl, 1080, 1350, p45);
      runFfmpeg(ffmpeg, ["-i", raw45, "-vf", "scale=1080:1350:flags=lanczos", p45], "downscale cover 4x5");
      await rm(raw45, { force: true });
      const p169 = path.join(OUT_DIR, "portada_16x9.png");
      const raw169 = await renderCoverPng(browser, baseUrl, fontUrl, 1920, 1080, p169);
      runFfmpeg(ffmpeg, ["-i", raw169, "-vf", "scale=1920:1080:flags=lanczos", p169], "downscale cover 16x9");
      await rm(raw169, { force: true });
      console.log(`OK  dist/campaign/portada_4x5.png & portada_16x9.png`);
    }

    if (onlyArg === "all" || onlyArg === "4x5") {
      await renderFormat({
        browser, ffmpeg, baseUrl, fontUrl, tmpDir,
        width: 1080, height: 1350, label: "4x5",
        align, series, dailyRuns, audioWav, cut15Wav, doCut15: true,
      });
    }

    if (onlyArg === "all" || onlyArg === "16x9") {
      await renderFormat({
        browser, ffmpeg, baseUrl, fontUrl, tmpDir,
        width: 1920, height: 1080, label: "16x9",
        align, series, dailyRuns, audioWav, cut15Wav, doCut15: false,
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
