# Auditoría de trazabilidad y estilo

- Fecha: 2026-12-15. Commit medido: `8910c43` (`main`). Autor: Claude Code (Opus 5.5).
- Scripts: `scripts/audit/audit_traceability.py` (registro, enlaces, BOE, motor),
  `scripts/audit/audit_style.mjs` (estilos computados del DOM, sin capturas),
  `scripts/audit/radar_volume.py` (histórico del Radar Normativo). Salidas en `scripts/audit/out/`.
- Reproducir:
  `uv run --directory engine python ../scripts/audit/audit_traceability.py --online` y, con
  `vite preview` en `:4173`, `node scripts/audit/audit_style.mjs`.

## 0. Punto de partida y choques con trabajo pendiente

- `docs/BACKLOG_RELANZAMIENTO.md` **no existe**. El backlog del relanzamiento está repartido entre
  ADR 0032 y la tabla de estado de `docs/HANDOFF.md`. Hechas: T00, T01–T21, T23, T25. Pendientes: T22
  (medición, espera al autor), T24 (`og.png`, en PR) y T23–T25 P2.
- **Choque 1 (fase 3):** el PR #71 propone la ADR 0027 «Maqueta» (tono claro, escena de arcilla,
  tres destinos) y está sin aprobar. Una ADR de dirección visual nueva la contradiría o la
  duplicaría. Propuesta: la ADR de la fase 3 parte del lenguaje vigente (ADR 0021, oscuro) y
  **declara la ADR 0027 como alternativa que decide el autor**. Si el autor aprueba la 0027, la ADR
  nueva se reescribe sobre ella y no al revés.
- **Choque 2 (fase 2.4):** PRODUCT §3 fija 5 controles; el panel «Fuente» no añade control
  persistente (se abre desde el enlace que ya acompaña a cada cifra), así que cabe sin enmienda.
- **Choque 3 (reglas):** la memoria del agente autoriza a fusionar PR propios en verde; este encargo
  lo prohíbe. Manda el encargo: **ningún PR de esta tarea se fusiona por el agente**.
- Línea base del encargo (`56115d4`): coincide. Registro de 259 parámetros, 56 con `source_url`, 56
  `verified: true`.

## 1. Trazabilidad

### 1.1 Cobertura del registro (`data/registry/`, 259 parámetros)

«Localizador» = `section` con artículo, anexo, apartado, página, tabla, figura o ecuación (expresión
regular en el script). No existe un campo `cites` ni `locator`: hoy el localizador vive en `section`.

| kind | total | `source_url` | `section` | localizador | `verified` | URL + localizador + verificado | ADR (`decided_in`) | `rationale` | rango típico |
|---|---|---|---|---|---|---|---|---|---|
| normative | 34 | 34 | 34 | 34 | 34 | 34 | 1 | 33 | 2 |
| market | 22 | 22 | 22 | **8** | 22 | **8** | 10 | 3 | 0 |
| design | 123 | 0 | 0 | 0 | 0 | 0 | **123** | 37 | 68 |
| illustrative | 80 | 0 | 0 | 0 | 0 | 0 | 0 | **3** | 47 |

Fuera del registro, con el mismo formato (`data/regulation/po74.yaml`, `data/dynamics/dip_ted749.yaml`,
52 parámetros): 37 `normative` (37/37 con URL, localizador y verificado), 6 `design` (6/6 con ADR),
9 `illustrative`. No los ve `vega registry check` ni la página «Cómo está hecho».

- DOI en el registro: **0**. Fecha de versión consultada (`consolidated_on`) en normas: **0 de 71**.
- Normas con enlace a la versión consolidada con ancla de artículo (`act.php?id=…#a…`): **0 de 71**.
  Formas usadas: ELI sin ancla (9), PDF del diario (3), `diario_boe/txt.php` (38, P.O. 7.4 y TED/749
  huecos), PDF de REE (21) y arXiv (1).
- 14 de los 22 `market` tienen `section` sin localizador (p. ej. «Nota de prensa de 04-11-2026»).
- 77 de 80 `illustrative` no dicen por qué son ilustrativos; 33 no tienen rango plausible.

