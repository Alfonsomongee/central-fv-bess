#!/usr/bin/env node
/* global document */
/**
 * Campaign v3 — renders the few graphic pieces the video adds on top of the real captures:
 * the cursor sprite, the editorial labels and the closing card, for both formats.
 * Output: dist/campaign/v3/overlays/{cursor.png, label_<fmt>_<i>.png, card_<fmt>.png, labels.json}
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { C, REPO, baseCss, htmlFile, NB } from "./style.mjs";

const require = createRequire(path.join(REPO, "apps/web/package.json"));
const { chromium } = require("@playwright/test");
const OUT = path.join(REPO, "dist", "campaign", "v3", "overlays");
await mkdir(OUT, { recursive: true });

const FORMATS = { "4x5": { w: 1080, h: 1350, label: 30, s: 1 }, "16x9": { w: 1920, h: 1080, label: 30, s: 1.15 } };

const browser = await chromium.launch();

async function shoot(name, html, viewport, { transparent = false, selector = null } = {}) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  await page.goto(await htmlFile(name, html));
  await page.evaluate(() => document.fonts.ready);
  const target = selector ? page.locator(selector) : page;
  await target.screenshot({ path: path.join(OUT, `${name}.png`), omitBackground: transparent });
  await page.close();
}

// Cursor: a plain arrow, white with a thin dark outline, drawn at 3x for any zoom.
const cursorSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="108" viewBox="0 0 24 36">
<path d="M2 2 L2 27 L8.2 21.3 L12.4 31.2 L16.4 29.5 L12.3 19.9 L20.5 19.9 Z" fill="#F5F5F7" stroke="#0A0A0C" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
await shoot(
  "cursor",
  `<!doctype html><html><head><style>html,body{background:transparent;margin:0}</style></head><body>${cursorSvg}</body></html>`,
  { width: 72, height: 108 },
  { transparent: true, selector: "svg" },
);

// Editorial labels: the only text the video adds; the site already carries the rest.
const LABELS = [
  `162${NB}MWp · 96${NB}MW / 384${NB}MWh · 120${NB}MW en 220${NB}kV`,
  "26 de mayo de 2026",
  "21 de 34 normativos: propuesta de REE, no vinculante",
  "Seguidor aislado · año tipo de PVGIS",
  "Simulación RMS, no EMT",
];
const labelIndex = {};
for (const [fmt, f] of Object.entries(FORMATS)) {
  for (const [i, text] of LABELS.entries()) {
    const name = `label_${fmt}_${String(i)}`;
    const html = `<!doctype html><html><head><style>${baseCss()}
html,body{background:transparent}
.l{display:inline-block;background:${C.surface};border:1px solid ${C.border};border-radius:12px;padding:${14 * f.s}px ${22 * f.s}px;
font-size:${f.label * f.s}px;font-weight:560;letter-spacing:-0.005em;color:${C.text};white-space:nowrap}
</style></head><body><span class="l">${text}</span></body></html>`;
    await shoot(name, html, { width: f.w, height: 200 }, { transparent: true, selector: ".l" });
    labelIndex[text] = labelIndex[text] ?? {};
    labelIndex[text][fmt] = `${name}.png`;
  }
}
await writeFile(path.join(OUT, "labels.json"), JSON.stringify(labelIndex, null, 1));

// Closing card.
const reg = JSON.parse(await readFile(path.join(REPO, "apps/web/public/registry/registry.json"), "utf8"));
void reg;
for (const [fmt, f] of Object.entries(FORMATS)) {
  const portrait = fmt === "4x5";
  const k = portrait ? 1 : 1.05;
  const html = `<!doctype html><html><head><style>${baseCss()}
body{width:${f.w}px;height:${f.h}px;display:flex;align-items:center;padding:0 ${portrait ? 104 : 200}px}
.b{display:flex;flex-direction:column}
h1{font-size:${78 * k}px;font-weight:640;letter-spacing:-0.022em;line-height:1.02}
.sub{font-size:${40 * k}px;font-weight:450;color:${C.text2};margin-top:${18 * k}px;letter-spacing:-0.01em}
.note{font-size:${30 * k}px;font-weight:520;margin-top:${72 * k}px}
.links{margin-top:${72 * k}px;display:flex;flex-direction:column;gap:${16 * k}px;font-size:${25 * k}px;color:${C.text2}}
.lic{margin-top:${40 * k}px;font-size:${22 * k}px;color:${C.text3};font-feature-settings:normal;font-variant-numeric:normal}
</style></head><body><div class="b">
<h1>Vega del Guadiana</h1>
<div class="sub">Simulador híbrido auditable</div>
<div class="note">Planta ficticia. Datos y cálculos reales.</div>
<div class="links mono"><span>web-ekwi.vercel.app</span><span>github.com/Alfonsomongee/central-fv-bess</span><span>doi.org/10.5281/zenodo.25417452</span></div>
<div class="lic">Código Apache-2.0 · Datos propios y documentación CC BY 4.0</div>
</div></body></html>`;
  await shoot(`card_${fmt}`, html, { width: f.w, height: f.h });
}
await browser.close();
console.log("overlays ok");
