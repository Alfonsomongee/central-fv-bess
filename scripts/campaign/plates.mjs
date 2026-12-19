/**
 * Deterministic HTML/SVG motion plates for Vega del Guadiana launch video (4:5 and 16:9).
 * Uses exact `@vega/ui-tokens` palette and auto-hosted `Archivo Variable` font.
 * Zero external assets, zero third-party brand logos, zero fabricated data.
 */

export const TOKENS = {
  bg: "#15191C",
  surface: "#1E2328",
  raised: "#2A3036",
  border: "rgba(188, 195, 202, 0.16)",
  borderStrong: "rgba(188, 195, 202, 0.28)",
  textPrimary: "#ECEEF0",
  textSecondary: "#BCC3CA",
  muted: "#889098",
  battery: "#88C888",
  batterySoft: "rgba(136, 200, 136, 0.16)",
  batteryLine: "rgba(136, 200, 136, 0.45)",
  veil: "rgba(21, 25, 28, 0.87)",
  veilHeavy: "rgba(21, 25, 28, 0.90)",
  veilSoft: "rgba(21, 25, 28, 0.72)",
};

export function baseStyles(fontUrl, width, height) {
  return `
  @font-face {
    font-family: "Archivo Variable";
    src: url("${fontUrl}") format("woff2");
    font-weight: 100 900;
    font-stretch: 62.5% 125%;
    font-style: normal;
    font-display: block;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${width}px;
    height: ${height}px;
    overflow: hidden;
    background: ${TOKENS.bg};
    color: ${TOKENS.textPrimary};
    font-family: "Archivo Variable", sans-serif;
    font-variation-settings: "wdth" 100;
    -webkit-font-smoothing: antialiased;
    text-rendering: geometricPrecision;
  }
  .label {
    font-variation-settings: "wdth" 87.5;
    font-weight: 500;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: ${TOKENS.textSecondary};
  }
  .num {
    font-variation-settings: "wdth" 112.5;
    font-variant-numeric: tabular-nums;
    font-weight: 500;
  }
  .mono {
    font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;
    font-variant-numeric: tabular-nums;
  }
  .accent { color: ${TOKENS.battery}; }
  .panel {
    background: ${TOKENS.surface};
    border: 1px solid ${TOKENS.border};
    border-radius: 2px;
  }
  .panel-raised {
    background: ${TOKENS.raised};
    border: 1px solid ${TOKENS.borderStrong};
    border-radius: 2px;
  }
  `;
}

export function fmtEs(n, digits = 0) {
  return new Intl.NumberFormat("es-ES", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: true,
  })
    .format(n)
    .replaceAll("-", "−");
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function docShell({ fontUrl, width, height, body, script = "" }) {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<style>${baseStyles(fontUrl, width, height)}</style>
</head>
<body>
${body}
<script>
const clamp01 = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t);
const prog = (t, a, b) => (b <= a ? (t >= b ? 1 : 0) : clamp01((t - a) / (b - a)));
const easeOut = (t) => 1 - Math.pow(1 - clamp01(t), 3);
const easeInOut = (t) => {
  const k = clamp01(t);
  return k < 0.5 ? 8 * k * k * k * k : 1 - Math.pow(-2 * k + 2, 4) / 2;
};
${script}
</script>
</body>
</html>`;
}

/** Injected HTML overlay for P1 (3D sunrise hook). */
export function p1OverlayCssAndHtml(isPortrait, fontUrl, kpis) {
  const css = `
  @font-face {
    font-family: "Archivo Variable";
    src: url("${fontUrl}") format("woff2");
    font-weight: 100 900;
    font-stretch: 62.5% 125%;
    font-style: normal;
    font-display: block;
  }
  .topbar, .story, .story-reel, .hud, .skip-directory, .scene-label, .intro { display: none !important; }
  #vega-p1-overlay {
    position: fixed;
    inset: 0;
    pointer-events: none;
    z-index: 9999;
    font-family: "Archivo Variable", sans-serif;
    color: ${TOKENS.textPrimary};
  }
  #vega-p1-card {
    position: absolute;
    ${
      isPortrait
        ? "left: 56px; right: 56px; top: 68px; padding: 28px 32px;"
        : "left: 84px; top: 96px; width: 650px; padding: 34px 38px;"
    }
    background: ${TOKENS.veil};
    border-left: 3px solid ${TOKENS.battery};
  }
  #vega-p1-kicker {
    font-variation-settings: "wdth" 87.5;
    font-size: ${isPortrait ? "19px" : "20px"};
    font-weight: 500;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: ${TOKENS.textSecondary};
    margin-bottom: 12px;
  }
  #vega-p1-title {
    font-variation-settings: "wdth" 112.5;
    font-size: ${isPortrait ? "48px" : "56px"};
    font-weight: 500;
    line-height: 1.06;
    letter-spacing: -0.015em;
    color: ${TOKENS.textPrimary};
    margin-bottom: 14px;
  }
  #vega-p1-disclaimer {
    font-size: ${isPortrait ? "24px" : "25px"};
    line-height: 1.3;
    color: ${TOKENS.textSecondary};
    margin-bottom: 16px;
  }
  #vega-p1-disclaimer strong {
    color: ${TOKENS.textPrimary};
    font-weight: 500;
  }
  #vega-p1-specs {
    display: flex;
    gap: ${isPortrait ? "20px" : "24px"};
    flex-wrap: wrap;
    padding-top: 14px;
    border-top: 1px solid ${TOKENS.border};
    font-variation-settings: "wdth" 112.5;
    font-variant-numeric: tabular-nums;
    font-size: ${isPortrait ? "19px" : "20px"};
    color: ${TOKENS.textSecondary};
  }
  #vega-p1-specs span strong { color: ${TOKENS.textPrimary}; font-weight: 500; }
  `;
  const html = `
  <div id="vega-p1-overlay">
    <div id="vega-p1-card">
      <div id="vega-p1-kicker">Mérida · España · 220 kV</div>
      <div id="vega-p1-title">Vega del Guadiana</div>
      <div id="vega-p1-disclaimer"><strong>Planta ficticia.</strong> Datos, mercado y física reales.</div>
      <div id="vega-p1-specs">
        <span><strong>${fmtEs(kpis.pvDc, 0)} MWp</strong> FV</span>
        <span><strong class="accent" style="color:${TOKENS.battery}">${fmtEs(kpis.bessMw, 0)} MW / ${fmtEs(kpis.bessMwh, 0)} MWh</strong> BESS</span>
        <span><strong>${fmtEs(kpis.accessMw, 0)} MW</strong> acceso</span>
      </div>
    </div>
  </div>`;
  return { css, html };
}

/** Injected HTML overlay for P11 (closing lockup over sunrise orbit). */
export function p11OverlayCssAndHtml(isPortrait, fontUrl) {
  const css = `
  @font-face {
    font-family: "Archivo Variable";
    src: url("${fontUrl}") format("woff2");
    font-weight: 100 900;
    font-stretch: 62.5% 125%;
    font-style: normal;
    font-display: block;
  }
  .topbar, .story, .story-reel, .hud, .skip-directory, .scene-label, .intro { display: none !important; }
  #vega-p11-overlay {
    position: fixed;
    inset: 0;
    background: rgba(21, 25, 28, 0.80);
    display: flex;
    flex-direction: column;
    justify-content: ${isPortrait ? "center" : "center"};
    align-items: ${isPortrait ? "flex-start" : "flex-start"};
    padding: ${isPortrait ? "0 84px 190px 84px" : "0 160px 140px 160px"};
    z-index: 9999;
    font-family: "Archivo Variable", sans-serif;
    color: ${TOKENS.textPrimary};
  }
  #vega-p11-tag {
    font-variation-settings: "wdth" 87.5;
    font-size: ${isPortrait ? "20px" : "21px"};
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: ${TOKENS.battery};
    margin-bottom: 18px;
  }
  #vega-p11-motto {
    font-variation-settings: "wdth" 112.5;
    font-size: ${isPortrait ? "60px" : "70px"};
    font-weight: 500;
    line-height: 1.05;
    letter-spacing: -0.02em;
    max-width: ${isPortrait ? "900px" : "1200px"};
    margin-bottom: 34px;
  }
  #vega-p11-brand {
    border-left: 3px solid ${TOKENS.battery};
    padding-left: 24px;
    margin-bottom: 36px;
  }
  #vega-p11-name {
    font-variation-settings: "wdth" 112.5;
    font-size: ${isPortrait ? "40px" : "44px"};
    font-weight: 500;
    margin-bottom: 8px;
  }
  #vega-p11-warn {
    font-size: ${isPortrait ? "26px" : "28px"};
    color: ${TOKENS.textSecondary};
  }
  #vega-p11-warn strong { color: ${TOKENS.textPrimary}; font-weight: 500; }
  #vega-p11-meta {
    display: flex;
    flex-direction: column;
    gap: 10px;
    font-size: ${isPortrait ? "23px" : "24px"};
    color: ${TOKENS.textSecondary};
  }
  #vega-p11-url {
    font-size: ${isPortrait ? "30px" : "32px"};
    color: ${TOKENS.textPrimary};
    font-variation-settings: "wdth" 100;
    margin-bottom: 4px;
  }
  #vega-p11-fade {
    position: fixed;
    inset: 0;
    background: ${TOKENS.bg};
    opacity: 0;
    z-index: 10000;
    pointer-events: none;
  }
  `;
  const html = `
  <div id="vega-p11-overlay">
    <div id="vega-p11-block">
      <div id="vega-p11-tag">Gemelo digital abierto · v1.2</div>
      <div id="vega-p11-motto">Cada cifra lleva a su fuente.</div>
      <div id="vega-p11-brand">
        <div id="vega-p11-name">Vega del Guadiana</div>
        <div id="vega-p11-warn"><strong>Planta ficticia.</strong> Datos y cálculos reales.</div>
      </div>
      <div id="vega-p11-meta">
        <div id="vega-p11-url">web-ekwi.vercel.app</div>
        <div>Código abierto · Apache-2.0 / CC BY 4.0</div>
        <div style="font-variant-numeric:tabular-nums">DOI 10.5281/zenodo.25417452</div>
      </div>
    </div>
  </div>
  <div id="vega-p11-fade"></div>`;
  return { css, html };
}

/** Static cover image (portada_4x5.png / portada_16x9.png). */
export function coverOverlayCssAndHtml(isPortrait, fontUrl) {
  const css = `
  @font-face {
    font-family: "Archivo Variable";
    src: url("${fontUrl}") format("woff2");
    font-weight: 100 900;
    font-stretch: 62.5% 125%;
    font-style: normal;
    font-display: block;
  }
  .topbar, .story, .story-reel, .hud, .skip-directory, .scene-label, .intro { display: none !important; }
  #vega-cover {
    position: fixed;
    inset: 0;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    padding: ${isPortrait ? "80px 72px 110px 72px" : "80px 110px 96px 110px"};
    background: linear-gradient(180deg, rgba(21,25,28,0.12) 0%, rgba(21,25,28,0.28) 45%, rgba(21,25,28,0.92) 86%, rgba(21,25,28,0.96) 100%);
    font-family: "Archivo Variable", sans-serif;
    color: ${TOKENS.textPrimary};
    z-index: 9999;
  }
  #vega-cover-inner {
    border-left: 4px solid ${TOKENS.battery};
    padding-left: ${isPortrait ? "28px" : "34px"};
    max-width: ${isPortrait ? "920px" : "1260px"};
  }
  #vega-cover-title {
    font-variation-settings: "wdth" 112.5;
    font-size: ${isPortrait ? "64px" : "74px"};
    font-weight: 500;
    line-height: 1.06;
    letter-spacing: -0.02em;
    margin-bottom: 22px;
  }
  #vega-cover-sub {
    font-size: ${isPortrait ? "29px" : "31px"};
    line-height: 1.3;
    color: ${TOKENS.textSecondary};
  }
  #vega-cover-sub strong { color: ${TOKENS.textPrimary}; font-weight: 500; }
  `;
  const html = `
  <div id="vega-cover">
    <div id="vega-cover-inner">
      <div id="vega-cover-title">¿Qué gana una planta solar por tener una batería?</div>
      <div id="vega-cover-sub"><strong>Vega del Guadiana</strong> · Planta ficticia. Datos y cálculos reales.</div>
    </div>
  </div>`;
  return { css, html };
}

/**
 * Transparent 2x subtitle overlay PNG for crisp burned-in Archivo Variable subtitles.
 * Safe zones strictly enforced:
 * - 4:5 (1080x1350): bottom band y=1110..1230, side margin 72px
 * - 16:9 (1920x1080): bottom band y=930..1020, side margin 160px
 */
export function subtitleHtml({ fontUrl, width, height, text }) {
  const isPortrait = height > width;
  const bottomPx = isPortrait ? 128 : 66;
  const sidePx = isPortrait ? 72 : 160;
  const fontSize = isPortrait ? 34 : 33;
  const linesHtml = text
    .split("\n")
    .map((l) => `<div>${escapeHtml(l)}</div>`)
    .join("");
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @font-face {
    font-family: "Archivo Variable";
    src: url("${fontUrl}") format("woff2");
    font-weight: 100 900;
    font-stretch: 62.5% 125%;
    font-style: normal;
    font-display: block;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${width}px;
    height: ${height}px;
    background: transparent !important;
    overflow: hidden;
  }
  .wrap {
    position: fixed;
    left: ${sidePx}px;
    right: ${sidePx}px;
    bottom: ${bottomPx}px;
    display: flex;
    justify-content: center;
    align-items: flex-end;
  }
  .cue {
    display: inline-block;
    background: rgba(21, 25, 28, 0.90);
    border: 1px solid rgba(188, 195, 202, 0.22);
    border-radius: 2px;
    padding: ${isPortrait ? "12px 24px" : "10px 26px"};
    font-family: "Archivo Variable", sans-serif;
    font-variation-settings: "wdth" 100, "wght" 500;
    font-variant-numeric: tabular-nums;
    font-size: ${fontSize}px;
    line-height: 1.24;
    color: ${TOKENS.textPrimary};
    text-align: center;
    white-space: nowrap;
  }
</style>
</head>
<body>
  <div class="wrap"><div class="cue">${linesHtml}</div></div>
</body>
</html>`;
}

