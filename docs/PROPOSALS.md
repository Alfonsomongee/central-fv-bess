# Propuestas de mejora (pendientes de aprobación)

Documento de trabajo tras el lote de integración `v1.1` (`PR #65`). Recoge **10 propuestas** ordenadas por **impacto para quien visita la web frente a coste de ejecución y mantenimiento**. Incluye los siete puntos técnicos de partida de la revisión y las tres líneas de producto y arquitectura planteadas el 2026-12-12 para compartimentar la aplicación, simular un EMS realista y conservar histórico diario.

**Ninguna propuesta está implementada.** Quedan a la espera de la selección y aprobación expresa del autor, especialmente las marcadas como **puerta del autor** (`CLAUDE.md`, `docs/HANDOFF.md` §2):
- **Modelo físico:** cambia ecuaciones, parámetros de comportamiento o criterios de despacho.
- **Esquema:** cambia el formato de artefactos (`Parquet`, `year.json`, manifiestos o base de datos).
- **Alcance:** añade pantallas, rutas, controles persistentes o modifica `docs/PRODUCT.md`.

---

## Resumen ordenado por impacto frente a coste

| # | Propuesta | Ámbito | Impacto / coste | Puerta del autor | ADR / `PRODUCT.md` |
|---|---|---|---|---|---|
| 1 | Fecha y hora de consulta en el pie de la demanda REData | Sala de control / legal | Muy alto / mínimo | Ninguna | Nota en ADR 0016 (opcional `PRODUCT.md` §7) |
| 2 | Rendimiento, ergonomía y accesibilidad en móvil (`390×844`) | Web / CSS / E2E | Alto / bajo | Ninguna (salvo cambios de controles `PRODUCT §9`) | Ninguna (salvo ajuste en ADR 0012) |
| 3 | Coste de ciclado del BESS en el MILP (`market.bess_cycle_cost_eur_per_mwh > 0`) | Motor / registro | Alto / bajo-medio | **Sí — modelo físico** | **ADR nueva `[modelo]`** (sustituye `0` de ADR 0005) |
| 4 | Compartimentación lógica en 4 áreas (Relato 3D, Directo, Histórico, Ingeniería) | Arquitectura UI / navegación | Muy alto / medio | **Sí — alcance** | **ADR de arquitectura UI** + **enmienda `PRODUCT.md` §4** |
| 5 | Motor EMS en datos reales: reglas fijas frente a predictivo (D−1) y cota teórica | Motor / mercado / UI | Muy alto / medio-alto | **Sí — modelo físico y esquema** | **ADR nueva `[modelo]`** + **enmienda `PRODUCT.md`** |
| 6 | Histórico diario acumulativo en base de datos (Supabase/Postgres) y exportación | Datos / CI / web | Muy alto / medio-alto | **Sí — esquema y alcance** | **ADR nueva** + **enmienda `PRODUCT.md`** |
| 7 | Valor terminal de la energía en el MILP diario para arrastre entre días | Motor / año real | Medio-alto / medio | **Sí — modelo físico** | **ADR nueva o enmienda ADR 0020 `[modelo]`** |
| 8 | Auxiliares y modelo térmico del BESS en la simulación anual (`/un-ano`) | Motor / año real | Medio / bajo-medio | **Sí — modelo físico y esquema** | **Enmienda ADR 0020 `[modelo]`** |
| 9 | Degradación del BESS a 10 años con fuente publicada (`VALIDATION §2.2`) | Motor / registro / año | Medio / alto | **Sí — modelo físico, esquema y alcance** | **ADR nueva `[modelo]`** + **enmienda `PRODUCT.md` §4/§11** |
| 10 | Puestas a tierra visibles en la subestación y el parque BESS (auditoría 2.1) | Escena 3D | Bajo / bajo | Ninguna (obra civil no seleccionable) | Ninguna (ADR 0012 solo si añade claves `asset.*`) |

---

## 1. Fecha y hora de consulta en el pie de la demanda REData

