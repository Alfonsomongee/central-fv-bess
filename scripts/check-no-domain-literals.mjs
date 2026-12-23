#!/usr/bin/env node
// Falla si aparecen magnitudes de dominio escritas a mano en el código de la web: deben venir del
// registro o de un run. Busca cuatro formas:
//   - un número con su unidad ("120 MW", '220 kV'), también en textos y pruebas;
//   - los dos extremos numéricos de un eje (`range: [80, 102]`);
//   - un número dado al formateador (`formatQuantity(120, "MW")`);
//   - un número dado a un nombre que lleva su unidad (`accessMw: 120`, `soc_pct > 90`).
// El cero no es una cifra de dominio, ni lo es la escala de un porcentaje. Los datos grabados de las
// pruebas quedan fuera de las tres últimas. Una excepción se justifica en su línea:
// `check-no-domain-literals: allow (motivo)`.
// `apps/web/src/stage/look.ts` reúne los parámetros puramente visuales de la escena (ADR 0046): ninguno
// se enseña como cifra, así que solo se le busca la primera forma, la del número con su unidad.
// Uso: node scripts/check-no-domain-literals.mjs [dir...]
import { readdir, readFile, stat } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOTS = ["apps/web/src", "apps/web/e2e", "assets-src", "packages/ui-tokens/src", "packages/units/src"];
const EXT = new Set([".ts", ".tsx", ".js", ".jsx", ".json"]);
const ALLOW = /check-no-domain-literals:\s*allow \([^)]+\)/;
const COMMENT = /^\s*(\/\/|\/\*|\*)/;

const UNIT = String.raw`(?:MWh|MWp|MW|Mvar|MVA|kV|kWh|kVA|kW|Wp|kA|Hz|pu|°C|€/MWh|GWh|W/m²|km)`;
const QUANTITY = new RegExp(String.raw`(?<![\w.])\d+(?:[.,/]\d+)?\s?${UNIT}(?![\w/])`, "g");
/** En los textos, además: en el código, un «%» suele ser de CSS. */
const SHARE_OR_MONEY = /(?<![\w.,-])(\d+(?:[.,]\d+)?)\s?[%€](?![\w/])/g;

const NUMBER = String.raw`-?\d[\d_]*(?:\.\d+)?`;
const AXIS = new RegExp(String.raw`\b(?:range|domain)\s*:\s*\[\s*(${NUMBER})\s*,\s*(${NUMBER})\s*\]`, "g");
const FORMATTED = new RegExp(String.raw`\bformat(?:Quantity|Number)\(\s*(${NUMBER})`, "g");
const NAMED = new RegExp(
  String.raw`\b(?:\w+_(?:mw|mwh|mwp|mvar|mva|kv|pu|hz|c|pct|eur|km)|\w*[a-z](?:Mw|Mwh|Mwp|Mvar|Mva|Kv|Pu|Hz|Pct|Eur|Km)|[A-Z_]+_(?:MW|MWH|MWP|MVAR|MVA|KV|PU|HZ|C|PCT|EUR|KM))` +
    String.raw`\b["']?\s*(?::|={1,3}|!==?|[<>]=?)\s*(${NUMBER})(?![\w.])`,
  "g",
);
const SCALES = new Set(["0,1", "0,100"]);

/** Los literales de dominio de `text`, con su línea. */
export function domainLiterals(text, file) {
  const path = file.replaceAll("\\", "/");
  const recorded = path.includes("/e2e/") || /\.test\.\w+$/.test(path) || path.includes("/fixtures/") || path.endsWith("/stage/look.ts");
  const hits = [];
  text.split("\n").forEach((line, i) => {
    if (ALLOW.test(line) || COMMENT.test(line)) return;
    const code = line.replace(/(^|[^:])\/\/.*$/, "$1");
    const collect = (pattern, isValue = () => true) => {
      for (const m of code.matchAll(pattern)) if (isValue(m)) hits.push({ line: i + 1, text: m[0] });
    };
    const notZero = (m) => Number(m[1].replace(",", ".").replaceAll("_", "")) !== 0;
    collect(QUANTITY);
    if (path.endsWith(".json")) collect(SHARE_OR_MONEY, notZero);
    if (recorded) return;
    collect(AXIS, (m) => !SCALES.has(`${m[1]},${m[2]}`));
    collect(FORMATTED, notZero);
    collect(NAMED, notZero);
  });
  return hits;
}

async function* walk(dir) {
  for (const name of await readdir(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const p = join(dir, name);
    if ((await stat(p)).isDirectory()) yield* walk(p);
    else if (EXT.has(extname(name))) yield p;
  }
}

async function main(roots) {
  let hits = 0;
  let scanned = 0;
  for (const root of roots) {
    for await (const file of walk(root)) {
      scanned++;
      for (const { line, text } of domainLiterals(await readFile(file, "utf8"), file)) {
        hits++;
        console.error(`${file}:${line}: literal de dominio "${text}" → muévelo a data/registry/`);
      }
    }
  }
  if (hits) {
    console.error(`\n${hits} literal(es) de dominio encontrados.`);
    process.exit(1);
  }
  console.log(
    `OK: sin literales de dominio (${scanned} ficheros revisados; el motor Python lo cubre engine/tests/test_no_domain_literals.py).`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.length > 2 ? process.argv.slice(2) : ROOTS);
