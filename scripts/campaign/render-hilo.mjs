#!/usr/bin/env node
/* global window, document, requestAnimationFrame, setTimeout, HTMLElement */
/**
 * Generates all 7 build-thread images (1080×1350 PNG) and the 10-page PDF carousel
 * (`docs/campaign/hilo/carrusel_vega_construccion.pdf`, 1080×1350) deterministically
 * from real repository data using `@vega/ui-tokens` and auto-hosted `Archivo Variable`.
 *
 * Usage: `pnpm campaign:hilo`
 */

import { createReadStream, existsSync, readdirSync } from "node:fs";
import { mkdir, readFile, stat } from "node:fs/promises";
import http from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TOKENS, baseStyles, fmtEs } from "./plates.mjs";
import { CAROUSEL_H, CAROUSEL_W, buildCarouselHtml } from "./carousel.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const WEB_DIR = path.join(REPO_ROOT, "apps", "web");
const DIST_WEB = path.join(WEB_DIR, "dist");
const DATA_DIR = path.join(REPO_ROOT, "docs", "campaign", "data");
const OUT_DIR = path.join(REPO_ROOT, "docs", "campaign", "hilo");
const FONTS_DIR = path.join(REPO_ROOT, "scripts", "campaign", "fonts");
const W = 1080;
const H = 1350;

const require = createRequire(path.join(WEB_DIR, "package.json"));
const { chromium } = require("@playwright/test");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".parquet": "application/octet-stream",
  ".glb": "model/gltf-binary",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
};

function esc(s) {
  return String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function findArchivoFont() {
  const assetsDir = path.join(DIST_WEB, "assets");
  const match = readdirSync(assetsDir).find((f) => f.startsWith("archivo-latin-wdth-normal") && f.endsWith(".woff2"));
  if (!match) throw new Error("Archivo Variable .woff2 not found in apps/web/dist/assets");
  return `/assets/${match}`;
}

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      try {
        const reqPath = decodeURIComponent((req.url ?? "/").split("?")[0] ?? "/");
        let filePath = reqPath.startsWith("/__campaign_fonts/")
          ? path.join(FONTS_DIR, reqPath.slice("/__campaign_fonts/".length))
          : path.join(rootDir, reqPath === "/" ? "index.html" : reqPath);
        let ok = false;
        try { ok = (await stat(filePath)).isFile(); } catch { ok = false; }
        if (!ok) filePath = path.join(rootDir, "index.html");
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { "Content-Type": MIME[ext] ?? "application/octet-stream", "Access-Control-Allow-Origin": "*" });
        createReadStream(filePath).pipe(res);
      } catch (err) {
        res.writeHead(500);
        res.end(String(err));
      }
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      resolve({ server, baseUrl: `http://127.0.0.1:${String(server.address().port)}` });
    });
  });
}

