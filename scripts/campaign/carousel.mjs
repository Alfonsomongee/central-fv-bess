/**
 * Minimalist editorial carousel template (1080×1350, 10 pages) for Vega del Guadiana.
 * Visual system: deep graphite #0A0A0C, secondary #141417, 1 px hairlines rgba(255,255,255,0.08),
 * single BESS accent #88C888 (from @vega/ui-tokens), sober amber/red text dots for limits/incidents,
 * self-hosted Inter Variable + JetBrains Mono Variable (SIL OFL 1.1).
 */

export const CAROUSEL_W = 1080;
export const CAROUSEL_H = 1350;

const C = {
  bg: "#0A0A0C",
  surface: "#141417",
  line: "rgba(255, 255, 255, 0.08)",
  lineStrong: "rgba(255, 255, 255, 0.16)",
  text: "#F5F5F7",
  secondary: "#A1A1A6",
  tertiary: "#6E6E73",
  accent: "#88C888",
  amber: "#FF9F0A",
  red: "#FF453A",
};

function esc(s) {
  return String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function fmtEs(n, digits = 0) {
  return new Intl.NumberFormat("es-ES", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: true,
  })
    .format(n)
    .replaceAll("-", "−");
}

function fontFaces({ interUrl, monoUrl }) {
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

export function carouselBaseStyles(fonts) {
  return `
  ${fontFaces(fonts)}
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${CAROUSEL_W}px;
    background: ${C.bg};
    color: ${C.text};
    font-family: "Inter", "Segoe UI", system-ui, sans-serif;
    font-variant-numeric: tabular-nums;
    -webkit-font-smoothing: antialiased;
    text-rendering: geometricPrecision;
  }
  .slide {
    position: relative;
    width: ${CAROUSEL_W}px;
    height: ${CAROUSEL_H}px;
    padding: 72px 80px 72px 80px;
    background: ${C.bg};
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    overflow: hidden;
  }
  .hdr {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    margin-bottom: 52px;
  }
  .kicker {
    font-family: "JetBrains Mono", "Consolas", monospace;
    font-size: 15px;
    font-weight: 500;
    letter-spacing: 0.06em;
    color: ${C.tertiary};
    font-feature-settings: "zero" 1;
  }
  .page-num {
    font-family: "JetBrains Mono", "Consolas", monospace;
    font-size: 15px;
    font-weight: 400;
    color: ${C.tertiary};
    font-variant-numeric: tabular-nums;
  }
  h1.title {
    font-size: 50px;
    font-weight: 600;
    line-height: 1.08;
    letter-spacing: -0.025em;
    color: ${C.text};
    margin-bottom: 44px;
  }
  .sec-label {
    font-family: "JetBrains Mono", "Consolas", monospace;
    font-size: 13px;
    font-weight: 500;
    letter-spacing: 0.07em;
    text-transform: uppercase;
    color: ${C.tertiary};
    margin-bottom: 14px;
  }
  .body {
    font-size: 23px;
    font-weight: 400;
    line-height: 1.46;
    color: ${C.secondary};
  }
  .body strong { color: ${C.text}; font-weight: 500; }
  .mono {
    font-family: "JetBrains Mono", "Consolas", monospace;
    font-variant-numeric: tabular-nums;
    font-feature-settings: "zero" 1;
  }
  .v0 {
    font-family: "JetBrains Mono", "Consolas", monospace;
    font-feature-settings: "zero" 1;
    text-transform: none;
    letter-spacing: 0;
  }
  .accent { color: ${C.accent}; }
  .amber { color: ${C.amber}; }
  .red { color: ${C.red}; }
  .dot {
    display: inline-block;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    vertical-align: middle;
    margin-right: 10px;
    flex-shrink: 0;
  }
  .hr {
    height: 1px;
    background: ${C.line};
    width: 100%;
  }
  .surface {
    background: ${C.surface};
    border: 1px solid ${C.line};
    border-radius: 10px;
    padding: 26px 28px;
  }
  .kpi-row {
    display: flex;
    align-items: stretch;
    border-top: 1px solid ${C.line};
    border-bottom: 1px solid ${C.line};
    padding: 24px 0;
  }
  .kpi-item {
    flex: 1;
    padding-right: 22px;
  }
  .kpi-item + .kpi-item {
    border-left: 1px solid ${C.line};
    padding-left: 24px;
  }
  .kpi-val {
    font-size: 32px;
    font-weight: 600;
    line-height: 1.1;
    letter-spacing: -0.02em;
    color: ${C.text};
    font-variant-numeric: tabular-nums;
  }
  .kpi-sub {
    font-size: 16px;
    line-height: 1.35;
    color: ${C.tertiary};
    margin-top: 6px;
  }
  .list-row {
    display: grid;
    padding: 20px 0;
    border-top: 1px solid ${C.line};
    align-items: baseline;
  }
  .list-row:last-child { border-bottom: 1px solid ${C.line}; }
  .ftr {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    padding-top: 22px;
    border-top: 1px solid ${C.line};
    font-size: 13px;
    color: ${C.tertiary};
  }
  .ftr-left {
    font-family: "JetBrains Mono", "Consolas", monospace;
    font-size: 13px;
    color: ${C.tertiary};
    font-feature-settings: "zero" 1;
  }
  .ftr-right {
    font-family: "JetBrains Mono", "Consolas", monospace;
    font-size: 12px;
    letter-spacing: 0.05em;
    color: ${C.tertiary};
  }`;
}

function slide({ pageNum, kickerHtml, title, bodyHtml, footerLeft }) {
  return `
  <section class="slide">
    <div>
      <header class="hdr">
        <span class="kicker">${kickerHtml}</span>
        <span class="page-num">${pageNum} / 10</span>
      </header>
      <h1 class="title">${esc(title)}</h1>
      ${bodyHtml}
    </div>
    <footer class="ftr">
      <span class="ftr-left">${esc(footerLeft)}</span>
      <span class="ftr-right">PLANTA FICTICIA · DATOS Y CÁLCULOS REALES</span>
    </footer>
  </section>`;
}

function omieSvg(rows) {
  const w = 920, h = 340, pL = 56, pR = 24, pT = 36, pB = 40;
  const cw = w - pL - pR, ch = h - pT - pB;
  const minP = -20, maxP = 180;
  const x = (i) => pL + (i / (rows.length - 1)) * cw;
  const y = (v) => pT + ((maxP - v) / (maxP - minP)) * ch;
  const pts = rows.map((r, i) => `${x(i).toFixed(1)},${y(r.price_es_eur_per_mwh).toFixed(1)}`).join(" ");
  const negRects = rows
    .map((r, i) => {
      if (r.price_es_eur_per_mwh > 0) return "";
      const bw = cw / rows.length + 0.8;
      return `<rect x="${(x(i) - bw / 2).toFixed(1)}" y="${y(0).toFixed(1)}" width="${bw.toFixed(1)}" height="${(pT + ch - y(0)).toFixed(1)}" fill="rgba(136,200,136,0.12)" />`;
    })
    .join("");

  const x14 = x(56), y14 = y(rows[56].price_es_eur_per_mwh);
  const x22 = x(88), y22 = y(rows[88].price_es_eur_per_mwh);

  return `
  <div class="surface" style="padding: 20px 20px 14px 20px;">
    <div style="display:flex; justify-content:space-between; align-items:baseline; margin-bottom:10px; padding: 0 8px;">
      <span class="mono" style="font-size:13px; color:${C.tertiary};">PRECIO OMIE ESPAÑA · 26/05/2026 (€/MWh)</span>
      <span class="mono" style="font-size:13px; color:${C.tertiary};">96 cuartos de hora</span>
    </div>
    <svg viewBox="0 0 ${w} ${h}" width="100%" style="display:block;">
      ${negRects}
      <line x1="${pL}" y1="${y(167.2).toFixed(1)}" x2="${pL + cw}" y2="${y(167.2).toFixed(1)}" stroke="rgba(255,255,255,0.05)" stroke-dasharray="3 4" />
      <line x1="${pL}" y1="${y(80).toFixed(1)}" x2="${pL + cw}" y2="${y(80).toFixed(1)}" stroke="rgba(255,255,255,0.05)" stroke-dasharray="3 4" />
      <line x1="${pL}" y1="${y(0).toFixed(1)}" x2="${pL + cw}" y2="${y(0).toFixed(1)}" stroke="rgba(255,255,255,0.18)" stroke-dasharray="4 4" />
      <text x="${pL - 12}" y="${(y(167.2) + 5).toFixed(1)}" fill="${C.tertiary}" font-family="JetBrains Mono, monospace" font-size="13" text-anchor="end">167</text>
      <text x="${pL - 12}" y="${(y(80) + 5).toFixed(1)}" fill="${C.tertiary}" font-family="JetBrains Mono, monospace" font-size="13" text-anchor="end">80</text>
      <text x="${pL - 12}" y="${(y(0) + 5).toFixed(1)}" fill="${C.secondary}" font-family="JetBrains Mono, monospace" font-size="13" text-anchor="end">0</text>
      <polyline fill="none" stroke="${C.text}" stroke-width="2.4" stroke-linejoin="round" points="${pts}" />
      <circle cx="${x14.toFixed(1)}" cy="${y14.toFixed(1)}" r="5.5" fill="${C.accent}" stroke="${C.surface}" stroke-width="2" />
      <text x="${x14.toFixed(1)}" y="${(y14 - 18).toFixed(1)}" fill="${C.accent}" font-family="JetBrains Mono, monospace" font-size="14" font-weight="500" text-anchor="middle">14:00 · −0,39 €/MWh</text>
      <circle cx="${x22.toFixed(1)}" cy="${y22.toFixed(1)}" r="5.5" fill="${C.text}" stroke="${C.surface}" stroke-width="2" />
      <text x="${(x22 - 14).toFixed(1)}" y="${(y22 - 14).toFixed(1)}" fill="${C.text}" font-family="JetBrains Mono, monospace" font-size="14" font-weight="500" text-anchor="end">22:00 · 167,20 €/MWh</text>
      <text x="${pL}" y="${h - 10}" fill="${C.tertiary}" font-family="JetBrains Mono, monospace" font-size="13">00:00</text>
      <text x="${x(24).toFixed(1)}" y="${h - 10}" fill="${C.tertiary}" font-family="JetBrains Mono, monospace" font-size="13" text-anchor="middle">06:00</text>
      <text x="${x(48).toFixed(1)}" y="${h - 10}" fill="${C.tertiary}" font-family="JetBrains Mono, monospace" font-size="13" text-anchor="middle">12:00</text>
      <text x="${x(72).toFixed(1)}" y="${h - 10}" fill="${C.tertiary}" font-family="JetBrains Mono, monospace" font-size="13" text-anchor="middle">18:00</text>
      <text x="${pL + cw}" y="${h - 10}" fill="${C.tertiary}" font-family="JetBrains Mono, monospace" font-size="13" text-anchor="end">24:00</text>
    </svg>
  </div>`;
}

function rmsSvg(evRows, kpis) {
  const w = 920, h = 264, pL = 64, pR = 24, pT = 22, pB = 36;
  const cw = w - pL - pR, ch = h - pT - pB;
  const fMin = 49.35, fMax = 50.05;
  const x = (t) => pL + (t / 12.0) * cw;
  const y = (f) => pT + ((fMax - f) / (fMax - fMin)) * ch;
  const gfm = evRows.map((r) => `${x(r.t_s).toFixed(1)},${y(r.f_gfm_hz).toFixed(1)}`).join(" ");
  const gfl = evRows.map((r) => `${x(r.t_s).toFixed(1)},${y(r.f_gfl_hz).toFixed(1)}`).join(" ");

  return `
  <div class="surface" style="padding: 20px 20px 18px 20px;">
    <div style="display:flex; justify-content:space-between; align-items:baseline; margin-bottom:8px; padding: 0 8px;">
      <span class="mono" style="font-size:13px; color:${C.tertiary};">CONTINGENCIA 120 MW · SCR 4,5 (Hz)</span>
      <span class="mono" style="font-size:12px; color:${C.tertiary};">Simulación fasorial RMS, no EMT</span>
    </div>
    <svg viewBox="0 0 ${w} ${h}" width="100%" style="display:block;">
      <line x1="${pL}" y1="${y(50.0).toFixed(1)}" x2="${pL + cw}" y2="${y(50.0).toFixed(1)}" stroke="rgba(255,255,255,0.08)" stroke-dasharray="3 4" />
      <line x1="${pL}" y1="${y(49.5).toFixed(1)}" x2="${pL + cw}" y2="${y(49.5).toFixed(1)}" stroke="rgba(255,255,255,0.08)" stroke-dasharray="3 4" />
      <text x="${pL - 12}" y="${(y(50.0) + 5).toFixed(1)}" fill="${C.tertiary}" font-family="JetBrains Mono, monospace" font-size="13" text-anchor="end">50,0</text>
      <text x="${pL - 12}" y="${(y(49.5) + 5).toFixed(1)}" fill="${C.tertiary}" font-family="JetBrains Mono, monospace" font-size="13" text-anchor="end">49,5</text>
      <polyline fill="none" stroke="${C.secondary}" stroke-width="2.1" stroke-dasharray="6 5" points="${gfl}" />
      <polyline fill="none" stroke="${C.accent}" stroke-width="2.6" stroke-linejoin="round" points="${gfm}" />
      <text x="${pL}" y="${h - 8}" fill="${C.tertiary}" font-family="JetBrains Mono, monospace" font-size="13">0 s</text>
      <text x="${x(3).toFixed(1)}" y="${h - 8}" fill="${C.tertiary}" font-family="JetBrains Mono, monospace" font-size="13" text-anchor="middle">3 s</text>
      <text x="${x(6).toFixed(1)}" y="${h - 8}" fill="${C.tertiary}" font-family="JetBrains Mono, monospace" font-size="13" text-anchor="middle">6 s</text>
      <text x="${x(9).toFixed(1)}" y="${h - 8}" fill="${C.tertiary}" font-family="JetBrains Mono, monospace" font-size="13" text-anchor="middle">9 s</text>
      <text x="${pL + cw}" y="${h - 8}" fill="${C.tertiary}" font-family="JetBrains Mono, monospace" font-size="13" text-anchor="end">12 s</text>
    </svg>
    <div style="display:flex; justify-content:space-between; align-items:center; padding: 14px 8px 0 8px; border-top:1px solid ${C.line}; margin-top:8px; font-size:17px;">
      <span style="display:flex; align-items:center; gap:10px; color:${C.text};">
        <span style="display:inline-block; width:18px; height:2.5px; background:${C.accent}; flex-shrink:0;"></span>
        <span>Grid-forming (<span class="mono" style="font-size:15px;">REGF2</span>): <strong class="accent">${fmtEs(kpis.f_nadir_gfm_hz, 2)} Hz</strong> (+${fmtEs(kpis.p_bess_gfm_delta_mw, 1)} MW)</span>
      </span>
      <span style="display:flex; align-items:center; gap:10px; color:${C.secondary};">
        <span style="display:inline-block; width:18px; height:0; border-top:2px dashed ${C.secondary}; flex-shrink:0;"></span>
        <span>Grid-following (<span class="mono" style="font-size:15px;">REGCP1</span>): <strong>${fmtEs(kpis.f_nadir_gfl_hz, 2)} Hz</strong></span>
      </span>
    </div>
  </div>`;
}

export function buildCarouselHtml({ fonts, coverDataUrl, series, dailyRuns }) {
  const reg = series.registry.counts_by_kind;
  const regTotal = series.registry.total;
  const pNorm = (reg.normative / regTotal) * 100;
  const pMkt = (reg.market / regTotal) * 100;
  const pDes = (reg.design / regTotal) * 100;
  const pIll = (reg.illustrative / regTotal) * 100;

  const l415 = series.excerpts.launch_day_py.lines.find((l) => l.line === 415)?.text?.trim() ?? '"hybrid_revenue_eur": round(rev_cum_eur, 2),';
  const dayKpis = series.launch_day.kpis;
  const yrHyb = (series.year.kpis.revenue_eur / 1e6).toFixed(2).replace(".", ",");
  const yrPv = (series.year.kpis.pv_only_revenue_eur / 1e6).toFixed(2).replace(".", ",");
  const aemet = series.validation.crosscheck.temp_vs_aemet;
  const cams = series.validation.crosscheck.ghi_vs_cams;
  const entsoeRows = series.validation.crosscheck.imbalance_prices_es.rows;
  const pvgisPoa = series.validation.pvgis.rows[0];
  const pvgisFull = series.validation.pvgis.rows[2];

  // Page 1 — Cover
  const p1 = `
  <section class="slide" style="padding: 72px 80px;">
    <img src="${coverDataUrl}" style="position:absolute; inset:0; width:100%; height:100%; object-fit:cover; opacity:0.26; pointer-events:none;" />
    <div style="position:absolute; inset:0; background:linear-gradient(180deg, rgba(10,10,12,0.74) 0%, rgba(10,10,12,0.92) 56%, rgba(10,10,12,0.99) 100%); pointer-events:none;"></div>

    <header class="hdr" style="position:relative; z-index:2; margin-bottom:0;">
      <span class="kicker" style="color:${C.accent};">CUADERNO TÉCNICO · V1.2</span>
      <span class="page-num">1 / 10</span>
    </header>

    <div style="position:relative; z-index:2; margin-top:auto; margin-bottom:76px;">
      <h1 style="font-size:64px; font-weight:600; line-height:1.05; letter-spacing:-0.03em; color:${C.text}; max-width:880px; margin-bottom:32px;">
        De un prototipo HTML a un simulador híbrido auditable
      </h1>
      <p style="font-size:25px; line-height:1.45; color:${C.secondary}; max-width:820px; margin-bottom:58px;">
        Arquitectura, fuentes públicas, incidencias en producción y límites abiertos de Vega del Guadiana (162 MWp FV + 96 MW / 384 MWh BESS).
      </p>
      <div style="display:flex; align-items:center; border-top:1px solid ${C.lineStrong}; border-bottom:1px solid ${C.line}; padding:26px 0; font-size:22px; color:${C.text}; font-weight:500;">
        <span style="padding-right:34px;">5 fuentes públicas</span>
        <span style="padding:0 34px; border-left:1px solid ${C.lineStrong};">259 parámetros</span>
        <span style="padding-left:34px; border-left:1px solid ${C.lineStrong};">2 límites abiertos</span>
      </div>
    </div>

    <footer class="ftr" style="position:relative; z-index:2;">
      <span style="font-size:15px; font-weight:500; color:${C.secondary};">Vega del Guadiana</span>
      <span class="ftr-right">PLANTA FICTICIA · DATOS Y CÁLCULOS REALES</span>
    </footer>
  </section>`;

  // Page 2 — Audit v0
  const p2 = slide({
    pageNum: 2,
    kickerHtml: `01 · AUDITORÍA DE LA <span class="v0">v0</span>`,
    title: "Por qué se descartó el prototipo inicial",
    footerLeft: "docs/LEGACY_AUDIT.md · PR #1–#6",
    bodyHtml: `
      <div style="margin-bottom:44px;">
        ${[
          ["157 MW a las 09:15", "Incompatible con 162 MWp instalados en Mérida."],
          ["55 t como «ISO 20 ft estándar»", "El peso bruto máximo ISO 668 ronda 30,5–36 t."],
          ["Fuente: «§2 PROMPT»", "Curvas M1–M12 guionizadas en el navegador."],
          ["BOE-A-2020-17287", "Apuntaba a un nombramiento judicial; el RD 1183/2020 es 17278."],
        ]
          .map(
            ([lead, desc], i) => `
          <div class="list-row" style="grid-template-columns: 330px 1fr; gap: 28px;">
            <span class="${i === 3 ? "mono" : ""}" style="font-size:${i === 3 ? "20px" : "22px"}; font-weight:500; color:${C.text};">${esc(lead)}</span>
            <span style="font-size:21px; line-height:1.4; color:${C.secondary};">${esc(desc)}</span>
          </div>`,
          )
          .join("")}
      </div>

      <div style="margin-bottom:34px; padding-left:24px; border-left:2px solid ${C.accent};">
        <div class="sec-label accent">Arquitectura desde cero · ADR 0001</div>
        <p class="body">
          Se descartó la <span class="v0" style="color:${C.text}; font-size:21px;">v0</span> conservando una regla: toda cifra declara fuente y nivel de verificación. Un test automático bloquea literales de dominio en el código web (<strong class="accent">0</strong> en <strong>179</strong> ficheros).
        </p>
      </div>

      <div class="surface">
        <div class="sec-label">Nota técnica · ADR 0006</div>
        <p class="body" style="font-size:21px; line-height:1.45;">
          Smart App Control en Windows bloqueó <span class="mono" style="color:${C.text}; font-size:19px;">highspy</span> → fijados <span class="mono" style="color:${C.text}; font-size:19px;">scipy.optimize.milp</span> y <span class="mono" style="color:${C.text}; font-size:19px;">mypy</span> en Python puro.
        </p>
      </div>`,
  });

  // Page 3 — OMIE & Open-Meteo
  const p3 = slide({
    pageNum: 3,
    kickerHtml: "02 · DATOS REALES DE MERCADO Y METEOROLOGÍA",
    title: "Selección del día de referencia (OMIE + Open-Meteo)",
    footerLeft: "PR #7–#15 · ADR 0005, ADR 0007",
    bodyHtml: `
      <div style="margin-bottom:32px;">${omieSvg(series.launch_day.rows)}</div>

      <div class="kpi-row" style="margin-bottom:34px;">
        <div class="kpi-item">
          <div class="kpi-val accent">#1 / 47</div>
          <div class="kpi-sub">candidatos (93 días)</div>
        </div>
        <div class="kpi-item">
          <div class="kpi-val">25 / 96</div>
          <div class="kpi-sub">cuartos ≤ 0 €/MWh</div>
        </div>
        <div class="kpi-item">
          <div class="kpi-val">984 W/m²</div>
          <div class="kpi-sub">GHI a las 14:00</div>
        </div>
      </div>

      <div style="padding-left:24px; border-left:2px solid ${C.lineStrong}; margin-bottom:28px;">
        <div class="sec-label">Corrección en revisión física · PR #14–#15 · ADR 0007</div>
        <p class="body" style="font-size:21px; line-height:1.46;">
          La red externa colgaba directa del POI: el SCR no modificaba la tensión y faltaba control Q/V. Se incorporó equivalente de Thévenin, control Q/V y contraste automático con PVGIS (desvío inicial <strong style="color:${C.text};">+4,33 %</strong> documentado sin recalibrar pérdidas a mano).
        </p>
      </div>

      <div class="hr" style="margin-bottom:20px;"></div>
      <p style="font-size:20px; line-height:1.4; color:${C.secondary};">
        Día de referencia (previsión perfecta, bruto): <strong class="accent">${fmtEs(Math.round(dayKpis.hybrid_revenue_eur), 0)} €</strong> con BESS frente a <strong style="color:${C.text};">${fmtEs(Math.round(dayKpis.pv_only_revenue_eur), 0)} €</strong> solo FV.
      </p>`,
  });

  // Page 4 — Physics & optimization
  const p4 = slide({
    pageNum: 4,
    kickerHtml: "03 · MOTOR FÍSICO Y OPTIMIZACIÓN",
    title: "Cuatro librerías abiertas y 48 referencias IEEE",
    footerLeft: "data/bibliography/references.yaml · ADR 0011",
    bodyHtml: `
      <div style="margin-bottom:36px;">
        ${[
          ["pvlib 0.16.1", "Seguidor 1P, Perez, bifacial, Faiman y Huld", "DOI 10.1002/pip.1085"],
          ["pandapower 3.5.6", "Flujo AC, equivalente Thévenin e IEC 60909", "Thurner et al. 2018"],
          ["HiGHS (SciPy 1.16)", "Arbitraje MILP determinista", "Huangfu & Hall 2018"],
          ["ANDES 2.0.0 (RMS)", "Dinámica fasorial de secuencia positiva, sin EMT", "Cui et al. 2021 · REE ET-GFM"],
          ["NREL BLAST-Lite", "Degradación a 10 años, SoH 89,48 %", "Gasper et al. 2023"],
        ]
          .map(
            ([lib, desc, ref]) => `
          <div class="list-row" style="grid-template-columns: 235px 1fr; gap: 22px; padding: 17px 0;">
            <span class="mono" style="font-size:17px; font-weight:500; color:${C.text};">${esc(lib)}</span>
            <div>
              <div style="font-size:20px; color:${C.secondary}; line-height:1.32;">${esc(desc)}</div>
              <div class="mono" style="font-size:13px; color:${C.tertiary}; margin-top:4px;">${esc(ref)}</div>
            </div>
          </div>`,
          )
          .join("")}
      </div>

      ${rmsSvg(series.event_rms.rows, series.event_rms.kpis)}`,
  });

  // Page 5 — Automation
  const p5 = slide({
    pageNum: 5,
    kickerHtml: "04 · OPERACIÓN AUTOMÁTICA",
    title: "Ejecución horaria sin servidor y serie de 365 días",
    footerLeft: "daily-run.yml · PR #57, PR #119 · ADR 0037",
    bodyHtml: `
      <div class="kpi-row" style="margin-bottom:36px;">
        <div class="kpi-item">
          <div class="kpi-val">${dailyRuns.total_runs}</div>
          <div class="kpi-sub">ejecuciones</div>
        </div>
        <div class="kpi-item">
          <div class="kpi-val accent">${fmtEs(dailyRuns.success_rate_pct, 0)} %</div>
          <div class="kpi-sub">éxito (${dailyRuns.success_runs}/${dailyRuns.total_runs})</div>
        </div>
        <div class="kpi-item">
          <div class="kpi-val">365 d</div>
          <div class="kpi-sub">${yrHyb} vs ${yrPv} M€</div>
        </div>
      </div>

      <div class="surface" style="margin-bottom:44px;">
        <div class="sec-label">daily-run.yml · cron 25 * * * * → live-runs</div>
        <p class="body" style="font-size:22px; line-height:1.45;">
          Recalcula <strong>ayer</strong> (satélite + OMIE), <strong>hoy</strong> (en curso) y <strong>mañana</strong> (previsión D-1) con compactación mensual (<span class="mono" style="font-size:18px; color:${C.text};">ADR 0037</span>). REData (5 min) se consulta en el navegador sin almacenarse en git (<span class="mono" style="font-size:18px; color:${C.text};">ADR 0016</span>).
        </p>
      </div>

      <div class="sec-label" style="margin-bottom:6px;">3 incidencias registradas en producción</div>
      <div>
        ${[
          ["11 dic · ReadTimeout Open-Meteo (30 s)", "Resuelto con reintentos y tolerancia por jornada (PR #57).", C.amber],
          ["15 dic · Invalidez por registry_hash", "Editar metadatos descartó la previsión D-1; separado en pv_model_hash (PR #119).", C.amber],
          ["17 dic · NameError: tempfile", "Regresión introducida en PR #119 que tumbó 2 ejecuciones antes del parche.", C.red],
        ]
          .map(
            ([head, desc, dotColor]) => `
          <div class="list-row" style="grid-template-columns: 1fr; gap: 6px; padding: 22px 0;">
            <div style="display:flex; align-items:center; font-size:21px; font-weight:500; color:${C.text};">
              <span class="dot" style="background:${dotColor};"></span>
              <span>${esc(head)}</span>
            </div>
            <div style="font-size:20px; line-height:1.42; color:${C.secondary}; padding-left:16px;">${esc(desc)}</div>
          </div>`,
          )
          .join("")}
      </div>`,
  });

  // Page 6 — Registry & licenses
  const p6 = slide({
    pageNum: 6,
    kickerHtml: "05 · REGISTRO DE PARÁMETROS Y LICENCIAS",
    title: "259 parámetros clasificados y 3 exclusiones",
    footerLeft: "PR #72 · ADR 0028, ADR 0029 · BOE-A-2020-8965",
    bodyHtml: `
      <div style="margin-bottom:36px;">
        <div style="display:flex; height:8px; width:100%; border-radius:4px; overflow:hidden; gap:3px; margin-bottom:20px;">
          <div style="width:${pNorm.toFixed(1)}%; background:${C.accent};"></div>
          <div style="width:${pMkt.toFixed(1)}%; background:${C.text};"></div>
          <div style="width:${pDes.toFixed(1)}%; background:${C.secondary};"></div>
          <div style="width:${pIll.toFixed(1)}%; background:rgba(255,255,255,0.22);"></div>
        </div>
        <div style="display:grid; grid-template-columns: repeat(4, 1fr); gap:16px;">
          <div><div class="kpi-val accent" style="font-size:28px;">${reg.normative}</div><div class="kpi-sub">normativos</div></div>
          <div><div class="kpi-val" style="font-size:28px;">${reg.market}</div><div class="kpi-sub">mercado</div></div>
          <div><div class="kpi-val" style="font-size:28px; color:${C.secondary};">${reg.design}</div><div class="kpi-sub">diseño</div></div>
          <div><div class="kpi-val" style="font-size:28px; color:${C.tertiary};">${reg.illustrative}</div><div class="kpi-sub">ilustrativos</div></div>
        </div>
      </div>

      <div class="surface" style="margin-bottom:40px;">
        <div class="sec-label accent">Ejemplo verificado · BOE-A-2020-8965</div>
        <div style="font-size:23px; font-weight:500; color:${C.text}; margin-bottom:8px;">Orden TED/749/2020 · Anexo I §2.3.2.1</div>
        <p class="body" style="font-size:20px; line-height:1.46;">
          <span class="mono" style="font-size:17px; color:${C.text};">poi.reactive_q_over_p_min_ratio = ±0,3 pu</span>. <strong>56/56</strong> parámetros normativos y de mercado con URL, localizador y cita literal.
        </p>
      </div>

      <div>
        ${[
          ["Error de contorno en el ledger (PR #72)", "Mezclar flujos con y sin pérdidas AC situaba las reglas fijas en +700 € sobre solo FV cuando perdían −4.986 €."],
          ["Frontera GPLv3 (ADR 0028)", "ANDES aislado como extra opcional para preservar Apache-2.0 en el núcleo."],
          ["Datos excluidos", "Energy-Charts descartado (licencia de uso privado); ERNI fuera de la web por serie parcial (2/12 con cifra, 2 no publicados, 8 pendientes; 0 contrastados con PDF, ADR 0029)."],
        ]
          .map(
            ([head, desc]) => `
          <div class="list-row" style="grid-template-columns: 1fr; gap: 6px; padding: 20px 0;">
            <div style="font-size:21px; font-weight:500; color:${C.text};">${esc(head)}</div>
            <div style="font-size:20px; line-height:1.44; color:${C.secondary};">${esc(desc)}</div>
          </div>`,
          )
          .join("")}
      </div>`,
  });

  // Page 7 — Traceability
  const p7 = slide({
    pageNum: 7,
    kickerHtml: "06 · TRAZABILIDAD DE CIFRAS",
    title: "De la pantalla al fichero primario en dos clics",
    footerLeft: "trace.json (d93323f) · PR #93, PR #101",
    bodyHtml: `
      <div style="position:relative; padding-left:38px; margin-bottom:48px;">
        <div style="position:absolute; left:6px; top:14px; bottom:18px; width:1px; background:${C.lineStrong};"></div>
        ${[
          [`INTERFAZ (<span style="text-transform:none;">/planta?paso=4</span>)`, "56.653 €", "Panel «Fuentes de estas cifras» (kpi: hybrid_revenue_eur)", false, true],
          ["MAPA DE TRAZA", "trace.json (commit d93323f)", "20 métricas principales fijadas con commit y registry_hash", false, false],
          ["MOTOR PYTHON", "launch_day.py:415", l415, true, false],
          ["FUENTE PRIMARIA", "OMIE marginalpdbc", "L58 (−0,39 €/MWh) · L90 (167,20 €/MWh)", true, true],
        ]
          .map(
            ([step, main, sub, isCode, accentDot], idx) => `
          <div style="position:relative; ${idx < 3 ? "padding-bottom:34px;" : ""}">
            <span style="position:absolute; left:-37px; top:6px; width:11px; height:11px; border-radius:50%; background:${accentDot ? C.accent : C.bg}; border:1.5px solid ${accentDot ? C.accent : C.secondary};"></span>
            <div class="sec-label" style="margin-bottom:6px;">${step}</div>
            <div class="${idx >= 1 ? "mono" : ""}" style="font-size:${idx === 0 ? "36px" : "24px"}; font-weight:600; color:${idx === 0 ? C.accent : C.text}; letter-spacing:${idx === 0 ? "-0.02em" : "0"}; margin-bottom:6px;">${esc(main)}</div>
            <div class="${isCode ? "mono" : ""}" style="font-size:${isCode ? "17px" : "20px"}; color:${C.secondary}; line-height:1.4; ${isCode ? `background:${C.surface}; border:1px solid ${C.line}; border-radius:8px; padding:10px 14px; display:inline-block;` : ""}">${esc(sub)}</div>
          </div>`,
          )
          .join("")}
      </div>

      <div class="hr" style="margin-bottom:28px;"></div>
      <div class="sec-label" style="margin-bottom:16px;">Controles y poda de interfaz</div>
      <div style="display:flex; flex-direction:column; gap:14px; font-size:21px; line-height:1.42; color:${C.secondary};">
        <div><strong class="accent">1.779 → 10</strong> bordes en <span class="mono" style="font-size:18px; color:${C.text};">/como-esta-hecho</span> (<span class="mono" style="font-size:17px;">ADR 0034</span>).</div>
        <div><span class="mono" style="font-size:18px; color:${C.text};">PR #101</span>: <span class="mono" style="font-size:18px; color:${C.text};">check_citations.py</span> exige referencia en los <strong>63</strong> ficheros del motor.</div>
        <div><span class="mono" style="font-size:18px; color:${C.text};">PR #93</span>: «Ver interior 3D» oculto porque el subsistema de extinción carecía de fuente verificada.</div>
      </div>`,
  });

  // Page 8 — Verification & benchmarks
  const p8 = slide({
    pageNum: 8,
    kickerHtml: "07 · VERIFICACIÓN Y CONTRASTE EXTERNO",
    title: "834 pruebas en CI y validación frente a 3 fuentes",
    footerLeft: "CI run 50509891758 · ADR 0040 · PR #143",
    bodyHtml: `
      <div class="kpi-row" style="margin-bottom:44px;">
        <div class="kpi-item">
          <div class="kpi-val accent">372</div>
          <div class="kpi-sub">motor Python</div>
        </div>
        <div class="kpi-item">
          <div class="kpi-val accent">359</div>
          <div class="kpi-sub">web Vitest</div>
        </div>
        <div class="kpi-item">
          <div class="kpi-val accent">103</div>
          <div class="kpi-sub">Playwright CI</div>
        </div>
        <div class="kpi-item">
          <div class="kpi-val">57/57</div>
          <div class="kpi-sub">WCAG AA</div>
        </div>
      </div>

      <div class="sec-label" style="margin-bottom:8px;">Contraste de series de entrada · ADR 0040 · PR #143</div>
      <div style="margin-bottom:44px;">
        ${[
          [`AEMET 4410X Mérida (${aemet.n} días)`, `r = ${fmtEs(aemet.r, 3)} · sesgo +${fmtEs(aemet.bias, 2)} °C`],
          [`CAMS satélite (${fmtEs(cams.n, 0)} horas de sol)`, `r = ${fmtEs(cams.r, 3)} · ratio ${fmtEs(cams.annual_ratio_ours_over_cams, 3)}`],
          ["PVGIS 5.3 POA anual", `+${fmtEs(pvgisPoa.diff_pct, 2)} % (tolerancia ≤ 3 %)`],
          ["ENTSO-E 17.1.G", `${fmtEs(entsoeRows, 0)} registros de desbalance a 15 min`],
        ]
          .map(
            ([label, val]) => `
          <div class="list-row" style="grid-template-columns: 1fr auto; gap: 24px; padding: 20px 0;">
            <span style="font-size:21px; color:${C.text};">${esc(label)}</span>
            <span class="mono" style="font-size:18px; color:${C.accent}; text-align:right;">${esc(val)}</span>
          </div>`,
          )
          .join("")}
      </div>

      <div class="surface">
        <div class="sec-label">Principal foco de fallos en CI</div>
        <p class="body" style="font-size:21px; line-height:1.48;">
          De <strong style="color:${C.text};">432</strong> ejecuciones de <span class="mono" style="font-size:18px; color:${C.text};">ci.yml</span> fallaron <strong style="color:${C.text};">170</strong>; <strong style="color:${C.text};">39</strong> de los últimos <strong>40</strong> fallos fueron del job visual por diferencias de rasterización tipográfica entre Windows y Linux (resuelto generando snapshots en Linux).
        </p>
      </div>`,
  });

  // Page 9 — Model limits
  const p9 = slide({
    pageNum: 9,
    kickerHtml: "08 · LÍMITES DEL MODELO",
    title: "Dos casos abiertos como xfail estrictos",
    footerLeft: "docs/MODEL_CARD.md · ADR 0030",
    bodyHtml: `
      <div class="surface" style="margin-bottom:28px; padding: 30px 32px;">
        <div style="display:flex; align-items:center; margin-bottom:14px;">
          <span class="dot" style="background:${C.amber};"></span>
          <span class="sec-label amber" style="margin-bottom:0;">xfail #1 · Rendimiento anual frente a PVGIS</span>
        </div>
        <div style="font-size:44px; font-weight:600; letter-spacing:-0.025em; color:${C.text}; margin-bottom:14px;">
          +${fmtEs(pvgisFull.diff_pct, 2)} % <span style="font-size:22px; font-weight:400; color:${C.tertiary};">(&gt; 3,0 % tolerancia)</span>
        </div>
        <p class="body" style="font-size:21px; line-height:1.48;">
          El POA coincide al <strong style="color:${C.text};">+0,48 %</strong> y el rendimiento sin pérdida térmica al <strong style="color:${C.text};">+0,02 %</strong>. La diferencia responde a la ausencia de coeficientes Huld específicos para módulos TOPCon; no se ajustaron constantes manualmente.
        </p>
      </div>

      <div class="surface" style="margin-bottom:44px; padding: 30px 32px;">
        <div style="display:flex; align-items:center; margin-bottom:14px;">
          <span class="dot" style="background:${C.amber};"></span>
          <span class="sec-label amber" style="margin-bottom:0;">xfail #2 · Grid-forming en hueco de tensión · ADR 0030</span>
        </div>
        <div style="font-size:32px; font-weight:600; letter-spacing:-0.02em; color:${C.text}; margin-bottom:14px;">
          Excluido de la web pública
        </div>
        <p class="body" style="font-size:21px; line-height:1.48;">
          El modelo genérico <span class="mono" style="font-size:18px; color:${C.text};">REGF2</span> en ANDES RMS carece de limitador de corriente (~3 pu en falta). Solo se publica el hueco grid-following (<span class="mono" style="font-size:18px; color:${C.text};">49,9 ms ≤ 50 ms</span>).
        </p>
      </div>

      <div class="hr" style="margin-bottom:26px;"></div>
      <div class="sec-label">Pendientes abiertos · <span style="text-transform:none;">docs/OPEN_QUESTIONS.md</span></div>
      <p class="body" style="font-size:21px; line-height:1.52;">
        <strong>4</strong> parámetros térmicos RC del BESS marcados como ilustrativos · <strong>8</strong> meses ERNI en estado <span class="mono" style="font-size:18px; color:${C.text};">pending</span> y PDF sin contrastar (2 con cifra, 2 no publicados) · atribución literal EUMETSAT/Copernicus.
      </p>`,
  });

  // Page 10 — Workflow & release v1.2
  const p10 = slide({
    pageNum: 10,
    kickerHtml: "09 · FLUJO DE TRABAJO Y REPRODUCIBILIDAD",
    title: "Control de cambios y publicación v1.2",
    footerLeft: "PR #6, #71, #117, #125, #144 · v1.2",
    bodyHtml: `
      <div style="margin-bottom:36px; padding-top:24px; border-top:1px solid ${C.line};">
        <div class="sec-label">Gobernanza del repositorio</div>
        <p class="body" style="font-size:22px; line-height:1.5;">
          Memoria persistente entre sesiones de agentes (Antigravity y Claude Code) vía <span class="mono" style="font-size:18px; color:${C.text};">AGENTS.md</span> y <span class="mono" style="font-size:18px; color:${C.text};">docs/HANDOFF.md</span> (<span class="mono" style="font-size:18px;">PR #6</span>). Fusión automática condicionada a <strong>5</strong> comprobaciones de CI en verde (<span class="mono" style="font-size:18px;">PR #117</span>).
        </p>
      </div>

      <div style="margin-bottom:54px; padding-top:24px; border-top:1px solid ${C.line};">
        <div class="sec-label">Decisiones retenidas en revisión manual</div>
        <p class="body" style="font-size:22px; line-height:1.5;">
          Emplazamiento y dimensionamiento (<span class="mono" style="font-size:18px;">ADR 0002</span>), separación de licencia GPLv3 (<span class="mono" style="font-size:18px;">ADR 0028</span>), exclusión de ERNI y hueco GFM mientras sigan incompletos, y dirección visual (<span class="mono" style="font-size:18px;">PR #71</span> en tema claro, <span class="mono" style="font-size:18px;">ADR 0027</span>, descartado tras prueba y conservado como registro; se mantiene el tema oscuro guiado en <span class="mono" style="font-size:18px;">PR #125</span>, <span class="mono" style="font-size:18px;">ADR 0041</span>).
        </p>
      </div>

      <div class="surface" style="padding: 34px 36px;">
        <div class="sec-label accent" style="margin-bottom:18px;">Acceso y cita · Release v1.2</div>
        <div style="font-size:32px; font-weight:600; letter-spacing:-0.02em; color:${C.text}; margin-bottom:12px;">web-ekwi.vercel.app</div>
        <div class="mono" style="font-size:19px; color:${C.secondary}; margin-bottom:12px;">github.com/Alfonsomongee/central-fv-bess</div>
        <div class="mono" style="font-size:16px; color:${C.tertiary};">DOI 10.5281/zenodo.25417452 · Apache-2.0 / CC BY 4.0</div>
      </div>`,
  });

  const allPages = [p1, p2, p3, p4, p5, p6, p7, p8, p9, p10].join("\n");

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<style>
  ${carouselBaseStyles(fonts)}
  @page { size: ${CAROUSEL_W}px ${CAROUSEL_H}px; margin: 0; }
  html, body { width: ${CAROUSEL_W}px; height: auto; overflow: visible; background: ${C.bg}; }
  .slide { page-break-after: always; break-after: page; }
  .slide:last-child { page-break-after: auto; break-after: auto; }
</style>
</head>
<body>
${allPages}
</body>
</html>`;
}
