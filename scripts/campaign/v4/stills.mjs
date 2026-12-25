#!/usr/bin/env node
/**
 * Campaign v4: captures of the production site for the presentation and the cover of the film.
 * Nothing is injected in the page. Usage: node scripts/campaign/v4/stills.mjs [name,...]
 */
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { REPO } from "../v3/style.mjs";

const require = createRequire(path.join(REPO, "apps/web/package.json"));
const { chromium } = require("@playwright/test");
const BASE = process.env.VEGA_SITE ?? "https://web-ekwi.vercel.app";
const OUT = path.join(REPO, "dist", "campaign", "v4", "stills");
const ONLY = (process.argv[2] ?? "").split(",").filter(Boolean);

/** `clip`: the element that is captured; without it, the whole window. */
const STILLS = [
  { name: "portada", url: "/", clip: ".scene canvas" },
  { name: "manana", url: "/planta?paso=1", clip: ".scene canvas" },
  { name: "bateria", url: "/planta?paso=2", clip: ".scene canvas" },
  { name: "recorte", url: "/planta?paso=2&plano=3", clip: ".scene canvas" },
  { name: "recorte_sin", url: "/planta?paso=2&plano=3&cf=1", clip: ".scene canvas" },
  { name: "noche", url: "/planta?paso=3", clip: ".scene canvas" },
  { name: "linea", url: "/planta?paso=3&plano=3", clip: ".scene canvas" },
  { name: "cierre", url: "/planta?paso=4", clip: ".scene canvas" },
  { name: "ano_campo", url: "/historico", clip: ".scene canvas" },
  { name: "ano_dibujo", url: "/historico", clip: ".tapestry" },
  { name: "hoy", url: "/operacion", size: { width: 1280, height: 900 } },
];

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ channel: "chromium", args: ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu"] });
const list = STILLS.filter((s) => ONLY.length === 0 || ONLY.includes(s.name));
const take = async (s) => {
  const context = await browser.newContext({
    viewport: s.size ?? { width: 1080, height: 1350 },
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
  });
  const page = await context.newPage();
  await page.goto(BASE + s.url, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".scene canvas[data-furnished]", { timeout: 60000 });
  await page.waitForTimeout(5000);
  const target = s.clip ? page.locator(s.clip).first() : page;
  await target.screenshot({ path: path.join(OUT, `${s.name}.jpg`), type: "jpeg", quality: 88 });
  console.log("still", s.name, s.clip ? JSON.stringify(await page.locator(s.clip).first().boundingBox()) : "");
  await context.close();
};
for (let i = 0; i < list.length; i += 3) await Promise.all(list.slice(i, i + 3).map(take));
await browser.close();
