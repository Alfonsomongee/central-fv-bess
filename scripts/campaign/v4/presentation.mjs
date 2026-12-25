#!/usr/bin/env node
/* global document */
/**
 * Campaign v4: the project in 12 pages of 1080 x 1350 px, with the look of the site («Cal y zócalo», ADR 0046).
 *
 * Every figure is read from what the site publishes (apps/web/public) or from the series that
 * scripts/campaign/v3/extract.py takes from it. The pictures are captures of the site (stills.mjs).
 *
 * Output: docs/campaign/v4/vega_presentacion.pdf, dist/campaign/v4/paginas/01..12.png and
 * dist/campaign/v4/portada_video.png, the cover of the film.
 * Usage: node scripts/campaign/v4/presentation.mjs
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { NB, REPO, es } from "../v3/style.mjs";

const require = createRequire(path.join(REPO, "apps/web/package.json"));
const { chromium } = require("@playwright/test");
const PUB = path.join(REPO, "apps", "web", "public");
const OUT = path.join(REPO, "dist", "campaign", "v4");
const json = async (p) => JSON.parse(await readFile(p, "utf8"));

// The pigments of packages/ui-tokens: ochre is the sun, indigo the battery, red oxide what is lost.
const tokens = await readFile(path.join(REPO, "packages", "ui-tokens", "src", "index.ts"), "utf8");
const token = (name) => {
  const found = new RegExp(`\\b${name}: "(#[0-9A-F]{6})"`).exec(tokens);
  if (!found) throw new Error(`no token ${name}`);
  return found[1];
};
const P = Object.fromEntries(["bg", "surface", "raised", "textPrimary", "textSecondary", "sun", "battery", "night", "lost", "grid"].map((n) => [n, token(n)]));

/** Kinds of parameter: no pigment, since none of them is sun, battery or loss. */
const GREYS = [P.textPrimary, P.grid, "#98A0AC", "#CDD3D1"];

const day = await json(path.join(PUB, "runs", "2026-05-26.manifest.json"));
const year = await json(path.join(PUB, "runs", "year.json"));
const cap = await json(path.join(PUB, "runs", "capture_prices.json"));
const ev = await json(path.join(PUB, "runs", "event-gfm-vs-gfl.manifest.json"));
const pvgis = await json(path.join(PUB, "validation", "pvgis.json"));
const reg = (await json(path.join(PUB, "registry", "registry.json"))).parameters;
const series = await json(path.join(REPO, "dist", "campaign", "v3", "series.json"));

const K = day.kpis;
const Y = year.manifest.kpis;
const A = cap.annual;
const E = ev.kpis;
const D = series.day;
const R = (k) => reg[k].value;
const params = Object.values(reg);
const count = (kind) => params.filter((p) => p.kind === kind).length;
const at = (hhmm) => {
  const i = D.local_time.indexOf(hhmm);
  if (i < 0) throw new Error(`no ${hhmm} in the day`);
  return i;
};
const noon = at("14:00");
const night = at("22:00");
const pvgisRow = (key) => pvgis.rows.find((r) => r.key === key);

const eur = (v) => `${es(Math.round(v))}${NB}€`;
const mw = (v, d = 0) => `${es(v, d)}${NB}MW`;
const price = (v) => `${es(v, 2)}${NB}€/MWh`;
const pct = (v, d = 2) => `${v > 0 ? "+" : ""}${es(v, d)}${NB}%`;
const TOTAL = 12;
const img = (name) => pathToFileURL(path.join(OUT, "stills", `${name}.jpg`)).href;

let n = 0;
const pages = [];
/** One page. `photo`: capture on top, full bleed; `paint`: pigment of the plinth under it. */
const add = ({ photo, h = 660, pos = "50% 50%", paint = "bg", body, source = "", caption = "" }) => {
  n += 1;
  const dark = ["battery", "night", "lost"].includes(paint);
  pages.push(`<section class="page ${dark ? "on-dark" : ""}" style="background:${P[paint]}">
${photo ? `<div class="photo" style="height:${String(h)}px;background-image:url('${img(photo)}');background-position:${pos}">${caption ? `<span class="caption">${caption}</span>` : ""}</div>` : ""}
<div class="body">${body}</div>
<footer><span>${source}</span><span>Planta ficticia · ${String(n)}/${String(TOTAL)}</span></footer>
</section>`);
};

