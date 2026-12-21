#!/usr/bin/env node
/* global document */
/**
 * Campaign v3 — project presentation (12 pages, 1080 x 1350 px, PDF).
 *
 * Every figure is read from an artifact the site publishes (apps/web/public) or from the
 * series extracted by scripts/campaign/v3/extract.py; images are real captures of the site
 * (scripts/campaign/v3/stills.mjs). Plan: docs/campaign/v3/PLAN.md §4.
 *
 * Output: dist/campaign/v3/vega_presentacion.pdf and dist/campaign/v3/pdf_pages/p01..p12.png
 * Usage: node scripts/campaign/presentation.mjs
 */
import { copyFile, mkdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { C, NB, REPO, baseCss, es, htmlFile } from "./v3/style.mjs";
import { dayChart, freqChart, hbars, monthlyBars, sohChart } from "./v3/charts.mjs";

const require = createRequire(path.join(REPO, "apps/web/package.json"));
const { chromium } = require("@playwright/test");
const PUB = path.join(REPO, "apps", "web", "public");
const V3 = path.join(REPO, "dist", "campaign", "v3");
const json = async (p) => JSON.parse(await readFile(p, "utf8"));

const day = await json(path.join(PUB, "runs", "2026-05-26.manifest.json"));
const year = await json(path.join(PUB, "runs", "year.json"));
const cap = await json(path.join(PUB, "runs", "capture_prices.json"));
const sens = await json(path.join(PUB, "runs", "bess_sensitivity.json"));
const ev = await json(path.join(PUB, "runs", "event-gfm-vs-gfl.manifest.json"));
const evWeak = await json(path.join(PUB, "runs", "event-weak-grid.manifest.json"));
const pvgis = await json(path.join(PUB, "validation", "pvgis.json"));
const trace = await json(path.join(PUB, "runs", "trace.json"));
const erni = await json(path.join(PUB, "runs", "year_erni.json"));
const reg = (await json(path.join(PUB, "registry", "registry.json"))).parameters;
const cross = await json(path.join(REPO, "data", "validation", "input_crosscheck.json"));
const series = await json(path.join(V3, "series.json"));

const K = day.kpis;
const Y = year.manifest.kpis;
const A = cap.annual;
const R = (k) => reg[k].value;
const regVals = Object.values(reg);
const kinds = { design: 0, normative: 0, market: 0, illustrative: 0 };
for (const p of regVals) kinds[p.kind] += 1;
const verified = regVals.filter((p) => p.verified).length;
const nEtGfm = regVals.filter((p) => p.kind === "normative" && (p.source ?? "").includes("ET-GFM")).length;
const erniCount = { published: 0, not_published: 0, pending: 0 };
for (const m of erni.months) erniCount[m.status] += 1;
const still = (name) => pathToFileURL(path.join(V3, "stills", `${name}.png`)).href;

// Monthly revenue from the daily series of the year artifact.
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"];
const monthly = [];
year.dates.forEach((d, i) => {
  const key = d.slice(0, 7);
  let m = monthly.find((x) => x.key === key);
  if (!m) {
    m = { key, label: MONTHS[Number(d.slice(5, 7)) - 1], hybrid: 0, pvOnly: 0 };
    monthly.push(m);
  }
  m.hybrid += year.days.revenue_eur[i];
  m.pvOnly += year.days.pv_only_revenue_eur[i];
});

const eur = (v) => `${es(Math.round(v))}${NB}€`;
const mw = (v, d = 0) => `${es(v, d)}${NB}MW`;
const TOTAL = 12;

function page(n, eyebrow, body, source = "") {
  return `<section class="page">
<header><span>Vega del Guadiana</span><span class="mono">${String(n).padStart(2, "0")} / ${String(TOTAL)}</span></header>
${eyebrow ? `<div class="eyebrow">${eyebrow}</div>` : ""}
${body}
<footer>${source ? `<span>${source}</span>` : "<span></span>"}<span>Planta ficticia. Datos y cálculos reales.</span></footer>
</section>`;
}

const kpi = (label, value, note = "", accent = false) =>
  `<div class="kpi"><div class="kpi-l">${label}</div><div class="kpi-v${accent ? " green" : ""}">${value}</div>${note ? `<div class="kpi-n">${note}</div>` : ""}</div>`;

const shot = (name, pos, h, extra = "") =>
  `<div class="shot" style="height:${String(h)}px;${extra}"><img src="${still(name)}" style="object-position:${pos}"/></div>`;

/** Crop of a still: region {x, y, w, h} in the still's CSS px (800 x 1000), shown `boxW` px wide. */
const crop = (name, r, boxW, extra = "") => {
  const k = boxW / r.w;
  return `<div class="shot crop" style="width:${String(boxW)}px;height:${String(Math.round(r.h * k))}px;${extra}"><img src="${still(name)}" style="width:${String(800 * k)}px;height:${String(1000 * k)}px;left:${String(-r.x * k)}px;top:${String(-r.y * k)}px"/></div>`;
};

// ------------------------------------------------------------------------------------------------
const pages = [];

pages.push(`<section class="page cover">
<header><span>Presentación del proyecto · diciembre de 2026</span><span class="mono">01 / ${String(TOTAL)}</span></header>
<div class="cover-t">
<h1>Vega del Guadiana</h1>
<p class="cover-s">Simulador híbrido auditable de una planta fotovoltaica con batería</p>
<p class="cover-n">Planta ficticia. Datos y cálculos reales.</p>
</div>
${shot("planta_14", "78% 46%", 470)}
<div class="cover-f mono"><span>web-ekwi.vercel.app</span><span>github.com/Alfonsomongee/central-fv-bess</span><span>doi.org/10.5281/zenodo.25417452</span></div>
</section>`);

pages.push(
  page(
    2,
    "La planta",
    `<h2>Una planta inventada en un emplazamiento real</h2>
<p class="lead">Una fotovoltaica con batería en el término municipal de Mérida (Badajoz). La planta, su punto de conexión y sus equipos no existen; el tiempo, el mercado y la normativa con los que se calcula sí.</p>
<dl class="spec">
<dt>Fotovoltaica</dt><dd>${es(R("pv.dc_power_mwp"))}${NB}MWp · ${mw(R("pv.ac_power_mw"))} en alterna · seguidores a un eje</dd>
<dt>Batería</dt><dd>${mw(R("bess.power_mw"))} / ${es(R("bess.energy_mwh"))}${NB}MWh · ${es(R("bess.duration_h"))}${NB}h · litio-ferrofosfato · forma la red</dd>
<dt>Acceso a la red</dt><dd>${mw(R("poi.access_capacity_mw"))} en ${es(R("poi.voltage_kv"))}${NB}kV</dd>
</dl>
<div class="two">
<div><h3>Real</h3><ul>
<li>Meteorología: Open-Meteo, reanálisis ERA5 (Copernicus) y modelo IFS (ECMWF); satélite y previsión en la operación diaria.</li>
<li>Precios: OMIE, mercado diario, España, cada 15 minutos.</li>
<li>Demanda peninsular: Red Eléctrica (REData).</li>
<li>Normativa: Boletín Oficial del Estado.</li></ul></div>
<div><h3>Ficticio</h3><ul>
<li>La planta y su punto de conexión.</li>
<li>Los equipos: genéricos, sin marcas.</li>
<li>El equivalente de red del anexo dinámico.</li></ul></div>
</div>
${shot("planta_manana", "78% 52%", 330)}`,
    "Registro: pv.dc_power_mwp, pv.ac_power_mw, bess.power_mw, bess.energy_mwh, poi.access_capacity_mw, poi.voltage_kv",
  ),
);

pages.push(
  page(
    3,
    "Un día extremo",
    `<h2>26 de mayo de 2026</h2>
<p class="lead">A las 14:00 el mercado diario paga ${es(K.price_min_eur_per_mwh, 2)}${NB}€/MWh. Sin batería, la planta recorta ${mw(120)}. Con batería guarda ${mw(96)} y los entrega por la noche, con el precio hasta ${es(K.price_max_eur_per_mwh, 2)}${NB}€/MWh.</p>
<div class="chart">${dayChart(series.day, { w: 904, h: 520 })}</div>
<div class="kpis">${kpi("Con batería", eur(K.hybrid_revenue_eur), "", true)}${kpi("Sin batería", eur(K.pv_only_revenue_eur))}${kpi("Diferencia", `+${eur(K.bess_added_revenue_eur)}`)}</div>
<p class="note">Ingresos brutos del mercado diario con previsión perfecta, en un día elegido por ser extremo: no se extrapola a un año. Descontado el coste nocional de ciclado (${eur(K.bess_cycle_cost_eur)}), con batería quedan ${eur(K.hybrid_net_after_cycle_cost_eur)}. La sala de control y el histórico muestran otras cifras para este día (balance sin pérdidas de red; carga arrastrada de la noche anterior); la referencia es esta.</p>`,
    "runs/2026-05-26.manifest.json · OMIE · Open-Meteo",
  ),
);

pages.push(
  page(
    4,
    "Un año real",
    `<h2>De diciembre de 2025 a noviembre de 2026</h2>
<p class="lead">El mismo cálculo, repetido día a día con el tiempo y los precios reales de cada día.</p>
<div class="kpis">${kpi("Con batería", eur(Y.revenue_eur), "", true)}${kpi("Sin batería", eur(Y.pv_only_revenue_eur))}${kpi("Añadido por la batería", `+${eur(Y.bess_added_revenue_eur)}`)}</div>
<div class="legend"><span><i style="background:${C.text3}"></i>Sin batería</span><span><i style="background:${C.green}"></i>Con batería</span><span class="t3">Ingresos de cada mes, millones de euros</span></div>
<div class="chart">${monthlyBars(monthly, { w: 904, h: 420 })}</div>
<div class="facts">
<div><b>${es(Y.days_with_negative_prices)}</b> días con algún precio negativo</div>
<div><b>${es(Y.bess_equivalent_cycles, 1)}</b> ciclos equivalentes de la batería</div>
<div><b>${es(Y.days_pv_cannot_recharge)}</b> días en que la FV sola no puede recargarla</div>
</div>
<p class="note">Ingresos brutos del mercado diario: despacho óptimo con horizonte de 48${NB}h y previsión perfecta. No descuentan inversión ni mantenimiento. Con reglas fijas en lugar del óptimo, la planta con batería ingresa ${eur(Y.ems_rules_revenue_eur)}.</p>`,
    "runs/year.json · OMIE · Open-Meteo",
  ),
);

pages.push(
  page(
    5,
    "Cuánto cobra cada MWh",
    `<h2>Precio capturado</h2>
<p class="lead">Lo que se cobra de media por cada MWh vendido. La fotovoltaica vende cuando hay sol y el precio cae; la batería desplaza esa energía a las horas caras.</p>
<div class="chart">${hbars(
      [
        { label: "Media del mercado", value: A.baseload_eur_per_mwh, text: `${es(A.baseload_eur_per_mwh, 2)}${NB}€/MWh` },
        { label: `Fotovoltaica sin batería · ${es(A.pv_only_capture_ratio_pct, 1)}${NB}% de la media`, value: A.pv_only_exported_captured_eur_per_mwh, text: `${es(A.pv_only_exported_captured_eur_per_mwh, 2)}${NB}€/MWh` },
        { label: `Planta con batería · ${es(A.hybrid_capture_ratio_pct, 1)}${NB}% de la media`, value: A.hybrid_net_captured_eur_per_mwh, text: `${es(A.hybrid_net_captured_eur_per_mwh, 2)}${NB}€/MWh`, accent: true },
      ],
      { w: 904, max: 120 },
    )}</div>
<p class="note">${es(A.quarters)} cuartos de hora en el año; en ${es(A.quarters_le_zero)} el precio fue cero o negativo (${es(A.quarters_lt_zero)} negativos).</p>
<h3 class="mt">Degradación de la batería en diez años</h3>
<div class="chart">${sohChart(year.degradation_10y, { w: 904, h: 280 })}</div>
<p class="note">Estado de salud, %. Proyección de litio-ferrofosfato a partir del uso simulado (modelo BLAST-Lite de NREL, ADR 0023): ${es(Y.cumulative_efc_year_10, 1)} ciclos equivalentes y ${es(Y.usable_energy_year_10_mwh, 1)}${NB}MWh útiles en el año 10, frente a ${es(Y.bess_usable_energy_mwh, 1)}${NB}MWh al inicio.</p>`,
    "runs/capture_prices.json · runs/year.json",
  ),
);

{
  const P = sens.powers_mw;
  const D = sens.durations_h;
  const cell = (p, d) => sens.cells.find((c) => c.p_bess_mw === p && c.duration_h === d);
  const rows = P.map(
    (p) =>
      `<tr><th>${mw(p)}</th>${D.map((d) => {
        const c = cell(p, d);
        return `<td class="${c.is_reference ? "ref" : ""}">${es(c.added_revenue_eur / 1e6, 2)}</td>`;
      }).join("")}</tr>`,
  ).join("");
  pages.push(
    page(
      6,
      "Por qué esta batería",
      `<h2>Misma fotovoltaica, mismo acceso: solo cambian la potencia y la duración</h2>
<p class="lead">Ingreso añadido por la batería en el año, frente a la fotovoltaica sola, en millones de euros. Cada celda es un año completo simulado.</p>
<table class="matrix"><thead><tr><th></th>${D.map((d) => `<th>${es(d)}${NB}h</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>
<p class="cap"><span class="sq"></span>${mw(96)} y 4${NB}h: la batería de esta planta, ${eur(cell(96, 4).added_revenue_eur)}.</p>
<p class="note">Ingreso bruto del mercado diario con previsión perfecta. No descuenta inversión, mantenimiento ni ciclado: no indica el tamaño más rentable (ADR 0039).</p>`,
      "runs/bess_sensitivity.json",
    ),
  );
}

pages.push(
  page(
    7,
    "Operación diaria",
    `<h2>Ayer, hoy y mañana, recalculados cada día</h2>
<p class="lead">Un proceso automático recalcula cada día la planta con la irradiancia observada por satélite, la previsión meteorológica y los precios publicados del mercado diario. La sala de control compara tres formas de operar la batería con la fotovoltaica sola:</p>
<ul class="list">
<li><b>Solo FV</b> · contrafactual sin batería.</li>
<li><b>Reglas fijas</b> · cargar y descargar según umbrales de precio.</li>
<li><b>Predictivo D-1</b> · control predictivo con la previsión del día anterior.</li>
<li><b>Óptimo teórico</b> · con la irradiancia observada, a posteriori: cota superior.</li>
</ul>
<p class="lead">Junto a ellas, la demanda peninsular que publica Red Eléctrica.</p>
${crop("operacion", { x: 0, y: 40, w: 800, h: 392 }, 904)}
<p class="cap">Captura de la sala de control del 21/12/2026. Las cifras cambian cada día.</p>`,
    "web-ekwi.vercel.app/operacion · OMIE · REE (REData)",
  ),
);

pages.push(
  page(
    8,
    "Cómo está hecho",
    `<h2>Del dato publicado a la cifra en pantalla</h2>
<div class="flow">
<div class="box"><div class="bt">Fuentes</div><div class="bd">OMIE · Open-Meteo · Red Eléctrica (REData y ESIOS) · BOE · PVGIS · CAMS · AEMET</div></div>
<div class="box"><div class="bt">Registro</div><div class="bd">${es(regVals.length)} parámetros, cada uno con tipo, fuente y estado de verificación</div></div>
<div class="box"><div class="bt">Motor (Python)</div><div class="bd">pvlib para la fotovoltaica · optimización lineal entera mixta con HiGHS · pandapower para el flujo de cargas · ANDES para la dinámica RMS</div></div>
<div class="box"><div class="bt">Artefactos</div><div class="bd">Series Parquet y JSON con su manifiesto: fuentes, supuestos y huella del registro</div></div>
<div class="box"><div class="bt">Web</div><div class="bd">Escena 3D, sala de control, histórico anual y documentación del método</div></div>
</div>
<p class="note">Cada cifra de la web y de esta presentación sale de un artefacto publicado. El código está en el repositorio con licencia Apache-2.0; los datos propios y la documentación, con CC BY 4.0.</p>`,
    "docs/ARCHITECTURE.md",
  ),
);

{
  const q = reg["poi.reactive_q_over_p_min_ratio"];
  const bar = [
    ["Diseño", kinds.design, C.text2],
    ["Normativa", kinds.normative, C.green],
    ["Mercado", kinds.market, C.text],
    ["Ilustrativo", kinds.illustrative, C.text3],
  ];
  const total = regVals.length;
  pages.push(
    page(
      9,
      "Trazabilidad",
      `<h2>Ningún número sin origen</h2>
<p class="lead">El registro reúne ${es(total)} parámetros. Las normas publicadas en el BOE se comprueban allí; ${es(nEtGfm)} de los ${es(kinds.normative)} valores normativos vienen de la propuesta de Red Eléctrica para grid-forming, aún no vinculante. Los valores sin fuente se declaran ilustrativos.</p>
<div class="row"><div class="col">
<div class="stack">${bar.map(([, v, c]) => `<span style="flex:${String(v)};background:${c}"></span>`).join("")}</div>
<div class="stack-l">${bar.map(([l, v, c]) => `<span><i style="background:${c}"></i>${l} <b>${es(v)}</b></span>`).join("")}</div>
<p class="note">${es(verified)} parámetros verificados contra su fuente primaria.</p>
<div class="card">
<div class="card-k mono">poi.reactive_q_over_p_min_ratio</div>
<div class="card-r"><span>Reactiva mínima exigida (Q/Pmáx)</span><b>${es(q.value, 1)}</b></div>
<div class="card-s">Normativa · verificado · Orden TED/749/2020 (BOE-A-2020-8965)</div>
</div>
<p class="lead mt">Cada equipo de la escena abre su ficha con sus parámetros y la fuente de cada uno, o su marca de ilustrativo.</p>
<p class="note">${es(Object.keys(trace.figures).length)} cifras clave enlazan con el commit que las produjo, en <span class="mono">trace.json</span> (commit <span class="mono">${trace.commit.slice(0, 7)}</span>).</p>
</div>
${crop("ficha", { x: 548, y: 44, w: 252, h: 640 }, 290)}
</div>`,
      "registry/registry.json · runs/trace.json",
    ),
  );
}

{
  const label = { poa_irradiance: "Irradiancia anual en el plano", yield_without_thermal: "Rendimiento sin términos térmico ni de baja irradiancia", yield_full: "Rendimiento anual completo" };
  const rows = pvgis.rows
    .map(
      (r) =>
        `<tr><td>${label[r.key]}</td><td class="num">${es(r.engine, 1)}</td><td class="num">${es(r.pvgis, 1)}</td><td class="num">+${es(r.diff_pct, 2)}${NB}%</td><td>${r.within_tolerance ? "Dentro" : `<span class="dot" style="background:${C.amber}"></span> Fuera`}</td></tr>`,
    )
    .join("");
  const g = cross.ghi_vs_cams;
  const t = cross.temp_vs_aemet;
  pages.push(
    page(
      10,
      "Validación",
      `<h2>Contraste con referencias externas</h2>
<p class="lead">Rendimiento de un seguidor con el año tipo de PVGIS 5.3, el sistema de información geográfica fotovoltaica del Centro Común de Investigación de la Comisión Europea, con tolerancia de ±${es(pvgis.tolerance_pct)}${NB}%.</p>
<table class="t"><thead><tr><th></th><th class="num">Motor</th><th class="num">PVGIS</th><th class="num">Diferencia</th><th>Tolerancia</th></tr></thead><tbody>${rows}</tbody></table>
<p class="note">Irradiancia en kWh/m²; rendimientos en kWh/kWp. La irradiancia y la cadena eléctrica coinciden; el modelo térmico y de potencia del módulo explica el resto. La diferencia de +${es(pvgis.rows[2].diff_pct, 2)}${NB}% se publica como límite abierto.</p>
<h3 class="mt">Datos de entrada</h3>
<dl class="spec small">
<dt>Irradiancia horizontal frente a CAMS</dt><dd>correlación horaria ${es(g.r, 4)} · año ${es(g.annual_kwh_per_m2_ours, 1)} frente a ${es(g.annual_kwh_per_m2_cams, 1)}${NB}kWh/m²</dd>
<dt>Temperatura frente a AEMET (Mérida)</dt><dd>correlación diaria ${es(t.r, 4)} · sesgo +${es(t.bias, 2)}${NB}°C</dd>
</dl>
${crop("pvgis", { x: 0, y: 74, w: 800, h: 268 }, 904)}`,
      "validation/pvgis.json · data/validation/input_crosscheck.json · PVGIS © Unión Europea, JRC",
    ),
  );
}

pages.push(
  page(
    11,
    "Dinámica de red · anexo",
    `<h2>Pérdida repentina de ${mw(ev.kpis.contingency_trip_mw)} de generación</h2>
<p class="lead">La batería parte entregando ${mw(ev.kpis.bess_initial_power_mw)}. Si forma la red, responde al instante con potencia y frena la caída de la frecuencia; si solo la sigue, apenas cambia.</p>
<div class="legend"><span><i style="background:${C.green}"></i>Forma la red (grid-forming)</span><span><i style="background:${C.text2}"></i>Sigue la red (grid-following)</span><span class="t3">Frecuencia, Hz · red fuerte</span></div>
<div class="chart">${freqChart(series["event-gfm-vs-gfl"], { w: 904, h: 420 })}</div>
<table class="t"><thead><tr><th></th><th class="num">Mínimo de frecuencia</th><th class="num">Pico de la batería</th></tr></thead><tbody>
<tr><td>Red fuerte (SCR 4,5)</td><td class="num">${es(ev.kpis.f_nadir_gfm_hz, 2)} frente a ${es(ev.kpis.f_nadir_gfl_hz, 2)}${NB}Hz</td><td class="num">${es(ev.kpis.p_bess_gfm_peak_mw, 1)} frente a ${mw(ev.kpis.p_bess_gfl_peak_mw, 1)}</td></tr>
<tr><td>Red débil (SCR 1,6)</td><td class="num">${es(evWeak.kpis.f_nadir_gfm_hz, 2)} frente a ${es(evWeak.kpis.f_nadir_gfl_hz, 2)}${NB}Hz</td><td class="num">${es(evWeak.kpis.p_bess_gfm_peak_mw, 1)} frente a ${mw(evWeak.kpis.p_bess_gfl_peak_mw, 1)}</td></tr>
</tbody></table>
<p class="note">Simulación fasorial (RMS) con ANDES y modelos genéricos REGF2 y REGCP1; no es una simulación de transitorios electromagnéticos (EMT). El equivalente de red y la pérdida de generación son ilustrativos: no tienen fuente verificada.</p>`,
    "runs/event-gfm-vs-gfl.manifest.json · runs/event-weak-grid.manifest.json",
  ),
);

pages.push(
  page(
    12,
    "Límites y acceso",
    `<h2>Lo que este simulador no es</h2>
<ul class="list tight">
<li>No sirve para estudios de conexión ni para decidir una inversión: la planta y su punto de conexión son ficticios.</li>
<li>El día y el año se calculan con previsión perfecta; solo el control predictivo diario usa la previsión del día anterior.</li>
<li>Los ingresos son brutos del mercado diario, sin servicios de balance, inversión ni mantenimiento.</li>
<li>Con el año tipo de PVGIS, el rendimiento anual queda +${es(pvgis.rows[2].diff_pct, 2)}${NB}% sobre PVGIS, fuera de la tolerancia del ${es(pvgis.tolerance_pct)}${NB}%.</li>
<li>La dinámica es fasorial (RMS), no EMT, con un equivalente de red ilustrativo.</li>
<li>${es(kinds.illustrative)} de los ${es(regVals.length)} parámetros son ilustrativos y están marcados como tales.</li>
<li>Un escenario de contraste supone que la planta evacuara en un nudo con la congestión de MÉRIDA 220${NB}kV, con los boletines ERNI de Red Eléctrica (ESIOS): ${es(erniCount.published)} meses cargados, ${es(erniCount.not_published)} sin publicar y ${es(erniCount.pending)} pendientes; 0 de 12 contrastados con su boletín.</li>
</ul>
<div class="access">
<div><span class="t3">Web</span><span class="mono">web-ekwi.vercel.app</span></div>
<div><span class="t3">Código y datos</span><span class="mono">github.com/Alfonsomongee/central-fv-bess</span></div>
<div><span class="t3">Cita</span><span class="mono">doi.org/10.5281/zenodo.25417452</span></div>
<div><span class="t3">Licencias</span><span>Código Apache-2.0 · Datos propios y documentación CC BY 4.0 · Datos de terceros con su licencia</span></div>
</div>`,
    "docs/MODEL_CARD.md · docs/OPEN_QUESTIONS.md · data/market/SOURCE.md",
  ),
);

// ------------------------------------------------------------------------------------------------
const css = `${baseCss()}
@page { size: 1080px 1350px; margin: 0; }
html, body { width: 1080px; }
.page { width: 1080px; height: 1350px; padding: 72px 88px 64px; position: relative; overflow: hidden; page-break-after: always; display: flex; flex-direction: column; }
header { display: flex; justify-content: space-between; font-size: 18px; color: ${C.text3}; margin-bottom: 64px; }
footer { position: absolute; left: 88px; right: 88px; bottom: 44px; display: flex; justify-content: space-between; gap: 32px; font-size: 15px; color: ${C.text3}; }
footer span:first-child { max-width: 600px; } footer span:last-child { white-space: nowrap; }
.eyebrow { font-size: 20px; color: ${C.green}; font-weight: 560; margin-bottom: 14px; }
h2 { font-size: 46px; line-height: 1.1; font-weight: 640; letter-spacing: -0.02em; margin-bottom: 24px; max-width: 880px; }
h3 { font-size: 24px; font-weight: 600; margin-bottom: 14px; }
h3.mt { margin-top: 28px; }
.lead { font-size: 23px; line-height: 1.45; color: ${C.text2}; max-width: 860px; margin-bottom: 26px; }
.note { font-size: 17px; line-height: 1.5; color: ${C.text3}; max-width: 880px; margin-top: 14px; }
.cap { font-size: 17px; color: ${C.text3}; margin-top: 14px; }
.chart { margin: 8px 0 4px; }
.kpis { display: flex; gap: 0; margin: 18px 0 8px; }
.kpi { flex: 1; padding-right: 24px; }
.kpi-l { font-size: 18px; color: ${C.text2}; margin-bottom: 8px; }
.kpi-v { font-size: 40px; font-weight: 640; letter-spacing: -0.02em; }
.kpi-n { font-size: 16px; color: ${C.text3}; margin-top: 4px; }
.legend { display: flex; gap: 28px; font-size: 17px; color: ${C.text2}; margin: 18px 0 6px; align-items: center; }
.legend i, .stack-l i { display: inline-block; width: 12px; height: 12px; border-radius: 2px; margin-right: 8px; vertical-align: -1px; }
.facts { display: flex; gap: 24px; margin-top: 22px; font-size: 19px; color: ${C.text2}; }
.facts div { flex: 1; }
.facts b { display: block; font-size: 32px; color: ${C.text}; font-weight: 620; margin-bottom: 4px; }
.shot { border: 1px solid ${C.border}; border-radius: 12px; overflow: hidden; margin-top: 28px; }
.shot img { width: 100%; height: 100%; object-fit: cover; display: block; }
.spec { display: grid; grid-template-columns: 240px 1fr; row-gap: 18px; margin: 10px 0 30px; font-size: 23px; }
.spec dt { color: ${C.text2}; } .spec dd { color: ${C.text}; font-weight: 520; }
.spec.small { font-size: 19px; grid-template-columns: 370px 1fr; row-gap: 12px; }
.two { display: flex; gap: 48px; }
.two > div { flex: 1; }
ul { list-style: none; }
.two li { font-size: 19px; line-height: 1.45; color: ${C.text2}; margin-bottom: 8px; }
.list li { font-size: 21px; line-height: 1.45; color: ${C.text2}; margin-bottom: 12px; }
.list b { color: ${C.text}; font-weight: 600; }
.list.tight li { font-size: 20px; margin-bottom: 14px; padding-left: 18px; text-indent: -18px; }
.list.tight li::before { content: "·"; display: inline-block; width: 18px; text-indent: 0; color: ${C.text3}; }
table { border-collapse: collapse; width: 100%; }
.matrix { margin: 16px 0 6px; font-size: 28px; }
.matrix th { font-size: 19px; color: ${C.text2}; font-weight: 500; text-align: right; padding: 0 18px 14px; }
.matrix tbody th { text-align: left; padding: 0; }
.matrix td { text-align: right; padding: 24px 18px; border-top: 1px solid ${C.border}; font-weight: 520; }
.matrix td.ref { outline: 2px solid ${C.green}; outline-offset: -2px; border-radius: 10px; color: ${C.text}; font-weight: 650; }
.sq { display: inline-block; width: 14px; height: 14px; border: 2px solid ${C.green}; border-radius: 3px; margin-right: 10px; vertical-align: -2px; }
.t { font-size: 19px; margin: 10px 0 4px; }
.t th { color: ${C.text3}; font-weight: 500; text-align: left; padding: 0 12px 10px 0; font-size: 16px; }
.t td { padding: 14px 12px 14px 0; border-top: 1px solid ${C.border}; color: ${C.text}; }
.t .num { text-align: right; }
.flow { display: flex; flex-direction: column; gap: 0; margin-top: 18px; }
.box { background: ${C.surface}; border: 1px solid ${C.border}; border-radius: 12px; padding: 22px 26px; }
.box + .box { margin-top: 30px; position: relative; }
.box + .box::before { content: ""; position: absolute; left: 50%; top: -31px; height: 30px; border-left: 1px solid ${C.text3}; }
.bt { font-size: 22px; font-weight: 620; margin-bottom: 6px; }
.bd { font-size: 19px; color: ${C.text2}; line-height: 1.4; }
.stack { display: flex; height: 22px; border-radius: 4px; overflow: hidden; gap: 3px; margin: 8px 0 14px; }
.stack-l { display: flex; gap: 26px; font-size: 18px; color: ${C.text2}; }
.stack-l b { color: ${C.text}; font-weight: 600; margin-left: 4px; }
.card { background: ${C.surface}; border: 1px solid ${C.border}; border-radius: 12px; padding: 22px 26px; margin: 26px 0 0; }
.card-k { font-size: 17px; color: ${C.text3}; margin-bottom: 10px; }
.card-r { display: flex; justify-content: space-between; font-size: 23px; }
.card-r b { font-weight: 600; }
.card-s { font-size: 17px; color: ${C.text2}; margin-top: 8px; }
.access { margin-top: auto; margin-bottom: 70px; display: grid; row-gap: 16px; }
.access div { display: grid; grid-template-columns: 200px 1fr; font-size: 20px; }
.cover header { margin-bottom: 0; }
.shot.crop { position: relative; flex: none; }
.shot.crop img { position: absolute; max-width: none; object-fit: fill; }
.row { display: flex; gap: 40px; align-items: flex-start; }
.row .col { flex: 1; min-width: 0; }
.row .shot { margin-top: 0; }
.stack-l { flex-wrap: wrap; row-gap: 8px; }
.lead.mt { margin-top: 30px; margin-bottom: 8px; }
.cover-t { margin-top: 150px; }
.cover h1 { font-size: 104px; font-weight: 650; letter-spacing: -0.03em; line-height: 1; }
.cover-s { font-size: 34px; color: ${C.text2}; margin-top: 22px; max-width: 820px; line-height: 1.25; }
.cover-n { font-size: 28px; font-weight: 560; margin-top: 40px; }
.cover .shot { margin-top: 64px; }
.cover-f { display: flex; flex-direction: column; gap: 10px; font-size: 19px; color: ${C.text2}; position: absolute; left: 88px; bottom: 56px; }
`;

const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Vega del Guadiana · Presentación</title><style>${css}</style></head><body>${pages.join("\n")}</body></html>`;
const url = await htmlFile("presentacion", html);

const browser = await chromium.launch();
const pg = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 2 });
await pg.goto(url);
await pg.evaluate(() => document.fonts.ready);
await pg.waitForTimeout(500);
// Overflow guard: any element that ends below its page's footer line is an error.
const overflow = await pg.evaluate(() =>
  [...document.querySelectorAll(".page")].flatMap((p, i) => {
    const pb = p.getBoundingClientRect();
    const limit = pb.top + 1350 - 84;
    return [...p.querySelectorAll("p, li, table, .chart, .shot, .kpis, .access, .card, .flow, dl, .facts")]
      .filter((e) => e.getBoundingClientRect().bottom > limit)
      .map((e) => `p${String(i + 1)}: ${e.className || e.tagName} ends ${String(Math.round(e.getBoundingClientRect().bottom - pb.top))}`);
  }),
);
if (overflow.length) console.warn("OVERFLOW\n" + overflow.join("\n"));
await mkdir(path.join(V3, "pdf_pages"), { recursive: true });
const count = await pg.locator(".page").count();
for (let i = 0; i < count; i++) {
  await pg.locator(".page").nth(i).screenshot({ path: path.join(V3, "pdf_pages", `p${String(i + 1).padStart(2, "0")}.png`) });
}
const pdf = path.join(V3, "vega_presentacion.pdf");
await pg.pdf({ path: pdf, width: "1080px", height: "1350px", printBackground: true, preferCSSPageSize: true });
await browser.close();
await mkdir(path.join(REPO, "docs", "campaign", "v3"), { recursive: true });
await copyFile(pdf, path.join(REPO, "docs", "campaign", "v3", "vega_presentacion.pdf"));
console.log(`pdf ok: ${String(count)} pages`);
