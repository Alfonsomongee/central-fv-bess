/**
 * Pure selectors and catalogue helpers for `/como-esta-hecho` (PRODUCT §8).
 * Every physical figure comes from `registry.json` or the published run manifest; zero domain
 * literals live here or in the view component.
 */
import type { Locale } from "@vega/units";
import type { EventManifest } from "../data/event";
import type { Registry, RegistryParameter } from "../data/registry";
import type { RunManifest } from "../data/runManifest";
import { formatRegistryValue, REPO_URL, sourceHref, specLabels } from "../equipment/sheet";

export type ParameterKind = RegistryParameter["kind"];
export type KindFilter = "all" | ParameterKind;

export interface RegistryRow {
  readonly key: string;
  readonly label: string | null;
  readonly valueText: string;
  readonly isCode: boolean;
  readonly kind: ParameterKind;
  readonly verified: boolean;
  readonly source: string;
  readonly href: string;
  readonly decidedIn: string | null;
  readonly inPublishedRun: boolean;
  readonly inEventRun: boolean;
}

export interface RegistryCounts {
  readonly total: number;
  readonly verified: number;
  readonly normative: number;
  readonly market: number;
  readonly design: number;
  readonly illustrative: number;
  readonly illustrativeInRun: number;
}

export interface AdrEntry {
  readonly id: string;
  readonly file: string;
  readonly href: string;
  readonly title: { readonly es: string; readonly en: string };
}

function adr(slug: string, es: string, en: string): AdrEntry {
  const file = `${slug}.md`;
  return { id: `ADR-${slug.slice(0, 4)}`, file, href: `${REPO_URL}/blob/main/docs/adr/${file}`, title: { es, en } };
}