// ---------------------------------------------------------------------------------------- charts
const scale = (d0, d1, r0, r1) => (v) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);

/** The day: price above; below, where the sun and the battery go, stacked as on the site. */
function dayChart(w, h) {
  const q = D.price_es_eur_per_mwh.length;
  const left = 70;
  const x = scale(0, q, left, w);
  const yp = scale(Math.min(...D.price_es_eur_per_mwh, 0), Math.max(...D.price_es_eur_per_mwh), h * 0.36, 58);
  const top = h * 0.36 + 96;
  const bottom = h - 44;
  const access = R("poi.access_capacity_mw");
  const y = scale(0, access, bottom, top);
  const parts = [
    { fill: P.sun, v: D.p_pv_mw.map((pv, i) => Math.max(0, pv + Math.min(0, D.p_bess_mw[i]))) },
    { fill: P.battery, v: D.p_bess_mw.map(Math.abs) },
    { fill: P.lost, v: D.p_pv_curtailed_market_mw },
  ];
  const base = Array(q).fill(0);
  const areas = parts
    .map(({ fill, v }) => {
      const rects = v.map((value, i) => {
        const from = base[i];
        base[i] += value;
        return value > 0.05 ? `<rect x="${x(i).toFixed(2)}" y="${y(base[i]).toFixed(2)}" width="${(x(1) - x(0) + 0.6).toFixed(2)}" height="${(y(from) - y(base[i])).toFixed(2)}" fill="${fill}"/>` : "";
      });
      return rects.join("");
    })
    .join("");
  const line = D.price_es_eur_per_mwh.map((p, i) => `${x(i).toFixed(1)},${yp(p).toFixed(1)} ${x(i + 1).toFixed(1)},${yp(p).toFixed(1)}`).join(" ");
  const mark = (i, dx, dy, anchor) =>
    `<circle cx="${x(i + 0.5)}" cy="${yp(D.price_es_eur_per_mwh[i])}" r="8" fill="${P.textPrimary}"/><text class="strong" x="${x(i + 0.5) + dx}" y="${yp(D.price_es_eur_per_mwh[i]) + dy}" text-anchor="${anchor}">${D.local_time[i]} · ${price(D.price_es_eur_per_mwh[i])}</text>`;
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<text x="0" y="24">Precio del mercado diario</text>
<line x1="${left}" x2="${w}" y1="${yp(0)}" y2="${yp(0)}" stroke="${P.grid}" stroke-dasharray="3 6"/><text x="${left - 12}" y="${yp(0) + 8}" text-anchor="end">0</text>
<polyline points="${line}" fill="none" stroke="${P.textPrimary}" stroke-width="4"/>
${mark(noon, 0, -22, "middle")}${mark(night, 60, -22, "end")}
<text x="0" y="${top - 34}">Potencia, MW</text>
<text x="${left - 12}" y="${y(access) + 18}" text-anchor="end">${es(access)}</text><text x="${left - 12}" y="${bottom}" text-anchor="end">0</text>
${areas}<line x1="${left}" x2="${w}" y1="${bottom}" y2="${bottom}" stroke="${P.grid}"/>
${[0, 6, 12, 18, 24].map((t) => `<text x="${x(t * 4)}" y="${h - 8}" text-anchor="${t === 0 ? "start" : t === 24 ? "end" : "middle"}">${String(t).padStart(2, "0")}</text>`).join("")}
</svg>`;
}

/** Frequency after losing generation, with the battery forming the grid and following it. */
function freqChart(w, h) {
  const s = series["event-gfm-vs-gfl"];
  const seconds = 12;
  const left = 96;
  const low = Math.min(...s.f_gfl_hz);
  const x = scale(0, seconds, left, w - 6);
  const y = scale(low - 0.03, E.nominal_frequency_hz + 0.02, h - 48, 14);
  const line = (v) => s.t_s.flatMap((t, i) => (t <= seconds ? [`${x(t).toFixed(1)},${y(v[i]).toFixed(1)}`] : [])).join(" ");
  const ticks = [49.6, 49.8, 50];
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
${ticks.map((v) => `<line x1="${left}" x2="${w}" y1="${y(v)}" y2="${y(v)}" stroke="${P.raised}" stroke-width="2"/><text x="${left - 14}" y="${y(v) + 9}" text-anchor="end">${es(v, 1)}</text>`).join("")}
<polyline points="${line(s.f_gfl_hz)}" fill="none" stroke="${P.grid}" stroke-width="5" stroke-dasharray="12 9"/>
<polyline points="${line(s.f_gfm_hz)}" fill="none" stroke="${P.battery}" stroke-width="6"/>
${[0, 3, 6, 9, 12].map((t) => `<text x="${x(t)}" y="${h - 8}" text-anchor="${t === 12 ? "end" : "middle"}">${String(t)}${NB}s</text>`).join("")}
</svg>`;
}

