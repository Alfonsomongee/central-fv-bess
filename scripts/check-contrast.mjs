#!/usr/bin/env node
/**
 * Computes WCAG 2.1 contrast ratios for every text/surface and non-text UI colour pair in
 * `packages/ui-tokens/src/index.ts` plus attenuated text opacities in `apps/web/src/styles/`.
 * Fails with exit code 1 if any pair falls below WCAG AA (4.5:1 normal text, 3.0:1 UI graphics).
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tokensSrc = readFileSync(path.join(ROOT, "packages/ui-tokens/src/index.ts"), "utf8");
const stylesDir = path.join(ROOT, "apps/web/src/styles");
const cssSrc = readdirSync(stylesDir)
  .map((file) => readFileSync(path.join(stylesDir, file), "utf8"))
  .join("\n");

function extractBlock(source, declPattern) {
  const match = declPattern.exec(source);
  if (!match || !match[1]) throw new Error(`Missing block for ${declPattern}`);
  return match[1];
}

function extractHexProps(block) {
  const out = {};
  for (const m of block.matchAll(/(\w+)\s*:\s*"(#[0-9A-Fa-f]{6})"/g)) {
    out[m[1]] = m[2].toUpperCase();
  }
  return out;
}

function mixHex(a, b, t) {
  const ch = (hex, i) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
  const rgb = [0, 1, 2].map((i) => Math.round(ch(a, i) * t + ch(b, i) * (1 - t)));
  return `#${rgb.map((v) => v.toString(16).padStart(2, "0").toUpperCase()).join("")}`;
}

function compositeOver(fgHex, bgHex, alpha) {
  const ch = (hex, i) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
  const rgb = [0, 1, 2].map((i) => Math.round(ch(fgHex, i) * alpha + ch(bgHex, i) * (1 - alpha)));
  return `#${rgb.map((v) => v.toString(16).padStart(2, "0").toUpperCase()).join("")}`;
}

function relativeLuminance(hex) {
  const channels = [0, 1, 2].map((i) => {
    const c = parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(a, b) {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function parseCssOpacity(selectorRegex, name) {
  const match = selectorRegex.exec(cssSrc);
  if (!match || !match[1]) throw new Error(`Missing opacity for ${name} in apps/web/src/styles`);
  return Number(match[1]);
}

const neutral = extractHexProps(extractBlock(tokensSrc, /const neutral = \{([\s\S]*?)\} as const;/));
const alarm = extractHexProps(extractBlock(tokensSrc, /export const alarm = \{([\s\S]*?)\} as const;/));
const voltageLevel = extractHexProps(extractBlock(tokensSrc, /export const voltageLevel = \{([\s\S]*?)\} as const;/));
const sceneSky = extractHexProps(extractBlock(tokensSrc, /export const sceneSky = \{([\s\S]*?)\} as const;/));
const colorBlock = extractBlock(tokensSrc, /export const color = \{([\s\S]*?)\} as const;/);
const colorHex = extractHexProps(colorBlock);

const veilMatch = /veil:\s*"rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)"/.exec(colorBlock);
if (!veilMatch) throw new Error("Missing color.veil rgba() in packages/ui-tokens/src/index.ts");
const veilAlpha = Number(veilMatch[4]);

const crnMatch = /controlRoomNormal:\s*mix\(neutral\.textSecondary,\s*neutral\.surface,\s*([\d.]+)\)/.exec(colorBlock);
if (!crnMatch) throw new Error("Missing color.controlRoomNormal mix() in packages/ui-tokens/src/index.ts");
const controlRoomNormal = mixHex(neutral.textSecondary, neutral.surface, Number(crnMatch[1]));

const storyInactiveOpacity = parseCssOpacity(/\.story-section\s*\{[^}]*?\bopacity:\s*([\d.]+)\s*;/, ".story-section");
const metaEnginesOpacity = parseCssOpacity(/\.intro__meta-engines\s*\{[^}]*?\bopacity:\s*([\d.]+)\s*;/, ".intro__meta-engines");

const surfaces = {
  bg: neutral.bg,
  surface: neutral.surface,
  raised: neutral.raised,
  "veil(87% over sunlit #D8D7D5)": compositeOver(neutral.bg, "#D8D7D5", veilAlpha),
  [`veil(82% over sky ${sceneSky.horizonDay})`]: compositeOver(neutral.bg, sceneSky.horizonDay, 0.82),
};

const baseSurfaces = {
  bg: neutral.bg,
  surface: neutral.surface,
  raised: neutral.raised,
};

const checks = [];
function addCheck(label, fg, bg, minRatio, alpha = 1) {
  const effectiveFg = alpha < 1 ? compositeOver(fg, bg, alpha) : fg;
  const ratio = contrastRatio(effectiveFg, bg);
  checks.push({ label, fg, bg, alpha, ratio, minRatio, pass: ratio >= minRatio });
}

for (const [sName, sHex] of Object.entries(surfaces)) {
  addCheck(`textPrimary on ${sName}`, neutral.textPrimary, sHex, 4.5);
  addCheck(`textSecondary on ${sName}`, neutral.textSecondary, sHex, 4.5);
  addCheck(`.story-section(opacity ${storyInactiveOpacity}) textPrimary on ${sName}`, neutral.textPrimary, sHex, 4.5, storyInactiveOpacity);
  addCheck(`.story-section(opacity ${storyInactiveOpacity}) textSecondary on ${sName}`, neutral.textSecondary, sHex, 4.5, storyInactiveOpacity);
}

addCheck("inverted CTA bg on textPrimary", neutral.bg, neutral.textPrimary, 4.5);

for (const [aName, aHex] of Object.entries(alarm)) {
  for (const [sName, sHex] of Object.entries(baseSurfaces)) {
    addCheck(`alarm.${aName} on ${sName}`, aHex, sHex, 4.5);
  }
}

addCheck("controlRoomNormal on bg", controlRoomNormal, neutral.bg, 4.5);
addCheck("controlRoomNormal on surface", controlRoomNormal, neutral.surface, 4.5);
addCheck("controlRoomNormal on raised (UI/large)", controlRoomNormal, neutral.raised, 3.0);

for (const [sName, sHex] of Object.entries(baseSurfaces)) {
  addCheck(`battery on ${sName} (WCAG 1.4.11)`, colorHex.battery, sHex, 3.0);
  for (const [vName, vHex] of Object.entries(voltageLevel)) {
    addCheck(`voltageLevel.${vName} on ${sName} (WCAG 1.4.11)`, vHex, sHex, 3.0);
  }
}

for (const sName of ["bg", "surface", "veil(87% over sunlit #D8D7D5)"]) {
  addCheck(`.intro__meta-engines(opacity ${metaEnginesOpacity}) textSecondary on ${sName}`, neutral.textSecondary, surfaces[sName], 4.5, metaEnginesOpacity);
}

const failures = checks.filter((c) => !c.pass);
for (const c of checks) {
  const status = c.pass ? "PASS" : "FAIL";
  console.log(`${status}  ${c.ratio.toFixed(2).padStart(5, " ")}:1 (>= ${c.minRatio.toFixed(1)}:1)  ${c.label}`);
}

console.log(`\nContrast check: ${checks.length - failures.length}/${checks.length} pairs pass WCAG AA.`);
if (failures.length > 0) {
  console.error(`FAILED (${failures.length} pair(s) below WCAG threshold):`);
  for (const f of failures) {
    console.error(`  - ${f.label}: ${f.ratio.toFixed(2)}:1 < ${f.minRatio.toFixed(1)}:1`);
  }
  process.exit(1);
}