### 1.2 Modelos del motor y referencia que los sostiene

Versiones fijadas en `engine/uv.lock`: pvlib `0.16.1`, pandapower `3.5.6`, scipy `1.16.3` (HiGHS),
ANDES `2.0.0`. Funciones públicas en `engine/vega`: **178**; con bloque `References:` **0**; con URL o
DOI en el docstring **0**. URL en todo `engine/`: 10 (APIs y avisos, ninguna a un modelo).

| Modelo | Dónde | Cita hoy | Debería citar (a verificar en fase 2: documentación de la versión fijada + publicación original que esa documentación cite) |
|---|---|---|---|
| Seguidor 1 eje con backtracking | `vega/pv/model.py:198` (`simulate_pv`, `pvlib.tracking.singleaxis`) | ADR 0001/0007, sin publicación | doc. `pvlib.tracking.singleaxis` v0.16.1; Lorenzo et al. (backtracking), Marion & Dobos (rotación) |
| Transposición Perez | `vega/pv/model.py:221,252` (`infinite_sheds`, `get_total_irradiance`, `model="perez"`) | ninguna | doc. `pvlib.irradiance.perez` v0.16.1; Perez et al. 1990, Solar Energy |
| Filas y bifacial (`infinite_sheds`) | `vega/pv/model.py:221` | ninguna | doc. `pvlib.bifacial.infinite_sheds` v0.16.1 y las publicaciones que cite |
| Cielo claro Ineichen | `vega/pv/model.py:177`; `vega/data/day_selection.py:77` | ninguna | doc. `pvlib.clearsky.ineichen`; Ineichen & Perez 2002 |
| IAM Martin–Ruiz | `vega/pv/model.py:287-288` | «Martin & Ruiz via pvlib» sin año | doc. `pvlib.iam.martin_ruiz`; Martin & Ruiz 2001 |
| Temperatura de módulo Faiman | `vega/pv/model.py:302` | ninguna | doc. `pvlib.temperature.faiman`; Faiman 2008 |
| Potencia DC PVWatts | `vega/pv/model.py:315` | ninguna | doc. `pvlib.pvsystem.pvwatts_dc`; Dobos 2014 (NREL) |
| Baja irradiancia Huld | `vega/pv/model.py:24` (`low_irradiance_scaled`) | ADR 0018 | doc. `pvlib.pvarray.huld`; Huld et al. 2011 |
| BESS: SoC, rendimiento, auxiliares | `vega/bess/model.py:114` (`BessModel.step`) | ADR 0005 | modelo propio: ecuación de balance de energía en la ADR; sin publicación externa |
| BESS térmico RC | `vega/bess/model.py:114` | ADR 0020, `illustrative` | modelo propio de primer orden; fuente de la ecuación pendiente |
| Degradación LFP | `vega/bess/degradation.py:167` (`simulate_degradation_multiyear`), `:82`, `:97` | ADR 0023 cita `doi:10.1016/j.est.2023.109042` (solo en MODEL_CARD/ADR) | BLAST-Lite (NREL) y la publicación de ese DOI |
| PPC: límite POI, Q/V por estatismo | `vega/ppc/controller.py:72,241` | ADR 0007, TED/749 | modelo propio; norma: TED/749/2020 Anexo I §2.3.2.1 |
| Flujo de cargas y Thévenin | `vega/grid/network.py:103,287` (`runpp`) | ADR 0007 | doc. `pandapower.runpp` v3.5.6; Thurner et al. 2018 (IEEE TPWRS) |
| Cortocircuito IEC 60909 | `vega/grid/network.py:403` | `c_max` vía arXiv:1802.01502 | doc. `pandapower.shortcircuit` v3.5.6; IEC 60909-0:2016 (de pago, fuente secundaria según ADR 0013) |
| Arbitraje MILP | `vega/market/arbitrage.py:101` (`optimize_arbitrage`, `milp`) | ADR 0022 | doc. `scipy.optimize.milp` 1.16.3; Huangfu & Hall 2018 (HiGHS) |
| EMS sombra: reglas, MPC D−1 | `vega/market/ems.py:193,295,431` | ADR 0024 | modelo propio; formulación en ADR |
| Año real, horizonte 48 h | `vega/sim/annual.py:117` | ADR 0020 | modelo propio |
| Recorte ERNI | `vega/sim/erni.py:139,168` | ADR 0029 | modelo propio; boletines ESIOS |
| Dinámica RMS GFM/GFL | `vega/dynamics/event.py:294,578` | ADR 0011 | doc. ANDES 2.0.0 (`REGF2`, `REGCP1`, `REECA1`, `GENROU`, `TGOV1`, `SEXS`); Cui & Li (ANDES, IEEE TSG) y especificaciones WECC/EPRI de los modelos genéricos |
| Hueco de tensión | `vega/dynamics/dip.py:186,379` | ADR 0030, TED/749 | norma: Orden TED/749/2020 con TED/82/2026 (anexo y figura del perfil) |
| Control de tensión y liquidación | `vega/grid/voltage_control.py:127-219,530` | ADR 0031, P.O. 7.4 | Resolución CNMC 30-06-2026 (P.O. 7.4 y 14.4), apartados por fórmula |
| Selección del día | `vega/data/day_selection.py:114` | DAY_SELECTION | criterio propio |