const key = (items) => `<p class="key">${items.map(([c, l]) => `<span><i style="background:${c}"></i>${l}</span>`).join("")}</p>`;
/** Amounts painted to scale: the width of each block is its money. */
const income = (alone, added) =>
  `<div class="income"><div style="flex:${String(alone)};background:${P.sun}"></div><div style="flex:${String(added)};background:${P.battery}"></div></div>`;

// ----------------------------------------------------------------------------------------- pages
add({
  photo: "portada",
  h: 860,
  pos: "50% 60%",
  paint: "battery",
  body: `<h1>¿Qué gana una planta solar por tener una batería?</h1>
<p>Vega del Guadiana: un simulador abierto, con tiempo, precios y normativa reales.</p>`,
  source: "Presentación del proyecto, diciembre de 2026",
});

add({
  photo: "bateria",
  h: 640,
  pos: "50% 62%",
  body: `<h2>La planta no existe. Los datos, sí.</h2>
<div class="three">
<div style="border-color:${P.sun}"><b>${es(R("pv.dc_power_mwp"))}${NB}MWp</b>de paneles que siguen al sol</div>
<div style="border-color:${P.battery}"><b>${mw(R("bess.power_mw"))}</b>de batería durante ${es(R("bess.duration_h"))} horas: ${es(R("bess.energy_mwh"))}${NB}MWh</div>
<div style="border-color:${P.grid}"><b>${mw(R("poi.access_capacity_mw"))}</b>como máximo hacia la red, en ${es(R("poi.voltage_kv"))}${NB}kV</div>
</div>
<p><strong>Inventado:</strong> la planta, su conexión en el término de Mérida (Badajoz) y sus equipos, sin marcas.</p>
<p><strong>Real:</strong> el tiempo de cada día (Open-Meteo), los precios del mercado (OMIE), la demanda (Red Eléctrica) y las normas (BOE).</p>`,
  source: "Registro de parámetros del proyecto",
});

add({
  photo: "recorte_sin",
  h: 830,
  pos: "50% 88%",
  paint: "lost",
  caption: "Rojo: potencia que se pierde",
  body: `<h2>${mw(D.pv_only_p_pv_curtailed_mw[noon])} perdidos a las 14:00</h2>
<p>El 26 de mayo de 2026, a esa hora, el mercado paga ${price(D.price_es_eur_per_mwh[noon])}: vender cuesta dinero.</p>
<p>Sin batería, la planta tendría que renunciar a toda su producción (contrafactual).</p>`,
  source: "runs/2026-05-26 · OMIE",
});

add({
  photo: "recorte",
  h: 830,
  pos: "50% 88%",
  paint: "battery",
  caption: "Rojo: potencia que se pierde",
  body: `<h2>Con batería, se guardan ${mw(-D.p_bess_mw[noon])}</h2>
<p>La batería carga a plena potencia con un sol que a esa hora no se paga. Se pierden los ${mw(D.p_pv_curtailed_market_mw[noon])} que superan su potencia.</p>
<p>En todo el día evita perder ${es(K.curtailment_avoided_by_bess_mwh)}${NB}MWh.</p>`,
  source: "runs/2026-05-26",
});