/**
 * Animated two-lane SVG chart overlay for P2 (00:00..15:30) and P3 (15:30..23:45).
 * Drawn on top of the transparent lower (4:5) or right (16:9) area while the 3D scene runs in the other half.
 */
export function chartOverlayHtml({ fontUrl, width, height, mode, rows, kpis }) {
  const isPortrait = height > width;
  const isNight = mode === "P3";
  // Safe placement keeping subtitle area strictly free
  const box = isPortrait
    ? { left: 0, top: 690, w: 1080, h: 410 }
    : { left: 1180, top: 0, w: 740, h: 905 };

  const svgW = isPortrait ? 968 : 652;
  const svgH = isPortrait ? 258 : 490;
  const padL = 82;
  const padR = 26;
  const chartW = svgW - padL - padR;

  const pTop = 26;
  const pH = isPortrait ? 88 : 188;
  const qTop = isPortrait ? 140 : 262;
  const qH = isPortrait ? 90 : 190;

  const maxP = 180;
  const minP = -20;
  const xOf = (i) => padL + (i / (rows.length - 1)) * chartW;
  const yPrice = (v) => pTop + ((maxP - v) / (maxP - minP)) * pH;
  const yPrice0 = yPrice(0);
  const yPow = (v) => qTop + ((120 - v) / 240) * qH; // -120..+120 (we plot charge UP for clarity!)
  const yPow0 = qTop + qH / 2;

  const pricePts = rows.map((r, i) => `${xOf(i).toFixed(1)},${yPrice(r.price_es_eur_per_mwh).toFixed(1)}`);
  const pvPts = rows.map((r, i) => `${xOf(i).toFixed(1)},${yPow(r.p_pv_mw).toFixed(1)}`);
  const bessPts = rows.map((r, i) => `${xOf(i).toFixed(1)},${yPow(-r.p_bess_mw).toFixed(1)}`);

  // Negative price polygon fill (clip under yPrice0)
  const negRects = rows
    .map((r, i) => {
      if (r.price_es_eur_per_mwh > 0) return "";
      const x = xOf(i);
      const w = chartW / rows.length + 1;
      return `<rect x="${(x - w / 2).toFixed(1)}" y="${pTop}" width="${w.toFixed(1)}" height="${pH}" fill="rgba(136,200,136,0.12)" />`;
    })
    .join("");

  const bessArea = [
    `${xOf(0).toFixed(1)},${yPow0.toFixed(1)}`,
    ...rows.map((r, i) => `${xOf(i).toFixed(1)},${yPow(-r.p_bess_mw).toFixed(1)}`),
    `${xOf(rows.length - 1).toFixed(1)},${yPow0.toFixed(1)}`,
  ].join(" ");

  const x14 = xOf(56);
  const y14 = yPrice(rows[56].price_es_eur_per_mwh);
  const x22 = xOf(88);
  const y22 = yPrice(rows[88].price_es_eur_per_mwh);

  const body = `
  <div style="position:fixed; left:${box.left}px; top:${box.top}px; width:${box.w}px; height:${box.h}px; background:${TOKENS.surface}; border-${isPortrait ? "top" : "left"}:1px solid ${TOKENS.borderStrong}; padding:${isPortrait ? "24px 56px 20px 56px" : "68px 44px 44px 44px"}; display:flex; flex-direction:column; gap:${isPortrait ? "14px" : "24px"};">
    <div style="display:flex; justify-content:space-between; align-items:flex-end; border-bottom:1px solid ${TOKENS.border}; padding-bottom:${isPortrait ? "12px" : "18px"};">
      <div>
        <div class="label" style="font-size:${isPortrait ? "15px" : "17px"}; margin-bottom:6px;">
          26 mayo 2026 · ${isNight ? "22:00 CEST · Descarga" : "14:00 CEST · Carga"}
        </div>
        <div class="num" style="font-size:${isPortrait ? "34px" : "44px"}; line-height:1.05; color:${TOKENS.textPrimary};">
          ${isNight ? `${fmtEs(kpis.price_max_eur_per_mwh, 2)} €/MWh` : `${fmtEs(kpis.price_min_eur_per_mwh, 2)} €/MWh`}
        </div>
      </div>
      <div style="text-align:right;">
        <div class="label" style="font-size:${isPortrait ? "14px" : "16px"}; margin-bottom:6px;">
          ${isNight ? "Entrega a red" : "Guarda batería"}
        </div>
        <div id="bess-kw" class="num accent" style="font-size:${isPortrait ? "34px" : "44px"}; line-height:1.05;">
          ${isNight ? "96 MW" : "96 MW"}
        </div>
      </div>
    </div>

    <div style="position:relative; flex:1;">
      <svg viewBox="0 0 ${svgW} ${svgH}" width="${svgW}" height="${svgH}" style="display:block;">
        <defs>
          <clipPath id="reveal-clip">
            <rect id="clip-rect" x="0" y="0" width="${padL}" height="${svgH}" />
          </clipPath>
        </defs>

        <!-- Lane 1: OMIE price -->
        <text x="0" y="${pTop - 10}" fill="${TOKENS.textSecondary}" font-size="13" style="font-variation-settings:'wdth' 87.5">€/MWh</text>
        <text x="${padL - 10}" y="${pTop + 10}" fill="${TOKENS.muted}" font-size="12" text-anchor="end">180</text>
        <text x="${padL - 10}" y="${yPrice0 + 4}" fill="${TOKENS.textSecondary}" font-size="12" text-anchor="end">0</text>
        <line x1="${padL}" y1="${yPrice0.toFixed(1)}" x2="${padL + chartW}" y2="${yPrice0.toFixed(1)}" stroke="${TOKENS.borderStrong}" stroke-dasharray="4 4" stroke-width="1" />
        <line x1="${padL}" y1="${pTop + pH}" x2="${padL + chartW}" y2="${pTop + pH}" stroke="${TOKENS.border}" stroke-width="1" />

        <!-- Lane 2: PV & BESS power -->
        <text x="0" y="${qTop - 8}" fill="${TOKENS.textSecondary}" font-size="13" style="font-variation-settings:'wdth' 87.5">MW</text>
        <text x="${padL - 10}" y="${qTop + 14}" fill="${TOKENS.muted}" font-size="11" text-anchor="end">carga</text>
        <text x="${padL - 10}" y="${qTop + qH - 4}" fill="${TOKENS.muted}" font-size="11" text-anchor="end">red</text>
        <line x1="${padL}" y1="${yPow0.toFixed(1)}" x2="${padL + chartW}" y2="${yPow0.toFixed(1)}" stroke="${TOKENS.borderStrong}" stroke-width="1" />

        <!-- X ticks -->
        <text x="${padL}" y="${svgH - 2}" fill="${TOKENS.muted}" font-size="12">00:00</text>
        <text x="${xOf(24).toFixed(1)}" y="${svgH - 2}" fill="${TOKENS.muted}" font-size="12" text-anchor="middle">06:00</text>
        <text x="${xOf(48).toFixed(1)}" y="${svgH - 2}" fill="${TOKENS.muted}" font-size="12" text-anchor="middle">12:00</text>
        <text x="${xOf(72).toFixed(1)}" y="${svgH - 2}" fill="${TOKENS.muted}" font-size="12" text-anchor="middle">18:00</text>
        <text x="${padL + chartW}" y="${svgH - 2}" fill="${TOKENS.muted}" font-size="12" text-anchor="end">24:00</text>

        <g clip-path="url(#reveal-clip)">
          ${negRects}
          <polyline fill="none" stroke="${TOKENS.textPrimary}" stroke-width="2.6" stroke-linejoin="round" points="${pricePts.join(" ")}" />
          <polyline fill="none" stroke="${TOKENS.muted}" stroke-width="1.8" stroke-dasharray="5 4" points="${pvPts.join(" ")}" />
          <polygon fill="rgba(136,200,136,0.22)" points="${bessArea}" />
          <polyline fill="none" stroke="${TOKENS.battery}" stroke-width="2.8" stroke-linejoin="round" points="${bessPts.join(" ")}" />
          <circle cx="${x14.toFixed(1)}" cy="${y14.toFixed(1)}" r="5.5" fill="${TOKENS.battery}" stroke="${TOKENS.bg}" stroke-width="2" />
          ${
            isNight
              ? `<circle cx="${x22.toFixed(1)}" cy="${y22.toFixed(1)}" r="5.5" fill="${TOKENS.textPrimary}" stroke="${TOKENS.bg}" stroke-width="2" />`
              : ""
          }
        </g>

        <line id="cursor-line" x1="${padL}" y1="${pTop}" x2="${padL}" y2="${qTop + qH}" stroke="${TOKENS.batteryLine}" stroke-width="1.5" />
      </svg>
    </div>

    <div style="display:flex; gap:20px; font-size:${isPortrait ? "14px" : "15px"}; color:${TOKENS.textSecondary};">
      <span><i style="display:inline-block;width:14px;height:2.5px;background:${TOKENS.textPrimary};vertical-align:middle;margin-right:7px;"></i>Precio OMIE</span>
      <span><i style="display:inline-block;width:14px;height:2.5px;background:${TOKENS.battery};vertical-align:middle;margin-right:7px;"></i>Batería</span>
      <span><i style="display:inline-block;width:14px;height:2px;background:${TOKENS.muted};vertical-align:middle;margin-right:7px;"></i>FV disponible</span>
    </div>
  </div>`;

  const script = `
  const padL = ${padL}, chartW = ${chartW};
  const isNight = ${isNight ? "true" : "false"};
  const clipRect = document.getElementById("clip-rect");
  const cursorLine = document.getElementById("cursor-line");
  const bessKw = document.getElementById("bess-kw");
  window.__setTime = (tLocal, dur) => {
    const k = easeOut(clamp01(tLocal / Math.max(0.1, dur)));
    const f0 = isNight ? 0.65 : 0.0;
    const f1 = isNight ? 1.00 : 0.65;
    const frac = f0 + (f1 - f0) * k;
    const x = padL + chartW * frac;
    clipRect.setAttribute("width", String(x));
    cursorLine.setAttribute("x1", String(x));
    cursorLine.setAttribute("x2", String(x));
    const entry = isNight ? 1.0 : easeOut(prog(tLocal, 0.12, 0.50));
    bessKw.style.opacity = String(0.2 + 0.8 * entry);
  };
  window.__setTime(0, 1);
  `;

  return `<!doctype html>
<html><head><meta charset="utf-8" /><style>
  ${baseStyles(fontUrl, width, height)}
  html, body { background: transparent !important; }
</style></head><body>${body}<script>
  const clamp01 = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t);
  const prog = (t, a, b) => (b <= a ? (t >= b ? 1 : 0) : clamp01((t - a) / (b - a)));
  const easeOut = (t) => 1 - Math.pow(1 - clamp01(t), 3);
  ${script}
</script></body></html>`;
}