### 1.3 Normativa usada

Estado consultado el 2026-12-15 con la API de datos abiertos del BOE
(`/datosabiertos/api/legislacion-consolidada/id/{id}/metadatos`). «Sin consolidar» = la API no tiene
texto consolidado de esa disposición (resoluciones, anuncios y correcciones).

| Norma | Id. BOE | Apartados usados | Consolidada (actualizada) | Vigente | Depende de ella |
|---|---|---|---|---|---|
| RD 1183/2020 (acceso y conexión) | BOE-A-2020-17278 | art. 27 | sí (2026-11-27) | sí | `regulation.rd_1183_2020_code`, ADR 0001 |
| Orden TED/749/2020 (requisitos de conexión, RfG) | BOE-A-2020-8965 | Anexo I §1.3, §1.7, §2.3.2.1 (Fig. 10–11) y perfil de hueco | sí (2026-11-27) | sí | `grid.nominal_frequency_hz`, `poi.reactive_q_over_p_min_ratio`, 37 `dip_ted749.*`, tests §2.9, ADR 0007/0030 |
| Orden TED/82/2026 (modifica TED/749) | BOE-A-2026-3213 | artículo único, DA 1.ª | **sin consolidar** (modificadora) | — | `regulation.ted_82_2026_code`, ADR 0030 |
| RD 997/2025 | BOE-A-2025-22434 | arts. 5 y 6 | sí (2025-12-20) | sí | `regulation.rd_997_2025_code` |
| RD 88/2026 | BOE-A-2026-3212 | art. 1 | sí (2026-11-30) | sí | `regulation.rd_88_2026_code` |
| RDL 7/2026 | BOE-A-2026-6544 (corr. BOE-A-2026-6868) | — | sí (2026-11-23) | sí | `regulation.rdl_7_2026_code` |
| Orden TED/966/2026 | BOE-A-2026-19329 | arts. 1… | sí (2026-10-05) | sí | `regulation.ted_966_2026_code` |
| RD 1064/2026 | BOE-A-2026-24926 | Anexos II, V | sí (2026-11-27) | sí | `poi.hybrid_limit_timer_s`, ADR 0030 |
| Resolución CNMC 30-06-2026: **P.O. 7.4 y 14.4** de REE | BOE-A-2026-15127 | P.O. 7.4 §6.1.1, §11; P.O. 14.4 §29 | **sin consolidar** | — | 36 `po74.*`, `regulation.po_7_4_2026_code`, ADR 0031 |
| Reglamento (UE) 2016/631 (RfG) | EUR-Lex, sin ELI en el repo | — | — | — | citado una vez en ADR; ningún parámetro |
| REE, Especificación técnica de capacidades grid-forming | PDF de ree.es, sin versión ni fecha | §4.1–5.3 | no es BOE | — | 21 `gfm.*` (`normative`) |
| IEC 60909-0:2016 | norma de pago | Tabla 1 | — | — | `grid.sc_voltage_factor_cmax_ratio` vía arXiv |

