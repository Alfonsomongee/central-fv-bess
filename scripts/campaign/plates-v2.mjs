/**
 * Apple-minimalist plates, labels, subtitles, and covers for Vega del Guadiana v2 promo video.
 * Palette and typography strictly match the v1.2 PDF carousel (`scripts/campaign/carousel.mjs`):
 * #0A0A0C canvas, #141417 secondary surface, 1 px rgba(255,255,255,0.08) hairlines,
 * single BESS accent #88C888, sober #FF9F0A dot for xfail limits, Inter + JetBrains Mono (SIL OFL 1.1).
 */

import { clamp01, easeOutCubic, progress } from "./easing.mjs";

export const V2 = {
  bg: "#0A0A0C",
  surface: "#141417",
  line: "rgba(255, 255, 255, 0.08)",
  lineStrong: "rgba(255, 255, 255, 0.16)",
  text: "#F5F5F7",
  secondary: "#A1A1A6",
  tertiary: "#6E6E73",
  accent: "#88C888",
  amber: "#FF9F0A",
};

function esc(s) {
  return String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function fontFaces(interUrl, monoUrl) {
  return `
  @font-face {
    font-family: "Inter";
    src: url("${interUrl}") format("woff2");
    font-weight: 100 900;
    font-style: normal;
    font-display: block;
  }
  @font-face {
    font-family: "JetBrains Mono";
    src: url("${monoUrl}") format("woff2");
    font-weight: 100 800;
    font-style: normal;
    font-display: block;
  }`;
}

const EASING_INLINE = `
const clamp01 = ${clamp01.toString()};
const progress = ${progress.toString()};
const easeOutCubic = ${easeOutCubic.toString()};
`;

/** B7 — Single graphic plate: hourly workflow, 834 CI tests, 2 open xfail limits. */
export function b7PlateHtml({ interUrl, monoUrl, width, height, dailyRuns, duration }) {
  const isPortrait = height > width;
  const totalRuns = dailyRuns?.total_runs ?? 25;
  const successRate = Math.round(dailyRuns?.success_rate_pct ?? 88);
  const padX = isPortrait ? 80 : 128;
  const padY = isPortrait ? 110 : 96;

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<style>
  ${fontFaces(interUrl, monoUrl)}
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${width}px;
    height: ${height}px;
    overflow: hidden;
    background: ${V2.bg};
    color: ${V2.text};
    font-family: "Inter", "Segoe UI", system-ui, sans-serif;
    font-variant-numeric: tabular-nums;
    -webkit-font-smoothing: antialiased;
  }
  .wrap {
    width: 100%;
    height: 100%;
    padding: 96px ${padX}px;
    display: flex;
    flex-direction: column;
    justify-content: center;
  }
  .kicker {
    font-family: "JetBrains Mono", monospace;
    font-size: ${isPortrait ? 15 : 14}px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: ${V2.accent};
    margin-bottom: ${isPortrait ? 18 : 14}px;
  }
  .title {
    font-size: ${isPortrait ? 52 : 54}px;
    font-weight: 600;
    letter-spacing: -0.025em;
    line-height: 1.08;
    color: ${V2.text};
    margin-bottom: ${isPortrait ? 56 : 52}px;
  }
  .grid {
    display: flex;
    flex-direction: ${isPortrait ? "column" : "row"};
    border-top: 1px solid ${V2.line};
    border-bottom: 1px solid ${V2.line};
  }
  .cell {
    flex: 1;
    padding: ${isPortrait ? "34px 0" : "36px 38px 36px 0"};
    opacity: 0;
    transform: translateY(16px);
  }
  ${
    isPortrait
      ? `.cell + .cell { border-top: 1px solid ${V2.line}; }`
      : `.cell + .cell { border-left: 1px solid ${V2.line}; padding-left: 42px; padding-right: 0; }`
  }
  .cell-label {
    font-family: "JetBrains Mono", monospace;
    font-size: 13px;
    letter-spacing: 0.07em;
    text-transform: uppercase;
    color: ${V2.tertiary};
    margin-bottom: 14px;
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex-shrink: 0;
  }
  .big {
    font-size: ${isPortrait ? 54 : 58}px;
    font-weight: 600;
    letter-spacing: -0.03em;
    line-height: 1.05;
    color: ${V2.text};
    margin-bottom: 12px;
  }
  .big.accent { color: ${V2.accent}; }
  .sub {
    font-size: ${isPortrait ? 21 : 20}px;
    line-height: 1.44;
    color: ${V2.secondary};
  }
  .mono {
    font-family: "JetBrains Mono", monospace;
    font-size: ${isPortrait ? 18 : 17}px;
    color: ${V2.text};
    font-feature-settings: "zero" 1;
  }
  .meta-foot {
    margin-top: ${isPortrait ? 32 : 34}px;
    font-family: "JetBrains Mono", monospace;
    font-size: 14px;
    color: ${V2.tertiary};
    letter-spacing: 0.03em;
    opacity: 0;
  }
</style>
</head>
<body>
  <div class="wrap">
    <div class="kicker" id="k">Operación y verificación</div>
    <h1 class="title" id="t">Actualización horaria y pruebas en CI</h1>
    <div class="grid">
      <div class="cell" id="c1">
        <div class="cell-label"><span class="dot" style="background:${V2.accent};"></span>daily-run.yml · cron 25 * * * *</div>
        <div class="big accent">Cada hora</div>
        <p class="sub">${totalRuns} ejecuciones en GitHub Actions (${successRate} % éxito) publicando ayer, hoy y mañana.</p>
      </div>
      <div class="cell" id="c2">
        <div class="cell-label"><span class="dot" style="background:${V2.accent};"></span>Integración continua</div>
        <div class="big"><span id="n834">834</span> pruebas</div>
        <p class="sub"><span class="mono">372</span> motor Python · <span class="mono">359</span> Vitest · <span class="mono">103</span> Playwright · <span class="mono">0</span> literales en <span class="mono">180</span> ficheros.</p>
      </div>
      <div class="cell" id="c3">
        <div class="cell-label"><span class="dot" style="background:${V2.amber};"></span>Límites declarados</div>
        <div class="big">2 <span style="font-size:${isPortrait ? 30 : 32}px; font-weight:500; color:${V2.secondary};">xfail</span></div>
        <p class="sub">PVGIS anual <span class="mono">+3,57 %</span> (&gt; 3,0 %) y hueco GFM sin limitador (<span class="mono">REGF2</span>).</p>
      </div>
    </div>
    <div class="meta-foot" id="f">CI 50509891758 · docs/MODEL_CARD.md · ADR 0030</div>
  </div>
<script>
${EASING_INLINE}
const dur = ${JSON.stringify(duration)};
window.__setTime = (t) => {
  const k = document.getElementById("k");
  const title = document.getElementById("t");
  const c1 = document.getElementById("c1");
  const c2 = document.getElementById("c2");
  const c3 = document.getElementById("c3");
  const f = document.getElementById("f");
  const n834 = document.getElementById("n834");

  const pk = easeOutCubic(progress(t, 0.0, 0.45));
  k.style.opacity = pk;
  title.style.opacity = pk;
  title.style.transform = "translateY(" + (1 - pk) * 12 + "px)";

  const p1 = easeOutCubic(progress(t, 0.15, 0.70));
  c1.style.opacity = p1;
  c1.style.transform = "translateY(" + (1 - p1) * 16 + "px)";

  const p2 = easeOutCubic(progress(t, Math.min(2.0, dur * 0.28), Math.min(2.6, dur * 0.38)));
  c2.style.opacity = p2;
  c2.style.transform = "translateY(" + (1 - p2) * 16 + "px)";
  n834.textContent = String(Math.round(834 * p2));

  const p3 = easeOutCubic(progress(t, Math.min(4.8, dur * 0.66), Math.min(5.35, dur * 0.76)));
  c3.style.opacity = p3;
  c3.style.transform = "translateY(" + (1 - p3) * 16 + "px)";

  f.style.opacity = p3;
};
window.__setTime(0);
</script>
</body>
</html>`;
}

/** B8 — Sober Apple-minimalist closing lockup. */
export function b8ClosingHtml({ interUrl, monoUrl, width, height, bgDataUrl, duration }) {
  const isPortrait = height > width;
  const padX = isPortrait ? 84 : 140;

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<style>
  ${fontFaces(interUrl, monoUrl)}
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${width}px;
    height: ${height}px;
    overflow: hidden;
    background: ${V2.bg};
    color: ${V2.text};
    font-family: "Inter", "Segoe UI", system-ui, sans-serif;
    font-variant-numeric: tabular-nums;
    -webkit-font-smoothing: antialiased;
  }
  .bg-img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0.16;
    filter: saturate(0.75);
  }
  .bg-scrim {
    position: absolute;
    inset: 0;
    background: radial-gradient(circle at 50% 44%, rgba(10,10,12,0.58) 0%, rgba(10,10,12,0.94) 76%, rgba(10,10,12,0.99) 100%);
  }
  .wrap {
    position: relative;
    z-index: 2;
    width: 100%;
    height: 100%;
    padding: 96px ${padX}px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: ${isPortrait ? "flex-start" : "center"};
    text-align: ${isPortrait ? "left" : "center"};
  }
  .eyebrow {
    font-family: "JetBrains Mono", monospace;
    font-size: 15px;
    letter-spacing: 0.08em;
    color: ${V2.accent};
    margin-bottom: 22px;
  }
  h1 {
    font-size: ${isPortrait ? 68 : 76}px;
    font-weight: 600;
    letter-spacing: -0.035em;
    line-height: 1.04;
    color: ${V2.text};
    margin-bottom: 20px;
  }
  .desc {
    font-size: ${isPortrait ? 26 : 28}px;
    font-weight: 400;
    line-height: 1.4;
    color: ${V2.secondary};
    margin-bottom: 44px;
  }
  .hr {
    width: ${isPortrait ? "100%" : "640px"};
    height: 1px;
    background: ${V2.lineStrong};
    margin-bottom: 34px;
  }
  .url {
    font-size: ${isPortrait ? 32 : 34}px;
    font-weight: 600;
    letter-spacing: -0.02em;
    color: ${V2.text};
    margin-bottom: 14px;
  }
  .repo {
    font-family: "JetBrains Mono", monospace;
    font-size: ${isPortrait ? 20 : 19}px;
    color: ${V2.secondary};
    margin-bottom: 12px;
  }
  .doi {
    font-family: "JetBrains Mono", monospace;
    font-size: ${isPortrait ? 16 : 15}px;
    color: ${V2.tertiary};
  }
  .fade {
    position: absolute;
    inset: 0;
    z-index: 10;
    background: ${V2.bg};
    opacity: 0;
    pointer-events: none;
  }
</style>
</head>
<body>
  ${bgDataUrl ? `<img class="bg-img" src="${bgDataUrl}" alt="" />` : ""}
  <div class="bg-scrim"></div>
  <div class="wrap" id="wrap">
    <div class="eyebrow">SIMULADOR HÍBRIDO AUDITABLE · V1.2</div>
    <h1>Vega del Guadiana</h1>
    <p class="desc">Planta ficticia. Datos y cálculos reales.</p>
    <div class="hr"></div>
    <div class="url">web-ekwi.vercel.app</div>
    <div class="repo">github.com/Alfonsomongee/central-fv-bess</div>
    <div class="doi">DOI 10.5281/zenodo.25417452 · Apache-2.0 / CC BY 4.0</div>
  </div>
  <div class="fade" id="fade"></div>
<script>
${EASING_INLINE}
const dur = ${JSON.stringify(duration)};
window.__setTime = (t) => {
  const pin = easeOutCubic(progress(t, 0.0, 0.55));
  const wrap = document.getElementById("wrap");
  wrap.style.opacity = pin;
  wrap.style.transform = "translateY(" + (1 - pin) * 14 + "px)";
  const pout = progress(t, Math.max(0, dur - 0.35), dur);
  document.getElementById("fade").style.opacity = pout;
};
window.__setTime(0);
</script>
</body>
</html>`;
}