/** P4 · Daily balance bars (`56.653 €` vs `11.918 €` + exact conditions). */
export function p4Html({ fontUrl, width, height, bgDataUrl, kpis, yearKpis, onsetHybrid, onsetPvOnly }) {
  const isPortrait = height > width;
  const hybrid = Math.round(kpis.hybrid_revenue_eur);
  const pvOnly = Math.round(kpis.pv_only_revenue_eur);
  const addedPct = kpis.bess_added_revenue_pct;
  const net = kpis.hybrid_revenue_net_eur ?? 53411.27;
  const pvRatio = (pvOnly / hybrid) * 100;
  const yrHyb = (yearKpis.revenue_eur / 1e6).toFixed(2).replace(".", ",");
  const yrPv = (yearKpis.pv_only_revenue_eur / 1e6).toFixed(2).replace(".", ",");

  const body = `
  <div style="position:fixed; inset:0; overflow:hidden; background:${TOKENS.bg};">
    <img id="bg-img" src="${bgDataUrl}" style="position:absolute; inset:0; width:100%; height:100%; object-fit:cover; opacity:0.22; transform-origin:center;" />
    <div style="position:absolute; inset:0; background:linear-gradient(180deg, rgba(21,25,28,0.82) 0%, rgba(21,25,28,0.90) 60%, rgba(21,25,28,0.96) 100%);"></div>

    <div style="position:relative; z-index:2; height:100%; padding:${isPortrait ? "120px 84px 280px 84px" : "96px 150px 180px 150px"}; display:flex; flex-direction:column; justify-content:center; gap:${isPortrait ? "44px" : "42px"};">
      <div>
        <div class="label" style="font-size:${isPortrait ? "20px" : "21px"}; color:${TOKENS.battery}; margin-bottom:14px;">Resultado · Día extremo de referencia (26 mayo 2026)</div>
        <div class="num" style="font-size:${isPortrait ? "48px" : "54px"}; line-height:1.08; color:${TOKENS.textPrimary};">
          Ingresos brutos en mercado diario OMIE
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:${isPortrait ? "40px" : "36px"};">
        <!-- With BESS -->
        <div>
          <div style="display:flex; justify-content:space-between; align-items:baseline; margin-bottom:14px;">
            <span style="font-size:${isPortrait ? "28px" : "30px"}; color:${TOKENS.textPrimary};">Con batería <span style="color:${TOKENS.textSecondary}; font-size:${isPortrait ? "22px" : "24px"};">(96 MW / 384 MWh)</span></span>
            <span id="val-hyb" class="num accent" style="font-size:${isPortrait ? "64px" : "70px"}; line-height:1;">0 €</span>
          </div>
          <div style="width:100%; height:${isPortrait ? "56px" : "58px"}; background:${TOKENS.raised}; border-radius:2px; overflow:hidden;">
            <div id="bar-hyb" style="height:100%; width:0%; background:${TOKENS.battery};"></div>
          </div>
          <div style="margin-top:10px; font-size:${isPortrait ? "21px" : "22px"}; color:${TOKENS.textSecondary}; font-variant-numeric:tabular-nums;">
            +${fmtEs(hybrid - pvOnly, 0)} € (+${fmtEs(addedPct, 1)} %) · ${fmtEs(net, 0)} € netos con 10 €/MWh de ciclado
          </div>
        </div>

        <!-- Without BESS -->
        <div>
          <div style="display:flex; justify-content:space-between; align-items:baseline; margin-bottom:14px;">
            <span style="font-size:${isPortrait ? "28px" : "30px"}; color:${TOKENS.textSecondary};">Sin batería <span style="font-size:${isPortrait ? "22px" : "24px"};">(contrafactual solo FV)</span></span>
            <span id="val-pv" class="num" style="font-size:${isPortrait ? "56px" : "60px"}; line-height:1; color:${TOKENS.textPrimary};">0 €</span>
          </div>
          <div style="width:100%; height:${isPortrait ? "48px" : "50px"}; background:${TOKENS.raised}; border-radius:2px; overflow:hidden;">
            <div id="bar-pv" style="height:100%; width:0%; background:${TOKENS.muted};"></div>
          </div>
        </div>
      </div>

      <div class="panel" style="padding:${isPortrait ? "22px 26px" : "22px 28px"}; border-left:3px solid ${TOKENS.borderStrong}; display:flex; flex-direction:column; gap:8px;">
        <div style="font-size:${isPortrait ? "22px" : "22px"}; color:${TOKENS.textPrimary}; font-weight:500;">
          Condiciones: previsión perfecta · ingresos brutos · día extremo (no extrapolable)
        </div>
        <div style="font-size:${isPortrait ? "20px" : "21px"}; color:${TOKENS.textSecondary}; font-variant-numeric:tabular-nums;">
          Año real completo (365 días, 2025-12–2026-11): ${yrHyb} M€ híbrida frente a ${yrPv} M€ solo FV (brutos)
        </div>
      </div>
    </div>
  </div>`;

  const script = `
  const fmtEs = (n) => new Intl.NumberFormat("es-ES", { maximumFractionDigits: 0 }).format(Math.round(n));
  const bgImg = document.getElementById("bg-img");
  const barHyb = document.getElementById("bar-hyb");
  const valHyb = document.getElementById("val-hyb");
  const barPv = document.getElementById("bar-pv");
  const valPv = document.getElementById("val-pv");
  const tHyb0 = Math.max(0, ${onsetHybrid.toFixed(3)} - 1.6);
  const tPv0 = Math.max(0, ${onsetPvOnly.toFixed(3)} - 0.9);
  window.__setTime = (tLocal, dur) => {
    const dFrac = clamp01(tLocal / Math.max(0.1, dur));
    bgImg.style.transform = "scale(" + (1.0 + 0.03 * dFrac).toFixed(4) + ")";
    const kH = easeOut(prog(tLocal, 0.25, Math.max(1.8, tHyb0 + 1.45)));
    barHyb.style.width = (100 * kH).toFixed(2) + "%";
    valHyb.textContent = fmtEs(${hybrid} * kH) + " €";
    const kP = easeOut(prog(tLocal, Math.max(2.2, tPv0), Math.max(3.6, tPv0 + 1.0)));
    barPv.style.width = (${pvRatio.toFixed(3)} * kP).toFixed(2) + "%";
    valPv.textContent = fmtEs(${pvOnly} * kP) + " €";
  };
  window.__setTime(0, 1);
  `;
  return docShell({ fontUrl, width, height, body, script });
}

