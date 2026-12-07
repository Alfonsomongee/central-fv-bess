#!/usr/bin/env node
// Extrae los datos de la v0 publicada (HTML único compilado con Vite) a data/legacy/.
// Uso: node scripts/extract-legacy.mjs [url]
// Requiere Node >= 20 (fetch nativo). Sin dependencias.
//
// Estrategia: el bundle está minificado, así que los nombres de variable no son estables.
// Se buscan todos los literales `X={...}` / `X=[...]`, se evalúan en un contexto aislado (node:vm)
// y se clasifican por su FORMA (claves características), no por su nombre.
// La lista de equipos se construye en runtime con una función; se localiza por el patrón
// `const A=F(),B=new Map(A.map(` y se ejecuta esa función aislada.

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import vm from "node:vm";

const BASES = [
  process.argv[2],
  "https://central-fv-bess-4gj9uw0hz-aphmonge-3287s-projects.vercel.app", // despliegue fijado 2026-12-02
  "https://central-fv-bess.vercel.app",
].filter(Boolean);

const OUT = join(process.cwd(), "data", "legacy");

const SIGNATURES = {
  meta: (v) => isObj(v) && "plantName" in v,
  plant_pv: (v) => isObj(v) && "dc_power_mwp" in v,
  bess: (v) => isObj(v) && "blocks_count" in v,
  substation: (v) => isObj(v) && "poi_limit_mw" in v,
  system: (v) => isObj(v) && "system_inertia_h_default_s" in v,
  gfm_spec_ree: (v) => isObj(v) && "xeff_default_pu" in v,
  market_context: (v) => isObj(v) && "es_bess_installed_2025" in v,
  regulation: (v) => isObj(v) && "rd_1183_2020" in v,
  scenarios: (v) => isObj(v) && isObj(v.M1) && "titleEs" in v.M1,
  scenario_equipment: (v) => isObj(v) && Array.isArray(v.M1) && typeof v.M1[0] === "string",
  glossary: (v) => Array.isArray(v) && v.length > 10 && isObj(v[0]) && "defEs" in v[0],
  ui_strings: (v) => isObj(v) && isObj(v.es) && isObj(v.en) && Object.keys(v.es).length > 20,
  pv_layout: (v) => Array.isArray(v) && isObj(v[0]) && "mvpsId" in v[0],
  build_team: (v) => Array.isArray(v) && isObj(v[0]) && "codeLines" in v[0],
};

function isObj(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

// Devuelve el literal balanceado que empieza en `start` ('{' o '['), respetando cadenas.
function grabBalanced(src, start) {
  let depth = 0;
  let quote = null;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (c === "\\") { i++; continue; }
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") { quote = c; continue; }
    if (c === "{" || c === "[") depth++;
    else if (c === "}" || c === "]") {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  return null;
}

const SANDBOX = vm.createContext(Object.create(null));

function safeEval(code) {
  try {
    return vm.runInContext(`(${code})`, SANDBOX, { timeout: 1000 });
  } catch {
    return undefined;
  }
}

async function fetchText(url) {
  const r = await fetch(url, { redirect: "follow" });
  if (!r.ok) throw new Error(`${url} → HTTP ${r.status}`);
  return r.text();
}

async function main() {
  let html, base;
  for (const b of BASES) {
    try { html = await fetchText(b + "/"); base = b; break; }
    catch (e) { console.warn(`No accesible: ${e.message}`); }
  }
  if (!html) throw new Error("No se pudo descargar la v0 desde ninguna URL.");
  console.log(`Descargado ${base} (${(html.length / 1e6).toFixed(2)} MB)`);

  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const src = scripts.join("\n");

  const found = {};
  const re = /([A-Za-z_$][\w$]*)=([{[])/g;
  let m;
  while ((m = re.exec(src))) {
    const litStart = m.index + m[1].length + 1;
    const lit = grabBalanced(src, litStart);
    if (!lit || lit.length > 500_000) continue;
    if (!/[:"]/.test(lit.slice(0, 200))) continue;
    const v = safeEval(lit);
    if (v === undefined) continue;
    for (const [key, test] of Object.entries(SIGNATURES)) {
      if (!found[key] && test(v)) found[key] = v;
    }
  }

  // Equipos: `const dc=Yf(),da=new Map(dc.map(` → localizar `function Yf(` y ejecutarla.
  const eqCall = src.match(/const (\w+)=(\w+)\(\),\w+=new Map\(\1\.map\(/);
  if (eqCall) {
    const fname = eqCall[2];
    const fStart = src.indexOf(`function ${fname}(`);
    const fEnd = src.indexOf(eqCall[0], fStart);
    if (fStart >= 0 && fEnd > fStart) {
      const fn = safeEval(src.slice(fStart, fEnd));
      try { found.equipment = typeof fn === "function" ? fn() : undefined; } catch { /* ignore */ }
    }
  }

  const expected = [...Object.keys(SIGNATURES), "equipment"];
  const missing = expected.filter((k) => !found[k]);

  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, "index.html"), html);
  for (const [k, v] of Object.entries(found)) {
    await writeFile(join(OUT, `${k}.json`), JSON.stringify(v, null, 2) + "\n");
  }
  try {
    const svg = await fetchText(base + "/qa/unifilar.svg");
    await writeFile(join(OUT, "unifilar.svg"), svg);
  } catch (e) { console.warn(`unifilar.svg: ${e.message}`); }

  const manifest = {
    source: base,
    extracted_at: new Date().toISOString(),
    html_bytes: html.length,
    counts: Object.fromEntries(
      Object.entries(found).map(([k, v]) => [k, Array.isArray(v) ? v.length : Object.keys(v).length]),
    ),
    missing,
  };
  await writeFile(join(OUT, "MANIFEST.json"), JSON.stringify(manifest, null, 2) + "\n");

  console.table(manifest.counts);
  // Conteos esperados según la extracción hecha en el navegador el 2026-12-07.
  const EXPECT = { equipment: 72, glossary: 71, scenarios: 12, gfm_spec_ree: 21, bess: 18 };
  for (const [k, n] of Object.entries(EXPECT)) {
    if (manifest.counts[k] !== n) console.warn(`⚠ ${k}: esperado ${n}, obtenido ${manifest.counts[k]}`);
  }
  if (missing.length) {
    console.error(`Faltan bloques: ${missing.join(", ")}`);
    process.exit(1);
  }
  console.log(`OK → ${OUT}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
