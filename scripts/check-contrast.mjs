#!/usr/bin/env node
/**
 * Computes the WCAG 2.1 contrast of every pair of text or graphic and ground that `packages/ui-tokens` allows:
 * the wall, the painted plinth of each pigment, the alarms and the voltage levels. Fails if one is below AA
 * (4.5:1 for text, 3:1 for graphics that mean something on their own).
 */
import { alarm, color, inkOn, pigment, voltageLevel } from "../packages/ui-tokens/src/index.ts";

function relativeLuminance(hex) {
  const channels = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(a, b) {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT = 4.5;
const GRAPHIC = 3;
const walls = { bg: color.bg, surface: color.surface, raised: color.raised };
const checks = [];
const check = (label, ink, ground, least) => {
  const ratio = contrastRatio(ink, ground);
  checks.push({ label, ratio, least, pass: ratio >= least });
};

for (const [wall, ground] of Object.entries(walls)) {
  check(`textPrimary on ${wall}`, color.textPrimary, ground, TEXT);
  check(`textSecondary on ${wall}`, color.textSecondary, ground, TEXT);
  // Not required of a control that cannot be chosen; its label must still be read.
  check(`disabled on ${wall}`, color.disabled, ground, GRAPHIC);
  check(`controlRoomNormal on ${wall}`, color.controlRoomNormal, ground, GRAPHIC);
  // Ochre is lighter than this and is drawn with its edge.
  for (const name of ["battery", "night", "lost", "grid", "sunEdge"]) check(`${name} on ${wall}`, color[name], ground, GRAPHIC);
  for (const [name, hex] of Object.entries(alarm)) check(`alarm.${name} on ${wall}`, hex, ground, TEXT);
  for (const [name, hex] of Object.entries(voltageLevel)) check(`voltageLevel.${name} on ${wall}`, hex, ground, GRAPHIC);
}
for (const [name, ground] of Object.entries(pigment)) {
  check(`inkOn.${name}.text`, inkOn[name].text, ground, TEXT);
  check(`inkOn.${name}.soft`, inkOn[name].soft, ground, TEXT);
}

for (const c of checks) console.log(`${c.pass ? "PASS" : "FAIL"}  ${c.ratio.toFixed(2).padStart(5)}:1 (>= ${c.least.toFixed(1)}:1)  ${c.label}`);
const failures = checks.filter((c) => !c.pass);
console.log(`\nContrast check: ${checks.length - failures.length}/${checks.length} pairs pass WCAG AA.`);
if (failures.length > 0) process.exit(1);