/** P5 · Real public sources flow + literal CSV fragments linked to curve. */
export function p5Html({ fontUrl, width, height, series }) {
  const isPortrait = height > width;
  const rows = series.launch_day.rows;
  const exOmie = series.excerpts.omie_csv;
  const exWx = series.excerpts.weather_csv;

  const sources = [
    { name: "OMIE", meta: "Precio marginal · 15 min", detail: "marginalpdbc" },
    { name: "Open-Meteo", meta: "ERA5 / satélite · 1 h", detail: "GHI · T2m · viento" },
    { name: "Red Eléctrica", meta: "REData demanda · 5 min", detail: "Tiempo real" },
    { name: "PVGIS 5.3", meta: "JRC contraste · 1 h", detail: "2005–2023" },
    { name: "BOE", meta: "Normativa consolidada", detail: "9 disposiciones" },
  ];

  // Mini price curve SVG
  const mcW = isPortrait ? 912 : 760;
  const mcH = isPortrait ? 114 : 168;
  const minP = -18, maxP = 185;
  const xM = (i) => 24 + (i / (rows.length - 1)) * (mcW - 48);
  const yM = (v) => 14 + ((maxP - v) / (maxP - minP)) * (mcH - 42);
  const pts = rows.map((r, i) => `${xM(i).toFixed(1)},${yM(r.price_es_eur_per_mwh).toFixed(1)}`).join(" ");
  const xNoon = xM(56), yNoon = yM(rows[56].price_es_eur_per_mwh);
  const xNight = xM(88), yNight = yM(rows[88].price_es_eur_per_mwh);

  const srcCards = sources
    .map(
      (s, i) => `
    <div id="src-${i}" class="panel" style="padding:${isPortrait ? "12px 18px" : "18px 22px"}; display:flex; justify-content:space-between; align-items:center; opacity:0;">
      <div>
        <div style="font-size:${isPortrait ? "22px" : "26px"}; font-weight:500; color:${TOKENS.textPrimary};">${escapeHtml(s.name)}</div>
        <div style="font-size:${isPortrait ? "16px" : "18px"}; color:${TOKENS.textSecondary}; margin-top:1px;">${escapeHtml(s.meta)}</div>
      </div>
      <div class="label" style="font-size:${isPortrait ? "14px" : "15px"}; color:${TOKENS.battery};">${escapeHtml(s.detail)}</div>
    </div>`,
    )
    .join("");

  const omieLines = [
    `<div style="color:${TOKENS.muted};">L1  ${escapeHtml(exOmie.header[0].text)}</div>`,
    `<div id="hl-noon" style="padding:3px 8px; border-left:3px solid ${TOKENS.battery}; background:${TOKENS.batterySoft}; color:${TOKENS.textPrimary};">L58 ${escapeHtml(exOmie.noon[1].text)}</div>`,
    `<div id="hl-night" style="padding:3px 8px; border-left:3px solid ${TOKENS.textPrimary}; background:rgba(236,238,240,0.08); color:${TOKENS.textPrimary};">L90 ${escapeHtml(exOmie.night[1].text)}</div>`,
  ].join("");

  const wxLines = [
    `<div style="color:${TOKENS.muted};">L1  ${escapeHtml(exWx.header[0].text.slice(0, 56))}…</div>`,
    `<div style="padding:3px 8px; border-left:3px solid ${TOKENS.battery}; background:${TOKENS.batterySoft}; color:${TOKENS.textPrimary};">L16 ${escapeHtml(exWx.noon[1].text)}</div>`,
  ].join("");

  const body = `
  <div style="position:fixed; inset:0; background:${TOKENS.bg}; padding:${isPortrait ? "70px 72px 278px 72px" : "76px 110px 180px 110px"}; display:flex; flex-direction:column; gap:${isPortrait ? "16px" : "28px"};">
    <div>
      <div class="label" style="font-size:${isPortrait ? "17px" : "19px"}; color:${TOKENS.battery}; margin-bottom:8px;">Respaldo 1 de 6 · Fuentes reales y datos crudos</div>
      <div class="num" style="font-size:${isPortrait ? "42px" : "50px"}; line-height:1.06;">Cinco fuentes públicas entran al motor</div>
    </div>

    <div style="flex:1; display:flex; flex-direction:${isPortrait ? "column" : "row"}; gap:${isPortrait ? "14px" : "36px"}; align-items:stretch;">
      <!-- Sources list -->
      <div style="${isPortrait ? "" : "width:42%;"} display:flex; flex-direction:column; justify-content:space-between; gap:${isPortrait ? "8px" : "10px"};">
        ${srcCards}
      </div>

      <!-- Raw CSV excerpts + linked curve -->
      <div style="${isPortrait ? "flex:1;" : "flex:1;"} display:flex; flex-direction:column; gap:${isPortrait ? "12px" : "20px"}; justify-content:center;">
        <div id="raw-omie" class="panel" style="padding:${isPortrait ? "12px 18px" : "20px 24px"}; opacity:0;">
          <div class="label" style="font-size:13px; margin-bottom:6px;">data/market/omie_2026-05-26.csv · marginalpdbc_20260526.1</div>
          <div class="mono" style="font-size:${isPortrait ? "16px" : "18px"}; line-height:1.45; display:flex; flex-direction:column; gap:4px;">
            ${omieLines}
          </div>
        </div>

        <div id="raw-wx" class="panel" style="padding:${isPortrait ? "12px 18px" : "20px 24px"}; opacity:0;">
          <div class="label" style="font-size:13px; margin-bottom:6px;">data/weather/open_meteo_merida_2026-05-26.csv · GHI 984,0 W/m²</div>
          <div class="mono" style="font-size:${isPortrait ? "15px" : "17px"}; line-height:1.45; display:flex; flex-direction:column; gap:4px;">
            ${wxLines}
          </div>
        </div>

        <div id="mini-curve" class="panel" style="padding:${isPortrait ? "12px 18px 8px 18px" : "18px 24px 12px 24px"}; opacity:0;">
          <div class="label" style="font-size:13px; margin-bottom:4px;">Correspondencia directa con la curva simulada (€/MWh)</div>
          <svg viewBox="0 0 ${mcW} ${mcH}" width="100%" height="${mcH}">
            <line x1="24" y1="${yM(0).toFixed(1)}" x2="${mcW - 24}" y2="${yM(0).toFixed(1)}" stroke="${TOKENS.borderStrong}" stroke-dasharray="4 4" stroke-width="1" />
            <polyline fill="none" stroke="${TOKENS.textPrimary}" stroke-width="2.4" points="${pts}" />
            <circle cx="${xNoon.toFixed(1)}" cy="${yNoon.toFixed(1)}" r="6" fill="${TOKENS.battery}" stroke="${TOKENS.bg}" stroke-width="2" />
            <text x="${xNoon.toFixed(1)}" y="${(yNoon + 22).toFixed(1)}" fill="${TOKENS.battery}" font-size="14" font-weight="500" text-anchor="middle">14:00 · −0,39</text>
            <circle cx="${xNight.toFixed(1)}" cy="${yNight.toFixed(1)}" r="6" fill="${TOKENS.textPrimary}" stroke="${TOKENS.bg}" stroke-width="2" />
            <text x="${(xNight - 16).toFixed(1)}" y="${(yNight - 8).toFixed(1)}" fill="${TOKENS.textPrimary}" font-size="14" font-weight="500" text-anchor="end">22:00 · 167,20</text>
          </svg>
        </div>
      </div>
    </div>
  </div>`;

  const script = `
  window.__setTime = (tLocal) => {
    for (let i = 0; i < 5; i++) {
      const k = easeOut(prog(tLocal, 0.15 + i * 0.42, 0.60 + i * 0.42));
      const el = document.getElementById("src-" + i);
      el.style.opacity = String(k);
      el.style.transform = "translateY(" + ((1 - k) * 14).toFixed(1) + "px)";
    }
    const kO = easeOut(prog(tLocal, 1.4, 2.0));
    const elO = document.getElementById("raw-omie");
    elO.style.opacity = String(kO);
    elO.style.transform = "translateY(" + ((1 - kO) * 12).toFixed(1) + "px)";

    const kW = easeOut(prog(tLocal, 2.2, 2.8));
    const elW = document.getElementById("raw-wx");
    elW.style.opacity = String(kW);
    elW.style.transform = "translateY(" + ((1 - kW) * 12).toFixed(1) + "px)";

    const kC = easeOut(prog(tLocal, 2.9, 3.6));
    const elC = document.getElementById("mini-curve");
    elC.style.opacity = String(kC);
  };
  window.__setTime(0);
  `;
  return docShell({ fontUrl, width, height, body, script });
}

