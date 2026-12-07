# Preguntas abiertas

Formato: `- [ ] Pregunta — contexto — dueño — fecha`. Se cierran con enlace al ADR o commit.

- [x] DC/DC del campo FV: eliminados — ADR 0001 — 2026-12-07
- [x] ¿Cumple la planta el requisito de reactiva en el POI ($Q/P_{\max} = \pm 0,3 \rightarrow \pm 36\text{ Mvar}$ a $120\text{ MW}$) con inversores FV? — Resuelto en ADR 0005 (Opción A): `pv.inverter_s_over_p_min_ratio = 1,15` e inversores string `300 kW / 350 kVA` en estaciones de `7,0 MVA` (`20 × 7,0 = 140 MVA`), verificado en pandapower (`test_pv_meets_poi_reactive_requirement_autonomously`) — LEGACY_AUDIT §3.2 — Antigravity — 2026-12-07
- [x] Energía por contenedor: clase 6,0 MWh nominal BOL (ADR 0001 y ADR 0005). [ ] Masa: fijada en `46 t` (`design`, rango `[42, 50] t`, redactada como «recinto con huella de 20 ft» en ADR 0005); pendiente abrir ≥ 2 fichas PDF directas de fabricante para pasar a `verified: true` — LEGACY_AUDIT §3.3–3.4 — Antigravity — 2026-12-07
- [x] Documento oficial y estado (propuesta/aprobada) de la especificación GFM de REE — Verificado en T6: propuesta técnica oficial de REE (nov-2025, 33 págs.), aún no vinculante (RD 1064/2026 Anexo VI remite su aprobación a resolución DGPEM); los 21 valores verificados en `data/registry/gfm.yaml` — LEGACY_AUDIT §2 — Antigravity — 2026-12-07
- [x] Verificación una a una de las 8 referencias normativas heredadas — Verificadas en T6 en `data/registry/regulation.yaml` (más Orden TED/82/2026); corregida la errata de RD 1183/2020 (`BOE-A-2020-17287` → `BOE-A-2020-17278`) — LEGACY_AUDIT §2 — Antigravity — 2026-12-07
- [x] Ubicación: término de Mérida, 38,92° N, 6,34° O — ADR 0002 — 2026-12-07
- [x] Día del lanzamiento: **`2026-05-26`** seleccionado por script reproducible (`vega select-day`, #1 de 47 días que cumplen la regla estricta, diferencial `167,27 €/MWh`, CSI `0,973`) y confirmado por el autor; criterio y datos publicados en `docs/DAY_SELECTION.md`, `data/market/omie_2026-05-26.csv` y `data/weather/open_meteo_merida_2026-05-26.csv` — Antigravity — 2026-12-07
- [ ] Proveedor del motor en modo live (Railway o Fly) y presupuesto mensual aceptable — ROADMAP, actualización 6 — APH — 2026-12-07
- [x] Requisito exacto de capacidad de reactiva para la planta (Orden TED/749/2020 y RD 1064/2026, en vigor 01-01-2027) para fijar S/P de inversores — Verificado en T6 en `data/registry/poi.yaml`: $Q/P_{\max} \in [-0,3,\; +0,3]$ en 0,95–1,05 pu (extendido a 0,90–1,10 pu con OLTC; TED/749/2020 Anexo I §2.3.2.1 Fig. 10–11), mantenido por RD 1064/2026 Anexos II y VI; P.O. 7.4 apdo. 6.1.1 suma capacidades obligatorias en híbridas — ADR 0001 — Antigravity — 2026-12-07
- [x] Repositorio público; Apache-2.0 + CC BY 4.0 — ADR 0004 — 2026-12-07
- [x] Tamaño del BESS: 96 MW / 384 MWh — ADR 0002 — 2026-12-07
- [x] Activos 3D: producidos por agentes (paramétrico + bpy + MCP) — ADR 0003 — 2026-12-07
- [ ] Condiciones de uso de datos de terceros para publicar series — **OMIE** (libre uso con atribución) y **Open-Meteo** (CC BY 4.0 no comercial con atribución) verificadas el 2026-12-07 en `docs/LICENSING.md`; pendientes PVGIS (T8) y e·sios — Antigravity — 2026-12-07
- [ ] Modelo GFM en ANDES: REGF2 (VSM) o REGCV1; elegir tras reproducir un caso de ejemplo — ARCHITECTURE §5.6 — Claude Code — 2026-12-07
- [ ] ANDES no arranca en el PC del autor (Smart App Control; "os error 3" al instalar). Alternativas antes de la semana 3: CI Linux, WSL sin admin o pandapower/RMS propio con ADR — ADR 0006 — Claude Code — 2026-12-07
