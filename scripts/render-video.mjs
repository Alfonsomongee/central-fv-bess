#!/usr/bin/env node
/* global document, requestAnimationFrame, HTMLInputElement, Event */
/**
 * Deterministic Playwright + ffmpeg media pipeline (ARCHITECTURE §7.4, PRODUCT §9–10).
 *
 * Produces from the built app (`apps/web/dist`):
 *   1. `apps/web/public/og.png`                — 1200×627 Open Graph preview (sunrise overview).
 *   2. `apps/web/public/media/day-fallback.mp4` — 960×540 H.264 day timelapse (96 steps, mobile/no-WebGL fallback).
 *   3. `dist/media/post-vega-4x5.mp4`           — 1080×1350 4:5 portrait launch video (48 s, Spanish subtitles).
 *
 * Usage:
 *   pnpm render:video
 *   node scripts/render-video.mjs --only=og|fallback|post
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
  // Clean morning overview scene (entire plant at 09:00) without web chrome (topbar/buttons/glossary underlines).
  await page.goto(`${baseUrl}/planta?cap=3&t=09:00&quality=high`, { waitUntil: "domcontentloaded" });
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
          "background:rgba(16,18,20,0.84)",
          "border-left:2px solid #BCC3CA",
          'font-family:"IBM Plex Sans",system-ui,sans-serif',
          "color:#ECEEF0",
          "max-width:680px",
        ].join(";"),
      );
      card.innerHTML =
        `<div style="font-size:13px;letter-spacing:0.06em;text-transform:uppercase;color:#BCC3CA;margin-bottom:6px">Planta híbrida ficticia · Mérida (Badajoz)</div>` +
        `<div style="font-size:32px;font-weight:500;line-height:1.15;margin-bottom:8px">Vega del Guadiana</div>` +
        `<div style="font-size:16px;color:#BCC3CA;font-family:'IBM Plex Mono',ui-monospace,monospace">${pv} MWp FV · ${bMw} MW / ${bMwh} MWh BESS grid-forming · ${acc} MW POI</div>`;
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
Style: Sub,IBM Plex Sans,34,&H00F0EEEC,&H00F0EEEC,&H20101214,&HB8101214,0,0,0,0,100,100,0,0,3,12,0,2,56,56,96,1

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

  const scenes = [
    {
      url: "/",
      waitFor: ".intro__enter",
      durationSec: 6,
      subtitle: `Vega del Guadiana (planta ficticia en Mérida): ${pvMwp} MWp FV + ${bessMw} MW / ${bessMwh} MWh BESS en ${accessMw} MW de acceso.`,
    },
    {
      url: "/planta?cap=2&quality=high",
      waitFor: ".story__headline",
      durationSec: 6,
      subtitle: "Amanecer del 26 de mayo de 2026: meteorología real y seguidores 1P con backtracking.",
    },
    {
      url: "/planta?cap=3&quality=high",
      waitFor: ".story__headline",
      durationSec: 6,
      subtitle: "Mediodía con precios negativos en OMIE: la batería absorbe la energía solar en lugar de verter.",
    },
    {
      url: "/planta?cap=4&quality=high",
      waitFor: ".story__headline",
      durationSec: 6,
      subtitle: `Atardecer: el BESS descarga hacia la red captando un diferencial medio de ${spread} €/MWh.`,
    },
    {
      url: "/planta?cap=5&quality=high",
      waitFor: ".story__headline",
      durationSec: 6,
      subtitle: `Balance diario: ${shifted} MWh desplazados y ${avoided} MWh de recorte evitados frente a solo FV (contrafactual).`,
    },
    {
      url: "/planta?cap=6&quality=high",
      waitFor: ".event-panel",
      durationSec: 6,
      subtitle: `Evento RMS (ANDES, sin EMT): grid-forming inyecta +${bessDelta} MW y frena en ${fGfm} Hz frente a ${fGfl} Hz en GFL.`,
    },
    {
      url: "/sala-de-control?t=14:00",
      waitFor: ".sld__svg",
      durationSec: 6,
      subtitle: "Sala de control ISA-101: unifilar desde la topología, 4 tendencias uPlot y eventos sincronizados.",
    },
    {
      url: "/como-esta-hecho",
      waitFor: ".hiw-title",
      durationSec: 6,
      subtitle: "Planta ficticia · física, normativa BOE y código abiertos con validación reproducible en GitHub.",
    },
  ];

  const scenesDir = path.join(tmpDir, "post-scenes");
  await mkdir(scenesDir, { recursive: true });
  const outDir = path.join(REPO_ROOT, "dist", "media");
  await mkdir(outDir, { recursive: true });
  const outPath = path.join(outDir, "post-vega-4x5.mp4");

  const context = await browser.newContext({
    viewport: { width: 1080, height: 1350 },
    reducedMotion: "reduce",
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  const clips = [];
  for (let i = 0; i < scenes.length; i++) {
    const s = scenes[i];
    await page.goto(`${baseUrl}${s.url}`, { waitUntil: "domcontentloaded" });
    if (s.url === "/" || s.url.startsWith("/planta")) {
      await waitSceneReady(page, s.waitFor);
    } else {
      await page.waitForSelector(s.waitFor, { timeout: 20000 });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      });
    }
    const imgPath = path.join(scenesDir, `scene_${String(i).padStart(2, "0")}.png`);
    await page.screenshot({ path: imgPath, type: "png" });
    const clipPath = path.join(scenesDir, `clip_${String(i).padStart(2, "0")}.mp4`);
    runFfmpeg([
      "-loop",
      "1",
      "-t",
      String(s.durationSec),
      "-i",
      imgPath,
      "-r",
      "24",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-crf",
      "22",
      "-preset",
      "fast",
      clipPath,
    ]);
    clips.push(clipPath);
  }
  await context.close();

  const concatFile = path.join(scenesDir, "concat.txt");
  await writeFile(
    concatFile,
    clips.map((c) => `file '${c.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n") + "\n",
    "utf8",
  );
  const rawVideo = path.join(scenesDir, "concat.mp4");
  runFfmpeg(["-f", "concat", "-safe", "0", "-i", concatFile, "-c", "copy", rawVideo]);

  const assPath = path.join(scenesDir, "subtitles.ass");
  await writeFile(assPath, buildAssSubtitles(scenes), "utf8");
  // Escape path for ffmpeg ass filter on Windows (forward slashes + escaped drive colon).
  const assFilterPath = assPath.replace(/\\/g, "/").replace(/^([A-Za-z]):/, "$1\\:");

  runFfmpeg([
    "-i",
    rawVideo,
    "-vf",
    `ass='${assFilterPath}'`,
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-profile:v",
    "main",
    "-crf",
    "23",
    "-preset",
    "medium",
    "-movflags",
    "+faststart",
    outPath,
  ]);

  const sz = (await stat(outPath)).size;
  const totalSec = scenes.reduce((acc, s) => acc + s.durationSec, 0);
  console.log(
    `OK  Post video 4:5 (1080x1350, ${String(totalSec)} s, subtitled) -> ${path.relative(REPO_ROOT, outPath)} (${(sz / 1024 / 1024).toFixed(2)} MB)`,
  );
}

async function main() {
  if (!existsSync(path.join(DIST_DIR, "index.html"))) {
    throw new Error("apps/web/dist not found; run `pnpm build` before `pnpm render:video`.");
  }
  const onlyArg = process.argv.find((a) => a.startsWith("--only="))?.slice(7) ?? "all";
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "vega-render-"));
  const { server, baseUrl } = await startStaticServer(DIST_DIR);
  const browser = await chromium.launch({
    headless: true,
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  try {
    if (onlyArg === "all" || onlyArg === "og") await renderOgImage(browser, baseUrl);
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
