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

export const ADRS: readonly AdrEntry[] = [
  {
    id: "ADR-0001",
    file: "0001-planta-de-referencia.md",
    href: `${REPO_URL}/blob/main/docs/adr/0001-planta-de-referencia.md`,
    title: {
      es: "Planta de referencia alineada con el sector FV + BESS en España",
      en: "Reference plant aligned with Spain PV + BESS hybrid projects",
    },
  },
  {
    id: "ADR-0002",
    file: "0002-emplazamiento-y-dimensionado.md",
    href: `${REPO_URL}/blob/main/docs/adr/0002-emplazamiento-y-dimensionado.md`,
    title: {
      es: "Emplazamiento en Mérida (Vega del Guadiana) y dimensionado final del BESS",
      en: "Mérida (Vega del Guadiana) site and final BESS sizing",
    },
  },
  {
    id: "ADR-0003",
    file: "0003-activos-3d-con-agentes.md",
    href: `${REPO_URL}/blob/main/docs/adr/0003-activos-3d-con-agentes.md`,
    title: {
      es: "Activos 3D paramétricos generados desde el registro",
      en: "Parametric 3D assets generated from the parameter registry",
    },
  },
  {
    id: "ADR-0004",
    file: "0004-repositorio-publico.md",
    href: `${REPO_URL}/blob/main/docs/adr/0004-repositorio-publico.md`,
    title: {
      es: "Repositorio público y licencias (Apache-2.0 y CC BY 4.0)",
      en: "Public repository and licensing (Apache-2.0 and CC BY 4.0)",
    },
  },
  {
    id: "ADR-0005",
    file: "0005-parametros-diseno-semana-1.md",
    href: `${REPO_URL}/blob/main/docs/adr/0005-parametros-diseno-semana-1.md`,
    title: {
      es: "Parámetros de diseño de la semana 1 (FV, BESS, PPC, mercado y red)",
      en: "Week 1 engineering design parameters (PV, BESS, PPC, market and grid)",
    },
  },
  {
    id: "ADR-0006",
    file: "0006-dependencias-semana-1.md",
    href: `${REPO_URL}/blob/main/docs/adr/0006-dependencias-semana-1.md`,
    title: {
      es: "Dependencias del motor Python y compatibilidad bajo Smart App Control",
      en: "Python engine dependencies and Windows Smart App Control constraints",
    },
  },
  {
    id: "ADR-0007",
    file: "0007-red-thevenin-control-qv-pvgis.md",
    href: `${REPO_URL}/blob/main/docs/adr/0007-red-thevenin-control-qv-pvgis.md`,
    title: {
      es: "Equivalente de Thévenin en el POI, control Q/V por estatismo y contraste PVGIS",
      en: "POI Thevenin equivalent, Q/V voltage droop control and PVGIS benchmark",
    },
  },
  {
    id: "ADR-0008",
    file: "0008-dependencias-web-semana-2.md",
    href: `${REPO_URL}/blob/main/docs/adr/0008-dependencias-web-semana-2.md`,
    title: {
      es: "Dependencias web (Vite 7 WASM, R3F, uPlot, hyparquet y Playwright)",
      en: "Web stack dependencies (Vite 7 WASM, R3F, uPlot, hyparquet and Playwright)",
    },
  },
  {
    id: "ADR-0009",
    file: "0009-colores-niveles-de-tension.md",
    href: `${REPO_URL}/blob/main/docs/adr/0009-colores-niveles-de-tension.md`,
    title: {
      es: "Paleta accesible por nivel de tensión verificada para daltonismo",
      en: "Accessible voltage-level colour palette verified for colour blindness",
    },
  },
  {
    id: "ADR-0010",
    file: "0010-implantacion-del-campo.md",
    href: `${REPO_URL}/blob/main/docs/adr/0010-implantacion-del-campo.md`,
    title: {
      es: "Implantación a escala real del campo FV, patio BESS y subestación",
      en: "Full-scale layout of the PV field, BESS yard and substation",
    },
  },
  {
    id: "ADR-0011",
    file: "0011-dinamica-rms-andes-regf2.md",
    href: `${REPO_URL}/blob/main/docs/adr/0011-dinamica-rms-andes-regf2.md`,
    title: {
      es: "Dinámica RMS del evento con ANDES 2.0 (REGF2 frente a REGCP1)",
      en: "RMS event dynamics with ANDES 2.0 (REGF2 vs REGCP1)",
    },
  },
  {
    id: "ADR-0012",
    file: "0012-escena-3d-fotorrealista-activos-y-flujos.md",
    href: `${REPO_URL}/blob/main/docs/adr/0012-escena-3d-fotorrealista-activos-y-flujos.md`,
    title: {
      es: "Escena 3D fotorrealista, subestación completa, flujos ADR 0009 y despiece BESS",
      en: "Photorealistic 3D scene, full substation, ADR 0009 flows and BESS cutaway",
    },
  },
  {
    id: "ADR-0013",
    file: "0013-tolerancias-de-validacion.md",
    href: `${REPO_URL}/blob/main/docs/adr/0013-tolerancias-de-validacion.md`,
    title: {
      es: "Tolerancias de validación física y eléctrica con fuente",
      en: "Sourced physical and electrical validation tolerances",
    },
  },
  {
    id: "ADR-0014",
    file: "0014-dias-reales-diarios.md",
    href: `${REPO_URL}/blob/main/docs/adr/0014-dias-reales-diarios.md`,
    title: {
      es: "Simulación diaria automática en la rama live-runs (observado y programa)",
      en: "Automated daily simulation on the live-runs branch (observed and scheduled)",
    },
  },
  {
    id: "ADR-0015",
    file: "0015-la-planta-ahora.md",
    href: `${REPO_URL}/blob/main/docs/adr/0015-la-planta-ahora.md`,
    title: {
      es: "Simulación intradiaria del día en curso (satélite hasta ahora y previsión)",
      en: "Intraday simulation of today (satellite up to now plus forecast)",
    },
  },
  {
    id: "ADR-0016",
    file: "0016-demanda-peninsular-redata.md",
    href: `${REPO_URL}/blob/main/docs/adr/0016-demanda-peninsular-redata.md`,
    title: {
      es: "Demanda peninsular real y prevista de Red Eléctrica (REData)",
      en: "Real and forecast peninsular demand from Red Eléctrica (REData)",
    },
  },
  {
    id: "ADR-0017",
    file: "0017-nubes-reales-y-plano-de-apertura.md",
    href: `${REPO_URL}/blob/main/docs/adr/0017-nubes-reales-y-plano-de-apertura.md`,
    title: {
      es: "Nubes reales en los días automáticos y cielo en la escena 3D",
      en: "Real cloud cover on live days and sky rendering in the 3D scene",
    },
  },
  {
    id: "ADR-0018",
    file: "0018-baja-irradiancia-fv.md",
    href: `${REPO_URL}/blob/main/docs/adr/0018-baja-irradiancia-fv.md`,
    title: {
      es: "Modelo de baja irradiancia FV de Huld (PVGIS) en la cadena pvlib",
      en: "PVGIS Huld low-irradiance model inside the pvlib yield chain",
    },
  },
  {
    id: "ADR-0019",
    file: "0019-red-debil-en-el-evento.md",
    href: `${REPO_URL}/blob/main/docs/adr/0019-red-debil-en-el-evento.md`,
    title: {
      es: "Sensibilidad del evento dinámico ante red débil frente a red fuerte",
      en: "Dynamic event sensitivity under weak vs normal grid strength",
    },
  },
  {
    id: "ADR-0020",
    file: "0020-un-ano-real.md",
    href: `${REPO_URL}/blob/main/docs/adr/0020-un-ano-real.md`,
    title: {
      es: "Un año real en energía con horizonte deslizante de 48 h, auxiliares y térmica",
      en: "One real year with rolling 48 h lookahead, auxiliaries and thermal model",
    },
  },
  {
    id: "ADR-0021",
    file: "0021-lenguaje-visual-de-instrumento.md",
    href: `${REPO_URL}/blob/main/docs/adr/0021-lenguaje-visual-de-instrumento.md`,
    title: {
      es: "Lenguaje visual de instrumento y tipografía tabular",
      en: "Instrument visual language and tabular typography",
    },
  },
  {
    id: "ADR-0022",
    file: "0022-coste-ciclado-bess.md",
    href: `${REPO_URL}/blob/main/docs/adr/0022-coste-ciclado-bess.md`,
    title: {
      es: "Coste nocional de ciclado del BESS en el despacho diario",
      en: "Notional BESS cycling cost in daily arbitrage optimization",
    },
  },
  {
    id: "ADR-0023",
    file: "0023-degradacion-bess-lfp-10-anos.md",
    href: `${REPO_URL}/blob/main/docs/adr/0023-degradacion-bess-lfp-10-anos.md`,
    title: {
      es: "Proyección de degradación LFP a 10 años (NREL BLAST-Lite)",
      en: "10-year LFP degradation projection (NREL BLAST-Lite)",
    },
  },
  {
    id: "ADR-0024",
    file: "0024-motor-ems-reglas-mpc-optimo.md",
    href: `${REPO_URL}/blob/main/docs/adr/0024-motor-ems-reglas-mpc-optimo.md`,
    title: {
      es: "Motor EMS en modo sombra: reglas fijas vs predictivo D-1 y óptimo teórico",
      en: "Shadow EMS comparison: fixed rules vs predictive D-1 and theoretical optimum",
    },
  },
  {
    id: "ADR-0025",
    file: "0025-historico-diario-supabase-y-ledger.md",
    href: `${REPO_URL}/blob/main/docs/adr/0025-historico-diario-supabase-y-ledger.md`,
    title: {
      es: "Histórico diario acumulado en Supabase y JSON estático en live-runs",
      en: "Cumulative daily ledger in Supabase with static live-runs JSON fallback",
    },
  },
  {
    id: "ADR-0026",
    file: "0026-compartimentacion-cuatro-areas.md",
    href: `${REPO_URL}/blob/main/docs/adr/0026-compartimentacion-cuatro-areas.md`,
    title: {
      es: "Compartimentación web en cuatro áreas y separación relato vs operación",
      en: "Four-area web architecture separating story, live operation, history and engineering",
    },
  },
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
