/**
 * Campaign v3 — one visual system for video overlays, the presentation PDF and the post images
 * (docs/campaign/v3/PLAN.md §2). Fonts are the self-hosted Inter and JetBrains Mono (SIL OFL 1.1).
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const FONTS = path.join(REPO, "scripts", "campaign", "fonts");

export const C = {
  bg: "#0A0A0C",
  surface: "#141417",
  border: "rgba(255,255,255,0.08)",
  text: "#F5F5F7",
  text2: "#A1A1A6",
  text3: "#6E6E73",
  green: "#88C888",
  amber: "#FF9F0A",
  red: "#FF453A",
};

/** Base CSS: fonts, colours, tabular figures. `scale` multiplies every size given in `px()`. */
export function baseCss() {
  const inter = pathToFileURL(path.join(FONTS, "inter-latin-wght-normal.woff2")).href;
  const mono = pathToFileURL(path.join(FONTS, "jetbrains-mono-latin-wght-normal.woff2")).href;
  return `
@font-face { font-family: "Inter"; src: url("${inter}") format("woff2"); font-weight: 100 900; }
@font-face { font-family: "JetBrains Mono"; src: url("${mono}") format("woff2"); font-weight: 100 800; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { background: ${C.bg}; color: ${C.text}; }
body { font-family: "Inter", sans-serif; font-feature-settings: "tnum" 1, "cv11" 1; font-variant-numeric: tabular-nums;
  -webkit-font-smoothing: antialiased; text-rendering: geometricPrecision; }
.mono { font-family: "JetBrains Mono", monospace; font-feature-settings: "zero" 1; font-variant-ligatures: none; }
.t2 { color: ${C.text2}; } .t3 { color: ${C.text3}; } .green { color: ${C.green}; }
.dot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; vertical-align: middle; }
`;
}

/** Writes an HTML document to a temp file (file:// origin, so the fonts load) and returns its URL. */
export async function htmlFile(name, html) {
  const dir = path.join(REPO, "dist", "campaign", "v3", ".html");
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, `${name}.html`);
  await writeFile(file, html, "utf8");
  return pathToFileURL(file).href;
}

/** Spanish number format with the typographic minus. */
export function es(n, digits = 0) {
  return new Intl.NumberFormat("es-ES", { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: "always" })
    .format(n)
    .replace("-", "\u2212");
}

/** Narrow no-break space between a number and its unit, as on the site. */
export const NB = "\u202F";