- **Puerta del autor:** ninguna.
- **Problema:** `apps/web/src/control-room/TrendCharts.tsx` formatea `grid.retrievedAt` con `toLocaleTimeString` (`HH:MM`), sin incluir la fecha. El aviso legal de Red Eléctrica citado en `docs/adr/0016-demanda-redata.md` exige indicar la fecha de actualización junto a la atribución; además, quedó anotado en la revisión independiente del 2026-12-12.
- **Cambio:** formatear `grid.retrievedAt` con fecha y hora en la zona horaria del run (`Europe/Madrid`) mediante `Intl.DateTimeFormat` en ES y EN (por ejemplo, `DD/MM/AAAA, HH:MM` / `DD/MM/YYYY, HH:MM`) y ajustar el texto `trendGridSource` si hiciera falta.
- **Archivos o modelos afectados:** `apps/web/src/control-room/TrendCharts.tsx`, `apps/web/src/i18n/es.json`, `apps/web/src/i18n/en.json`, tests en `apps/web/src/control-room/` y nota en `docs/adr/0016-demanda-redata.md`.
- **Cómo se valida:** test unitario en Vitest con instante UTC fijo (incluido cambio de día respecto a UTC) comprobando fecha y hora en ES y EN; `pnpm check:literals` (cero literales) y suite web completa.
- **ADR / enmienda de `PRODUCT.md`:** sin ADR nueva (ya está en el espíritu de ADR 0016; basta añadir una nota aclaratoria en ADR 0016). `PRODUCT.md` §7 dice «su hora de consulta»: se puede precisar a «fecha y hora de consulta» si el autor quiere exactitud documental.

---

## 2. Rendimiento, ergonomía y accesibilidad en móvil (`390×844`)

- **Puerta del autor:** ninguna mientras se respete `PRODUCT.md` §9 (salvo si se añadieran o reordenaran controles en la vista móvil).
- **Problema:** La mayoría del tráfico procedente de LinkedIn entra desde móvil (`PRODUCT.md` §2). Actualmente:
  1. Tras ADR 0021 (`padding: var(--space-1) var(--space-2)` en `.story` bajo `@media (max-width: 767px)`), `.story__headline` conserva márgenes negativos fijos de `--space-3` en `apps/web/src/global.css`, por lo que desborda lateralmente respecto al bloque del capítulo en móvil.
  2. La barra superior `.topbar` envuelve en dos filas en `390 px`, ocupando espacio vertical sobre la escena; varias pantallas nuevas (`/un-ano`, `/sala-de-control` con 5.ª tendencia REData, `/planta?cap=6` en `390×844`) no tienen comprobación automática de desbordamiento ni de áreas táctiles (`≥ 44 px`).
  3. El bundle de entrada (`437,6 kB` gzip) admite revisión de división de código sin sacrificar la carga de la escena interactiva (< 6 s en 4G, `PRODUCT.md` §12).
- **Cambio:** alinear las variables de relleno de `.story` y `.story__headline` en `global.css`, compactar la barra superior y tablas/leyendas de `/un-ano` en `≤ 767 px`, asegurar blancos táctiles de `≥ 44 px` en los selectores contextuales y ampliar la batería Playwright móvil a `/`, `/planta?cap=6`, `/sala-de-control` y `/un-ano` a `390×844` (comprobando `scrollWidth <= innerWidth`, foco por teclado y cero errores).
- **Archivos o modelos afectados:** `apps/web/src/global.css`, `apps/web/src/TopBar.tsx`, `apps/web/src/year/YearView.tsx`, `apps/web/src/story/StoryPanel.tsx`, `apps/web/e2e/visual.spec.ts`.
- **Cómo se valida:** tests Playwright a `390×844` con `reducedMotion` y caída a vídeo (`?quality=video`), `check:budget` (`≤ 475 kB` entrada / `≤ 540 kB` todas las rutas), tests de contraste de `@vega/ui-tokens` y auditoría Lighthouse de accesibilidad (objetivo `≥ 95`, `PRODUCT.md` §12).
- **ADR / enmienda de `PRODUCT.md`:** ninguna (ejecuta `PRODUCT.md` §9 y §12). Solo exigiría enmienda de ADR 0012 si cambiara el techo del bundle.

---

## 3. Coste de ciclado del BESS en el MILP de arbitraje (`market.bess_cycle_cost_eur_per_mwh > 0`)