Errores encontrados:
- `BOE-A-2020-17287` aparece 2 veces (`data/legacy`, ADR): es un nombramiento judicial; la errata
  ya está corregida en el registro (`BOE-A-2020-17278`).
- `BOE-A-2025-17250` y `BOE-A-2025-281` (ADR 0002) son resoluciones de proyectos, no normas: van a
  la bibliografía como «proyectos reales», no como normativa.
- Los P.O. de REE solo se citan por la resolución que los modifica; falta la resolución que los
  aprueba en su versión base y la página de REE con el texto vigente.

### 1.4 Cadena de las cifras protagonistas

| Cifra (vista) | Artefacto | Función que la calcula | Modelo | Parámetros | Fuentes | Eslabón roto |
|---|---|---|---|---|---|---|
| Ingresos del día con y sin batería (portada, paso 4) | `runs/2026-05-26.manifest.json` `kpis.hybrid_revenue_eur`, `pv_only_revenue_eur` | `vega/sim/launch_day.py:410,415` (`simulate_day`) | MILP `market/arbitrage.py:101` + FV + BESS + PPC | `market.*`, `bess.*`, `pv.*` | OMIE (CSV con `SOURCE.md`), Open-Meteo | manifiesto sin commit → sin permalink; funciones sin `References:`; el enlace «Fuente» lleva a una sección de «Cómo está hecho», no a la cita |
| MW que entrega a la red (paso 1) | Parquet, `p_poi_mw` a las 09:00 | `simulate_day` + `ppc/controller.py:241` | PPC + pandapower | `poi.*`, `grid.*` | TED/749 (límites) | igual; la serie no dice qué parámetros la limitan |
| MW que guarda (paso 2) / recortados sin batería | Parquet, `p_bess_mw`, `pv_only_*` | `simulate_day` | MILP + BESS | `bess.*`, `market.bess_cycle_cost_eur_per_mwh` | ADR 0022 | igual |
| MW que entrega y precio (paso 3) | Parquet, `p_bess_mw`, `price_es_eur_per_mwh` | `simulate_day`, `data/omie.py` | — | — | OMIE | precio con fuente; MW igual que arriba |
| Ingresos del año con y sin batería (cierre, «El año») | `runs/year.json` `kpis.revenue_eur`, `pv_only_revenue_eur`, `bess_added_revenue_eur` | `vega/sim/annual.py:332-337` (`annual_kpis`), `:117` | MILP 48 h + BESS | `bess.*`, `market.*` | OMIE año, Open-Meteo | `year.json` **no lleva `registry_hash` ni fuentes**; sin commit |
| Lo que añade el MPC frente a solo FV («Hoy») | `live-runs` manifiesto `ems` | `vega/market/ems.py:295,431` | MPC D−1 + MILP | `market.ems_*` | OMIE, Open-Meteo (previsión) | sin commit; ADR enlazada a `main` |

Clics desde una cifra protagonista hasta la fuente primaria, hoy: cifra → «Fuente» (sección de
«Cómo está hecho») → buscar el parámetro en la tabla del registro → enlace de la fuente = **3 clics y
una búsqueda**. Objetivo: ≤ 2.

### 1.5 Enlaces

| Medida | Valor |
|---|---|
| URL únicas (registro, motor, web, docs sin devlog) | 70 |
| Enlaces a GitHub con `blob/main` | 38 en la web (plantilla `${REPO_URL}/blob/main/…`) + 1 en docs |
| Enlaces a GitHub fijados a commit | 0 en la web; 1 en el cuerpo del PR #71 |
| Responden 200 | 54 |
| 403 (bloqueo a clientes automáticos: energy-storage.news ×4, iberdrola.com) | 5 |
| 404 | `energyglobal.com/…/amp/` (fuente de un parámetro `market`), `central-fv-bess.vercel.app/og.png`, raíz de `live-runs` (no es página) |
| Error de red | `arxiv.org/abs/1802.01502` (fuente de `c_max`; repetir desde CI), 2 falsos positivos del script |
| 400 | 3 endpoints de API citados sin parámetros (esperable) |

## 2. Estética

