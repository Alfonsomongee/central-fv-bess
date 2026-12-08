#!/usr/bin/env node
// Falla si aparecen magnitudes de dominio escritas a mano en el código de la web
// (p. ej. "120 MW", '220 kV', 50.0 Hz). Esos valores deben venir del registro o de un run.
// Uso: node scripts/check-no-domain-literals.mjs [dir...]   (por defecto apps/web/src)
import { readdir, readFile, stat } from "node:fs/promises";
import { join, extname } from "node:path";

const roots = process.argv.slice(2);
if (roots.length === 0) roots.push("apps/web/src", "apps/web/e2e", "assets-src/generators", "packages/ui-tokens/src", "packages/units/src");
const EXT = new Set([".ts", ".tsx", ".js", ".jsx", ".vue", ".svelte", ".json"]);
const UNIT = String.raw`(?:MWh|MWp|MW|Mvar|MVA|kV|kWh|kVA|kW|Wp|kA|Hz|pu|°C|€/MWh|GWh|W/m²|km)`;
const RE = new RegExp(String.raw`(?<![\w.])\d+(?:[.,/]\d+)?\s?${UNIT}(?![\w/])`, "g");
const ALLOW = /check-no-domain-literals:\s*allow/;

async function* walk(dir) {
  let entries;
  try { entries = await readdir(dir); } catch { return; }
  for (const name of entries) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const p = join(dir, name);
    const s = await stat(p);
    if (s.isDirectory()) yield* walk(p);
    else if (EXT.has(extname(name))) yield p;
  }
}

let hits = 0;
let scanned = 0;
for (const root of roots) {
  try { await stat(root); } catch {
    console.log(`AVISO: ${root} no existe; no se ha revisado nada ahí.`);
    continue;
  }
  for await (const file of walk(root)) {
    scanned++;
    const lines = (await readFile(file, "utf8")).split("\n");
    lines.forEach((line, i) => {
      if (ALLOW.test(line) || /^\s*(\/\/|\/\*|\*)/.test(line)) return;
      const code = line.replace(/(^|[^:])\/\/.*$/, "$1");
      for (const m of code.matchAll(RE)) {
        hits++;
        console.error(`${file}:${i + 1}: literal de dominio "${m[0]}" → muévelo a data/registry/`);
      }
    });
  }
}
if (hits) { console.error(`\n${hits} literal(es) de dominio encontrados.`); process.exit(1); }
console.log(`OK: sin literales de dominio (${scanned} ficheros revisados; el motor Python lo cubre engine/tests/test_no_domain_literals.py).`);