/** P6 · Automated hourly workflow (`daily-run.yml` + real `gh run list` + `live-runs`). */
export function p6Html({ fontUrl, width, height, dailyRuns }) {
  const isPortrait = height > width;
  const rowsHtml = dailyRuns.recent_green_runs
    .slice(0, isPortrait ? 6 : 6)
    .map((r, i) => {
      const dt = r.created_at.replace("T", " ").replace("Z", " UTC");
      const dur = `${Math.floor(r.duration_s / 60)} min ${String(Math.round(r.duration_s % 60)).padStart(2, "0")} s`;
      return `
      <div id="run-${i}" style="display:grid; grid-template-columns: 78px 1fr 140px; align-items:center; padding:${isPortrait ? "18px 24px" : "18px 28px"}; background:${i % 2 === 0 ? TOKENS.surface : TOKENS.bg}; border-bottom:1px solid ${TOKENS.border}; opacity:0;">
        <span class="label" style="font-size:15px; color:${TOKENS.battery}; font-weight:600;">OK</span>
        <span class="mono" style="font-size:${isPortrait ? "21px" : "22px"}; color:${TOKENS.textPrimary};">${escapeHtml(dt)}</span>
        <span class="mono" style="font-size:${isPortrait ? "20px" : "21px"}; color:${TOKENS.textSecondary}; text-align:right;">${escapeHtml(dur)}</span>
      </div>`;
    })
    .join("");

  const pills = [
    { label: "Ayer (observado)", date: dailyRuns.live_runs_dates.observed, note: "Satélite + OMIE" },
    { label: "Hoy (en curso)", date: dailyRuns.live_runs_dates.today, note: "Observado + previsión" },
    { label: "Mañana (programa)", date: dailyRuns.live_runs_dates.scheduled, note: "Previsión D−1" },
  ];
  const pillsHtml = pills
    .map(
      (p, i) => `
    <div id="pill-${i}" class="panel-raised" style="flex:1; padding:${isPortrait ? "20px 18px" : "22px 24px"}; border-top:2px solid ${TOKENS.battery}; opacity:0;">
      <div class="label" style="font-size:14px; color:${TOKENS.textSecondary}; margin-bottom:8px;">${escapeHtml(p.label)}</div>
      <div class="num" style="font-size:${isPortrait ? "26px" : "30px"}; color:${TOKENS.textPrimary}; margin-bottom:4px;">${escapeHtml(p.date)}</div>
      <div style="font-size:${isPortrait ? "16px" : "17px"}; color:${TOKENS.muted};">${escapeHtml(p.note)}</div>
    </div>`,
    )
    .join("");

  const body = `
  <div style="position:fixed; inset:0; background:${TOKENS.bg}; padding:${isPortrait ? "88px 72px 260px 72px" : "80px 130px 180px 130px"}; display:flex; flex-direction:column; justify-content:center; gap:${isPortrait ? "28px" : "32px"};">
    <div style="display:flex; justify-content:space-between; align-items:flex-end; flex-wrap:wrap; gap:16px;">
      <div>
        <div class="label" style="font-size:18px; color:${TOKENS.battery}; margin-bottom:10px;">Respaldo 2 de 6 · Cálculo automático</div>
        <div class="num" style="font-size:${isPortrait ? "44px" : "52px"}; line-height:1.08;">Se recalcula solo cada hora</div>
      </div>
      <div class="panel" style="padding:12px 18px;">
        <div class="mono" style="font-size:19px; color:${TOKENS.textPrimary};">daily-run.yml · cron "25 * * * *"</div>
      </div>
    </div>

    <div style="display:flex; gap:16px;">
      <div class="panel" style="flex:1; padding:18px 22px;">
        <div class="num" style="font-size:${isPortrait ? "40px" : "44px"}; color:${TOKENS.textPrimary};">${dailyRuns.total_runs}</div>
        <div style="font-size:18px; color:${TOKENS.textSecondary};">ejecuciones reales</div>
      </div>
      <div class="panel" style="flex:1; padding:18px 22px;">
        <div class="num accent" style="font-size:${isPortrait ? "40px" : "44px"};">${fmtEs(dailyRuns.success_rate_pct, 0)} %</div>
        <div style="font-size:18px; color:${TOKENS.textSecondary};">${dailyRuns.success_runs}/${dailyRuns.total_runs} en verde</div>
      </div>
      <div class="panel" style="flex:1; padding:18px 22px;">
        <div class="num" style="font-size:${isPortrait ? "40px" : "44px"}; color:${TOKENS.textPrimary};">4 min 3 s</div>
        <div style="font-size:18px; color:${TOKENS.textSecondary};">duración media</div>
      </div>
    </div>

    <div class="panel" style="overflow:hidden;">
      <div style="display:grid; grid-template-columns: 78px 1fr 140px; padding:14px 28px; background:${TOKENS.raised}; border-bottom:1px solid ${TOKENS.borderStrong};">
        <span class="label" style="font-size:14px;">Estado</span>
        <span class="label" style="font-size:14px;">Ejecución real (GitHub Actions · live-runs)</span>
        <span class="label" style="font-size:14px; text-align:right;">Duración</span>
      </div>
      ${rowsHtml}
    </div>

    <div style="display:flex; gap:${isPortrait ? "14px" : "20px"};">
      ${pillsHtml}
    </div>
  </div>`;

  const script = `
  window.__setTime = (tLocal) => {
    for (let i = 0; i < 6; i++) {
      const k = easeOut(prog(tLocal, 0.1 + i * 0.22, 0.45 + i * 0.22));
      const el = document.getElementById("run-" + i);
      if (el) el.style.opacity = String(k);
    }
    for (let i = 0; i < 3; i++) {
      const k = easeOut(prog(tLocal, 1.35 + i * 0.32, 1.75 + i * 0.32));
      const el = document.getElementById("pill-" + i);
      el.style.opacity = String(k);
      el.style.transform = "translateY(" + ((1 - k) * 10).toFixed(1) + "px)";
    }
  };
  window.__setTime(0);
  `;
  return docShell({ fontUrl, width, height, body, script });
}