add({
  photo: "noche",
  h: 800,
  pos: "50% 70%",
  paint: "night",
  body: `<h2>Y se venden de noche, a ${price(D.price_es_eur_per_mwh[night])}</h2>
<p>A las 22:00 ya no hay sol y el precio es el más alto del día. La batería entrega ${mw(D.p_bess_mw[night])}; descontadas las pérdidas y el consumo propio, ${mw(D.p_poi_mw[night])} llegan a la red.</p>`,
  source: "runs/2026-05-26 · OMIE",
});

add({
  body: `<h2>El día entero, en una imagen</h2>
${dayChart(928, 640)}
${key([[P.sun, "a la red"], [P.battery, "por la batería"], [P.lost, "se pierde"]])}
<div class="amounts"><div><b>${eur(K.pv_only_revenue_eur)}</b>sin batería (contrafactual)</div><div class="to"><b>${eur(K.hybrid_revenue_eur)}</b>con batería</div></div>
${income(K.pv_only_revenue_eur, K.bess_added_revenue_eur)}
<p class="small">Ingreso bruto del mercado diario, con previsión perfecta, en un día elegido por extremo con una regla publicada. No se puede extrapolar al año.</p>`,
  source: "runs/2026-05-26 · OMIE · Open-Meteo",
});

add({
  photo: "ano_campo",
  h: 690,
  pos: "50% 100%",
  caption: "Representación: cada fila de seguidores es un día; cada octavo, un cuarto de hora",
  body: `<h2>En un año, ${eur(Y.bess_added_revenue_eur)} más</h2>
${key([[P.sun, "del sol a la red"], ["#98A5CC", "a la batería"], [P.battery, "de la batería a la red"], [P.lost, "se pierde"]])}
<div class="amounts"><div><b>${eur(Y.pv_only_revenue_eur)}</b>sin batería (contrafactual)</div><div class="to"><b>${eur(Y.revenue_eur)}</b>con batería</div></div>
${income(Y.pv_only_revenue_eur, Y.bess_added_revenue_eur)}
<p class="small">De diciembre de 2025 a noviembre de 2026: ${es(A.quarters)} cuartos de hora, con los precios y el tiempo de cada día. Ingreso bruto con previsión perfecta, sin descontar inversión, mantenimiento ni desgaste.</p>`,
  source: "runs/year.json · OMIE · Open-Meteo",
});

{
  const rows = [
    ["Media del mercado", A.baseload_eur_per_mwh, P.grid],
    ["Solo con sol (contrafactual)", A.pv_only_exported_captured_eur_per_mwh, P.sun],
    ["Sol y batería", A.hybrid_net_captured_eur_per_mwh, P.battery],
  ];
  const max = Math.max(...rows.map((r) => r[1]));
  add({
    body: `<h2>Lo que se cobra por cada MWh</h2>
<p>Las plantas solares venden a las mismas horas, y en esas horas el precio baja. La batería lleva la venta a las horas caras.</p>
<div class="bars">${rows.map(([l, v, c]) => `<div><p>${l}</p><div class="bar"><i style="width:${String((v / max) * 62)}%;background:${c}"></i><b>${price(v)}</b></div></div>`).join("")}</div>
<div class="three plain">
<div><b>${es(Y.days_with_negative_prices)}</b>días del año con algún precio negativo</div>
<div><b>${es(A.quarters_le_zero)}</b>cuartos de hora a cero o menos, de ${es(A.quarters)}</div>
<div><b>${es(Y.soh_year_10_pct, 1)}${NB}%</b>de la capacidad quedaría en la batería tras diez años de este uso</div>
</div>
<p class="small">Precios medios del año simulado, de diciembre de 2025 a noviembre de 2026. El desgaste es una proyección con el modelo BLAST-Lite de NREL.</p>`,
    source: "runs/capture_prices.json · runs/year.json",
  });
}