/** Single minimal upper label (dedicated matte for "stage", subtle scrim for "overlay"). */
export function topLabelV2Html({ interUrl, monoUrl, width, height, tag, headline, variant = "stage" }) {
  const isPortrait = height > width;

  if (variant === "overlay") {
    const padX = isPortrait ? 56 : 84;
    const padTop = isPortrait ? 52 : 40;
    return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<style>
  ${fontFaces(interUrl, monoUrl)}
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${width}px;
    height: ${height}px;
    overflow: hidden;
    background: transparent;
    font-family: "Inter", "Segoe UI", system-ui, sans-serif;
    font-variant-numeric: tabular-nums;
    -webkit-font-smoothing: antialiased;
  }
  .scrim {
    position: absolute;
    left: 0;
    right: 0;
    top: 0;
    height: ${isPortrait ? 210 : 160}px;
    background: linear-gradient(180deg, rgba(10,10,12,0.82) 0%, rgba(10,10,12,0.44) 58%, rgba(10,10,12,0) 100%);
    padding: ${padTop}px ${padX}px 0 ${padX}px;
  }
  .tag {
    font-family: "JetBrains Mono", monospace;
    font-size: ${isPortrait ? 14 : 13}px;
    font-weight: 500;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: ${V2.accent};
    margin-bottom: 8px;
  }
  .headline {
    font-size: ${isPortrait ? 34 : 32}px;
    font-weight: 600;
    letter-spacing: -0.025em;
    line-height: 1.12;
    color: ${V2.text};
    text-shadow: 0 1px 10px rgba(0, 0, 0, 0.45);
    white-space: nowrap;
  }
</style>
</head>
<body>
  <div class="scrim">
    <div class="tag">${esc(tag)}</div>
    <div class="headline">${esc(headline)}</div>
  </div>
</body>
</html>`;
  }

  const sideX = isPortrait ? 40 : 152;
  const headerH = isPortrait ? 184 : 112;
  const padTop = isPortrait ? 50 : 26;

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<style>
  ${fontFaces(interUrl, monoUrl)}
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${width}px;
    height: ${height}px;
    overflow: hidden;
    background: transparent;
    font-family: "Inter", "Segoe UI", system-ui, sans-serif;
    font-variant-numeric: tabular-nums;
    -webkit-font-smoothing: antialiased;
  }
  .header {
    position: absolute;
    left: ${sideX}px;
    right: ${sideX}px;
    top: 0;
    height: ${headerH}px;
    padding-top: ${padTop}px;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
  }
  .tag {
    font-family: "JetBrains Mono", monospace;
    font-size: ${isPortrait ? 14 : 13}px;
    font-weight: 500;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: ${V2.accent};
    margin-bottom: ${isPortrait ? 10 : 8}px;
  }
  .headline {
    font-size: ${isPortrait ? 32 : 30}px;
    font-weight: 600;
    letter-spacing: -0.025em;
    line-height: 1.12;
    color: ${V2.text};
    white-space: nowrap;
  }
</style>
</head>
<body>
  <div class="header">
    <div class="tag">${esc(tag)}</div>
    <div class="headline">${esc(headline)}</div>
  </div>
</body>
</html>`;
}