/** Every decision of docs/adr; a test compares the two. */
export const ADRS: readonly AdrEntry[] = [
  adr("0001-planta-de-referencia", "Planta de referencia alineada con el sector FV + BESS en España", "Reference plant aligned with Spain PV + BESS hybrid projects"),
  adr("0002-emplazamiento-y-dimensionado", "Emplazamiento en Mérida (Vega del Guadiana) y dimensionado final del BESS", "Mérida (Vega del Guadiana) site and final BESS sizing"),
  adr("0003-activos-3d-con-agentes", "Activos 3D paramétricos generados desde el registro", "Parametric 3D assets generated from the parameter registry"),
  adr("0004-repositorio-publico", "Repositorio público y licencias (Apache-2.0 y CC BY 4.0)", "Public repository and licensing (Apache-2.0 and CC BY 4.0)"),
  adr("0005-parametros-diseno-semana-1", "Parámetros de diseño de la semana 1 (FV, BESS, PPC, mercado y red)", "Week 1 engineering design parameters (PV, BESS, PPC, market and grid)"),
  adr("0006-dependencias-semana-1", "Dependencias del motor Python y compatibilidad bajo Smart App Control", "Python engine dependencies and Windows Smart App Control constraints"),
  adr("0007-red-thevenin-control-qv-pvgis", "Equivalente de Thévenin en el POI, control Q/V por estatismo y contraste PVGIS", "POI Thevenin equivalent, Q/V voltage droop control and PVGIS benchmark"),
  adr("0008-dependencias-web-semana-2", "Dependencias web (Vite 7, uPlot, hyparquet y Playwright)", "Web stack dependencies (Vite 7, uPlot, hyparquet and Playwright)"),
  adr("0009-colores-niveles-de-tension", "Paleta accesible por nivel de tensión verificada para daltonismo", "Accessible voltage-level colour palette verified for colour blindness"),
  adr("0010-implantacion-del-campo", "Implantación a escala real del campo FV, patio BESS y subestación", "Full-scale layout of the PV field, BESS yard and substation"),
  adr("0011-dinamica-rms-andes-regf2", "Dinámica RMS del evento con ANDES 2.0 (REGF2 frente a REGCP1)", "RMS event dynamics with ANDES 2.0 (REGF2 vs REGCP1)"),
  adr("0012-escena-3d-fotorrealista-activos-y-flujos", "Escena 3D fotorrealista, subestación completa, flujos ADR 0009 y despiece BESS", "Photorealistic 3D scene, full substation, ADR 0009 flows and BESS cutaway"),
  adr("0013-tolerancias-de-validacion", "Tolerancias de validación física y eléctrica con fuente", "Sourced physical and electrical validation tolerances"),
  adr("0014-dias-reales-diarios", "Simulación diaria automática en la rama live-runs (observado y programa)", "Automated daily simulation on the live-runs branch (observed and scheduled)"),
  adr("0015-la-planta-ahora", "Simulación intradiaria del día en curso (satélite hasta ahora y previsión)", "Intraday simulation of today (satellite up to now plus forecast)"),
  adr("0016-demanda-peninsular-redata", "Demanda peninsular real y prevista de Red Eléctrica (REData)", "Real and forecast peninsular demand from Red Eléctrica (REData)"),
  adr("0017-nubes-reales-y-plano-de-apertura", "Nubes reales en los días automáticos y cielo en la escena 3D", "Real cloud cover on live days and sky rendering in the 3D scene"),
  adr("0018-baja-irradiancia-fv", "Modelo de baja irradiancia FV de Huld (PVGIS) en la cadena pvlib", "PVGIS Huld low-irradiance model inside the pvlib yield chain"),
  adr("0019-red-debil-en-el-evento", "Sensibilidad del evento dinámico ante red débil frente a red fuerte", "Dynamic event sensitivity under weak vs normal grid strength"),
  adr("0020-un-ano-real", "Un año real en energía con horizonte deslizante de 48 h, auxiliares y térmica", "One real year with rolling 48 h lookahead, auxiliaries and thermal model"),
  adr("0021-lenguaje-visual-de-instrumento", "Lenguaje visual de instrumento y tipografía tabular", "Instrument visual language and tabular typography"),
  adr("0022-coste-ciclado-bess", "Coste nocional de ciclado del BESS en el despacho diario", "Notional BESS cycling cost in daily arbitrage optimization"),
  adr("0023-degradacion-bess-lfp-10-anos", "Proyección de degradación LFP a 10 años (NREL BLAST-Lite)", "10-year LFP degradation projection (NREL BLAST-Lite)"),
  adr("0024-motor-ems-reglas-mpc-optimo", "Motor EMS en modo sombra: reglas fijas vs predictivo D-1 y óptimo teórico", "Shadow EMS comparison: fixed rules vs predictive D-1 and theoretical optimum"),
  adr("0025-historico-diario-supabase-y-ledger", "Histórico diario acumulado en Supabase y JSON estático en live-runs", "Cumulative daily ledger in Supabase with static live-runs JSON fallback"),
  adr("0026-compartimentacion-cuatro-areas", "Compartimentación web en cuatro áreas y separación relato vs operación", "Four-area web architecture separating story, live operation, history and engineering"),
  adr("0028-licencias-de-datos-y-frontera-del-codigo", "Licencias de los datos de terceros y frontera con el código", "Third-party data licences and their boundary with the code"),
  adr("0029-recorte-por-restricciones-erni", "Escenario de recorte por restricciones de red en el nudo de Mérida", "Curtailment scenario for grid constraints at the Mérida node"),
  adr("0030-huecos-de-tension-rms", "Respuesta a un hueco de tensión, simulada en RMS", "Response to a voltage dip, simulated in RMS"),
  adr("0031-control-de-tension", "Servicio de control de tensión de la planta", "Voltage control service of the plant"),
  adr("0032-recorrido-de-una-pregunta", "El recorrido responde a una sola pregunta", "The tour answers a single question"),
  adr("0033-bibliografia-y-citas", "Bibliografía y citas de cada parámetro", "Bibliography and citations of each parameter"),
  adr("0034-direccion-visual-sobria", "Dirección visual sobria, sustituida por la 0046", "Sober visual direction, replaced by 0046"),
  adr("0035-vigencia-de-normas-citadas", "Vigencia de las normas citadas", "Whether the cited rules are still in force"),
  adr("0036-proyectos-reales-del-boe", "Proyectos reales de hibridación publicados en el BOE", "Real hybrid projects published in the Spanish official gazette"),
  adr("0037-almacenamiento-historico", "Almacenamiento del histórico de días reales", "Storage of the growing record of real days"),
  adr("0038-precio-capturado-y-canibalizacion", "Precio capturado y canibalización solar", "Captured price and solar cannibalisation"),
  adr("0039-matriz-sensibilidad-bess", "Por qué este tamaño de batería y no otro", "Why this battery size and not another"),
  adr("0040-clientes-de-contraste-de-datos", "Contraste de las entradas con AEMET, CAMS y ENTSO-E", "Input cross-check against AEMET, CAMS and ENTSO-E"),
  adr("0041-relato-en-scroll", "Relato por desplazamiento, un capítulo por pantalla", "Story told by scrolling, one chapter per screen"),
  adr("0042-de-donde-sale-el-ingreso-de-la-bateria", "De dónde sale el ingreso que añade la batería", "Where the revenue added by the battery comes from"),
  adr("0043-acierto-de-la-prevision", "Cuánto acierta la previsión del día anterior", "How accurate the day-ahead forecast is"),
  adr("0044-archivo-de-dias-y-huecos", "Archivo de días cerrados y sus huecos", "Archive of closed days and its gaps"),
  adr("0045-servicios-de-red-en-la-web", "Servicios de red en esta página", "Grid services on this page"),
  adr("0046-cal-y-zocalo-y-motor-grafico", "Dirección visual «Cal y zócalo» y motor gráfico", "“Lime and plinth” visual direction and graphics engine"),
  adr("0047-datos-del-aire-y-diezminutal", "Irradiancia de 10 minutos, aire del día y subastas intradiarias", "10-minute irradiance, air of the day and intraday auctions"),
  adr("0048-dependencias-de-la-escena-y-los-activos", "Dependencias de la escena y de los modelos 3D", "Dependencies of the scene and the 3D models"),
  adr("0049-el-visitante-es-la-bateria", "La portada pone la batería en la mano del visitante", "The cover puts the battery in the visitor's hand"),
];

