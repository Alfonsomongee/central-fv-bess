/* global document, getComputedStyle, innerWidth, innerHeight -- measure() runs in the page */
// Style audit: reads computed styles from the DOM of every view and measures them.
// No screenshots. Writes scripts/audit/out/style.json and prints Markdown tables.
//
// Usage (repo root), with a production build served by `vite preview` on :4173:
//   pnpm.cmd --filter @vega/web build
//   node apps/web/node_modules/vite/bin/vite.js preview apps/web --host 127.0.0.1 --port 4173 &
//   node scripts/audit/audit_style.mjs [baseURL]
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const require = createRequire(join(root, "apps", "web", "package.json"));
const { chromium } = require("@playwright/test");

const BASE = process.argv[2] ?? "http://127.0.0.1:4173";
const VIEWS = [
  ["portada", "/"],
  ["paso1", "/planta?paso=1"],
  ["paso2", "/planta?paso=2"],
  ["paso4", "/planta?paso=4"],
  ["cierre", "/planta?paso=cierre"],
  ["hoy", "/operacion"],
  ["el-ano", "/historico"],
  ["como-esta-hecho", "/como-esta-hecho"],
];
const VIEWPORTS = [
  ["desktop", { width: 1440, height: 900 }],
  ["mobile", { width: 390, height: 844 }],
];

// Runs in the page. Pure DOM; no framework knowledge.
function measure() {
  const parse = (c) => {
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r, g, b, a };
  };
  const hex = ({ r, g, b }) => "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  const hsl = ({ r, g, b }) => {
    const [R, G, B] = [r / 255, g / 255, b / 255];
    const max = Math.max(R, G, B), min = Math.min(R, G, B), l = (max + min) / 2, d = max - min;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    let h = 0;
    if (d) h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
    return { h: (h * 60 + 360) % 360, s, l };
  };
  const lum = ({ r, g, b }) => {
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const contrast = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  const blend = (fg, bg) => ({
    r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1,
  });
  const visible = (el, cs) => {
    if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const inViewport = (el) => {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
  };
  // Effective background: first opaque-ish ancestor background; "scene" if a canvas is behind.
  const effBg = (el) => {
    let layers = [];
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const c = parse(getComputedStyle(n).backgroundColor);
      if (c && c.a > 0) {
        layers.push(c);
        if (c.a >= 0.99) break;
      }
      if (n.tagName === "HTML") break;
    }
    let base = { r: 255, g: 255, b: 255, a: 1 };
    const opaque = layers.length && layers[layers.length - 1].a >= 0.99;
    if (!opaque) {
      const canvas = document.querySelector("canvas");
      if (canvas && inViewport(canvas)) return { scene: true };
    }
    for (const l of layers.reverse()) base = blend(l, base);
    return base;
  };

  const all = [...document.querySelectorAll("body *")].filter((el) => !["SCRIPT", "STYLE", "CANVAS", "svg", "path", "line", "rect", "g", "text", "circle", "polyline", "tspan"].includes(el.tagName));
  const colors = { text: new Map(), bg: new Map(), border: new Map() };
  const add = (map, c) => c && c.a > 0 && map.set(hex(c), (map.get(hex(c)) ?? 0) + 1);
  const sizes = new Map(), weights = new Map(), stretches = new Map();
  const spacing = new Map();
  let borders = 0, shadows = 0, cardBgs = 0, radii = 0;
  const textRuns = [];
  const contrastFails = [];
  let contrastPairs = 0, overScene = 0;
  const attention = { bigText: 0, numbers: 0, colored: 0 };
  const uppercaseTracked = [];

  for (const el of all) {
    const cs = getComputedStyle(el);
    if (!visible(el, cs)) continue;
    const ownText = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim();
    const bgc = parse(cs.backgroundColor);
    add(colors.bg, bgc);
    for (const side of ["Top", "Right", "Bottom", "Left"]) {
      if (parseFloat(cs[`border${side}Width`]) > 0 && cs[`border${side}Style`] !== "none") add(colors.border, parse(cs[`border${side}Color`]));
    }
    const hasBorder = ["Top", "Right", "Bottom", "Left"].some((s) => parseFloat(cs[`border${s}Width`]) > 0 && cs[`border${s}Style`] !== "none");
    if (hasBorder) borders++;
    if (cs.boxShadow !== "none") shadows++;
    if (parseFloat(cs.borderTopLeftRadius) > 0) radii++;
    if (bgc && bgc.a > 0 && el.getBoundingClientRect().width < innerWidth * 0.9 && el.getBoundingClientRect().height > 40) cardBgs++;
    for (const p of ["marginTop", "marginBottom", "marginLeft", "marginRight", "paddingTop", "paddingBottom", "paddingLeft", "paddingRight", "rowGap", "columnGap"]) {
      const v = parseFloat(cs[p]);
      if (v > 0) spacing.set(v, (spacing.get(v) ?? 0) + 1);
    }
    if (!ownText) continue;
    const fc = parse(cs.color);
    add(colors.text, fc);
    const fs = parseFloat(cs.fontSize);
    sizes.set(fs, (sizes.get(fs) ?? 0) + 1);
    weights.set(cs.fontWeight, (weights.get(cs.fontWeight) ?? 0) + 1);
    stretches.set(cs.fontStretch, (stretches.get(cs.fontStretch) ?? 0) + 1);
    if (cs.textTransform === "uppercase" && parseFloat(cs.letterSpacing) > 0) uppercaseTracked.push(ownText.slice(0, 30));
    const bg = effBg(el);
    if (bg.scene) overScene++;
    else if (fc) {
      contrastPairs++;
      const ratio = contrast(blend(fc, bg), bg);
      const large = fs >= 24 || (fs >= 18.66 && Number(cs.fontWeight) >= 700);
      if (ratio < (large ? 3 : 4.5)) contrastFails.push({ text: ownText.slice(0, 40), fg: hex(fc), bg: hex(bg), ratio: +ratio.toFixed(2), fs });
    }
    if (inViewport(el)) {
      if (fs > 18) attention.bigText++;
      if (/\d/.test(ownText) && /^[\s\d.,:%+−\-–€$/a-zA-Z³²·]*$/.test(ownText) && ownText.replace(/\D/g, "").length >= 1 && ownText.length <= 24) attention.numbers++;
      if (fc && hsl(fc).s > 0.25 && hsl(fc).l > 0.1 && hsl(fc).l < 0.9) attention.colored++;
      else if (bgc && bgc.a > 0.3 && hsl(bgc).s > 0.25 && hsl(bgc).l > 0.1 && hsl(bgc).l < 0.9) attention.colored++;
    }
    if (["P", "LI", "DD"].includes(el.tagName) && ownText.length > 80) {
      const lh = parseFloat(cs.lineHeight) || fs * 1.4;
      const lines = Math.max(1, Math.round(el.getBoundingClientRect().height / lh));
      textRuns.push(Math.round(el.textContent.trim().length / lines));
    }
  }
  const toObj = (m) => Object.fromEntries([...m.entries()].sort((a, b) => b[1] - a[1]));
  const allColors = new Map();
  for (const m of Object.values(colors)) for (const [k, v] of m) allColors.set(k, (allColors.get(k) ?? 0) + v);
  const hueGroups = {};
  let satSum = 0, satN = 0, neutrals = 0;
  for (const [h, n] of allColors) {
    const c = { r: parseInt(h.slice(1, 3), 16), g: parseInt(h.slice(3, 5), 16), b: parseInt(h.slice(5, 7), 16) };
    const { h: hue, s, l } = hsl(c);
    const chroma = s * (1 - Math.abs(2 * l - 1));
    const key = chroma < 0.06 ? "neutral" : `${Math.round(hue / 30) * 30 % 360}°`;
    if (key === "neutral") neutrals++;
    hueGroups[key] = (hueGroups[key] ?? 0) + 1;
    satSum += s * n;
    satN += n;
  }
  const spacingVals = [...spacing.keys()];
  return {
    colors: { text: colors.text.size, bg: colors.bg.size, border: colors.border.size, distinct: allColors.size, neutrals, hueGroups, meanSaturation: +(satSum / satN).toFixed(3), list: toObj(allColors) },
    fontSizes: toObj(sizes), fontWeights: toObj(weights), fontStretches: toObj(stretches),
    spacing: { distinct: spacingVals.length, offGrid4: spacingVals.filter((v) => Math.abs(v / 4 - Math.round(v / 4)) > 0.01).length, offGrid8: spacingVals.filter((v) => Math.abs(v / 8 - Math.round(v / 8)) > 0.01).length, values: spacingVals.sort((a, b) => a - b) },
    boxes: { borders, shadows, cardBgs, radii },
    lineLength: textRuns.length ? { n: textRuns.length, max: Math.max(...textRuns), median: textRuns.sort((a, b) => a - b)[Math.floor(textRuns.length / 2)] } : null,
    contrast: { pairs: contrastPairs, fails: contrastFails.length, overScene, worst: contrastFails.sort((a, b) => a.ratio - b.ratio).slice(0, 5) },
    attention,
    uppercaseTracked: uppercaseTracked.slice(0, 8),
  };
}

