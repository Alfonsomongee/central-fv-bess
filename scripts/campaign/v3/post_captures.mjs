#!/usr/bin/env node
/* global document, window */
/**
 * Campaign v3 — captures for the LinkedIn images: the site's own narrow layout at 432 x 540 CSS px
 * and DPR 5 (2160 x 2700 PNG, 4:5), so the text stays legible on a phone. Nothing is injected.
 * Usage: node scripts/campaign/v3/post_captures.mjs [name,...]
 */
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { REPO } from "./style.mjs";

const require = createRequire(path.join(REPO, "apps/web/package.json"));
const { chromium } = require("@playwright/test");
const BASE = "https://web-ekwi.vercel.app";
const OUT = path.join(REPO, "dist", "campaign", "v3", "posts", "captures");
await mkdir(OUT, { recursive: true });
const ONLY = (process.argv[2] ?? "").split(",").filter(Boolean);

const scrollTo = (sel, text, offset = 64) => async (page) => {
  await page.evaluate(
    ({ sel, text, offset }) => {
      const el = [...document.querySelectorAll(sel)].find((e) => e.textContent.includes(text));
      if (!el) throw new Error(`missing ${text}`);
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - offset);
    },
    { sel, text, offset },
  );
};

const SHOTS = [
  { name: "p3_sin_bateria", url: "/planta?paso=2&cf=1" },
  { name: "p3_con_bateria", url: "/planta?paso=2" },
  { name: "p4_precio_capturado", url: "/historico", scene: false, after: scrollTo("h2", "Cuánto cobra cada MWh") },
  { name: "p5_operacion", url: "/operacion", scene: false },
  { name: "p5_ems", url: "/operacion", scene: false, after: scrollTo("h2", "Motor EMS sombra") },
  { name: "p6_registro", url: "/como-esta-hecho", scene: false, after: scrollTo("h2", "Registro completo") },
  { name: "p6_pvgis", url: "/como-esta-hecho", scene: false, after: scrollTo("h3", "Contraste anual de la FV") },
  { name: "p7_anexo", url: "/planta?anexo=red", wait: 4000 },
];

const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] });
for (const s of SHOTS) {
  if (ONLY.length && !ONLY.includes(s.name)) continue;
  const ctx = await browser.newContext({
    viewport: { width: 432, height: 540 },
    deviceScaleFactor: 5,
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
  console.log("capture", s.name);
  await ctx.close();
}
await browser.close();