/** P7 · Open physics libraries + 48 IEEE references + real animated RMS curve. */
export function p7Html({ fontUrl, width, height, series }) {
  const isPortrait = height > width;
  const ev = series.event_rms;
  const evRows = ev.rows;
  const kpis = ev.kpis;

  const libs = [
    { name: "pvlib 0.16.1", desc: "Seguidor 1P, Perez, bifacial, Faiman y Huld", ref: "Lorenzo 2011 · Perez 1990 · Huld 2011" },
    { name: "pandapower 3.5.6", desc: "Flujo AC + equivalente Thévenin + IEC 60909", ref: "Thurner et al. 2018 · IEEE TPWRS" },
    { name: "HiGHS (SciPy 1.16)", desc: "Optimización MILP de arbitraje (no IA)", ref: "Huangfu & Hall 2018" },
    { name: "ANDES 2.0.0 · RMS", desc: "Dinámica fasorial (secuencia +, sin EMT)", ref: "Cui et al. 2021 · REE ET-GFM" },
    { name: "NREL BLAST-Lite", desc: "Degradación calendario + ciclado 10 años", ref: "Gasper et al. 2023 (SoH 89,48 %)" },
  ];

  const libsHtml = libs
    .map(
      (l, i) => `
    <div id="lib-${i}" class="panel" style="padding:${isPortrait ? "15px 20px" : "16px 22px"}; border-left:3px solid ${i === 3 ? TOKENS.battery : TOKENS.borderStrong}; opacity:0;">
      <div style="display:flex; justify-content:space-between; align-items:baseline; gap:12px;">
        <span style="font-size:${isPortrait ? "24px" : "25px"}; font-weight:500; color:${TOKENS.textPrimary};">${escapeHtml(l.name)}</span>
        <span class="mono" style="font-size:14px; color:${TOKENS.muted};">${escapeHtml(l.ref)}</span>
      </div>
      <div style="font-size:${isPortrait ? "18px" : "18px"}; color:${TOKENS.textSecondary}; margin-top:4px;">${escapeHtml(l.desc)}</div>
    </div>`,
    )
    .join("");

  // SVG RMS curve
  const sw = isPortrait ? 888 : 740;
  const sh = isPortrait ? 200 : 280;
  const padL = 64, padR = 20, padT = 18, padB = 34;
  const cw = sw - padL - padR, ch = sh - padT - padB;
  const fMin = 49.35, fMax = 50.05;
  const xT = (t) => padL + (t / 12.0) * cw;
  const yF = (f) => padT + ((fMax - f) / (fMax - fMin)) * ch;

  const gfmPts = evRows.map((r) => `${xT(r.t_s).toFixed(1)},${yF(r.f_gfm_hz).toFixed(1)}`).join(" ");
  const gflPts = evRows.map((r) => `${xT(r.t_s).toFixed(1)},${yF(r.f_gfl_hz).toFixed(1)}`).join(" ");

  const body = `
  <div style="position:fixed; inset:0; background:${TOKENS.bg}; padding:${isPortrait ? "80px 72px 260px 72px" : "76px 110px 180px 110px"}; display:flex; flex-direction:column; gap:${isPortrait ? "22px" : "28px"};">
    <div style="display:flex; justify-content:space-between; align-items:flex-end;">
      <div>
        <div class="label" style="font-size:18px; color:${TOKENS.battery}; margin-bottom:10px;">Respaldo 3 de 6 · Física abierta y citada</div>
        <div class="num" style="font-size:${isPortrait ? "44px" : "50px"}; line-height:1.08;">Modelos abiertos, sin cajas negras</div>
      </div>
      <div class="panel-raised" style="padding:12px 22px; text-align:right;">
        <div class="num accent" style="font-size:${isPortrait ? "38px" : "42px"}; line-height:1;">${series.bibliography.total}</div>
        <div class="label" style="font-size:13px; margin-top:4px;">referencias IEEE</div>
      </div>
    </div>

    <div style="flex:1; display:flex; flex-direction:${isPortrait ? "column" : "row"}; gap:${isPortrait ? "20px" : "34px"}; align-items:stretch;">
      <div style="${isPortrait ? "" : "width:50%;"} display:flex; flex-direction:column; justify-content:space-between; gap:10px;">
        ${libsHtml}
      </div>

      <div class="panel" style="flex:1; padding:${isPortrait ? "18px 24px" : "26px 28px"}; display:flex; flex-direction:column; justify-content:space-between;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
          <div class="label" style="font-size:15px;">Contingencia 120 MW · ANDES 2.0.0</div>
          <div style="padding:4px 10px; border:1px solid ${TOKENS.borderStrong}; font-size:13px; color:${TOKENS.textPrimary}; font-weight:500;">RMS fasorial · sin EMT</div>
        </div>
        <svg viewBox="0 0 ${sw} ${sh}" width="100%" height="${sh}">
          <defs><clipPath id="rms-clip"><rect id="rms-rect" x="0" y="0" width="${padL}" height="${sh}" /></clipPath></defs>
          <text x="${padL - 8}" y="${yF(50.0) + 4}" fill="${TOKENS.muted}" font-size="12" text-anchor="end">50,0</text>
          <text x="${padL - 8}" y="${yF(49.5) + 4}" fill="${TOKENS.muted}" font-size="12" text-anchor="end">49,5</text>
          <line x1="${padL}" y1="${yF(50.0).toFixed(1)}" x2="${padL + cw}" y2="${yF(50.0).toFixed(1)}" stroke="${TOKENS.border}" stroke-dasharray="4 4" />
          <line x1="${padL}" y1="${yF(49.5).toFixed(1)}" x2="${padL + cw}" y2="${yF(49.5).toFixed(1)}" stroke="${TOKENS.border}" stroke-dasharray="4 4" />
          <text x="${padL}" y="${sh - 8}" fill="${TOKENS.muted}" font-size="12">0 s</text>
          <text x="${xT(6).toFixed(1)}" y="${sh - 8}" fill="${TOKENS.muted}" font-size="12" text-anchor="middle">6 s</text>
          <text x="${padL + cw}" y="${sh - 8}" fill="${TOKENS.muted}" font-size="12" text-anchor="end">12 s</text>
          <g clip-path="url(#rms-clip)">
            <polyline fill="none" stroke="${TOKENS.muted}" stroke-width="2.4" stroke-dasharray="6 4" points="${gflPts}" />
            <polyline fill="none" stroke="${TOKENS.battery}" stroke-width="3" points="${gfmPts}" />
          </g>
        </svg>
        <div style="display:flex; justify-content:space-between; font-size:${isPortrait ? "18px" : "20px"}; font-variant-numeric:tabular-nums; margin-top:8px;">
          <span class="accent">Grid-forming (REGF2): <strong>${fmtEs(kpis.f_nadir_gfm_hz, 2)} Hz</strong></span>
          <span style="color:${TOKENS.textSecondary};">Grid-following (REGCP1): <strong>${fmtEs(kpis.f_nadir_gfl_hz, 2)} Hz</strong></span>
        </div>
        <div style="font-size:14px; color:${TOKENS.muted}; margin-top:6px;">
          Equivalente síncrono ilustrativo (SCR 4,5) · +${fmtEs(kpis.p_bess_gfm_delta_mw, 1)} MW aporte inicial GFM
        </div>
      </div>
    </div>
  </div>`;

  const script = `
  const rmsRect = document.getElementById("rms-rect");
  window.__setTime = (tLocal, dur) => {
    for (let i = 0; i < 5; i++) {
      const k = easeOut(prog(tLocal, 0.1 + i * 0.30, 0.55 + i * 0.30));
      const el = document.getElementById("lib-" + i);
      el.style.opacity = String(k);
      el.style.transform = "translateX(" + ((1 - k) * -14).toFixed(1) + "px)";
    }
    const kr = easeInOut(prog(tLocal, 1.0, Math.max(3.6, dur * 0.85)));
    rmsRect.setAttribute("width", String(${padL} + ${cw} * kr));
  };
  window.__setTime(0, 1);
  `;
  return docShell({ fontUrl, width, height, body, script });
}

