#!/usr/bin/env node
// Checks the built site against apps/web/budget.json (run after `vite build`).
import { readdir, readFile, stat } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const root = new URL("..", import.meta.url);
const dist = new URL("dist/", root);
const budget = JSON.parse(await readFile(new URL("budget.json", root), "utf8"));

/** Code that only a page with the scene asks for. */
const SCENE_CODE = /^assets\/(three|PlantStage|YearStage|basis_transcoder)-[^/]*\.(js|wasm)$/;
/** Pictures of the cover (`src/cover/frameList.ts`): a visit asks for one of the two shapes. */
const COVER = /^media\/cover\/(tall|wide)(\.webp|-(\d)\.bin)$/;
/** What the scene waits for before its first picture (`src/stage/assets.ts`): the interior is asked for later. */
const FIRST_PICTURE = /^(assets\/equipment\/(?!bess-cutaway)[^/]*\.glb|place\/(terrain|horizon)\.[a-z]+)$/;

let files;
try {
  await stat(new URL("assets/", dist));
  files = (await readdir(dist, { recursive: true, withFileTypes: true }))
    .filter((f) => f.isFile())
    .map((f) => relative(fileURLToPath(dist), join(f.parentPath, f.name)).replaceAll("\\", "/"));
} catch (e) {
  if (e.code !== "ENOENT") throw e;
  console.error("check:budget: dist/assets no existe; ejecuta antes `pnpm build`.");
  process.exit(1);
}

// What index.html loads up front: the entry script, its modulepreloads and its stylesheets.
const html = await readFile(new URL("index.html", dist), "utf8");
const initialNames = new Set([...html.matchAll(/(?:src|href)="[^"]*\/(assets\/[^"/]+\.(?:js|css))"/g)].map((m) => m[1]));
if (initialNames.size === 0) {
  console.error("check:budget: index.html no enlaza ningún JS o CSS de dist/assets.");
  process.exit(1);
}

const sums = { initial: 0, pages: 0, scene: 0, fonts: 0, first: 0, place: 0 };
const cover = { tall: { start: 0, all: 0 }, wide: { start: 0, all: 0 } };
for (const name of files) {
  const url = new URL(name, dist);
  if (/^assets\/[^/]+\.(js|css|wasm)$/.test(name)) {
    const size = gzipSync(await readFile(url), { level: 9 }).length;
    if (initialNames.has(name)) sums.initial += size;
    sums[SCENE_CODE.test(name) ? "scene" : "pages"] += size;
  } else {
    const { size } = await stat(url);
    if (name.endsWith(".woff2")) sums.fonts += size;
    if (FIRST_PICTURE.test(name)) sums.first += size;
    const [, shape, , pack] = COVER.exec(name) ?? [];
    if (shape) {
      cover[shape].all += size;
      if (pack === undefined || pack === "0") cover[shape].start += size;
    }
    if (name.startsWith("assets/equipment/") || name.startsWith("place/")) sums.place += size;
  }
}
if ([...initialNames].some((name) => SCENE_CODE.test(name))) {
  console.error("check:budget: index.html carga código de la escena de entrada.");
  process.exit(1);
}

const kB = 1000;
const MB = 1000 * kB;
const first = sums.initial + sums.scene + sums.fonts + sums.first;
const rows = [
  ["JS + CSS de entrada, sin la escena (gzip)", sums.initial, budget.initial_js_css_gzip_kb, kB, "kB"],
  ["JS + CSS de todas las páginas, sin la escena (gzip)", sums.pages, budget.pages_js_css_gzip_kb, kB, "kB"],
  ["Código de la escena (gzip)", sums.scene, budget.scene_code_gzip_kb, kB, "kB"],
  ["Fuentes woff2", sums.fonts, budget.fonts_woff2_kb, kB, "kB"],
  ["Hasta la primera imagen de la escena", first, budget.first_picture_mb, MB, "MB"],
  ["Modelos, terreno y texturas, todo", sums.place, budget.scene_files_mb, MB, "MB"],
  ["Portada: imagen y primer paquete de fotogramas", Math.max(cover.tall.start, cover.wide.start), budget.cover_start_mb, MB, "MB"],
  ["Portada: todos los fotogramas de un formato", Math.max(cover.tall.all, cover.wide.all), budget.cover_pictures_mb, MB, "MB"],
];
let failed = false;
for (const [label, bytes, limit, unit, name] of rows) {
  const ok = Number.isFinite(limit) && bytes <= limit * unit;
  failed ||= !ok;
  console.log(`${ok ? "OK  " : "FALLA"} ${label}: ${(bytes / unit).toFixed(1)} ${name} de ${String(limit)} ${name}`);
}
if (failed) process.exit(1);