- **Puerta del autor:** **sí — modelo físico** (cambia el despacho óptimo y todas las series/KPIs publicados de `2026-05-26`, `year.json` y `live-runs`).
- **Problema:** `market.bess_cycle_cost_eur_per_mwh` vale `0` (ADR 0005). Como el término en la función objetivo de `engine/vega/market/arbitrage.py` (línea 131, `cycle_cost_eur_per_mwh`) queda anulado, en los días reales con oscilaciones pequeñas de precio entre cuartos de hora al atardecer el MILP alterna carga y descarga por diferenciales marginales inferiores al desgaste real de celdas LFP.
- **Cambio:** buscar y verificar en fuente primaria pública (informe NREL / Lazard / JRC publicado sobre coste nivelado de degradación LFP por MWh descargado, sin inventar cifras) un coste marginal de ciclado, fijarlo en `data/registry/market.yaml` con su `source` y `verified: true` (si procede de documento verificable), regenerar `2026-05-26`, `year.json` y demás artefactos atados a `registry_hash`, y actualizar `MODEL_CARD.md` y el texto de límites `hiwLimitDegradation`.
- **Archivos o modelos afectados:** `data/registry/market.yaml`, `engine/vega/market/arbitrage.py` (el parámetro ya está conectado; revisar que `cycle_cost_eur` se refleje en KPIs/manifiestos si se publica neto), `engine/tests/validation/test_market_validation.py`, `test_launch_day_run.py`, `test_annual_validation.py`, `apps/web/public/`, `apps/web/src/i18n/{es,en}.json`, `docs/MODEL_CARD.md`.
- **Cómo se valida (`VALIDATION.md` §2.5 y §1):**
  - Test en `test_market_validation.py` con perfil de precios en zigzag cuyo diferencial cubra el `RTE` pero quede por debajo de `RTE + cycle_cost_eur_per_mwh`: debe dar cero alternancias (`p_charge == 0` y `p_discharge == 0` en ese tramo).
  - Test de enumeración exhaustiva `3^6` con `cycle_cost_eur_per_mwh > 0` verificando coincidencia exacta en `net_objective_eur`.
  - Invariantes §1, frescura de `2026-05-26` (recálculo independiente `≤ 0,5 %`) y de `year.json`.
- **ADR / enmienda de `PRODUCT.md`:** **sí — ADR nueva `[modelo]`** que sustituya el valor `0` de ADR 0005 y documente la fuente del coste de ciclado y el impacto en ingresos/ciclos. No exige enmendar `PRODUCT.md` si la vista principal conserva los 5 valores.

---

## 4. Compartimentación lógica de la web en cuatro áreas

- **Puerta del autor:** **sí — alcance** (reorganiza la arquitectura de información de `PRODUCT.md` §4 y el conmutador de navegación de la barra superior).
- **Problema:** La auditoría de las rutas actuales (`/` y `/planta`, `/sala-de-control`, `/un-ano`, `/como-esta-hecho`) muestra mezcla de planos temporales y baja descubribilidad:
  1. `/` abre «hoy en directo», pero pulsar «Entrar en la planta» salta sin transición explícita al día extremo congelado (`26/05/2026`).
  2. `/sala-de-control` abre por defecto el día extremo y mezcla en un `<select>` el caso de estudio con ayer, hoy y mañana, cambiando además de 4 a 5 gráficas según el día.
  3. `/un-ano` queda oculta del menú superior: quien entra desde LinkedIn puede salir sin saber que existe una simulación completa de 365 días reales.
