# ADR 0001 — Planta de referencia alineada con el sector FV + BESS (España, 2025–2026)

- Estado: aceptada; dimensionado del BESS y emplazamiento sustituidos por ADR 0002
- Fecha: 2026-12-07
- Sustituye: dimensionado heredado de la v0 (LEGACY_AUDIT §3)

## Contexto
La v0 fijó una planta de 162 MWp / 120 MWn + 57 MW / 228,5 MWh con contenedores de 7,14 MWh y
convertidores DC/DC sin batería en el lado DC. Se revisa contra plantas reales en operación o
construcción y contra el producto disponible en 2025–2026.

## Referencias reales consultadas (2026-12-07)

| Proyecto | FV | BESS | Notas | Fuente |
|---|---|---|---|---|
| Endesa “Ardila”, Fregenal de la Sierra (Badajoz) | 44 MWp existente | 36,10 MW / 72,20 MWh, 12 contenedores de 6,02 MWh | LFP, inversores grid-forming; evacuación por SET 30/132 kV; en construcción, operación 2027 | endesa.com (nota 04-11-2026); BOE-A-2025-281 |
| Naturgy Tabernas I y II (Almería) | en operación desde 2022 | 42,4 MW / 89,4 MWh | Primera hibridación de Naturgy, en marcha nov-2026 | smartgridsinfo.es, 02-12-2026 |
| Iberdrola Romeral y Olmedilla (Cuenca) | ~100 MW | ~30 MW / 60 MWh cada uno | 6 conv. × 4,5 MW + 1 × 2,25 MW; 13 módulos de 4,66 MWh | Iberdrola / solarquarter, ene-2026 |
| Iberdrola – Ingeteam (varios) | existentes | 25 MW / 50 MWh por planta | 5 estaciones MT por sistema; PPC híbrido que limita la potencia en el punto de conexión | energy-storage.news |
| Zelestra – EDP, Trujillo (Extremadura) | 170 MWp | 400 MWh | Nueva construcción; PPA solar + almacenamiento; batería dimensionada para cargarse a diario solo con FV | energy-storage.news, jul-2025 |
| Zelestra – EDP, Pedroso y Valkiria | 31 y 150 MWdc | 25 MW/~100 MWh y 90,45 MW/~362 MWh | Duración 4 h | energyglobal.com, oct-2026 |
| Zenobē Blackhillock (Escocia) | — | 200 MW / 400 MWh (fase 1) | GFM a escala: inercia sintética y corriente de cortocircuito para NESO | Wärtsilä, mar-2025 |

Producto BESS de 20 ft (2024–2025): 6,25 MWh (CATL TENER, Jinko SunTera G3, Hithium, Narada,
TBEA), 6,528 MWh (Sunwoda), 6,9 MWh (Sungrow PowerTitan 3.0, AC-block con PCS integrado). Los
fabricantes señalan el peso de los 20 ft como límite de transporte (CATL lanzó un formato apilado
por ese motivo). En España se instalan contenedores de ~6 MWh (Ardila: 6,02 MWh).

Tendencias: ~74 % de las hibridaciones FV en España con BESS acoplado en AC (RatedPower); ~90 %
de módulos bifaciales; ~60 % inversores string; seguidores a un eje como estándar; DC/AC óptimo
1,30–1,35 en estudios de plantas con seguidor. Un estudio con datos españoles encuentra que la
bifacialidad efectiva puede ser hasta un 15 % menor que la nominal (y compara con el factor 1,15 del
RD 997/2025). Duraciones: las hibridaciones en operación en España son mayoritariamente de 2 h;
los contratos nuevos de 2025–2026 van a 4 h.

## Decisión