add({
  body: `<h2>La planta, ahora mismo</h2>
<p>Un proceso automático vuelve a calcular la planta durante el día, con el sol que ve el satélite, la previsión y los precios publicados.</p>
<div class="shot" style="height:640px"><img src="${img("hoy")}" alt=""/></div>
<p>En el esquema, cada línea es tan gruesa como los megavatios que lleva. Al elegir una máquina, la cámara va hasta ella.</p>
<p class="small">Captura del 25 de diciembre de 2026. Las cifras cambian cada día. Lo previsto se rotula como previsión.</p>`,
  source: "web-ekwi.vercel.app/operacion",
});

add({
  body: `<h2>Ningún número sin origen</h2>
<ol class="flow">
<li><b>Datos públicos</b>OMIE, Open-Meteo, Red Eléctrica, BOE</li>
<li><b>Registro</b>${es(params.length)} parámetros con su tipo, su fuente y si está comprobada</li>
<li><b>Motor en Python</b>pvlib (sol), HiGHS (batería), pandapower (red) y ANDES (dinámica)</li>
<li><b>Web</b>las cifras enlazan con su fuente</li>
</ol>
<div class="stack">${[["design", GREYS[0]], ["normative", GREYS[1]], ["market", GREYS[2]], ["illustrative", GREYS[3]]].map(([k, c]) => `<i style="flex:${String(count(k))};background:${c}"></i>`).join("")}</div>
${key([[GREYS[0], `${es(count("design"))} de diseño`], [GREYS[1], `${es(count("normative"))} normativos`], [GREYS[2], `${es(count("market"))} de mercado`], [GREYS[3], `${es(count("illustrative"))} ilustrativos`]])}
<h3>Contraste con PVGIS, de la Comisión Europea</h3>
<table>
<tr><td>Sol que llega al panel</td><td>${pct(pvgisRow("poa_irradiance").diff_pct)}</td><td>dentro</td></tr>
<tr><td>Producción sin efectos térmicos</td><td>${pct(pvgisRow("yield_without_thermal").diff_pct)}</td><td>dentro</td></tr>
<tr><td>Producción anual completa</td><td>${pct(pvgisRow("yield_full").diff_pct)}</td><td class="out">fuera de ±${es(pvgis.tolerance_pct)}${NB}%</td></tr>
</table>
<p class="small">Lo que no cumple también se publica.</p>`,
  source: "registry/registry.json · validation/pvgis.json · PVGIS © Unión Europea, JRC",
});

add({
  body: `<h2>Una batería que sostiene la red</h2>
<p>Si la red pierde de golpe ${mw(E.contingency_trip_mw)} de generación, la frecuencia cae. Una batería que forma la red (grid-forming) empuja al instante y la frena.</p>
${key([[P.battery, "forma la red"], [P.grid, "solo la sigue (a trazos)"]])}
<p class="axis">Frecuencia, Hz</p>
${freqChart(928, 470)}
<div class="three plain two">
<div><b>${es(E.f_nadir_gfm_hz, 2)}${NB}Hz</b>de mínimo si la forma; la batería sube de ${es(E.bess_initial_power_mw)} a ${mw(E.p_bess_gfm_peak_mw, 1)}</div>
<div><b>${es(E.f_nadir_gfl_hz, 2)}${NB}Hz</b>de mínimo si solo la sigue; la batería apenas cambia</div>
</div>
<p class="small">Simulación fasorial (RMS) con ANDES y modelos genéricos, no de transitorios electromagnéticos (EMT). La red equivalente y la pérdida de generación son ilustrativas.</p>`,
  source: "runs/event-gfm-vs-gfl",
});

