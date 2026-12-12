#!/usr/bin/env node
// Checks the built bundle against apps/web/budget.json (run after `vite build`).
import { readdir, readFile, stat } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const root = new URL("..", import.meta.url);
const budget = JSON.parse(await readFile(new URL("budget.json", root), "utf8"));
const assets = fileURLToPath(new URL("dist/assets/", root));

try {
  await stat(assets);
} catch {
  console.error("check:budget: dist/assets no existe; ejecuta antes `pnpm build`.");
  process.exit(1);
}

// What index.html loads up front: the entry script, its modulepreloads and its stylesheets.
const html = await readFile(fileURLToPath(new URL("dist/index.html", root)), "utf8");
const initialNames = new Set(
  [...html.matchAll(/(?:src|href)="[^"]*\/assets\/([^"]+\.(?:js|css))"/g)].map((m) => m[1]),
);
if (initialNames.size === 0) {
  console.error("check:budget: index.html no enlaza ningún JS o CSS de dist/assets.");
  process.exit(1);
}

let initialGzip = 0;
let codeGzip = 0;
let fonts = 0;
for (const name of await readdir(assets)) {
  const bytes = await readFile(join(assets, name));
  const ext = extname(name);
  if (ext === ".js" || ext === ".css") {
    const gz = gzipSync(bytes, { level: 9 }).length;
    codeGzip += gz;
    if (initialNames.has(name)) initialGzip += gz;
  } else if (ext === ".woff2") fonts += bytes.length;
}

const kb = (b) => b / 1024;
const rows = [
  ["JS + CSS de entrada (gzip)", kb(initialGzip), budget.initial_js_css_gzip_kb],
  ["JS + CSS, todas las rutas (gzip)", kb(codeGzip), budget.all_js_css_gzip_kb],
  ["Fuentes woff2", kb(fonts), budget.fonts_woff2_kb],
];
let failed = false;
for (const [label, value, limit] of rows) {
  const ok = value <= limit;
  failed ||= !ok;
  console.log(`${ok ? "OK  " : "FALLA"} ${label}: ${value.toFixed(1)} kB de ${String(limit)} kB`);
}
if (failed) process.exit(1);
