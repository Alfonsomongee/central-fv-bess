# Preguntas abiertas

Formato: `- [ ] Pregunta — contexto — dueño — fecha`. Se cierran con enlace al ADR o commit.

- [x] DC/DC del campo FV: eliminados — ADR 0001 — 2026-12-07
- [ ] ¿Cumple la planta el requisito de reactiva en el POI ($Q/P_{\max} = \pm 0,3 \rightarrow \pm 36\text{ Mvar}$ a $120\text{ MW}$) con inversores FV de $S/P \ge 1,1$ (~20 estaciones MT de ~6,6 MVA, 132 MVA; ADR 0001)? — Cálculo pandapower sobre `plant.yaml` (T6): FV sola a $120\text{ MW} + 36\text{ Mvar}$ en el POI requiere $134,3\text{ MVA}$ ($S/P \ge 1,12$) por $\approx 19,8\text{ Mvar}$ de pérdidas reactivas internas; con apoyo de Q del BESS ($38\text{ MVA}$ de $105,6\text{ MVA}$) cumple con $123,3\text{ MVA}$ en FV. Decidir dimensionado de inversores FV vs cumplimiento híbrido conjunto en ADR 0005 — LEGACY_AUDIT §3.2 — Antigravity — 2026-12-07
- [x] Energía por contenedor: clase 6,0 MWh (ADR 0001). [ ] Masa: fichas secundarias de recintos 20 ft de 6,25 MWh sitúan la masa en ~45–50 t (muy por encima de ISO 668 ~30,5–36 t, confirmando sustituir «ISO 20 ft estándar» por «recinto con huella de 20 ft»); pendiente abrir ≥ 2 fichas directas de fabricante o cerrar rango `design` en ADR 0005 — LEGACY_AUDIT §3.3–3.4 — Antigravity — 2026-12-07
- [x] Documento oficial y estado (propuesta/aprobada) de la especificación GFM de REE — Verificado en T6: propuesta técnica oficial de REE (nov-2025, 33 págs.), aún no vinculante (RD 1064/2026 Anexo VI remite su aprobación a resolución DGPEM); los 21 valores verificados en `data/registry/gfm.yaml` — LEGACY_AUDIT §2 — Antigravity — 2026-12-07
- [x] Verificación una a una de las 8 referencias normativas heredadas — Verificadas en T6 en `data/registry/regulation.yaml` (más Orden TED/82/2026); corregida la errata de RD 1183/2020 (`BOE-A-2020-17287` → `BOE-A-2020-17278`) — LEGACY_AUDIT §2 — Antigravity — 2026-12-07
- [x] Ubicación: término de Mérida, 38,92° N, 6,34° O — ADR 0002 — 2026-12-07
- [ ] Día del lanzamiento: ejecutar el script de selección (PRODUCT §6) y publicar fecha, criterio y datos — Claude Code — 2026-12-07
- [ ] Proveedor del motor en modo live (Railway o Fly) y presupuesto mensual aceptable — ROADMAP, actualización 6 — APH — 2026-12-07
- [x] Requisito exacto de capacidad de reactiva para la planta (Orden TED/749/2020 y RD 1064/2026, en vigor 01-01-2027) para fijar S/P de inversores — Verificado en T6 en `data/registry/poi.yaml`: $Q/P_{\max} \in [-0,3,\; +0,3]$ en 0,95–1,05 pu (extendido a 0,90–1,10 pu con OLTC; TED/749/2020 Anexo I §2.3.2.1 Fig. 10–11), mantenido por RD 1064/2026 Anexos II y VI; P.O. 7.4 apdo. 6.1.1 suma capacidades obligatorias en híbridas — ADR 0001 — Antigravity — 2026-12-07
- [x] Repositorio público; Apache-2.0 + CC BY 4.0 — ADR 0004 — 2026-12-07
- [x] Tamaño del BESS: 96 MW / 384 MWh — ADR 0002 — 2026-12-07
- [x] Activos 3D: producidos por agentes (paramétrico + bpy + MCP) — ADR 0003 — 2026-12-07
- [ ] Condiciones de uso de datos de OMIE, e·sios, PVGIS y Open-Meteo para publicar series — docs/LICENSING.md — Claude Code — 2026-12-07
- [ ] Modelo GFM en ANDES: REGF2 (VSM) o REGCV1; elegir tras reproducir un caso de ejemplo — ARCHITECTURE §5.6 — Claude Code — 2026-12-07
- [ ] ANDES no arranca en el PC del autor (Smart App Control; "os error 3" al instalar). Alternativas antes de la semana 3: CI Linux, WSL sin admin o pandapower/RMS propio con ADR — ADR 0006 — Claude Code — 2026-12-07