add({
  photo: "linea",
  h: 450,
  pos: "50% 45%",
  paint: "bg",
  body: `<h2>Lo que este simulador no es</h2>
<ul>
<li>No sirve para decidir una inversión ni para un estudio de conexión: la planta es ficticia.</li>
<li>El día y el año suponen previsión perfecta: son un techo, no una promesa.</li>
<li>Los ingresos son brutos y solo del mercado diario.</li>
<li>${es(count("illustrative"))} de los ${es(params.length)} parámetros son ilustrativos, y así están marcados.</li>
</ul>
<h3>Para verlo y para revisarlo</h3>
<dl>
<dt>Web</dt><dd>web-ekwi.vercel.app</dd>
<dt>Código</dt><dd>github.com/Alfonsomongee/central-fv-bess</dd>
<dt>Cita</dt><dd>doi.org/10.5281/zenodo.25417452</dd>
<dt>Autor</dt><dd>Alfonso Monge</dd>
</dl>
<p class="small">Código con licencia Apache-2.0; datos propios y documentos, CC BY 4.0; los datos de terceros conservan la suya.</p>`,
  source: "docs/MODEL_CARD.md",
});
if (n !== TOTAL) throw new Error(`${String(n)} pages, ${String(TOTAL)} announced`);

// ----------------------------------------------------------------------------------------- sheet
const font = pathToFileURL(path.join(REPO, "packages/ui-tokens/node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2")).href;
const css = `
@font-face { font-family: Archivo; src: url("${font}") format("woff2"); font-weight: 100 900; font-stretch: 62% 125%; }
@page { size: 1080px 1350px; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
body { width: 1080px; color: ${P.textPrimary}; font: 400 31px/1.36 Archivo, sans-serif; font-variant-numeric: tabular-nums; }
.page { display: flex; flex-direction: column; position: relative; width: 1080px; height: 1350px; overflow: hidden; break-after: page; }
.on-dark { color: ${P.surface}; }
.photo { position: relative; flex: none; background-size: cover; }
.caption { position: absolute; right: 0; bottom: 0; padding: 10px 20px; background: ${P.bg}; color: ${P.textPrimary}; font-size: 24px; }
.body { flex: 1; min-height: 0; padding: 52px 76px 0; }
.photo + .body { padding-top: 44px; }
.body > p + p { margin-top: 20px; }
h1 { font-size: 96px; font-stretch: 62%; font-weight: 660; line-height: 1; margin-bottom: 28px; }
h2 { font-size: 80px; font-stretch: 62%; font-weight: 660; line-height: 1.02; margin-bottom: 26px; }
h3 { font-size: 36px; font-weight: 640; font-stretch: 84%; margin: 30px 0 12px; }
strong, b { font-weight: 640; }
.small { margin-top: 20px; font-size: 25px; line-height: 1.36; color: ${P.textSecondary}; }
.axis { font-size: 25px; color: ${P.textSecondary}; margin: 14px 0 6px; }
footer { position: absolute; left: 76px; right: 76px; bottom: 32px; display: flex; justify-content: space-between; gap: 40px; font-size: 21px; opacity: 0.82; }
.three { display: grid; grid-template-columns: repeat(3, 1fr); gap: 32px; margin: 6px 0 30px; font-size: 27px; line-height: 1.28; }
.three > div { border-top: 12px solid; padding-top: 16px; }
.three.plain > div { border-top: 3px solid ${P.raised}; }
.three.two { grid-template-columns: 1fr 1fr; margin: 22px 0 0; }
.three b { display: block; font-size: 62px; font-stretch: 62%; line-height: 1.05; margin-bottom: 6px; }
.key { display: flex; flex-wrap: wrap; gap: 8px 34px; margin: 14px 0 0; font-size: 26px; }
.key i { display: inline-block; width: 24px; height: 24px; margin-right: 11px; vertical-align: -3px; }
.amounts { display: flex; justify-content: space-between; margin: 24px 0 12px; font-size: 27px; }
.amounts .to { text-align: right; }
.amounts b { display: block; font-size: 76px; font-stretch: 62%; line-height: 1.02; }
.income { display: flex; height: 58px; }
.bars { margin: 34px 0 46px; display: grid; gap: 28px; }
.bar { display: flex; align-items: center; gap: 22px; margin-top: 8px; }
.bar i { height: 78px; }
.bar b { font-size: 60px; font-stretch: 62%; white-space: nowrap; }
.shot { margin: 28px 0; overflow: hidden; }
.shot img { display: block; width: 100%; }
.flow { list-style: none; margin: 4px 0 26px; }
.flow li { display: grid; grid-template-columns: 270px 1fr; gap: 24px; padding: 13px 0; border-top: 3px solid ${P.raised}; font-size: 28px; }
.stack { display: flex; gap: 4px; height: 44px; }
table { width: 100%; border-collapse: collapse; font-size: 28px; }
td { padding: 11px 0; border-top: 3px solid ${P.raised}; }
td:nth-child(2) { text-align: right; font-weight: 640; padding-right: 40px; }
td:nth-child(3) { width: 240px; }
.out { color: ${P.lost}; font-weight: 640; }
ul { list-style: none; }
li + li { margin-top: 12px; }
.flow li + li { margin-top: 0; }
ul li { padding-left: 30px; position: relative; font-size: 29px; line-height: 1.3; }
ul li::before { content: ""; position: absolute; left: 0; top: 13px; width: 13px; height: 13px; background: ${P.lost}; }
dl { display: grid; grid-template-columns: 130px 1fr; gap: 6px; font-size: 29px; }
dd { font-weight: 620; }
svg { display: block; margin-top: 14px; }
svg text { font: 400 25px Archivo, sans-serif; fill: ${P.textSecondary}; }
svg .strong { font-weight: 640; font-size: 28px; fill: ${P.textPrimary}; }
.film h1 { font-size: 104px; }
`;
const cover = `<section class="page film on-dark" style="background:${P.battery}">
<div class="photo" style="height:860px;background-image:url('${img("portada")}');background-position:50% 60%"></div>
<div class="body"><h1>¿Qué gana una planta solar por tener una batería?</h1></div>
<footer><span>Vega del Guadiana</span><span>Planta ficticia</span></footer></section>`;
const end = `<section class="page film on-dark" style="background:${P.battery}">
<div class="photo" style="height:640px;background-image:url('${img("cierre")}');background-position:50% 60%"></div>
<div class="body"><h1>Vega del Guadiana</h1><p style="font-size:46px;font-weight:640">web-ekwi.vercel.app</p>
<p>Un simulador abierto de una planta que no existe, con tiempo, precios y normativa reales.</p></div>
<footer><span>Autor: Alfonso Monge</span><span>Planta ficticia</span></footer></section>`;
const doc = (body) => `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Vega del Guadiana: presentación</title><style>${css}</style></head><body>${body}</body></html>`;