function slideFrame({ fontUrl, pageNum, totalPages, kicker, title, contentHtml, footer }) {
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8" /><style>
  ${baseStyles(fontUrl, W, H)}
  .slide {
    position: relative;
    width: ${W}px;
    height: ${H}px;
    padding: 76px 76px 68px 76px;
    background: ${TOKENS.bg};
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    overflow: hidden;
  }
</style></head>
<body>
<div class="slide">
  <div>
    <div style="display:flex; justify-content:space-between; align-items:center; padding-bottom:24px; border-bottom:1px solid ${TOKENS.border}; margin-bottom:38px;">
      <span class="label" style="font-size:17px; color:${TOKENS.battery};">${esc(kicker)}</span>
      <span class="mono" style="font-size:16px; color:${TOKENS.muted};">${pageNum ? `${pageNum} / ${totalPages}` : "Vega del Guadiana"}</span>
    </div>
    <h1 class="num" style="font-size:52px; line-height:1.08; letter-spacing:-0.02em; color:${TOKENS.textPrimary}; margin-bottom:32px;">${esc(title)}</h1>
    ${contentHtml}
  </div>
  <div style="display:flex; justify-content:space-between; align-items:center; padding-top:20px; border-top:1px solid ${TOKENS.border}; font-size:17px; color:${TOKENS.muted};">
    <span>${esc(footer)}</span>
    <span class="label" style="font-size:14px; color:${TOKENS.textSecondary};">Planta ficticia · Datos y cálculos reales</span>
  </div>
</div>
</body></html>`;
}

function svgDayChart(rows) {
  const w = 928, h = 340, pL = 56, pR = 20, pT = 18, pB = 34;
  const cw = w - pL - pR, ch = h - pT - pB;
  const minP = -20, maxP = 180;
  const x = (i) => pL + (i / (rows.length - 1)) * cw;
  const y = (v) => pT + ((maxP - v) / (maxP - minP)) * ch;
  const pts = rows.map((r, i) => `${x(i).toFixed(1)},${y(r.price_es_eur_per_mwh).toFixed(1)}`).join(" ");
  const negRects = rows
    .map((r, i) => {
      if (r.price_es_eur_per_mwh > 0) return "";
      const bw = cw / rows.length + 1;
      return `<rect x="${(x(i) - bw / 2).toFixed(1)}" y="${pT}" width="${bw.toFixed(1)}" height="${ch}" fill="rgba(136,200,136,0.16)" />`;
    })
    .join("");
  return `
  <svg viewBox="0 0 ${w} ${h}" width="100%" style="display:block; background:${TOKENS.surface}; border:1px solid ${TOKENS.border}; border-radius:2px;">
    ${negRects}
    <line x1="${pL}" y1="${y(0).toFixed(1)}" x2="${pL + cw}" y2="${y(0).toFixed(1)}" stroke="${TOKENS.borderStrong}" stroke-dasharray="5 4" />
    <text x="${pL - 8}" y="${y(167.2) + 4}" fill="${TOKENS.muted}" font-size="14" text-anchor="end">167</text>
    <text x="${pL - 8}" y="${y(0) + 4}" fill="${TOKENS.textSecondary}" font-size="14" text-anchor="end">0</text>
    <polyline fill="none" stroke="${TOKENS.textPrimary}" stroke-width="3" points="${pts}" />
    <circle cx="${x(56).toFixed(1)}" cy="${y(rows[56].price_es_eur_per_mwh).toFixed(1)}" r="7" fill="${TOKENS.battery}" stroke="${TOKENS.bg}" stroke-width="2" />
    <text x="${x(56).toFixed(1)}" y="${(y(rows[56].price_es_eur_per_mwh) - 18).toFixed(1)}" fill="${TOKENS.battery}" font-size="16" font-weight="500" text-anchor="middle">14:00 · −0,39 €/MWh</text>
    <circle cx="${x(88).toFixed(1)}" cy="${y(rows[88].price_es_eur_per_mwh).toFixed(1)}" r="7" fill="${TOKENS.textPrimary}" stroke="${TOKENS.bg}" stroke-width="2" />
    <text x="${(x(88) - 14).toFixed(1)}" y="${(y(rows[88].price_es_eur_per_mwh) + 6).toFixed(1)}" fill="${TOKENS.textPrimary}" font-size="16" font-weight="500" text-anchor="end">22:00 · 167,20 €/MWh</text>
    <text x="${pL}" y="${h - 10}" fill="${TOKENS.muted}" font-size="14">00:00</text>
    <text x="${x(48).toFixed(1)}" y="${h - 10}" fill="${TOKENS.muted}" font-size="14" text-anchor="middle">12:00</text>
    <text x="${x(95).toFixed(1)}" y="${h - 10}" fill="${TOKENS.muted}" font-size="14" text-anchor="end">24:00</text>
  </svg>`;
}

function svgRmsChart(evRows) {
  const w = 928, h = 290, pL = 66, pR = 24, pT = 20, pB = 34;
  const cw = w - pL - pR, ch = h - pT - pB;
  const fMin = 49.35, fMax = 50.05;
  const x = (t) => pL + (t / 12.0) * cw;
  const y = (f) => pT + ((fMax - f) / (fMax - fMin)) * ch;
  const gfm = evRows.map((r) => `${x(r.t_s).toFixed(1)},${y(r.f_gfm_hz).toFixed(1)}`).join(" ");
  const gfl = evRows.map((r) => `${x(r.t_s).toFixed(1)},${y(r.f_gfl_hz).toFixed(1)}`).join(" ");
  return `
  <svg viewBox="0 0 ${w} ${h}" width="100%" style="display:block; background:${TOKENS.surface}; border:1px solid ${TOKENS.border}; border-radius:2px;">
    <line x1="${pL}" y1="${y(50.0).toFixed(1)}" x2="${pL + cw}" y2="${y(50.0).toFixed(1)}" stroke="${TOKENS.border}" stroke-dasharray="4 4" />
    <line x1="${pL}" y1="${y(49.5).toFixed(1)}" x2="${pL + cw}" y2="${y(49.5).toFixed(1)}" stroke="${TOKENS.border}" stroke-dasharray="4 4" />
    <text x="${pL - 10}" y="${y(50.0) + 5}" fill="${TOKENS.muted}" font-size="14" text-anchor="end">50,0</text>
    <text x="${pL - 10}" y="${y(49.5) + 5}" fill="${TOKENS.muted}" font-size="14" text-anchor="end">49,5</text>
    <polyline fill="none" stroke="${TOKENS.muted}" stroke-width="2.6" stroke-dasharray="7 4" points="${gfl}" />
    <polyline fill="none" stroke="${TOKENS.battery}" stroke-width="3.2" points="${gfm}" />
    <text x="${pL}" y="${h - 10}" fill="${TOKENS.muted}" font-size="14">0 s</text>
    <text x="${x(6).toFixed(1)}" y="${h - 10}" fill="${TOKENS.muted}" font-size="14" text-anchor="middle">6 s</text>
    <text x="${pL + cw}" y="${h - 10}" fill="${TOKENS.muted}" font-size="14" text-anchor="end">12 s</text>
  </svg>`;
}

function buildSlides(fontUrl, coverDataUrl, series, dailyRuns) {
  const reg = series.registry.counts_by_kind;
  const totalReg = series.registry.total;
  const pNorm = (reg.normative / totalReg) * 100;
  const pMkt = (reg.market / totalReg) * 100;
  const pDes = (reg.design / totalReg) * 100;
  const pIll = (reg.illustrative / totalReg) * 100;
  const l415 = series.excerpts.launch_day_py.lines.find((l) => l.line === 415)?.text?.trim() ?? "";

  // Cover slide (Pág 1)
  const slide1 = `<!doctype html><html lang="es"><head><meta charset="utf-8" /><style>${baseStyles(fontUrl, W, H)}</style></head><body>
  <div style="position:relative; width:${W}px; height:${H}px; overflow:hidden; background:${TOKENS.bg};">
    <img src="${coverDataUrl}" style="position:absolute; inset:0; width:100%; height:100%; object-fit:cover; opacity:0.42;" />
    <div style="position:absolute; inset:0; background:linear-gradient(180deg, rgba(21,25,28,0.62) 0%, rgba(21,25,28,0.90) 68%, rgba(21,25,28,0.98) 100%);"></div>
    <div style="position:relative; z-index:2; height:100%; padding:84px 78px 76px 78px; display:flex; flex-direction:column; justify-content:space-between;">
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <span class="label" style="font-size:18px; color:${TOKENS.battery};">Cuaderno de construcción · v1.2</span>
        <span class="mono" style="font-size:17px; color:${TOKENS.textSecondary};">1 / 10</span>
      </div>
      <div style="border-left:4px solid ${TOKENS.battery}; padding-left:30px;">
        <h1 class="num" style="font-size:66px; line-height:1.05; letter-spacing:-0.025em; margin-bottom:26px;">De un HTML suelto a un gemelo digital auditable</h1>
        <p style="font-size:29px; line-height:1.35; color:${TOKENS.textSecondary}; margin-bottom:34px;">13 días · 142 PRs fusionados · 40 ADRs · 834 pruebas en verde. Lo que falló, lo que se tiró y cómo se verificó cada cifra.</p>
        <div style="display:flex; gap:18px; flex-wrap:wrap; font-size:21px; color:${TOKENS.textPrimary};">
          <span class="panel" style="padding:10px 18px;">5 fuentes reales</span>
          <span class="panel" style="padding:10px 18px;">259 parámetros</span>
          <span class="panel" style="padding:10px 18px;">2 límites abiertos</span>
        </div>
      </div>
      <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px solid ${TOKENS.borderStrong}; padding-top:22px; font-size:20px; color:${TOKENS.textSecondary};">
        <span><strong style="color:${TOKENS.textPrimary};">Vega del Guadiana</strong> · Planta ficticia. Datos y cálculos reales.</span>
        <span style="color:${TOKENS.battery};">Desliza →</span>
      </div>
    </div>
  </div></body></html>`;

  const s2Content = `
    <div style="display:flex; flex-direction:column; gap:18px; margin-bottom:28px;">
      ${[
        ["157 MW a las 09:15", "Imposible con 162 MWp instalados en Mérida."],
        ["55 t como «ISO 20 ft estándar»", "El límite ISO 668 ronda las 30–36 t."],
        ["Fuente: «§2 PROMPT»", "Curvas M1–M12 guionizadas en el navegador."],
        ["BOE-A-2020-17287", "Era un nombramiento judicial; el RD 1183/2020 es 17278."],
      ].map(([t, d]) => `
        <div class="panel" style="padding:22px 26px; border-left:3px solid ${TOKENS.muted};">
          <div class="num" style="font-size:29px; color:${TOKENS.textPrimary}; margin-bottom:6px;">${esc(t)}</div>
          <div style="font-size:22px; color:${TOKENS.textSecondary};">${esc(d)}</div>
        </div>`).join("")}
    </div>
    <div class="panel-raised" style="padding:26px 28px; border-left:4px solid ${TOKENS.battery}; margin-bottom:22px;">
      <div class="label" style="font-size:15px; color:${TOKENS.battery}; margin-bottom:8px;">Decisión ADR 0001 · PR #1–#6</div>
      <div style="font-size:26px; line-height:1.35; color:${TOKENS.textPrimary};">Se tiró toda la v0 salvo una idea: <strong>cada cifra con fuente y marca de verificado.</strong> Regla automática: <span class="accent">0 literales de dominio</span> en 179 ficheros web.</div>
    </div>
    <div class="panel" style="padding:20px 26px; font-size:21px; color:${TOKENS.textSecondary};">
      Atasco inicial (ADR 0006): Smart App Control bloqueó <span class="mono" style="color:${TOKENS.textPrimary};">highspy</span> en Windows → fijados <span class="mono" style="color:${TOKENS.textPrimary};">scipy.optimize.milp</span> y <span class="mono" style="color:${TOKENS.textPrimary};">mypy</span> puro.
    </div>`;

  const s3Content = `
    <div style="margin-bottom:24px;">${svgDayChart(series.launch_day.rows)}</div>
    <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:16px; margin-bottom:24px;">
      <div class="panel" style="padding:20px;"><div class="num accent" style="font-size:40px;">#1 / 47</div><div style="font-size:18px; color:${TOKENS.textSecondary};">candidatos entre 93 días</div></div>
      <div class="panel" style="padding:20px;"><div class="num" style="font-size:40px;">25 / 96</div><div style="font-size:18px; color:${TOKENS.textSecondary};">cuartos ≤ 0 €/MWh</div></div>
      <div class="panel" style="padding:20px;"><div class="num" style="font-size:40px;">984</div><div style="font-size:18px; color:${TOKENS.textSecondary};">W/m² GHI a las 14:00</div></div>
    </div>
    <div class="panel-raised" style="padding:24px 26px; border-left:4px solid ${TOKENS.battery}; margin-bottom:18px;">
      <div class="label" style="font-size:15px; color:${TOKENS.battery}; margin-bottom:8px;">Error cazado en revisión independiente · PR #14–#15 · ADR 0007</div>
      <div style="font-size:23px; line-height:1.4; color:${TOKENS.textPrimary};">La red externa colgaba directa del POI: el SCR no afectaba a la tensión y faltaba control Q/V. Se añadió equivalente de Thévenin y el contraste PVGIS (+4,33 % inicial documentado sin trucar).</div>
    </div>
    <div class="panel" style="padding:20px 26px; font-size:21px; color:${TOKENS.textSecondary};">
      Resultado día extremo (previsión perfecta, bruto): <strong style="color:${TOKENS.textPrimary};">56.653 €</strong> con batería frente a <strong style="color:${TOKENS.textPrimary};">11.918 €</strong> solo FV (contrafactual).
    </div>`;

  const s4Content = `
    <div style="display:flex; flex-direction:column; gap:14px; margin-bottom:26px;">
      ${[
        ["pvlib 0.16.1", "Seguidor 1P, Perez, bifacial, Faiman y Huld", "DOI 10.1002/pip.1085"],
        ["pandapower 3.5.6", "Flujo AC + Thévenin + IEC 60909", "Thurner et al. 2018"],
        ["HiGHS (SciPy 1.16)", "Arbitraje MILP exacto (no IA)", "Huangfu & Hall 2018"],
        ["ANDES 2.0.0 · RMS", "Dinámica fasorial (secuencia +, sin EMT)", "Cui et al. 2021 · REE ET-GFM"],
        ["NREL BLAST-Lite", "Degradación 10 años · SoH 89,48 %", "Gasper et al. 2023"],
      ].map(([n, d, r]) => `
        <div class="panel" style="padding:18px 24px; display:flex; justify-content:space-between; align-items:center;">
          <div><div style="font-size:25px; font-weight:500;">${esc(n)}</div><div style="font-size:19px; color:${TOKENS.textSecondary};">${esc(d)}</div></div>
          <span class="mono" style="font-size:15px; color:${TOKENS.muted};">${esc(r)}</span>
        </div>`).join("")}
    </div>
    <div style="margin-bottom:14px; display:flex; justify-content:space-between; align-items:center;">
      <span class="label" style="font-size:16px;">Evento real RMS · Contingencia 120 MW (SCR 4,5)</span>
      <span class="panel" style="padding:6px 12px; font-size:14px;">RMS fasorial · sin EMT</span>
    </div>
    ${svgRmsChart(series.event_rms.rows)}
    <div style="display:flex; justify-content:space-between; margin-top:16px; font-size:21px; font-variant-numeric:tabular-nums;">
      <span class="accent">Grid-forming (REGF2): <strong>49,53 Hz</strong> (+26,7 MW)</span>
      <span style="color:${TOKENS.textSecondary};">Grid-following (REGCP1): <strong>49,42 Hz</strong></span>
    </div>`;

  const s5Content = `
    <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:16px; margin-bottom:24px;">
      <div class="panel" style="padding:20px;"><div class="num" style="font-size:42px;">${dailyRuns.total_runs}</div><div style="font-size:18px; color:${TOKENS.textSecondary};">corridas reales</div></div>
      <div class="panel" style="padding:20px;"><div class="num accent" style="font-size:42px;">${fmtEs(dailyRuns.success_rate_pct, 0)} %</div><div style="font-size:18px; color:${TOKENS.textSecondary};">${dailyRuns.success_runs}/${dailyRuns.total_runs} en verde</div></div>
      <div class="panel" style="padding:20px;"><div class="num" style="font-size:42px;">365 d</div><div style="font-size:18px; color:${TOKENS.textSecondary};">26,08 vs 13,24 M€</div></div>
    </div>
    <div class="panel" style="padding:22px 26px; margin-bottom:22px;">
      <div class="label" style="font-size:15px; color:${TOKENS.battery}; margin-bottom:10px;">daily-run.yml · cron "25 * * * *" → rama live-runs</div>
      <div style="font-size:22px; line-height:1.45; color:${TOKENS.textPrimary};">Recalcula <strong>ayer</strong> (satélite + OMIE), <strong>hoy</strong> (en curso) y <strong>mañana</strong> (previsión D−1). Red Eléctrica (REData, 5 min) se consulta desde el navegador sin guardarse en git (ADR 0016). Compactación mensual en <span class="mono">live-runs</span> (ADR 0037).</div>
    </div>
    <div class="label" style="font-size:15px; margin-bottom:12px;">3 fallos reales de producción (sin maquillaje)</div>
    <div style="display:flex; flex-direction:column; gap:14px;">
      ${[
        ["11 dic · ReadTimeout Open-Meteo (30 s)", "Resuelto con reintentos y tolerancia por día en PR #57."],
        ["15 dic · Cambio en registry_hash", "Editar metadatos descartó la previsión D−1; resuelto con pv_model_hash en PR #119."],
        ["17 dic · NameError: tempfile", "Introducido por el mismo PR #119: tumbó 2 ejecuciones antes del fix."],
      ].map(([t, d]) => `
        <div class="panel" style="padding:18px 24px; border-left:3px solid ${TOKENS.muted};">
          <div style="font-size:23px; font-weight:500; margin-bottom:4px;">${esc(t)}</div>
          <div style="font-size:20px; color:${TOKENS.textSecondary};">${esc(d)}</div>
        </div>`).join("")}
    </div>`;

  const s6Content = `
    <div style="display:flex; height:32px; border-radius:2px; overflow:hidden; gap:3px; margin-bottom:14px;">
      <div style="width:${pNorm.toFixed(1)}%; background:${TOKENS.battery};"></div>
      <div style="width:${pMkt.toFixed(1)}%; background:${TOKENS.textPrimary};"></div>
      <div style="width:${pDes.toFixed(1)}%; background:${TOKENS.muted};"></div>
      <div style="width:${pIll.toFixed(1)}%; background:#3D454D;"></div>
    </div>
    <div style="display:flex; justify-content:space-between; font-size:20px; color:${TOKENS.textSecondary}; margin-bottom:28px; font-variant-numeric:tabular-nums;">
      <span><strong class="accent">${reg.normative}</strong> normativos</span>
      <span><strong style="color:${TOKENS.textPrimary};">${reg.market}</strong> mercado</span>
      <span><strong>${reg.design}</strong> diseño</span>
      <span><strong>${reg.illustrative}</strong> ilustrativos</span>
    </div>
    <div class="panel-raised" style="padding:24px 28px; border-left:4px solid ${TOKENS.battery}; margin-bottom:22px;">
      <div class="label" style="font-size:15px; color:${TOKENS.battery}; margin-bottom:8px;">Ejemplo verificado · BOE-A-2020-8965</div>
      <div style="font-size:24px; font-weight:500; margin-bottom:6px;">Orden TED/749/2020 · Anexo I §2.3.2.1</div>
      <div style="font-size:21px; color:${TOKENS.textSecondary};">poi.reactive_q_over_p_min_ratio = <strong style="color:${TOKENS.textPrimary};">±0,3 pu</strong> · 56/56 normativos y de mercado verificados con URL y localizador.</div>
    </div>
    <div style="display:flex; flex-direction:column; gap:14px;">
      ${[
        ["Bug de contorno en el ledger (PR #72)", "Mezclar pérdidas AC hacía parecer las reglas fijas +700 € sobre solo FV cuando perdían −4.986 €."],
        ["Frontera GPLv3 (ADR 0028)", "ANDES se separó como extra opcional para preservar Apache-2.0 en el núcleo."],
        ["Datos retenidos o descartados", "Energy-Charts descartado (licencia privada); ERNI retenido (solo 2/12 boletines ESIOS, ADR 0029)."],
      ].map(([t, d]) => `
        <div class="panel" style="padding:18px 24px;">
          <div style="font-size:22px; font-weight:500; margin-bottom:4px;">${esc(t)}</div>
          <div style="font-size:20px; color:${TOKENS.textSecondary};">${esc(d)}</div>
        </div>`).join("")}
    </div>`;

  const s7Content = `
    <div style="display:flex; flex-direction:column; gap:14px; margin-bottom:28px;">
      ${[
        ["1 · Web (/planta?paso=4)", "56.653 €", "Botón «Fuentes de estas cifras» → kpi:hybrid_revenue_eur"],
        ["2 · trace.json (d93323f)", "20 cifras", "Mapa fijado a commit con registry_hash"],
        ["3 · Motor Python", "launch_day.py:415", l415],
        ["4 · Fuente primaria", "OMIE marginalpdbc", "L58 (−0,39 €/MWh) · L90 (167,20 €/MWh)"],
      ].map(([st, big, sub], i) => `
        <div class="panel" style="padding:20px 24px; border-left:4px solid ${i === 3 ? TOKENS.battery : TOKENS.borderStrong};">
          <div class="label" style="font-size:14px; margin-bottom:6px;">${esc(st)}</div>
          <div class="num" style="font-size:32px; color:${TOKENS.textPrimary}; margin-bottom:4px;">${esc(big)}</div>
          <div class="mono" style="font-size:16px; color:${TOKENS.textSecondary};">${esc(sub)}</div>
        </div>`).join("")}
    </div>
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">
      <div class="panel-raised" style="padding:22px;"><div class="num accent" style="font-size:40px;">1.779 → 10</div><div style="font-size:19px; color:${TOKENS.textSecondary}; margin-top:4px;">bordes eliminados en /como-esta-hecho (ADR 0034)</div></div>
      <div class="panel-raised" style="padding:22px;"><div class="num" style="font-size:40px;">PR #93</div><div style="font-size:19px; color:${TOKENS.textSecondary}; margin-top:4px;">«Ver interior 3D» oculto: extinción sin fuente</div></div>
    </div>`;

  const s8Content = `
    <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:16px; margin-bottom:26px;">
      <div class="panel" style="padding:22px;"><div class="num accent" style="font-size:46px;">372</div><div style="font-size:19px; color:${TOKENS.textSecondary};">motor Python</div></div>
      <div class="panel" style="padding:22px;"><div class="num accent" style="font-size:46px;">359</div><div style="font-size:19px; color:${TOKENS.textSecondary};">web Vitest</div></div>
      <div class="panel" style="padding:22px;"><div class="num accent" style="font-size:46px;">103</div><div style="font-size:19px; color:${TOKENS.textSecondary};">Playwright CI</div></div>
    </div>
    <div class="panel" style="padding:24px 28px; margin-bottom:24px;">
      <div class="label" style="font-size:15px; margin-bottom:18px;">Contraste externo real 3/3 (ADR 0040 · PR #143)</div>
      ${[
        ["AEMET 4410X Mérida (364 d)", "r = 0,991 · sesgo +0,08 °C", 99.1],
        ["CAMS satélite (4.733 h sol)", "r = 0,975 · ratio 0,973", 97.5],
        ["PVGIS 5.3 POA anual", "+0,48 % (tol. ≤ 3 %)", 95.0],
      ].map(([l, v, p]) => `
        <div style="margin-bottom:16px;">
          <div style="display:flex; justify-content:space-between; font-size:21px; margin-bottom:6px;">
            <span>${esc(l)}</span><span class="num accent">${esc(v)}</span>
          </div>
          <div style="height:14px; background:${TOKENS.raised}; border-radius:2px;"><div style="height:100%; width:${p}%; background:${TOKENS.battery}; border-radius:2px;"></div></div>
        </div>`).join("")}
      <div style="font-size:18px; color:${TOKENS.textSecondary}; margin-top:8px;">ENTSO-E 17.1.G aportó 69.935 filas de desbalance a 15 min · 57/57 WCAG AA.</div>
    </div>
    <div class="panel-raised" style="padding:22px 26px; border-left:4px solid ${TOKENS.muted};">
      <div class="label" style="font-size:15px; margin-bottom:8px;">El mayor cuello de botella medido</div>
      <div style="font-size:22px; line-height:1.4; color:${TOKENS.textPrimary};">De <strong>432</strong> ejecuciones de <span class="mono">ci.yml</span> fallaron <strong>170</strong>: en las últimas 40 fallidas, <strong>39</strong> fueron del job <span class="mono">visual</span> por diferencias de rasterización Windows vs Linux.</div>
    </div>`;

  const s9Content = `
    <div style="display:flex; flex-direction:column; gap:22px;">
      <div class="panel-raised" style="padding:28px 30px; border-left:4px solid ${TOKENS.textPrimary};">
        <div class="label" style="font-size:16px; color:${TOKENS.textPrimary}; margin-bottom:10px;">▲ xfail estricto #1 · Rendimiento anual PVGIS</div>
        <div class="num" style="font-size:48px; margin-bottom:10px;">+3,57 % <span style="font-size:26px; color:${TOKENS.textSecondary};">(&gt; 3,0 % tolerancia)</span></div>
        <div style="font-size:22px; line-height:1.45; color:${TOKENS.textSecondary};">POA coincide al +0,48 % y el rendimiento sin pérdida térmica al +0,02 %. La brecha restante viene de no tener coeficientes Huld propios de módulos TOPCon. No se tocó ninguna constante.</div>
      </div>
      <div class="panel-raised" style="padding:28px 30px; border-left:4px solid ${TOKENS.textPrimary};">
        <div class="label" style="font-size:16px; color:${TOKENS.textPrimary}; margin-bottom:10px;">▲ xfail estricto #2 · GFM en hueco de tensión (ADR 0030)</div>
        <div class="num" style="font-size:38px; margin-bottom:10px;">Excluido de publicación</div>
        <div style="font-size:22px; line-height:1.45; color:${TOKENS.textSecondary};">El modelo genérico <span class="mono" style="color:${TOKENS.textPrimary};">REGF2</span> de ANDES RMS carece de limitador de corriente (alcanza ~3 pu en falta). Solo se publica el hueco grid-following (<span class="mono" style="color:${TOKENS.textPrimary};">49,9 ms ≤ 50 ms</span>).</div>
      </div>
      <div class="panel" style="padding:24px 28px;">
        <div class="label" style="font-size:15px; margin-bottom:10px;">Otras dudas abiertas (docs/OPEN_QUESTIONS.md)</div>
        <div style="font-size:21px; line-height:1.5; color:${TOKENS.textSecondary};">4 parámetros térmicos RC del BESS marcados <span class="mono">illustrative</span> · 8 boletines ERNI pendientes de PDF · atribución literal EUMETSAT/Copernicus.</div>
      </div>
    </div>`;

  const s10Content = `
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:18px; margin-bottom:28px;">
      <div class="panel-raised" style="padding:24px; border-top:3px solid ${TOKENS.battery};">
        <div class="label" style="font-size:15px; color:${TOKENS.battery}; margin-bottom:14px;">Qué decidió el autor</div>
        <ul style="list-style:none; display:flex; flex-direction:column; gap:12px; font-size:21px; line-height:1.35; color:${TOKENS.textPrimary};">
          <li>· Tirar la v0 y fijar Mérida (ADR 0002)</li>
          <li>· Frontera GPLv3 ANDES (ADR 0028)</li>
          <li>· Retener ERNI y hueco GFM</li>
          <li>· Descartar PR #71 tono claro (ADR 0027)</li>
          <li>· Aprobar v1.2 y DOI en Zenodo</li>
        </ul>
      </div>
      <div class="panel" style="padding:24px; border-top:3px solid ${TOKENS.muted};">
        <div class="label" style="font-size:15px; margin-bottom:14px;">Qué hicieron los agentes</div>
        <ul style="list-style:none; display:flex; flex-direction:column; gap:12px; font-size:21px; line-height:1.35; color:${TOKENS.textSecondary};">
          <li>· Turnos Antigravity ↔ Claude Code</li>
          <li>· Memoria: AGENTS.md + HANDOFF.md</li>
          <li>· 79.843 líneas y 142 PRs fusionados</li>
          <li>· 834 tests y clientes de datos</li>
          <li>· Fusión autónoma en verde (PR #117)</li>
        </ul>
      </div>
    </div>
    <div class="panel" style="padding:28px 30px; border-left:4px solid ${TOKENS.battery}; display:flex; flex-direction:column; gap:12px;">
      <div class="label" style="font-size:15px; color:${TOKENS.battery};">Compruébalo tú mismo</div>
      <div class="num" style="font-size:32px; color:${TOKENS.textPrimary};">web-ekwi.vercel.app</div>
      <div class="mono" style="font-size:20px; color:${TOKENS.textSecondary};">github.com/Alfonsomongee/central-fv-bess</div>
      <div class="mono" style="font-size:19px; color:${TOKENS.muted};">DOI 10.5281/zenodo.25417452 · Apache-2.0 / CC BY 4.0</div>
    </div>
    <p style="margin-top:24px; font-size:22px; color:${TOKENS.textSecondary};">Serie completa en 7 entregas durante las próximas dos semanas.</p>`;

  const slides = [
    slide1,
    slideFrame({ fontUrl, pageNum: 2, totalPages: 10, kicker: "01 · Auditoría de la v0", title: "Empezar de cero antes de programar", contentHtml: s2Content, footer: "docs/LEGACY_AUDIT.md · PR #1–#6" }),
    slideFrame({ fontUrl, pageNum: 3, totalPages: 10, kicker: "02 · Primera fuente real", title: "OMIE y Open-Meteo desmontan los guiones", contentHtml: s3Content, footer: "PR #7–#15 · ADR 0005, ADR 0007" }),
    slideFrame({ fontUrl, pageNum: 4, totalPages: 10, kicker: "03 · Física abierta", title: "Cuatro librerías abiertas y 48 referencias", contentHtml: s4Content, footer: "data/bibliography/references.yaml · ADR 0011" }),
    slideFrame({ fontUrl, pageNum: 5, totalPages: 10, kicker: "04 · Operación automática", title: "Del día congelado al reloj horario", contentHtml: s5Content, footer: "daily-run.yml · PR #57, PR #119 · ADR 0037" }),
    slideFrame({ fontUrl, pageNum: 6, totalPages: 10, kicker: "05 · Registro y licencias", title: "259 parámetros y fronteras legales", contentHtml: s6Content, footer: "PR #72 · ADR 0028, ADR 0029 · BOE-A-2020-8965" }),
    slideFrame({ fontUrl, pageNum: 7, totalPages: 10, kicker: "06 · Trazabilidad", title: "Dos clics hasta la línea de código", contentHtml: s7Content, footer: "trace.json (d93323f) · PR #93, PR #101" }),
    slideFrame({ fontUrl, pageNum: 8, totalPages: 10, kicker: "07 · Verificación continua", title: "834 pruebas y contrastes 3/3", contentHtml: s8Content, footer: "CI run 50509891758 · ADR 0040 · PR #143" }),
    slideFrame({ fontUrl, pageNum: 9, totalPages: 10, kicker: "08 · Honestidad técnica", title: "Dos límites abiertos, sin maquillar", contentHtml: s9Content, footer: "docs/MODEL_CARD.md · ADR 0030" }),
    slideFrame({ fontUrl, pageNum: 10, totalPages: 10, kicker: "09 · Autor y agentes", title: "Dirigir IA sin delegar el criterio", contentHtml: s10Content, footer: "PR #6, #71, #117, #125, #144 · v1.2" }),
  ];

  // Standalone PNGs for the 7 posts (reuse exact data-driven slides 2,3,5,6,7,8,10 without carousel counter)
  const postImages = [
    ["01-auditoria-v0.png", slideFrame({ fontUrl, kicker: "Etapa 1 · Auditoría v0", title: "Empezar de cero antes de programar", contentHtml: s2Content, footer: "docs/LEGACY_AUDIT.md · PR #1–#6" })],
    ["02-primera-fuente-omie.png", slideFrame({ fontUrl, kicker: "Etapa 2 · OMIE + Open-Meteo", title: "Primera fuente real y revisión física", contentHtml: s3Content, footer: "PR #7–#15 · ADR 0005, ADR 0007" })],
    ["03-reloj-horario-365d.png", slideFrame({ fontUrl, kicker: "Etapa 4 · Cron horario", title: "25 corridas reales y 365 días simulados", contentHtml: s5Content, footer: "daily-run.yml · PR #57, PR #119 · ADR 0037" })],
    ["04-registro-boe-licencias.png", slideFrame({ fontUrl, kicker: "Etapa 5 · Registro y BOE", title: "259 parámetros y fronteras legales", contentHtml: s6Content, footer: "PR #72 · ADR 0028, ADR 0029 · BOE-A-2020-8965" })],
    ["05-traza-dos-clics.png", slideFrame({ fontUrl, kicker: "Etapa 6 · Trazabilidad", title: "De la cifra al código en dos clics", contentHtml: s7Content, footer: "trace.json (d93323f) · PR #93, PR #101" })],
    ["06-validacion-834-pruebas.png", slideFrame({ fontUrl, kicker: "Etapa 7 · Validación", title: "834 pruebas, contrastes 3/3 y límites", contentHtml: s8Content, footer: "CI run 50509891758 · ADR 0040 · PR #143" })],
    ["07-agentes-y-relevo.png", slideFrame({ fontUrl, kicker: "Relevo y release v1.2", title: "Autor frente a agentes de IA", contentHtml: s10Content, footer: "PR #6, #71, #117, #125, #144 · Zenodo" })],
  ];

  return { slides, postImages };
}

async function main() {
  if (!existsSync(path.join(DIST_WEB, "index.html"))) {
    throw new Error("apps/web/dist not found; run `pnpm build` first.");
  }
  await mkdir(OUT_DIR, { recursive: true });
  const fontUrl = findArchivoFont();
  const series = JSON.parse(await readFile(path.join(DATA_DIR, "campaign_series.json"), "utf8"));
  const dailyRuns = JSON.parse(await readFile(path.join(DATA_DIR, "daily_runs.json"), "utf8"));

  const onlyPdf = process.argv.includes("--only-pdf");
  const { server, baseUrl } = await startStaticServer(DIST_WEB);
  const absFont = `${baseUrl}${fontUrl}`;
  const carouselFonts = {
    interUrl: `${baseUrl}/__campaign_fonts/inter-latin-wght-normal.woff2`,
    monoUrl: `${baseUrl}/__campaign_fonts/jetbrains-mono-latin-wght-normal.woff2`,
  };
  const browser = await chromium.launch({
    headless: true,
    args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"],
  });

  try {
    // Capture clean sunrise 3D backdrop for carousel cover page
    const bgCtx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: "reduce" });
    const bgPage = await bgCtx.newPage();
    await bgPage.goto(`${baseUrl}/planta?paso=1&t=08:00&quality=high&render=clean`, { waitUntil: "domcontentloaded" });
    await bgPage.waitForSelector('.scene[data-run-status="ready"][data-scene-status="ready"][data-frame-ready="true"]', { timeout: 60000 });
    await bgPage.addStyleTag({ content: ".scene-label { display: none !important; }" });
    await bgPage.evaluate(async () => { await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); });
    const coverBuf = await bgPage.screenshot({ type: "jpeg", quality: 92 });
    await bgCtx.close();
    const coverDataUrl = `data:image/jpeg;base64,${coverBuf.toString("base64")}`;

    const { postImages } = buildSlides(absFont, coverDataUrl, series, dailyRuns);

    // 1. Render 7 standalone PNGs (1080×1350) unless --only-pdf
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    if (!onlyPdf) {
      for (const [filename, html] of postImages) {
        await page.setContent(html, { waitUntil: "networkidle" });
        await page.evaluate(async () => { await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); });
        const outPath = path.join(OUT_DIR, filename);
        await page.screenshot({ path: outPath, type: "png" });
        console.log(`OK  ${path.relative(REPO_ROOT, outPath)}`);
      }
    }

    // 2. Capture 14 real, unretouched project screenshots (2 per post, 1440×900, zero secrets)
    const captures = [
      { file: "01-captura-portada.png", url: "/?quality=high", wait: '.scene[data-run-status="ready"][data-scene-status="ready"][data-frame-ready="true"]', extraWait: ".intro__enter" },
      { file: "01-captura-diseno.png", url: "/como-esta-hecho#hiw-design", wait: ".hiw-title", scrollId: "hiw-design", extraMs: 400 },
      { file: "02-captura-mediodia-omie.png", url: "/planta?paso=2&t=14:00&quality=high", wait: '.scene[data-run-status="ready"][data-scene-status="ready"][data-frame-ready="true"]', extraWait: ".story--active", extraMs: 500 },
      { file: "02-captura-sala-control.png", url: "/sala-de-control?t=14:00", wait: ".sld__svg", scrollSel: ".sld__svg", extraMs: 600 },
      { file: "03-captura-operacion.png", url: "/operacion", wait: ".sld__svg", extraMs: 800 },
      { file: "03-captura-historico-anual.png", url: "/historico?tab=anual", wait: "h1, main", extraMs: 1200 },
      { file: "04-captura-registro-boe.png", url: "/como-esta-hecho?q=poi.reactive#hiw-registry", wait: ".hiw-title", scrollId: "hiw-registry", extraMs: 600 },
      { file: "04-captura-ilustrativos.png", url: "/como-esta-hecho#hiw-illustrative", wait: ".hiw-title", scrollId: "hiw-illustrative", extraMs: 500 },
      { file: "05-captura-traza-sourcepanel.png", url: "/planta?paso=4&quality=high", wait: '.scene[data-run-status="ready"][data-scene-status="ready"][data-frame-ready="true"]', clickSourceBtn: true, extraMs: 800 },
      { file: "05-captura-bibliografia.png", url: "/como-esta-hecho#hiw-bibliography", wait: '[data-testid="hiw-coverage"]', scrollId: "hiw-bibliography", extraMs: 500 },
      { file: "06-captura-validacion-pvgis.png", url: "/como-esta-hecho#hiw-validation", wait: "#hiw-pvgis", scrollId: "hiw-validation", extraMs: 500 },
      { file: "06-captura-anexo-rms.png", url: "/planta?anexo=red&quality=high", wait: '.scene[data-run-status="ready"][data-scene-status="ready"][data-frame-ready="true"]', extraWait: ".story--event", extraMs: 900 },
      { file: "07-captura-ficha-equipo-3d.png", url: "/planta?paso=2&t=14:00&eq=BESS-B01&quality=high", wait: '.scene[data-run-status="ready"][data-scene-status="ready"][data-frame-ready="true"]', extraMs: 800 },
      { file: "07-captura-fuentes-adrs.png", url: "/como-esta-hecho#hiw-sources", wait: ".hiw-title", scrollId: "hiw-sources", extraMs: 500 },
    ];

    const onlyCapture = process.argv.find((a) => a.startsWith("--only-capture="))?.slice(15) ?? null;
    if (!onlyPdf) {
      const capCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: "reduce" });
      const capPage = await capCtx.newPage();
      for (const c of captures) {
        if (onlyCapture && c.file !== onlyCapture) continue;
        await capPage.goto(`${baseUrl}${c.url}`, { waitUntil: "domcontentloaded" });
        await capPage.waitForSelector(c.wait, { timeout: 60000 });
        if (c.extraWait) {
          await capPage.waitForSelector(c.extraWait, { timeout: 30000 }).catch(() => {});
        }
        if (c.clickSourceBtn) {
          await capPage.evaluate(() => {
            const scope = document.querySelector('[data-chapter-id="4"]') ?? document.querySelector(".story--active") ?? document;
            const btn = scope.querySelector(".story__source--button[aria-expanded]");
            if (btn instanceof HTMLElement) btn.click();
          });
          await capPage.waitForSelector(".sources", { timeout: 20000 });
          await capPage.evaluate(() => {
            const src = document.querySelector(".sources");
            if (src) src.scrollIntoView({ block: "center" });
          });
        }
        if (c.scrollId) {
          await capPage.evaluate((id) => {
            const el = document.getElementById(id);
            if (el) el.scrollIntoView({ block: "start" });
            window.scrollBy(0, -80);
          }, c.scrollId);
        }
        if (c.scrollSel) {
          await capPage.evaluate((sel) => {
            const el = document.querySelector(sel);
            if (el) el.scrollIntoView({ block: "center" });
          }, c.scrollSel);
        }
        await capPage.evaluate(async (ms) => {
          await document.fonts.ready;
          await new Promise((r) => setTimeout(r, ms));
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        }, c.extraMs ?? 300);
        const capOut = path.join(OUT_DIR, c.file);
        await capPage.screenshot({ path: capOut, type: "png" });
        console.log(`OK  ${path.relative(REPO_ROOT, capOut)} (1440x900)`);
      }
      await capCtx.close();
    }

    // 3. Build redesigned 10-page minimalist PDF carousel (scripts/campaign/carousel.mjs)
    const pdfHtml = buildCarouselHtml({ fonts: carouselFonts, coverDataUrl, series, dailyRuns });

    await page.setContent(pdfHtml, { waitUntil: "networkidle" });
    await page.evaluate(async () => { await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); });
    const pdfPath = path.join(OUT_DIR, "carrusel_vega_construccion.pdf");
    await page.pdf({
      path: pdfPath,
      width: `${CAROUSEL_W}px`,
      height: `${CAROUSEL_H}px`,
      printBackground: true,
      margin: { top: "0", right: "0", bottom: "0", left: "0" },
    });
    await ctx.close();
    console.log(`OK  ${path.relative(REPO_ROOT, pdfPath)} (${((await stat(pdfPath)).size / 1024).toFixed(1)} kB)`);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