export function adrHref(decidedIn: string | null): string | null {
  if (!decidedIn) return null;
  return ADRS.find((a) => a.id === decidedIn)?.href ?? null;
}

export function buildRegistryRows(
  registry: Registry,
  manifest: RunManifest,
  locale: Locale,
  words: { readonly yes: string; readonly no: string },
  eventManifest: EventManifest | null = null,
): RegistryRow[] {
  const inRun = new Set(manifest.illustrative_parameters);
  const inEvent = new Set(eventManifest?.illustrative_parameters ?? []);
  return Object.entries(registry.parameters)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, param]) => {
      const formatted = formatRegistryValue(param, locale, words);
      return {
        key,
        label: specLabels[locale][key] ?? null,
        valueText: formatted.text,
        isCode: formatted.code,
        kind: param.kind,
        verified: param.verified,
        source: param.source,
        href: sourceHref(key, param),
        decidedIn: param.decided_in,
        inPublishedRun: inRun.has(key),
        inEventRun: inEvent.has(key),
      };
    });
}

export function countRegistry(rows: readonly RegistryRow[]): RegistryCounts {
  let verified = 0;
  let normative = 0;
  let market = 0;
  let design = 0;
  let illustrative = 0;
  let illustrativeInRun = 0;
  for (const r of rows) {
    if (r.verified) verified += 1;
    if (r.kind === "normative") normative += 1;
    else if (r.kind === "market") market += 1;
    else if (r.kind === "design") design += 1;
    else {
      illustrative += 1;
      if (r.inPublishedRun) illustrativeInRun += 1;
    }
  }
  return { total: rows.length, verified, normative, market, design, illustrative, illustrativeInRun };
}

export const MAX_REGISTRY_QUERY_LEN = 120;

/** Strips control characters and caps registry search query length. */
export function sanitizeRegistryQuery(raw: string | null): string {
  if (raw === null) return "";
  let clean = "";
  for (const ch of raw) {
    const code = ch.charCodeAt(0);
    if (code >= 0x20 && code !== 0x7f) clean += ch;
  }
  return clean.slice(0, MAX_REGISTRY_QUERY_LEN);
}

export function filterRegistryRows(
  rows: readonly RegistryRow[],
  kind: KindFilter,
  query: string,
): RegistryRow[] {
  const q = query.trim().toLowerCase();
  return rows.filter((r) => {
    if (kind !== "all" && r.kind !== kind) return false;
    if (!q) return true;
    return (
      r.key.toLowerCase().includes(q) ||
      r.source.toLowerCase().includes(q) ||
      r.valueText.toLowerCase().includes(q) ||
      (r.decidedIn?.toLowerCase().includes(q) ?? false)
    );
  });
}

/** Keys shown in the executive design summary table of `/como-esta-hecho`. */
export const PLANT_SUMMARY_KEYS = [
  "poi.access_capacity_mw",
  "poi.voltage_kv",
  "poi.reactive_q_over_p_min_ratio",
  "pv.dc_power_mwp",
  "pv.ac_power_mw",
  "pv.module_power_wp",
  "pv.tracker_gcr_ratio",
  "bess.power_mw",
  "bess.energy_mwh",
  "bess.duration_h",
  "bess.rte_ac_pct",
  "bess.control_mode_code",
  "substation.mv_voltage_kv",
  "substation.transformer_rating_mva",
  "grid.evacuation_line_length_km",
] as const;