/** Sober subtitle card inside the LinkedIn mobile safe zone. */
export function subtitleV2Html({ interUrl, width, height, text }) {
  const isPortrait = height > width;
  const bottom = isPortrait ? 128 : 54;
  const side = isPortrait ? 64 : 160;
  const fontSize = isPortrait ? 34 : 30;
  const lines = String(text).split("\n").map(esc).join("<br/>");

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<style>
  ${fontFaces(interUrl, interUrl)}
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${width}px;
    height: ${height}px;
    overflow: hidden;
    background: transparent;
    font-family: "Inter", "Segoe UI", system-ui, sans-serif;
    font-variant-numeric: tabular-nums;
    -webkit-font-smoothing: antialiased;
  }
  .box {
    position: absolute;
    left: ${side}px;
    right: ${side}px;
    bottom: ${bottom}px;
    display: flex;
    justify-content: center;
  }
  .pill {
    display: inline-block;
    max-width: 100%;
    padding: ${isPortrait ? "14px 24px" : "11px 22px"};
    background: rgba(10, 10, 12, 0.80);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 10px;
    color: ${V2.text};
    font-size: ${fontSize}px;
    font-weight: 500;
    line-height: 1.24;
    letter-spacing: -0.01em;
    text-align: center;
  }
</style>
</head>
<body>
  <div class="box"><div class="pill">${lines}</div></div>