| Parámetro | v0 | v1 (esta ADR) | Motivo |
|---|---|---|---|
| Acceso en POI | 120 MW, 220 kV | **120 MW, 220 kV** | Sin cambio; escala coherente con hibridaciones de nueva construcción |
| FV DC | 162 MWp | **162 MWp** | DC/AC 1,35 dentro del óptimo publicado |
| Módulo | bifacial genérico | **Bifacial TOPCon clase 620–720 Wp**, bifacialidad *efectiva* como parámetro aparte de la nominal | Mercado actual; evita sobrestimar la ganancia bifacial |
| Seguidor | 2P ±60° | **1P, un eje N-S, backtracking** (2P queda como variante) | Contratos recientes en España (p. ej. 11.000 seguidores 1P, 360 MW); ambos son reales; 1P simplifica el modelo y la escena |
| Inversores FV | 24 × 5 MVA centrales (agregados en 4) | **Inversores string** con potencia aparente > activa (S/P ≥ 1,1, a verificar con requisito de Q) agrupados en ~20 estaciones MT de ~6,6 MVA | Tendencia en España; resuelve la falta de margen de Q (LEGACY_AUDIT §3.2) |
| DC/DC en campo FV | 4 grupos | **Eliminados** | El BESS es acoplado en AC (LEGACY_AUDIT §3.1); ~3/4 del mercado español hace lo mismo |
| BESS potencia / energía | 57 MW / 228,5 MWh | **60 MW / 240 MWh (4 h)** | Ratio 0,5 MW BESS / MW de acceso; duración de 4 h como los contratos nuevos |
| Contenedor | 1,78 MW / 7,14 MWh, 55 t | **AC-block 20 ft, 1,5 MW / 6,0 MWh (clase 6,0–6,25 MWh)**, masa del orden de las fichas de su clase, a verificar | Producto real; coherente con Ardila (6,02 MWh) |
| Disposición BESS | 8 bloques × 4 | **10 bloques × 4 contenedores**, skid MT por bloque (6 MW / 24 MWh, trafo 0,69/30 kV ~6,6 MVA) | Bloques homogéneos; sale de la división 60 MW / 6 MW |
| Control BESS | GFM | **GFM** (VSM) | Endesa ya construye hibridaciones FV + BESS grid-forming en España; ET-GFM de REE (nov-2025) |
| Control de planta | PPC | **PPC híbrido** que limita la suma FV + BESS en el POI | Mismo esquema que las hibridaciones Iberdrola–Ingeteam |
| Subestación | 30/220 kV, 150 MVA | **30/220 kV, 150 MVA** | Margen para 120 MW con Q |

Variante documentada (no por defecto): perfil “Zelestra” con BESS ~95 MW / 380 MWh, para estudiar
el caso de batería cargada a diario solo con FV. Se activa como escenario, no como diseño base.

## Consecuencias
- `data/registry/` se migra con estos valores (`kind: design`) y la tabla de referencias anterior
  como `market` con URL.
- El número exacto de módulos, strings, inversores y estaciones lo calcula `vega.pv.layout` a partir
  de la potencia del módulo elegido; no se fija a mano.
- Pendiente de verificar antes de cerrar: requisito de capacidad de reactiva aplicable (Orden
  TED/749/2020 y RD 1064/2026, que entra en vigor el 01-01-2027 y crea un régimen de conexión propio
  para el almacenamiento), masa del contenedor de la clase elegida y valores de la ET-GFM.

## Fuentes
- https://www.endesa.com/es/prensa/sala-de-prensa/noticias/transicion-energetica/renovables/construccion-proyectos-baterias-litio-plantas-solares
- https://www.ess-news.com/2026/11/05/endesa-and-masdar-build-120-mwh-of-solar-linked-batteries-in-spain/
- https://www.boe.es/boe/dias/2025/01/06/pdfs/BOE-A-2025-281.pdf
- https://www.smartgridsinfo.es/2026/12/02/marcha-dos-instalaciones-baterias-hibridadas-plantas-fotovoltaicas-almeria
- https://solarquarter.com/2026/01/28/iberdrola-espana-activates-spains-first-large-scale-batteries-in-cuenca-adding-60-mwh-storage-systems-at-romeral-and-olmedilla-to-power-13000-homes-for-two-hours/
- https://www.energy-storage.news/iberdrola-hires-ingeteam-for-100mw-200mwh-bess-hybridisation-of-pv-plants-in-spain/
- https://www.energy-storage.news/edp-developer-zelestra-sign-spains-first-solar-plus-storage-ppa/
- https://www.energyglobal.com/energy-storage/05102026/zelestra-and-edp-expand-hybrid-solar-plus-storage-partnership-in-spain/amp/
- https://www.wartsila.com/energy/learn-more/references/ipps/zenobe
- https://www.energy-storage.news/catl-unveils-five-year-zero-degradation-bess-with-6-25mwh-per-container/
- https://www.solarpowerworldonline.com/2025/09/sungrow-powertitan-3-0-bess-reaches-6-9-mwh-in-20-ft-container/
- https://www.energy-storage.news/catl-launches-9mwh-two-in-one-stacked-bess-product-in-response-to-transportation-weight-limits/
- https://ratedpower.com/blog/renewable-solar-trends-spain/
- https://www.mdpi.com/2227-9717/12/6/1143/html
- https://www.pv-magazine.com/2026/10/14/study-reveals-up-to-15-gap-between-expected-and-actual-bifacial-gains-in-utility-scale-pv/
- https://www.trinasolar.com/en-glb/newsroom202602230939/
- https://thundersaidenergy.com/downloads/renewables-plus-batteries-co-deployments-over-time/
- https://www.ree.es/sites/default/files/gallery/especificacion-tecnica-capacidades-grid-forming-et-gfm-2025-11.pdf
- https://www.cuatrecasas.com/resources/real-decreto-1064-2026requisitos-conexion-red-txt-6b112227ba3e6172823083.pdf