Medido con `audit_style.mjs` sobre la build de producción, 1440×900 y 390×844, `prefers-reduced-motion`,
solo elementos visibles. El lienzo (escena 3D y gráficas uPlot) **no** entra: sus colores se miden en
código (§2.3).

### 2.1 Medidas por vista (escritorio; móvil en `out/style.json`)

| Vista | colores distintos (texto/fondo/borde) | grupos de tono | saturación media | tamaños | pesos | anchuras | espaciados (fuera de 4 / 8 px) | elementos con borde | sombras | fondos de bloque | línea mediana / máx (car.) | texto < AA | > 18 px | cifras en pantalla |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Portada | 5 (3/4/1) | 1 | 0,12 | 4 | 3 | 3 | 11 (6 / 7) | 1 | 1 | 3 | — | 0/26 | 1 | 6 |
| Paso 1 | 6 (3/5/3) | 1 | 0,12 | 5 | 3 | 3 | 12 (7 / 9) | 12 | 2 | 6 | — | 0/48 | 1 | 17 |
| Paso 2 | 6 (3/5/3) | 1 | 0,12 | 5 | 3 | 3 | 13 (8 / 10) | 12 | 3 | 6 | — | 0/55 | 1 | 19 |
| Paso 4 | 6 (3/6/3) | 1 | 0,12 | 5 | 3 | 3 | 12 (7 / 9) | 12 | 1 | 6 | — | 0/54 | 1 | 18 |
| Cierre | 6 (3/5/3) | 1 | 0,12 | 5 | 3 | 3 | 12 (7 / 9) | 16 | 1 | 6 | — | 0/58 | 1 | 16 |
| Hoy | 12 (2/11/4) | 4 | 0,12 | 4 | 3 | 3 | 16 (9 / 12) | 76 | 4 | 12 | 99 / 115 | 0/155 | 1 | 25 |
| El año | 9 (2/5/4) | 2 | 0,12 | 6 | 3 | 3 | 14 (7 / 10) | 108 | 2 | 9 | 75 / 97 | 0/145 | 2 | 4 |
| Cómo está hecho | 8 (2/5/3) | 1 | 0,12 | 5 | 4 | 3 | 13 (7 / 9) | **1.776** | 2 | 8 | 92 / 115 | 0/2.315 | 1 | 13 |