/** P8 · 259-parameter registry breakdown + real scroll to BOE-A-2020-8965 article. */
export function p8Html({ fontUrl, width, height, series }) {
  const isPortrait = height > width;
  const reg = series.registry;
  const c = reg.counts_by_kind;
  const total = reg.total;
  const pNorm = (c.normative / total) * 100;
  const pMkt = (c.market / total) * 100;
  const pDes = (c.design / total) * 100;
  const pIll = (c.illustrative / total) * 100;

  const kindLabel = (k) =>
    k === "design" ? "diseño" : k === "illustrative" ? "ilustrativo" : k === "normative" ? "normativa" : "mercado";
  const fmtVal = (v, unit) => {
    const valStr = typeof v === "number" ? String(v).replace(".", ",") : String(v);
    if (!unit || unit === "1") return `${valStr} pu`;
    return `${valStr} ${unit}`;
  };
  const rowsHtml = reg.featured
    .slice(0, 6)
    .map((p) => {
      const isTarget = p.key === "poi.reactive_q_over_p_min_ratio";
      return `
      <div style="display:grid; grid-template-columns: 1fr 120px 110px; gap:12px; align-items:center; padding:${isPortrait ? "14px 20px" : "13px 22px"}; background:${isTarget ? TOKENS.batterySoft : TOKENS.surface}; border-left:${isTarget ? `3px solid ${TOKENS.battery}` : "3px solid transparent"}; border-bottom:1px solid ${TOKENS.border};">
        <span class="mono" style="font-size:${isPortrait ? "18px" : "18px"}; color:${isTarget ? TOKENS.textPrimary : TOKENS.textSecondary}; font-weight:${isTarget ? 600 : 400};">${escapeHtml(p.key)}</span>
        <span class="num" style="font-size:19px; color:${TOKENS.textPrimary}; text-align:right;">${escapeHtml(fmtVal(p.value, p.unit))}</span>
        <span class="label" style="font-size:13px; color:${p.verified ? TOKENS.battery : TOKENS.muted}; text-align:right;">${p.verified ? "verificado" : escapeHtml(kindLabel(p.kind))}</span>
      </div>`;
    })
    .join("");

  const body = `
  <div style="position:fixed; inset:0; background:${TOKENS.bg}; padding:${isPortrait ? "86px 72px 260px 72px" : "78px 120px 180px 120px"}; display:flex; flex-direction:column; justify-content:center; gap:${isPortrait ? "26px" : "28px"};">
    <div style="display:flex; justify-content:space-between; align-items:flex-end;">
      <div>
        <div class="label" style="font-size:18px; color:${TOKENS.battery}; margin-bottom:10px;">Respaldo 4 de 6 · Registro de parámetros y BOE</div>
        <div class="num" style="font-size:${isPortrait ? "44px" : "50px"}; line-height:1.08;">Cada norma enlaza a su artículo oficial</div>
      </div>
      <div style="text-align:right;">
        <div class="num accent" style="font-size:${isPortrait ? "56px" : "60px"}; line-height:1;">${total}</div>
        <div class="label" style="font-size:14px; margin-top:4px;">56/56 norm. y mercado OK</div>
      </div>
    </div>

    <!-- Breakdown bar -->
    <div>
      <div style="display:flex; height:24px; width:100%; border-radius:2px; overflow:hidden; gap:2px; margin-bottom:12px;">
        <div style="width:${pNorm.toFixed(1)}%; background:${TOKENS.battery};"></div>
        <div style="width:${pMkt.toFixed(1)}%; background:#ECEEF0;"></div>
        <div style="width:${pDes.toFixed(1)}%; background:#889098;"></div>
        <div style="width:${pIll.toFixed(1)}%; background:#3D454D;"></div>
      </div>
      <div style="display:flex; gap:24px; flex-wrap:wrap; font-size:${isPortrait ? "18px" : "19px"}; color:${TOKENS.textSecondary}; font-variant-numeric:tabular-nums;">
        <span><strong class="accent">${c.normative}</strong> normativos</span>
        <span><strong style="color:${TOKENS.textPrimary};">${c.market}</strong> mercado</span>
        <span><strong>${c.design}</strong> diseño (ADR)</span>
        <span><strong>${c.illustrative}</strong> ilustrativos declarados</span>
      </div>
    </div>

    <div class="panel" style="overflow:hidden;">
      ${rowsHtml}
    </div>

    <div id="boe-card" class="panel-raised" style="padding:${isPortrait ? "24px 28px" : "24px 32px"}; border-left:4px solid ${TOKENS.battery}; opacity:0;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <span class="label" style="font-size:15px; color:${TOKENS.battery};">Ficha oficial verificada · BOE</span>
        <span class="mono" style="font-size:16px; color:${TOKENS.textSecondary};">BOE-A-2020-8965 · Anexo I §2.3.2.1</span>
      </div>
      <div style="font-size:${isPortrait ? "24px" : "26px"}; font-weight:500; color:${TOKENS.textPrimary}; margin-bottom:8px;">
        Orden TED/749/2020 · Módulos de parque eléctrico tipo D
      </div>
      <div style="padding:10px 14px; background:${TOKENS.batterySoft}; font-size:${isPortrait ? "21px" : "22px"}; color:${TOKENS.textPrimary}; font-variant-numeric:tabular-nums; margin-bottom:10px;">
        Capacidad mínima de reactiva en POI: <strong>Q / Pmax = ±0,3</strong> (Figuras 10–11, págs. 62426–62428)
      </div>
      <div class="mono" style="font-size:16px; color:${TOKENS.muted};">https://www.boe.es/buscar/act.php?id=BOE-A-2020-8965#ai</div>
    </div>
  </div>`;

  const script = `
  window.__setTime = (tLocal) => {
    const k = easeOut(prog(tLocal, 0.9, 1.6));
    const card = document.getElementById("boe-card");
    card.style.opacity = String(k);
    card.style.transform = "translateY(" + ((1 - k) * 16).toFixed(1) + "px)";
  };
  window.__setTime(0);
  `;
  return docShell({ fontUrl, width, height, body, script });
}

/**
 * P9 · Continuous single-shot 4-station trace (no cuts!).
 * Used in both main video AND as the real backing shot of the 15 s cut.
 */
export function p9Html({ fontUrl, width, height, series }) {
  const isPortrait = height > width;
  const tr = series.trace;
  const l415 = series.excerpts.launch_day_py.lines.find((l) => l.line === 415)?.text ?? "";
  const l414 = series.excerpts.launch_day_py.lines.find((l) => l.line === 414)?.text ?? "";
  const l416 = series.excerpts.launch_day_py.lines.find((l) => l.line === 416)?.text ?? "";
  const omieNoon = series.excerpts.omie_csv.noon[1].text;
  const omieNight = series.excerpts.omie_csv.night[1].text;

  const stations = [
    {
      step: "01 · Interfaz web",
      title: "56.653 €",
      sub: "/planta?paso=4 · Ingreso bruto día extremo",
      code: 'Botón: «Fuentes de estas cifras» → kpi:hybrid_revenue_eur',
      big: true,
    },
    {
      step: "02 · Panel de traza",
      title: "trace.json",
      sub: `Fijado al commit ${tr.commit_short} · ${tr.total_figures} cifras trazadas`,
      code: 'run: "launch-day" · registry_hash: aee977ee8b…',
    },
    {
      step: "03 · Código del motor",
      title: "launch_day.py:415",
      sub: "simulate_day() + optimize_arbitrage() (HiGHS MILP)",
      code: `${l414.trim()}\n${l415.trim()}  ← línea 415\n${l416.trim()}`,
    },
    {
      step: "04 · Fuente primaria",
      title: "OMIE marginalpdbc",
      sub: "data/market/omie_2026-05-26.csv · marginalpdbc_20260526.1",
      code: `L58  ${omieNoon}\nL90  ${omieNight}`,
    },
  ];

  // In 16:9: horizontal camera glide over 4 cards inside a wide track.
  // In 4:5: vertical stacked continuous pan with highlighted active station rail.
  const body = isPortrait
    ? `
  <div style="position:fixed; inset:0; background:${TOKENS.bg}; padding:88px 72px 260px 72px; display:flex; flex-direction:column; gap:24px;">
    <div>
      <div class="label" style="font-size:18px; color:${TOKENS.battery}; margin-bottom:10px;">Respaldo 5 de 6 · Traza continua en dos clics</div>
      <div class="num" style="font-size:44px; line-height:1.08;">De la cifra al código y a la fuente</div>
    </div>
    <div style="position:relative; flex:1; display:flex; flex-direction:column; justify-content:space-between; padding-left:34px;">
      <div style="position:absolute; left:8px; top:20px; bottom:20px; width:2px; background:${TOKENS.raised};">
        <div id="rail-fill" style="width:100%; height:0%; background:${TOKENS.battery};"></div>
      </div>
      ${stations
        .map(
          (st, i) => `
      <div id="st-${i}" class="panel" style="position:relative; padding:18px 22px; border-left:3px solid ${TOKENS.borderStrong};">
        <div id="dot-${i}" style="position:absolute; left:-35px; top:50%; transform:translateY(-50%); width:14px; height:14px; border-radius:50%; background:${TOKENS.raised}; border:2px solid ${TOKENS.muted};"></div>
        <div class="label" style="font-size:14px; margin-bottom:6px;">${escapeHtml(st.step)}</div>
        <div class="num" style="font-size:${st.big ? "46px" : "30px"}; color:${TOKENS.textPrimary}; line-height:1.1; margin-bottom:4px;">${escapeHtml(st.title)}</div>
        <div style="font-size:18px; color:${TOKENS.textSecondary}; margin-bottom:8px;">${escapeHtml(st.sub)}</div>
        <pre class="mono" style="font-size:15px; line-height:1.45; color:${TOKENS.textPrimary}; background:${TOKENS.bg}; padding:8px 12px; border:1px solid ${TOKENS.border}; white-space:pre-wrap;">${escapeHtml(st.code)}</pre>
      </div>`,
        )
        .join("")}
    </div>
  </div>`
    : `
  <div style="position:fixed; inset:0; background:${TOKENS.bg}; padding:80px 110px 180px 110px; display:flex; flex-direction:column; justify-content:center; gap:34px;">
    <div>
      <div class="label" style="font-size:19px; color:${TOKENS.battery}; margin-bottom:10px;">Respaldo 5 de 6 · Traza continua en dos clics</div>
      <div class="num" style="font-size:52px; line-height:1.08;">De la cifra al código y a su fuente primaria</div>
    </div>
    <div style="position:relative;">
      <div style="position:absolute; left:0; right:0; top:50%; height:2px; background:${TOKENS.raised}; z-index:0;">
        <div id="rail-fill" style="height:100%; width:0%; background:${TOKENS.battery};"></div>
      </div>
      <div style="position:relative; z-index:1; display:grid; grid-template-columns:repeat(4, 1fr); gap:22px;">
        ${stations
          .map(
            (st, i) => `
        <div id="st-${i}" class="panel" style="padding:26px 24px; border-top:3px solid ${TOKENS.borderStrong}; display:flex; flex-direction:column; gap:10px; min-height:360px;">
          <div class="label" style="font-size:14px;">${escapeHtml(st.step)}</div>
          <div class="num" style="font-size:${st.big ? "50px" : "30px"}; color:${TOKENS.textPrimary}; line-height:1.08;">${escapeHtml(st.title)}</div>
          <div style="font-size:18px; color:${TOKENS.textSecondary}; line-height:1.35;">${escapeHtml(st.sub)}</div>
          <pre class="mono" style="margin-top:auto; font-size:14px; line-height:1.45; color:${TOKENS.textPrimary}; background:${TOKENS.bg}; padding:10px 12px; border:1px solid ${TOKENS.border}; white-space:pre-wrap; word-break:break-word;">${escapeHtml(st.code)}</pre>
        </div>`,
          )
          .join("")}
      </div>
    </div>
    <div class="mono" style="font-size:17px; color:${TOKENS.muted};">github.com/Alfonsomongee/central-fv-bess/blob/${escapeHtml(tr.commit_short)}/engine/vega/sim/launch_day.py#L415</div>
  </div>`;

  const script = `
  const isPortrait = ${isPortrait ? "true" : "false"};
  const rail = document.getElementById("rail-fill");
  window.__setTime = (tLocal, dur) => {
    const k = easeInOut(prog(tLocal, 0.05, Math.max(2.2, dur * 0.88)));
    if (isPortrait) rail.style.height = (100 * k).toFixed(1) + "%";
    else rail.style.width = (100 * k).toFixed(1) + "%";
    for (let i = 0; i < 4; i++) {
      const st = document.getElementById("st-" + i);
      const start = i * 0.22;
      const active = k >= start;
      const current = k >= start && k < start + 0.28;
      st.style.opacity = active ? "1" : "0.42";
      if (isPortrait) {
        st.style.borderLeftColor = active ? "${TOKENS.battery}" : "${TOKENS.borderStrong}";
        const dot = document.getElementById("dot-" + i);
        if (dot) {
          dot.style.background = active ? "${TOKENS.battery}" : "${TOKENS.raised}";
          dot.style.borderColor = active ? "${TOKENS.battery}" : "${TOKENS.muted}";
        }
      } else {
        st.style.borderTopColor = active ? "${TOKENS.battery}" : "${TOKENS.borderStrong}";
        st.style.transform = current ? "translateY(-8px)" : "translateY(0)";
      }
    }
  };
  window.__setTime(0, 1);
  `;
  return docShell({ fontUrl, width, height, body, script });
}