- **Cambio:** separar claramente el producto en **cuatro destinos sin mezcla temporal**:
  1. **Relato 3D (`/`, `/relato` o `/planta`):** únicamente el caso de estudio guiado del día extremo (`26/05/2026`), 6 capítulos, comparador «con/sin batería» y evento RMS.
  2. **Operación diaria (`/directo` o `/sala-de-control`):** únicamente los días reales (ayer observado, hoy en curso, mañana programado), escena en directo + esquema ISA-101 + REData + programa EMS del día.
  3. **Histórico y año (`/historico` o `/un-ano`):** los 12 meses de simulación más el histórico diario acumulado en base de datos (propuesta #6).
  4. **Ingeniería (`/como-esta-hecho`):** metodología, registro buscable, validación, límites y exportación de datos.
  - Mantener el presupuesto estricto de `PRODUCT.md` §3.2 (`≤ 5` grupos `[data-control]` en la vista 3D principal; la barra superior pasa de 2 pestañas de destino a los destinos acordados dentro de ese presupuesto).
- **Archivos o modelos afectados:** `apps/web/src/App.tsx`, `apps/web/src/TopBar.tsx`, `apps/web/src/PlantView.tsx`, `apps/web/src/control-room/ControlRoomView.tsx`, `apps/web/src/year/YearView.tsx`, `apps/web/src/i18n/{es,en}.json`, `apps/web/e2e/visual.spec.ts`, `docs/PRODUCT.md`, `docs/DESIGN.md`.
- **Cómo se valida:** pruebas Playwright de navegación y enlaces profundos compartibles (incluido `/en/...`), verificación del recuento `[data-control]` (`≤ 5` en la vista 3D), actualización de capturas de referencia Linux y comprobación de `check:budget`.
- **ADR / enmienda de `PRODUCT.md`:** **sí — ADR de arquitectura de información + enmienda de `PRODUCT.md` §4 y §5/§7** (rutas y política de la barra superior).

---

## 5. Motor EMS sobre datos reales: reglas fijas frente a despacho predictivo (D−1) y cota teórica

- **Puerta del autor:** **sí — modelo físico y esquema** (añade reglas heurísticas, modo predictivo sobre previsión meteorológica D−1 y columnas/series comparativas en los runs).
- **Problema:** El MILP actual simula el mercado diario con **previsión perfecta** (conoce la irradiancia observada a posteriori), lo que da una cota superior teórica, no una estrategia ejecutable en tiempo real. En operación real española, a las ~13:00 CET de `D−1` el precio OMIE del día siguiente ya es firme, pero la producción FV solo se conoce mediante previsión meteorológica (Open-Meteo NWP).
- **Cambio:** añadir un módulo `vega.market.ems` que calcule y publique lado a lado sobre los mismos datos reales diarios tres despachos comparables:
  1. **Reglas fijas (heurística auditable):** cargar en franjas con precio por debajo de umbral o exceso sobre acceso POI; descargar en las horas pico cuando el diferencial neto supere pérdida por RTE más coste de ciclado.
  2. **Predictivo (MPC / *rolling horizon*):** programa `D−1` con precio OMIE real + irradiancia prevista y reoptimiza cada hora durante el día `D` con la previsión actualizada y el SoC alcanzado, midiendo en euros el coste del error de previsión solar.
  3. **Óptimo teórico (*perfect foresight*):** el MILP actual con irradiancia observada por satélite.
  - **Alcance honesto:** declarar explícitamente que es un simulador en abierto (*shadow EMS*, nunca conectado a planta real) y que se limita al mercado diario OMIE (el intradiario y los servicios de ajuste de REE como aFRR/mFRR requerirían integrar series de `e·sios` en backend).
- **Archivos o modelos afectados:** `engine/vega/market/ems.py` (nuevo), `engine/vega/sim/real_day.py`, `engine/vega/cli.py`, `data/registry/market.yaml` (parámetros de las reglas fijas con fuente de diseño), `engine/tests/test_ems.py` + `engine/tests/validation/test_market_validation.py`, `apps/web/src/data/run.ts`, vistas de operación e histórico en `apps/web/src/`, `docs/MODEL_CARD.md`, `docs/VALIDATION.md`.
- **Cómo se valida (`VALIDATION.md` §1 y §2.5):**
  - Invariantes §1 en las tres estrategias (SoC en `[SoC_min, SoC_max]`, `P_POI ≤ P_acceso`, carga solo desde FV, cero carga/descarga simultánea).
  - Desigualdad estructural obligatoria sobre series reales grabadas (`engine/tests/fixtures/live/`, sin red): `ingreso_reglas ≤ ingreso_predictivo ≤ ingreso_teórico` en media y cumplimiento estricto de los umbrales de las reglas fijas.
- **ADR / enmienda de `PRODUCT.md`:** **sí — ADR nueva `[modelo]`** (definición de reglas, horizonte deslizante y métricas de brecha de previsión) + **enmienda de `PRODUCT.md`** si se muestra en la UI de operación/histórico.

---

## 6. Histórico diario acumulativo en base de datos (Supabase/Postgres) y exportación CSV/Parquet

- **Puerta del autor:** **sí — esquema y alcance** (introduce persistencia en Supabase — prevista en `CLAUDE.md` —, cambios en `.github/workflows/daily-run.yml` y nueva interfaz histórica).
- **Problema:** `.github/workflows/daily-run.yml` sobrescribe la rama `live-runs` con `git push --force` cada hora: el día de ayer desaparece en cuanto se recalcula hoy. No se acumula historial real de ingresos, ciclos, precios ni de desviación entre previsión D−1 y satélite.
- **Cambio:** usar `supabase/` (migraciones SQL ya previstas en la estructura de `CLAUDE.md`) para guardar una fila diaria por fecha local y estrategia EMS (`pv_forecast_mwh`, `pv_observed_mwh`, `bess_charged_mwh`, `bess_discharged_mwh`, `revenue_rules_eur`, `revenue_mpc_eur`, `revenue_perfect_eur`, `pv_only_revenue_eur`, `registry_hash`, `engine_version`, `weather_source`), alimentada de forma idempotente desde `daily-run.yml` al cerrar cada día observado (sin exponer secretos en `apps/web`: lectura pública de solo lectura vía vista/API o snapshot JSON exportado). Añadir descarga directa en CSV/Parquet para auditoría externa.
- **Archivos o modelos afectados:** `supabase/migrations/` (esquema SQL nuevo), `engine/vega/sim/real_day.py` (exportador de resumen diario), `.github/workflows/daily-run.yml`, `apps/web/src/year/YearView.tsx` (o nueva vista `/historico`), `apps/web/src/i18n/{es,en}.json`, `docs/ARCHITECTURE.md`, `docs/PRODUCT.md`.
- **Cómo se valida:** test de esquema e idempotencia (doble inserción del mismo día no duplica filas), test de contrato JSON/API en `apps/web` y respaldo estático si la base de datos no está disponible (regla de degradación elegante como REData).
- **ADR / enmienda de `PRODUCT.md`:** **sí — ADR nueva** (esquema de tabla, política de secretos en CI y lectura pública sin claves privadas) + **enmienda de `PRODUCT.md` §4 y §11**.

---

## 7. Valor terminal de la energía en el MILP diario para arrastre real entre días (`/un-ano`)

- **Puerta del autor:** **sí — modelo físico** (cambia el despacho diario del año y, por tanto, `year.json` y el balance entre días).
- **Problema:** En `engine/vega/sim/annual.py`, el SoC final de un día se pasa como inicial al día siguiente (`e_now`), pero `optimize_arbitrage` optimiza cada día aislado sin valorar la energía almacenada a medianoche (`v_end = 0`), por lo que la batería vacía hasta `SoC_min` todas las noches (limitación declarada en ADR 0020). En días consecutivos (p. ej., domingo barato/soleado seguido de lunes caro/nublado) se pierde arbitraje real interdiario.
- **Cambio:** evaluar en ADR dos alternativas limpias:
  - **Opción A (horizonte deslizante 48 h, recomendada):** en cada día `d`, resolver `optimize_arbitrage` sobre las 48 h `[d, d+1]` (192 cuartos) y fijar en el histórico únicamente el despacho del día `d`. No inventa ningún precio sombra ad hoc y solo toma unos ~22 s para todo el año.
  - **Opción B (valor terminal explícito):** añadir término `−v_end · E_T` a la función objetivo usando un valor causal (media móvil del precio máximo reciente ajustado por `η_dis`).
- **Archivos o modelos afectados:** `engine/vega/market/arbitrage.py`, `engine/vega/sim/annual.py`, `engine/tests/validation/test_annual_validation.py`, `engine/tests/validation/test_market_validation.py`, `apps/web/public/runs/year.json`, `apps/web/src/i18n/{es,en}.json` (`yearScopeNote`), `docs/adr/0020-un-ano-real.md`, `docs/MODEL_CARD.md`, `docs/VALIDATION.md`.
- **Cómo se valida (`VALIDATION.md` §2.2 y §2.5):**
  - Test sintético de 2 días (día 1 barato/soleado → día 2 caro/nublado): con arrastre real, el día 1 termina por encima de `SoC_min` y el ingreso conjunto supera al de días desacoplados.
  - En `test_annual_validation.py`: el balance anual `discharged = charged·η_ch·η_dis + (E_0 − E_end)·η_dis` cierra a `≤ 1e-4` relativo con `E_0 − E_end ≠ 0`, y el ingreso anual total es `≥` que el de días desacoplados (en Opción A o valor causal calibrado).
- **ADR / enmienda de `PRODUCT.md`:** **sí — ADR nueva o enmienda de ADR 0020 `[modelo]`**. Sin cambios en `PRODUCT.md` (solo actualizar la nota metodológica `yearScopeNote`).

---

## 8. Auxiliares y modelo térmico del BESS en la simulación anual (`/un-ano`)

- **Puerta del autor:** **sí — modelo físico y esquema** (modifica la energía neta en POI, el ingreso anual y las columnas de `year.json`).
- **Problema:** `engine/vega/sim/annual.py` excluye `BessModel` (`engine/vega/bess/model.py`): no descuenta consumos auxiliares en reposo ni activos (`bess.aux_*`), ni evalúa la temperatura de celda (`bess.thermal_*`) durante el verano de Mérida (> 40 °C ambiente). El año en `/un-ano` resulta más optimista que el modelo completo del día publicado.
- **Cambio:** tras resolver el despacho de cada día en `annual.py`, recorrer los 96 pasos con `BessModel.from_registry(reg)` y `temp_air_c` de `data/weather/open_meteo_merida_year_2025-12_2026-11.csv` (~1 s extra en todo el año, sin pandapower), descontar `p_aux_mw` de `poi_export_mwh` y `revenue_eur`, publicar `aux_energy_mwh`, `bess_temp_cell_max_c` y `thermal_alarm_quarters` en `year.json`, e incluir de nuevo `bess.aux_*` y `bess.thermal_*` en `illustrative_parameters` de `year.json`.
- **Archivos o modelos afectados:** `engine/vega/sim/annual.py`, `engine/tests/validation/test_annual_validation.py`, `apps/web/src/data/year.ts`, `apps/web/src/data/year.test.ts`, `apps/web/src/year/YearView.tsx`, `apps/web/src/i18n/{es,en}.json`, `apps/web/public/runs/year.json`, `docs/adr/0020-un-ano-real.md`, `docs/MODEL_CARD.md`, `docs/VALIDATION.md`.
- **Cómo se valida (`VALIDATION.md` §1 y §2.2):**
  - Balance diario exacto en `test_annual_validation.py`: `poi_export = pv_used + discharged − charged − aux` (`≤ 2,5e-3 MWh`).
  - Coherencia de `BessModel` paso a paso frente al día `2026-05-26` (mismos auxiliares y temperatura con la misma consigna), más comprobación de `illustrative_parameters` en `year.json`.
- **ADR / enmienda de `PRODUCT.md`:** **sí — enmienda de ADR 0020 `[modelo]`** (alcance del modelo anual y esquema de `year.json`). Sin enmienda de `PRODUCT.md` si solo se refleja en la nota de alcance o en las cifras existentes de `/un-ano`.

---

## 9. Degradación del BESS a 10 años con fuente publicada (`VALIDATION §2.2`)

- **Puerta del autor:** **sí — modelo físico, esquema y alcance** (exige fuente bibliográfica verificada, nuevo módulo físico y nueva visualización/sección que amplía `PRODUCT.md`).
- **Problema:** `docs/VALIDATION.md` §2.2 deja pendiente desde la semana 1 la curva de capacidad a 10 años bajo 1 ciclo/día frente a una publicación de referencia (`±2 pp`), y `docs/OPEN_QUESTIONS.md` / `docs/ROADMAP.md` (actualización 7) recogen que hoy todas las simulaciones suponen capacidad fija a inicio de vida (BOL).
- **Cambio:**
  1. Verificar con el procedimiento de `.claude/agents/source-verifier.md` una correlación empírica abierta y revisada por pares para LFP (envejecimiento calendario + ciclado en función de temperatura, DoD/SoC y C-rate, p. ej. literatura NREL/Stanford o equivalente abierto verificable), sin inventar ni ajustar coeficientes a mano.
  2. Registrar los coeficientes verificados en `data/registry/bess.yaml` (`verified: true` con URL y sección exacta).
  3. Implementar `engine/vega/bess/degradation.py` y proyectar la evolución de SoH, energía útil y arbitraje a 10 años sobre el perfil anual real.
  4. Publicar el resultado en `/un-ano` o en la sección histórica.
- **Archivos o modelos afectados:** `data/registry/bess.yaml`, `engine/vega/bess/degradation.py` (nuevo), `engine/vega/sim/annual.py`, `engine/tests/validation/test_bess_validation.py`, `apps/web/public/runs/`, `apps/web/src/year/YearView.tsx`, `apps/web/src/i18n/{es,en}.json`, `docs/MODEL_CARD.md`, `docs/VALIDATION.md`, `docs/OPEN_QUESTIONS.md`, `docs/PRODUCT.md`.
- **Cómo se valida (`VALIDATION.md` §2.2):**
  - Test automático que simula 10 años a 1 ciclo/día a temperatura nominal y comprueba la capacidad retenida frente a los puntos publicados de la referencia citada dentro de `±2 pp`.
  - Monotonía estricta `SoH(t+1) ≤ SoH(t)`, determinismo y sensibilidad positiva con temperatura ambiente más alta.
- **ADR / enmienda de `PRODUCT.md`:** **sí — ADR nueva `[modelo]`** (fuente y ecuaciones de envejecimiento) + **enmienda de `PRODUCT.md` §4 y §11** (incorpora horizonte plurianual de actualización 7).

---

## 10. Puestas a tierra visibles en la subestación y el parque BESS (resto de auditoría 2.1)

- **Puerta del autor:** ninguna si se implementan como detalle constructivo no seleccionable derivado de `layout.json` (mismo criterio que bordillos, báculos y arquetas del PR #62). Exigiría enmienda de ADR 0012 solo si se añadieran dimensiones nuevas `asset.*` al registro.
- **Problema:** Queda un único elemento pendiente de la auditoría visual `2.1` (`docs/HANDOFF.md`): las puestas a tierra visibles en la solera de la subestación y en los recintos del BESS.
- **Cambio:** añadir bajantes de puesta a tierra (pletina/cable de cobre o acero galvanizado desde patas de pórticos AIS, cuba de `TR-30-220`, vallado de subestación y bastidores de contenedores/skids BESS hasta arquetas de registro de tierra) en `apps/web/src/scene/siteDetails.ts`, renderizadas mediante `InstancedMesh` (1–2 llamadas de dibujo nuevas) a partir de las coordenadas de `layout.json`.
- **Archivos o modelos afectados:** `apps/web/src/scene/siteDetails.ts`, `apps/web/src/scene/siteDetails.test.ts`, `apps/web/src/scene/SiteAndEquipment.tsx`, `apps/web/e2e/__snapshots__/*-scene.png`.
- **Cómo se valida:** tests unitarios en `siteDetails.test.ts` (número de elementos, cotas dentro de las plataformas, cero solapes con viales), test e2e de 0 draw calls en reposo, `pnpm check:budget` y regresión visual en Linux.
- **ADR / enmienda de `PRODUCT.md`:** ninguna.

---

## Orden recomendado de ejecución

1. **Bloque rápido sin puerta (1 PR):** Propuestas **#1** (fecha en REData) y **#2** (móvil `390×844`). Cierran la última nota de la revisión independiente y mejoran la primera impresión para visitas desde LinkedIn.
2. **Realismo económico del despacho (1 PR con puerta de modelo):** Propuesta **#3** (coste de ciclado con fuente). Elimina alternancias ficticias al atardecer antes de comparar estrategias EMS o simular varios días seguidos.
3. **Salto de producto para el sector (2–3 PRs con puerta de alcance, esquema y modelo):** Propuesta **#4** (compartimentar en 4 áreas), seguida de **#5** (EMS reglas fijas vs predictivo D−1 vs óptimo teórico) y **#6** (histórico acumulativo en Supabase + descarga CSV/Parquet).
4. **Cierre del modelo anual y escena (cuando el autor apruebe):** Propuestas **#7** → **#8** → **#9** (arrastre real, auxiliares/térmica en el año y degradación a 10 años con fuente), y **#10** (puestas a tierra) en cualquier pasada visual posterior.