const browser = await chromium.launch({ args: ["--enable-webgl", "--ignore-gpu-blocklist"] });
const results = {};
for (const [vpName, vp] of VIEWPORTS) {
  const ctx = await browser.newContext({ viewport: vp, locale: "es-ES", timezoneId: "Europe/Madrid", reducedMotion: "reduce" });
  for (const [name, path] of VIEWS) {
    const page = await ctx.newPage();
    await page.goto(BASE + path, { waitUntil: "networkidle", timeout: 90_000 }).catch(() => {});
    await page.waitForTimeout(2500);
    results[`${name}@${vpName}`] = await page.evaluate(measure);
    await page.close();
  }
  await ctx.close();
}
await browser.close();

const out = join(here, "out");
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "style.json"), JSON.stringify(results, null, 1));

const keys = (o) => Object.keys(o).length;
console.log("| vista | colores (txt/fondo/borde) | grupos de tono | saturación media | tamaños | pesos | anchuras | espaciados (fuera de 4 / 8 px) | bordes | sombras | fondos de bloque | radios | línea (mediana/máx) | contraste < AA | textos sobre escena | >18 px | cifras | con color |");
console.log("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|");
for (const [k, r] of Object.entries(results)) {
  console.log(`| ${k} | ${r.colors.distinct} (${r.colors.text}/${r.colors.bg}/${r.colors.border}) | ${keys(r.colors.hueGroups)} | ${r.colors.meanSaturation} | ${keys(r.fontSizes)} | ${keys(r.fontWeights)} | ${keys(r.fontStretches)} | ${r.spacing.distinct} (${r.spacing.offGrid4} / ${r.spacing.offGrid8}) | ${r.boxes.borders} | ${r.boxes.shadows} | ${r.boxes.cardBgs} | ${r.boxes.radii} | ${r.lineLength ? `${r.lineLength.median}/${r.lineLength.max}` : "—"} | ${r.contrast.fails}/${r.contrast.pairs} | ${r.contrast.overScene} | ${r.attention.bigText} | ${r.attention.numbers} | ${r.attention.colored} |`);
}
