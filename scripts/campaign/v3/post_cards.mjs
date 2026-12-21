#!/usr/bin/env node
/* global document */
/**
 * Campaign v3 — data cards for the LinkedIn posts (1080 x 1350 CSS px at DPR 2 = 2160 x 2700 PNG).
 * Sized to stay legible at 390 px wide: body text >= 34 px, chart labels >= 28 px.
 * Every figure is read from the site's published artifacts.
 */
import { mkdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { C, NB, REPO, baseCss, es, htmlFile } from "./style.mjs";
import { dayChart, hbars } from "./charts.mjs";

const require = createRequire(path.join(REPO, "apps/web/package.json"));
const { chromium } = require("@playwright/test");
const PUB = path.join(REPO, "apps", "web", "public");
const V3 = path.join(REPO, "dist", "campaign", "v3");
const OUT = path.join(V3, "posts", "cards");
await mkdir(OUT, { recursive: true });
const json = async (p) => JSON.parse(await readFile(p, "utf8"));

const day = await json(path.join(PUB, "runs", "2026-05-26.manifest.json"));
const year = await json(path.join(PUB, "runs", "year.json"));
const cap = await json(path.join(PUB, "runs", "capture_prices.json"));
const sens = await json(path.join(PUB, "runs", "bess_sensitivity.json"));
const pvgis = await json(path.join(PUB, "validation", "pvgis.json"));
const cross = await json(path.join(REPO, "data", "validation", "input_crosscheck.json"));
const series = await json(path.join(V3, "series.json"));
const reg = (await json(path.join(PUB, "registry", "registry.json"))).parameters;
const K = day.kpis;
const Y = year.manifest.kpis;
const A = cap.annual;
const eur = (v) => `${es(Math.round(v))}${NB}€`;
const nIllustrative = Object.values(reg).filter((p) => p.kind === "illustrative").length;
const nParams = Object.keys(reg).length;

const css = `${baseCss()}
body { width: 1080px; height: 1350px; overflow: hidden; }
.card { width: 1080px; height: 1350px; padding: 96px 88px 80px; display: flex; flex-direction: column; position: relative; }
.eyebrow { font-size: 30px; color: ${C.green}; font-weight: 560; margin-bottom: 18px; }
h1 { font-size: 64px; line-height: 1.08; font-weight: 650; letter-spacing: -0.025em; margin-bottom: 28px; }
.lead { font-size: 34px; line-height: 1.4; color: ${C.text2}; margin-bottom: 30px; }
.kpis { display: flex; gap: 32px; margin-top: 26px; }
.kpi { flex: 1; }
.kpi-l { font-size: 30px; color: ${C.text2}; margin-bottom: 8px; }
.kpi-v { font-size: 50px; font-weight: 650; letter-spacing: -0.02em; }
.note { font-size: 28px; line-height: 1.45; color: ${C.text3}; margin-top: 24px; }
.foot { position: absolute; left: 88px; right: 88px; bottom: 64px; display: flex; justify-content: space-between; font-size: 26px; color: ${C.text3}; }
table { border-collapse: collapse; width: 100%; }
.matrix { font-size: 40px; margin-top: 10px; }
.matrix th { font-size: 30px; color: ${C.text2}; font-weight: 500; text-align: right; padding: 0 16px 18px; }
.matrix tbody th { text-align: left; padding: 0; }
.matrix td { text-align: right; padding: 30px 16px; border-top: 1px solid ${C.border}; font-weight: 540; }
.matrix td.ref { outline: 3px solid ${C.green}; outline-offset: -3px; border-radius: 12px; font-weight: 660; }
.t { font-size: 32px; }
.t td { padding: 26px 12px 26px 0; border-top: 1px solid ${C.border}; vertical-align: top; }
.t .num { text-align: right; white-space: nowrap; }
.t .lbl { color: ${C.text2}; }
ul { list-style: none; }
li { font-size: 33px; line-height: 1.38; color: ${C.text2}; margin-bottom: 26px; padding-left: 30px; text-indent: -30px; }
li::before { content: "·"; display: inline-block; width: 30px; text-indent: 0; color: ${C.text3}; }
.fact { font-size: 34px; color: ${C.text2}; margin-top: 30px; line-height: 1.4; }
.fact b { color: ${C.text}; font-weight: 640; }
`;
const foot = `<div class="foot"><span>Vega del Guadiana</span><span>Planta ficticia. Datos y cálculos reales.</span></div>`;

const cards = {
  c3_dia: `<div class="eyebrow">Un día extremo</div>
<h1>26 de mayo de 2026</h1>
<p class="lead">Precio del mercado diario y potencia de la batería, cada 15 minutos.</p>
${dayChart(series.day, { w: 904, h: 560, fs: 28 })}
<div class="kpis"><div class="kpi"><div class="kpi-l">Con batería</div><div class="kpi-v green">${eur(K.hybrid_revenue_eur)}</div></div><div class="kpi"><div class="kpi-l">Sin batería</div><div class="kpi-v">${eur(K.pv_only_revenue_eur)}</div></div></div>
<p class="note">Ingresos brutos del mercado diario, con previsión perfecta.</p>${foot}`,

  c4_precio: `<div class="eyebrow">Un año real · dic. 2025 a nov. 2026</div>
<h1>Cuánto se cobra por cada MWh vendido</h1>
<div style="margin-top:20px">${hbars(
    [
      { label: "Media del mercado", value: A.baseload_eur_per_mwh, text: `${es(A.baseload_eur_per_mwh, 2)}${NB}€` },
      { label: "Fotovoltaica sin batería", value: A.pv_only_exported_captured_eur_per_mwh, text: `${es(A.pv_only_exported_captured_eur_per_mwh, 2)}${NB}€` },
      { label: "Planta con batería", value: A.hybrid_net_captured_eur_per_mwh, text: `${es(A.hybrid_net_captured_eur_per_mwh, 2)}${NB}€`, accent: true },
    ],
    { w: 904, fs: 34, rowH: 138, max: 120 },
  )}</div>
<p class="fact">En <b>${es(Y.days_pv_cannot_recharge)} días</b> del año la fotovoltaica sola no llega a recargar la batería.</p>
<p class="fact">Tras diez años de este uso, la batería conservaría el <b>${es(Y.soh_year_10_pct, 2)}${NB}%</b> de su capacidad.</p>
<p class="note">€/MWh, ingresos brutos del mercado diario. Proyección de degradación: modelo BLAST-Lite de NREL.</p>${foot}`,

  c4_matriz: (() => {
    const cell = (p, d) => sens.cells.find((c) => c.p_bess_mw === p && c.duration_h === d);
    const rows = sens.powers_mw
      .map((p) => `<tr><th>${es(p)}${NB}MW</th>${sens.durations_h.map((d) => `<td class="${cell(p, d).is_reference ? "ref" : ""}">${es(cell(p, d).added_revenue_eur / 1e6, 1)}</td>`).join("")}</tr>`)
      .join("");
    return `<div class="eyebrow">Por qué esta batería</div>
<h1>Ingreso añadido en un año, según el tamaño</h1>
<p class="lead">Millones de euros frente a la fotovoltaica sola. Misma planta y mismo acceso.</p>
<table class="matrix"><thead><tr><th></th>${sens.durations_h.map((d) => `<th>${es(d)}${NB}h</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>
<p class="note">Marcada: 96${NB}MW y 4${NB}h, la de esta planta. Sin descontar inversión, mantenimiento ni ciclado, no indica el tamaño más rentable.</p>${foot}`;
  })(),

  c6_validacion: (() => {
    const lbl = { poa_irradiance: "Irradiancia en el plano", yield_without_thermal: "Rendimiento sin efectos térmicos", yield_full: "Rendimiento anual completo" };
    const rows = pvgis.rows
      .map((r) => `<tr><td class="lbl">${lbl[r.key]}</td><td class="num">+${es(r.diff_pct, 2)}${NB}%</td><td class="num">${r.within_tolerance ? "dentro" : `<span class="dot" style="background:${C.amber};width:10px;height:10px"></span> fuera`}</td></tr>`)
      .join("");
    return `<div class="eyebrow">Validación</div>
<h1>Motor frente a PVGIS 5.3</h1>
<p class="lead">Rendimiento anual de un seguidor con el año tipo de PVGIS. Tolerancia: ±${es(pvgis.tolerance_pct)}${NB}%.</p>
<table class="t"><tbody>${rows}</tbody></table>
<p class="fact">Irradiancia de entrada frente a CAMS: correlación horaria <b>${es(cross.ghi_vs_cams.r, 3)}</b>.</p>
<p class="fact">Temperatura frente a AEMET (Mérida): correlación diaria <b>${es(cross.temp_vs_aemet.r, 3)}</b>.</p>
<p class="note">La diferencia de +${es(pvgis.rows[2].diff_pct, 2)}${NB}% se publica como límite abierto.</p>${foot}`;
  })(),

  c7_limites: `<div class="eyebrow">Límites declarados</div>
<h1>Lo que este simulador no es</h1>
<ul>
<li>Un estudio de conexión o de inversión: la planta es ficticia.</li>
<li>Una previsión: el día y el año usan precios conocidos de antemano.</li>
<li>Una cuenta de resultados: los ingresos son brutos del mercado diario.</li>
<li>Una simulación electromagnética: la dinámica es fasorial (RMS).</li>
<li>Completo: ${es(nIllustrative)} de ${es(nParams)} parámetros son ilustrativos y están marcados.</li>
</ul>${foot}`,
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 2 });
for (const [name, body] of Object.entries(cards)) {
  await page.goto(await htmlFile(`card_${name}`, `<!doctype html><html lang="es"><head><meta charset="utf-8"><style>${css}</style></head><body><div class="card">${body}</div></body></html>`));
  await page.evaluate(() => document.fonts.ready);
  const over = await page.evaluate(() => [...document.querySelectorAll(".card > *:not(.foot)")].some((e) => e.getBoundingClientRect().bottom > 1350 - 120));
  if (over) console.warn("OVERFLOW", name);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  console.log("card", name);
}
await browser.close();
