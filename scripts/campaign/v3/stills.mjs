#!/usr/bin/env node
/* global document, window */
/**
 * Campaign v3 — still captures of the production site for the PDF and the post images.
 * 800 x 1000 CSS px at DPR 2.7 (2160 x 2700), no browser frame, nothing injected.
 * Usage: node scripts/campaign/v3/stills.mjs [name,...]
 */
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { REPO } from "./style.mjs";

const require = createRequire(path.join(REPO, "apps/web/package.json"));
const { chromium } = require("@playwright/test");
const BASE = "https://web-ekwi.vercel.app";
const OUT = path.join(REPO, "dist", "campaign", "v3", "stills");
await mkdir(OUT, { recursive: true });
const ONLY = (process.argv[2] ?? "").split(",").filter(Boolean);

const scrollTo = (sel, text, offset) => async (page) => {
  await page.evaluate(
    ({ sel, text, offset }) => {
      const el = [...document.querySelectorAll(sel)].find((e) => e.textContent.includes(text));
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - offset);
    },
    { sel, text, offset },
  );
};

const STILLS = [
  { name: "planta_manana", url: "/planta?paso=1" },
  { name: "planta_14", url: "/planta?paso=2" },
  { name: "planta_14_sin", url: "/planta?paso=2&cf=1" },
  { name: "planta_22", url: "/planta?paso=3" },
  { name: "planta_dia", url: "/planta?paso=4" },
  { name: "ficha", url: "/planta?paso=2&eq=BESS-B15" },
  { name: "anexo", url: "/planta?anexo=red", wait: 4000 },
  { name: "operacion", url: "/operacion", scene: false },
  { name: "historico_captura", url: "/historico", scene: false, after: scrollTo("h2", "Cuánto cobra cada MWh", 84) },
  { name: "historico_matriz", url: "/historico", scene: false, after: scrollTo("h2", "¿Por qué esta batería", 84) },
  { name: "registro", url: "/como-esta-hecho", scene: false, after: scrollTo("h2", "Diseño de la planta y decisiones", 84) },
  { name: "pvgis", url: "/como-esta-hecho", scene: false, after: scrollTo("h3", "Contraste anual de la FV", 84) },
  { name: "ilustrativos", url: "/como-esta-hecho", scene: false, after: scrollTo("h2", "Parámetros ilustrativos", 84) },
];

const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] });
for (const s of STILLS) {
  if (ONLY.length && !ONLY.includes(s.name)) continue;
  const ctx = await browser.newContext({
    viewport: { width: 800, height: 1000 },
    deviceScaleFactor: 2.7,
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
  });
  const page = await ctx.newPage();
  await page.goto(BASE + s.url, { waitUntil: "domcontentloaded" });
  if (s.scene !== false) {
    await page.waitForSelector('.scene[data-run-status="ready"][data-scene-status="ready"][data-frame-ready="true"]', {
      timeout: 60000,
    });
    await page.waitForTimeout(s.wait ?? 7000);
  } else {
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(2500);
  }
  await page.evaluate(() => document.fonts.ready);
  if (s.after) {
    await s.after(page);
    await page.waitForTimeout(1200);
  }
  await page.screenshot({ path: path.join(OUT, `${s.name}.png`) });
  console.log("still", s.name);
  await ctx.close();
}
await browser.close();