await mkdir(path.join(OUT, "paginas"), { recursive: true });
await mkdir(path.join(REPO, "docs", "campaign", "v4"), { recursive: true });
const browser = await chromium.launch();
const sheet = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
const open = async (name, body) => {
  const file = path.join(OUT, `${name}.html`);
  await writeFile(file, doc(body), "utf8");
  await sheet.goto(pathToFileURL(file).href);
  await sheet.evaluate(() => document.fonts.ready);
};
await open("video", cover + end);
await sheet.locator(".page").nth(0).screenshot({ path: path.join(OUT, "portada_video.png") });
await sheet.locator(".page").nth(1).screenshot({ path: path.join(OUT, "cierre_video.png") });
await open("presentacion", pages.join("\n"));
const over = await sheet.evaluate(() =>
  [...document.querySelectorAll(".page")].flatMap((page, i) => {
    const box = page.getBoundingClientRect();
    return [...page.querySelectorAll(".body *")]
      .filter((e) => e.getBoundingClientRect().bottom > box.bottom - 70 || e.getBoundingClientRect().right > box.right - 40)
      .map((e) => `page ${String(i + 1)}: ${e.tagName} ${e.textContent.trim().slice(0, 40)}`);
  }),
);
if (over.length) throw new Error(`does not fit:\n${over.join("\n")}`);
for (let i = 0; i < TOTAL; i++) await sheet.locator(".page").nth(i).screenshot({ path: path.join(OUT, "paginas", `${String(i + 1).padStart(2, "0")}.png`) });
await sheet.pdf({ path: path.join(REPO, "docs", "campaign", "v4", "vega_presentacion.pdf"), width: "1080px", height: "1350px", printBackground: true, preferCSSPageSize: true });
await browser.close();
console.log(`${String(TOTAL)} pages`);