</body>
</html>`;
}

/** Static cover overlay (4:5 and 16:9) matching carousel PDF v1.2 aesthetic. */
export function coverV2OverlayCssAndHtml(isPortrait, interUrl, monoUrl) {
  const css = `
  ${fontFaces(interUrl, monoUrl)}
  .scene-label { display: none !important; }
  .vega-cov-scrim {
    position: fixed;
    inset: 0;
    z-index: 9000;
    pointer-events: none;
    background: linear-gradient(180deg, rgba(10,10,12,0.12) 0%, rgba(10,10,12,0.52) 52%, rgba(10,10,12,0.92) 100%);
  }
  .vega-cov-box {
    position: fixed;
    z-index: 9001;
    left: ${isPortrait ? 76 : 96}px;
    right: ${isPortrait ? 76 : "auto"}px;
    ${isPortrait ? "bottom: 104px;" : "bottom: 92px; max-width: 960px;"}
    pointer-events: none;
    font-family: "Inter", "Segoe UI", system-ui, sans-serif;
    font-variant-numeric: tabular-nums;
    -webkit-font-smoothing: antialiased;
  }
  .vega-cov-tag {
    font-family: "JetBrains Mono", monospace;
    font-size: ${isPortrait ? 16 : 15}px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: ${V2.accent};
    margin-bottom: 18px;
  }
  .vega-cov-h1 {
    font-size: ${isPortrait ? 64 : 68}px;
    font-weight: 600;
    letter-spacing: -0.03em;
    line-height: 1.06;
    color: ${V2.text};
    margin-bottom: 24px;
  }
  .vega-cov-sub {
    font-size: ${isPortrait ? 25 : 24}px;
    font-weight: 400;
    line-height: 1.4;
    color: ${V2.secondary};
  }`;
  const html = `
  <div class="vega-cov-scrim"></div>
  <div class="vega-cov-box">
    <div class="vega-cov-tag">Simulador híbrido auditable · v1.2</div>
    <h1 class="vega-cov-h1">¿Qué gana una planta solar por tener una batería?</h1>
    <p class="vega-cov-sub">Vega del Guadiana · Planta ficticia. Datos y cálculos reales.</p>
  </div>`;
  return { css, html };
}