/** P10 · 834 green CI tests + static guards + real benchmarks + 2 honest xfail limits. */
export function p10Html({ fontUrl, width, height, series }) {
  const isPortrait = height > width;
  const v = series.validation;
  const t = v.tests;
  const aemet = v.crosscheck.temp_vs_aemet;
  const cams = v.crosscheck.ghi_vs_cams;
  const pvgisPoa = v.pvgis.rows[0];
  const pvgisFull = v.pvgis.rows[2];

  const bars = [
    { label: `AEMET 4410X Mérida (${aemet.n} d)`, val: `r = ${fmtEs(aemet.r, 3)}`, pct: aemet.r * 100, note: `sesgo +${fmtEs(aemet.bias, 2)} °C` },
    { label: `CAMS satélite (${fmtEs(cams.n, 0)} h sol)`, val: `r = ${fmtEs(cams.r, 3)}`, pct: cams.r * 100, note: `ratio ${fmtEs(cams.annual_ratio_ours_over_cams, 3)}` },
    { label: "PVGIS 5.3 POA anual", val: `+${fmtEs(pvgisPoa.diff_pct, 2)} %`, pct: 96, note: "tolerancia ≤ 3 %" },
  ];

  const barsHtml = bars
    .map(
      (b, i) => `
    <div style="margin-bottom:${isPortrait ? "18px" : "18px"};">
      <div style="display:flex; justify-content:space-between; font-size:${isPortrait ? "19px" : "20px"}; margin-bottom:6px;">
        <span style="color:${TOKENS.textPrimary};">${escapeHtml(b.label)}</span>
        <span class="num accent">${escapeHtml(b.val)} <span style="color:${TOKENS.muted}; font-size:16px;">(${escapeHtml(b.note)})</span></span>
      </div>
      <div style="height:14px; background:${TOKENS.raised}; border-radius:2px; overflow:hidden;">
        <div id="bench-${i}" style="height:100%; width:0%; background:${TOKENS.battery};"></div>
      </div>
    </div>`,
    )
    .join("");

  const body = `
  <div style="position:fixed; inset:0; background:${TOKENS.bg}; padding:${isPortrait ? "84px 72px 260px 72px" : "76px 120px 180px 120px"}; display:flex; flex-direction:column; justify-content:center; gap:${isPortrait ? "26px" : "28px"};">
    <div style="display:flex; justify-content:space-between; align-items:flex-end;">
      <div>
        <div class="label" style="font-size:18px; color:${TOKENS.battery}; margin-bottom:10px;">Respaldo 6 de 6 · Validación, pruebas y límites</div>
        <div class="num" style="font-size:${isPortrait ? "44px" : "50px"}; line-height:1.08;">Pruebas continuas y límites a la vista</div>
      </div>
      <div style="text-align:right;">
        <div id="test-count" class="num accent" style="font-size:${isPortrait ? "68px" : "76px"}; line-height:0.98;">0</div>
        <div class="label" style="font-size:14px; margin-top:6px;">pruebas en verde · CI ${v.ci_commit}</div>
      </div>
    </div>

    <div style="display:flex; gap:${isPortrait ? "12px" : "18px"};">
      <div class="panel" style="flex:1; padding:16px 20px;">
        <div class="num" style="font-size:${isPortrait ? "34px" : "36px"};">${t.python_passed}</div>
        <div style="font-size:16px; color:${TOKENS.textSecondary};">motor Python</div>
      </div>
      <div class="panel" style="flex:1; padding:16px 20px;">
        <div class="num" style="font-size:${isPortrait ? "34px" : "36px"};">${t.vitest_passed}</div>
        <div style="font-size:16px; color:${TOKENS.textSecondary};">web Vitest</div>
      </div>
      <div class="panel" style="flex:1; padding:16px 20px;">
        <div class="num" style="font-size:${isPortrait ? "34px" : "36px"};">${t.playwright_ci_passed}</div>
        <div style="font-size:16px; color:${TOKENS.textSecondary};">Playwright E2E</div>
      </div>
    </div>

    <div style="display:flex; flex-direction:${isPortrait ? "column" : "row"}; gap:${isPortrait ? "20px" : "28px"};">
      <div class="panel" style="flex:1.25; padding:22px 26px;">
        <div class="label" style="font-size:14px; margin-bottom:16px;">Contrastes externos independientes (ADR 0040)</div>
        ${barsHtml}
        <div style="font-size:16px; color:${TOKENS.textSecondary}; padding-top:8px; border-top:1px solid ${TOKENS.border}; font-variant-numeric:tabular-nums;">
          Guardas: <strong style="color:${TOKENS.textPrimary};">0 literales</strong> / ${t.literals_files} fich. · <strong style="color:${TOKENS.textPrimary};">${t.wcag_passed}/${t.wcag_total}</strong> WCAG AA · <strong style="color:${TOKENS.textPrimary};">${t.cited_engine_files}</strong> fich. citados
        </div>
      </div>

      <div id="xfail-box" class="panel-raised" style="flex:0.85; padding:22px 26px; border-left:3px solid ${TOKENS.textPrimary}; opacity:0; display:flex; flex-direction:column; gap:14px; justify-content:center;">
        <div class="label" style="font-size:14px; color:${TOKENS.textPrimary};">▲ Límites abiertos (${t.python_xfailed} xfail estrictos)</div>
        <div style="font-size:${isPortrait ? "19px" : "19px"}; color:${TOKENS.textSecondary}; line-height:1.4;">
          <strong style="color:${TOKENS.textPrimary};">1. PVGIS rendimiento anual:</strong> +${fmtEs(pvgisFull.diff_pct, 2)} % (&gt; 3 %, sin coeficientes Huld propios de TOPCon).
        </div>
        <div style="font-size:${isPortrait ? "19px" : "19px"}; color:${TOKENS.textSecondary}; line-height:1.4;">
          <strong style="color:${TOKENS.textPrimary};">2. GFM hueco de tensión:</strong> excluido de publicación; REGF2 en ANDES carece de limitador de corriente.
        </div>
      </div>
    </div>
  </div>`;

  const script = `
  const targets = [${bars.map((b) => b.pct.toFixed(1)).join(", ")}];
  const cnt = document.getElementById("test-count");
  const xfail = document.getElementById("xfail-box");
  window.__setTime = (tLocal) => {
    const kc = easeOut(prog(tLocal, 0.0, 1.1));
    cnt.textContent = String(Math.round(${t.total_passed} * kc));
    for (let i = 0; i < targets.length; i++) {
      const kb = easeOut(prog(tLocal, 0.4 + i * 0.28, 1.4 + i * 0.28));
      document.getElementById("bench-" + i).style.width = (targets[i] * kb).toFixed(1) + "%";
    }
    const kx = easeOut(prog(tLocal, 1.5, 2.2));
    xfail.style.opacity = String(kx);
  };
  window.__setTime(0);
  `;
  return docShell({ fontUrl, width, height, body, script });
}