Totales sobre todas las vistas: 12 colores (9 grises, más `#c68f8a`, `#82b3e5`, `#828037` de estado),
tamaños 12/13/15/18/24/**32** px, pesos 400/500/**600/700**, anchuras 87,5/100/**112,5** %. Espaciados
fuera de la rejilla de 8 px: 1, 2, 3, 5, 6, 7, 10, 12, 14, 22, 81 px. En `global.css` (4.189 líneas):
406 valores en px de 59 distintos, 7 `font-size` literales (13,5 px ×4, 15, 14, 12), 12 `rgba()`
literales, 105 declaraciones `border`.

### 2.2 Dónde el código incumple su propia guía

| Regla | Fuente | Medido | Incumple |
|---|---|---|---|
| Escala 12/13/15/18/24, sin tamaños ad hoc | DESIGN §3 | token `display` 32 px; 13,5 px y 14 px literales en CSS | sí |
| Lecturas en anchura 125 | DESIGN §3, ADR 0021 | token `fontStretch.data = 112.5` | sí (DESIGN y tokens se contradicen) |
| Dos pesos (texto 400, rótulo/lectura 500) | DESIGN §3 | 400, 500, 600 y 700 | sí |
| Rejilla de 8 px | DESIGN §4, `GRID_PX = 8` | 7–9 valores fuera de 8 px por vista | sí |
| Separar por luminancia, no por líneas; sin caja con contorno | DESIGN §1, §4; ADR 0021 | 76 bordes en Hoy, 108 en El año, 1.776 en Cómo está hecho | sí fuera de la sala de control (Hoy los admite por ISA-101) |
| Columna de texto ≤ 46 car. sobre la escena | DESIGN §0 | panel del recorrido sin párrafos > 80 car.; cumple | no |
| Medida de lectura 60–70 car. | encargo | 92–99 de mediana en Hoy y Cómo está hecho; máx. 115 | sí (DESIGN no fija medida para páginas) |
| Contraste AA | DESIGN §2.1, §8 | 0 fallos en 2.900 pares DOM | no |
| Sin versales con tracking | DESIGN §1 | 0 elementos | no |
| Acento solo en el recorrido | DESIGN §2.4 | ningún texto o fondo DOM con color en el recorrido; el acento vive en el lienzo | no |

### 2.3 Escena 3D (código, no píxeles)

- `PlantScene.tsx:688`: `ACESFilmicToneMapping`, exposición `1.04`. Hay mapeo tonal.
- 17 colores literales en `apps/web/src/scene`, saturación HSL media 0,20, ninguno «puro» (S > 0,6
  y croma > 0,35). En `@vega/ui-tokens`, 48 colores; los 6 saturados son las alarmas ISA-18.2 y los
  colores de tensión de la ADR 0009.
- **No se puede medir sin capturas** la gradación tonal del suelo y del cielo renderizados: queda
  como límite de esta auditoría.

### 2.4 Diagnóstico de criterio (separado de las medidas)

Comprobado contra las pistas del encargo:

| Pista | ¿Se da? | Evidencia |
|---|---|---|
| Demasiados grises casi iguales | **sí, moderado** | 9 grises en uso; `#1b2024`, `#1e2226`, `#252a30`, `#272d32` difieren < 3 % de luminancia: superficies que no se distinguen y obligan a poner bordes |
| Bordes en todo | **sí** en El año y Cómo está hecho | 108 y 1.776 bordes: tablas con rejilla completa |
| Tarjetas dentro de tarjetas | parcial | 9–12 fondos de bloque en Hoy y El año |
| Colores saturados sin función | **no** | saturación media 0,12; color solo de estado |
| Jerarquía tipográfica plana | **sí** | 12 px es el 90 % de los textos; en Hoy no hay ningún texto > 18 px salvo una cifra de 32 px |
| Cifras de igual peso | **sí** en el recorrido | 17–19 cifras en pantalla (lecturas, ejes, marcas) para 4 valores permitidos; la protagonista solo destaca por tamaño |
| Versales con tracking | no | 0 |
| Espaciado irregular | **sí** | 1, 2, 3, 5, 6, 7, 10, 14, 22 px conviven con la escala de 8 |
| Iconos sin propósito | no | — |
| Escena con colores puros | no en código | mapeo ACES; colores desaturados (§2.3) |

Lo que hace que se vea «hecho por un agente» no es el color, que está contenido, sino tres cosas:
1. **Todo a 12 px y con borde**: densidad uniforme sin una entrada clara. Falta una cifra que mande y
   aire que la rodee.
2. **Medidas de compromiso**: 13,5 px, 112,5 %, 600 y 700 de peso, márgenes de 5 y 7 px. Son
   arreglos locales que la guía no recoge.
3. **Texto largo a ancho completo** en las páginas de lectura (~100 caracteres por línea).

## 3. Radar Normativo (análisis; no se construye nada)

Repositorio: `Alfonsomongee/radar-normativo` (privado, localizado con `gh`). Histórico disponible:
**30 días hábiles, 2026-10-22 a 2026-11-25, 8.633 documentos**. No hay 6 meses; la medida se hace
con lo que hay.

| Pregunta | Respuesta |
|---|---|
| Vigencia de normas citadas | **Sí, y es lo más útil.** El radar ya tiene `radar consolidada`: resuelve normas ancla por la API, guarda el histórico de modificaciones y la huella SHA-256 de cada bloque vigente, y detecta cambios. Basta con exponer un JSON con contrato versionado (`id`, `fecha_actualizacion`, `vigencia_agotada`, `derogada`, bloques cambiados) y añadir como anclas las 8 normas consolidadas de §1.3. Este repo solo lee ese JSON una vez por semana, sin LLM. Las resoluciones sin consolidar (P.O. 7.4, TED/82) no se pueden vigilar así: hay que vigilar la publicación de resoluciones posteriores que las citen |
| Proyectos reales FV + BESS (BOE-B) | **Sí como fuente, no como extracción automática.** En 5 semanas, 34 títulos combinan almacenamiento/baterías con hibridación/FV/solar (≈ 7/semana; BOE-B, BOE-A §3 y BOCYL). Los títulos traen a veces MW, casi nunca MWh: la energía y la ubicación están en el PDF. Exige leer el PDF y revisión humana por fila, como pide el encargo |
| Novedades normativas | **No lo justifica.** 120 títulos cumplen la regla (`almacenamiento|batería|fotovoltaic|solar|hibrida|BESS`) en 5 semanas (≈ 24/semana), pero solo **2** están en la sección I (disposiciones generales); el resto son autorizaciones de proyectos y contratos |

Muestra de 50 para precisión y exhaustividad de esa regla (semilla 15, etiquetada a mano por
Claude Code con el título completo; criterio «trata de una planta FV o de baterías del sistema
eléctrico»):

| | Relevante | No relevante |
|---|---|---|
| La regla lo marca (25) | 17 | 8 (almacenamiento de hidrocarburos, de datos o de cemento; baterías de radiobalizas; «exposición solar» de una fachada) |
| La regla no lo marca (25, con puntuación energética > 0) | 0 | 25 |

Precisión ≈ **68 %** (17/25). Exhaustividad: 0 falsos negativos en 25, con una cota del 95 % de
≤ 12 % de falsos negativos entre los 1.236 no marcados; la muestra es demasiado pequeña para afinar
más.

## 4. Plan priorizado

| # | Tarea | Archivos | Aceptación | PR |
|---|---|---|---|---|
| 1 | Bibliografía estructurada (YAML, formato propio con validación; IEEE con formateador propio con tests, sin dependencia nueva) | `data/bibliography/references.yaml`, `packages/schema/bibliography.schema.json`, `engine/vega/bibliography/` | esquema y tests en verde; cada entrada `verified` con localizador anotado por quien la abrió; las no encontradas `status: missing` y en OPEN_QUESTIONS | 4.1–4.2 |
| 2 | `cites` y `locator` en el registro (`section` pasa a `locator`; `rationale` obligatorio en `illustrative`) | `registry.schema.json`, `vega/registry/check.py`, `data/registry/*.yaml`, `data/regulation/`, `data/dynamics/` | ningún `value` cambia (prueba de igualdad de valores contra `main`); 100 % `normative` y `market` con URL, localizador y fecha | 4.1–4.2 |
| 3 | Normas con URL consolidada y ancla, `consolidated_on` | mismo | las 8 consolidadas con `act.php?id=…#a…` y fecha de la API | 4.1–4.2 |
| 4 | `References:` en las funciones de §1.2 y `scripts/check_citations.py` en `pnpm check` y CI; flujo semanal de enlaces | `engine/vega/**`, `scripts/`, `.github/workflows/` | check verde; ids inexistentes o sin uso fallan | 4.3 |
| 5 | `trace.json` por run con permalinks a commit; panel «Fuente»; bibliografía buscable e indicador de cobertura en «Cómo está hecho» | `engine/vega/sim/`, `apps/web/src/how-it-works/`, `story/` | ≤ 2 clics desde cada cifra de §1.4; cobertura calculada del registro | 4.4 |
| 6 | ADR de dirección visual (parte de §2, coexiste con la ADR 0027 propuesta) y aplicación por tokens | `docs/adr/0033-…`, `packages/ui-tokens`, `global.css` | tabla antes/después con `audit_style.mjs`; límites de la ADR cumplidos | fase 3 |
| 7 | Radar: JSON de vigencia (en el repo del radar) + flujo semanal aquí | ambos repos | issue automático ante cambio o derogación | fase 4.1 |
| 8 | Tabla de proyectos reales FV + BESS revisada a mano | `data/references/` | cada fila con PDF, página y `verified` | fase 4.2 |

Fase 4.3 (novedades normativas): **no se hace**, por el volumen medido (§3).

## 5. Lo que no se pudo verificar en esta fase

- Ninguna publicación de §1.2 se ha abierto todavía: son candidatas, no citas.
- `arxiv.org` no respondió desde esta máquina; los 403 pueden ser bloqueo a clientes automáticos y
  no enlaces rotos.
- La gradación tonal de la escena renderizada (§2.3) y los colores de las gráficas en lienzo.
