# Inventario de lo que hay detrás — Vega del Guadiana

> Licencia: CC BY 4.0 · Medición tomada el `2026-12-19` sobre `main` (`566c90a`), `live-runs` (`generated_utc: 2026-12-19T17:43:54Z`) y GitHub Actions (`Alfonsomongee/central-fv-bess`). Todas las cifras están medidas directamente en el código, artefactos y API de GitHub.

## 1. Fuentes de datos externas

| Fuente | Endpoint real en el código | Fichero y líneas | Dato que trae | Resolución y frecuencia | Licencia y atribución (`docs/DATA_LICENSES.md`) | Desde cuándo se consulta |
|---|---|---|---|---|---|---|
| **OMIE (mercado diario)** | `https://www.omie.es/es/file-download?parents=marginalpdbc&filename=marginalpdbc_{ymd}.1` | `engine/vega/data/omie.py:22-24,98-105` | Precio marginal diario zona España y Portugal (€/MWh) | 15 min (92/96/100 cuartos/día DST); descarga fija en `data/market/` y en cada ejecución de `daily-run.yml` | Aviso legal OMIE: uso libre citando «Fuente: OMIE (https://www.omie.es/)» | `2026-12-07` (`data/market/SOURCE.md`) |
| **Open-Meteo Historical (ERA5/IFS)** | `https://archive-api.open-meteo.com/v1/archive` | `engine/vega/data/weather.py:22,96-112` | GHI, DNI, DHI (`W/m²`), `temperature_2m` (`°C`), `wind_speed_10m` (`m/s`), altitud | Horaria UTC (indexada por `t − 1 h`); descarga bajo demanda (`select-day`, `annual --prepare`) | CC BY 4.0 (datos) + Copernicus C3S; API gratuito solo uso no comercial (< 10.000 pet./día). Atribución Open-Meteo + C3S | `2026-12-07` (`data/weather/SOURCE.md`) |
| **Open-Meteo Satellite Radiation (EUMETSAT)** | `https://satellite-api.open-meteo.com/v1/archive` (`models=satellite_radiation_seamless`) | `engine/vega/data/live_weather.py:41-42,215-260` | GHI, DNI y DHI observados por satélite (`W/m²`) para ayer y horas cerradas de hoy | Horaria UTC; consultado en cada ejecución de `daily-run.yml` (sin caché para `today`) | Datos CC BY 4.0 (Open-Meteo); texto específico EUMETSAT pendiente de localizar (`OPEN_QUESTIONS.md`) | `2026-12-10` (ADR 0014, PR `#53`) |
| **Open-Meteo Forecast** | `https://api.open-meteo.com/v1/forecast` | `engine/vega/data/live_weather.py:43,214-253` | Temperatura, viento e irradiancia prevista (horas futuras de hoy y día de mañana) | Horaria UTC; consultado en cada ejecución de `daily-run.yml` | Datos CC BY 4.0; API gratuito no comercial | `2026-12-10` (ADR 0014, PR `#53`) |
| **Red Eléctrica (REData)** | `https://apidatos.ree.es/es/datos/demanda/demanda-tiempo-real?start_date={date}T00:00&end_date={date}T23:59&time_trunc=hour` | `apps/web/src/data/redata.ts:20,43-50` | Demanda peninsular real, prevista y programada (MW) | Muestras cada 5 min promediadas a 15 min; consulta directa del navegador en `/operacion` (refresco cada 5 min en `today`) | Aviso legal REE: informativa y no comercial; nada se almacena en git ni `live-runs`. «Fuente: Red Eléctrica (REData)» + fecha/hora | `2026-12-12` (ADR 0016, PR `#58`) |
| **PVGIS 5.3 (JRC)** | `https://re.jrc.ec.europa.eu/api/v5_3/seriescalc` (y TMY/PVcalc fijados en `data/weather/pvgis/`) | `engine/vega/data/pvgis_multiyear.py:45,81-108` | GHI y rendimiento horario de seguidor 1 eje `2005–2023` (`166.536` horas, PVGIS-SARAH3) y TMY | Horaria; descarga reproducible bajo demanda (`vega validation interannual --prepare`) | Uso libre sin restricciones; «Data and calculations based on PVGIS – © European Union, Joint Research Centre» | `2026-12-08` (TMY/PVcalc, PR `#15`) y `2026-12-16` (`seriescalc`, PR `#120`) |
| **BOE (normativa y anuncios BOE-B)** | `https://www.boe.es/buscar/act.php?id=BOE-A-...` y `https://www.boe.es/boe/dias/.../BOE-B-...pdf` | `data/registry/*.yaml`, `data/references/boe_projects.yaml`, `scripts/check_vigencia.py` | Textos consolidados de normativa eléctrica (9 disposiciones) y 13 proyectos reales FV+BESS (9 anuncios) | Verificación inicial + comprobación semanal automática de enlaces y vigencia (`link-check.yml`, `vigencia.yml`) | Licencia reutilización BOE (comercial y no comercial); «Basado en datos de la Agencia Estatal Boletín Oficial del Estado» | `2026-12-07` (T6, PR `#8`) y `2026-12-16` (`BOE-B`, PR `#106`/`#108`) |
| **AEMET OpenData (contraste)** | `https://opendata.aemet.es/opendata/api/valores/climatologicos/...` | `engine/vega/data/aemet.py:38-43,89-109` | Temperatura diaria estación `4410X` Mérida (`228 m`, `364` días `2025-12` a `2026-11`) | Diaria (tramos `≤ 31` días); contraste manual en `validate_weather_inputs.py` | Nota legal AEMET; solo métricas agregadas en `data/validation/input_crosscheck.json` | `2026-12-19` (descarga real PR `#143`; cliente PR `#126`) |
| **CAMS Solar Radiation (Copernicus ADS)** | `https://ads.atmosphere.copernicus.eu/api` (`cams-solar-radiation-timeseries`) | `engine/vega/data/cams_radiation.py:31-36,88-108` | Irradiancia satelital GHI/DHI/BNI (`4.733` horas con sol, `2025-12` a `2026-11`) | 15 min UTC; contraste manual en `validate_weather_inputs.py` | CC BY (`doi:10.24381/5cab0912`); solo métricas agregadas en `input_crosscheck.json` | `2026-12-19` (descarga real PR `#143`; cliente PR `#126`) |
| **ENTSO-E Transparency Platform (17.1.G)** | `https://web-api.tp.entsoe.eu/api` (`documentType=A85`, `10YES-REE------0`) | `engine/vega/data/entsoe.py:36-40,151-176` | Precios de desbalance de España (`69.935` filas a 15 min, categorías `A04` y `A05`) | 15 min UTC; contraste manual en `validate_weather_inputs.py` | CC BY 4.0 (ítem #27 lista reutilización); solo resumen estadístico en `input_crosscheck.json` | `2026-12-17` (PR `#133`; cliente PR `#126`) |
| **ESIOS (boletines ERNI, parcial)** | `api.esios.ree.es/documents/{id}` (descarga manual; 403 automático) | `data/market/SOURCE.md:25-45`, `engine/vega/sim/erni.py` | `%ERNI` mensual del nudo `MERIDA 220 kV` (2/12 meses con cifra; sin publicar en la web) | Mensual; retenido como `pending` hasta contrastar PDFs | Aviso legal REE (informativo, no comercial); excluido del paquete Zenodo | `2026-12-14` (ADR 0029, PR `#74`/`#77`) |

*(Nota: la web consume los resultados de `live-runs` desde `https://raw.githubusercontent.com/Alfonsomongee/central-fv-bess/live-runs/` en `apps/web/src/data/live.ts:13-15` y el registro diario desde Supabase PostgREST con respaldo estático en `live-runs/history/daily-ledger.json` en `apps/web/src/data/ledger.ts:172-228`.)*

## 2. Ejecución automática (`daily-run.yml` y rama `live-runs`)

Medición directa con `gh api repos/Alfonsomongee/central-fv-bess/actions/workflows/daily-run.yml/runs` el `2026-12-19`:

- **Programación configurada:** `.github/workflows/daily-run.yml:14` (`cron: "25 * * * *"`, cada hora al minuto 25, más `workflow_dispatch`). Nota operativa real: la cola gratuita de GitHub Actions espacia los disparos programados de cron y ha ejecutado el flujo entre 3 y 5 veces diarias en los últimos días.
- **Ejecuciones totales:** **`25`** (primera: `2026-12-10T15:22:52Z`, última: `2026-12-19T17:43:28Z`).
- **Tasa de éxito:** **`22 / 25` (`88,0 %`)**.
  - Los 3 fallos registrados están diagnosticados: `1` `ReadTimeout` (30 s) de `api.open-meteo.com` el `2026-12-11T12:27:12Z` (run `48782492937`, origen del PR `#57` de reintentos y tolerancia a fallos por día) y `2` `NameError: name 'tempfile' is not defined` el `2026-12-17` (`00:20Z` y `06:07Z`, runs `49940305507` y `49989275758`, tras el PR `#119`, corregidos ese mismo día).
- **Duración media (ejecuciones en verde):** **`242,7 s`** (`4 min 3 s`; mínimo `102,0 s`, máximo `387,0 s`).
- **Artefactos publicados en `live-runs` (`23` ficheros activos):**
  - `index.json`, `README.md`, `observed.{parquet,manifest.json}`, `today.{parquet,manifest.json}`, `scheduled.{parquet,manifest.json}`;
  - `history/daily-ledger.{json,csv}` (sincronizado opcionalmente a la tabla `daily_ledger` de Supabase);
  - `history/days/YYYY-MM-DD.parquet` (`7` días observados acumulados: `2026-12-12` a `2026-12-18`; se compactan al cierre de mes en `history/months/YYYY-MM.parquet`, ADR 0037);
  - `history/forecasts/YYYY-MM-DD.json` (`6` previsiones D−1 archivadas: `2026-12-15` a `2026-12-20`, con `pv_model_hash`).
- **Días reales calculados en total:**
  - **`8` días** en `live-runs/history/daily-ledger.json` (`2026-12-12` a `2026-12-18` observados + `2026-12-19` hoy en curso) más `2026-12-20` programado (`9` fechas distintas en `live-runs`);
  - **`365` días reales** del año continuo `2025-12-01` a `2026-11-30` en `apps/web/public/runs/year.json`;
  - **`1` día extremo** de referencia (`2026-05-26`) seleccionado sobre `93` días evaluados (`2026-03-21` a `2026-06-21`).

## 3. Modelos y librerías con referencia bibliográfica

Versiones fijadas en `engine/uv.lock` y citas verificadas en `data/bibliography/references.yaml` (`48` obras: `46 ok`, `1 secondary` — `iec-60909-0-2016` —, `1 missing` — `epri-gfm-memo` —).

| Librería / bloque | Qué calcula en `engine/vega` | Referencias bibliográficas citadas (`references.yaml`) |
|---|---|---|
| **`pvlib 0.16.1`** | Seguidor 1P con backtracking (`singleaxis`), transposición difusa (`perez`), sombreado y ganancia bifacial (`infinite_sheds`), cielo claro (`ineichen`), IAM (`martin_ruiz`), temperatura de célula (`faiman`), potencia DC (`pvwatts_dc`) y pérdida por baja irradiancia (`huld`). | Lorenzo et al. (2011) `10.1002/pip.1085`; Anderson & Mikofski (2020) `10.2172/1660126`; Perez et al. (1990) `10.1016/0038-092X(90)90055-H`; Mikofski et al. (2019) `10.1109/PVSC40753.2019.8980572`; Ineichen & Perez (2002) `10.1016/S0038-092X(02)00045-2`; Martín & Ruiz (2001) `10.1016/S0927-0248(00)00408-6`; Faiman (2008) `10.1002/pip.813`; Dobos (2014) `10.2172/1158421`; Huld et al. (2011) `10.1016/j.solmat.2011.07.026`. |
| **`pandapower 3.5.6`** | Flujo de cargas AC cuasiestático de toda la planta + equivalente de Thévenin en 220 kV (`runpp`) y cortocircuito trifásico IEC 60909 (`calc_sc`). | Thurner et al. (2018) `10.1109/TPWRS.2018.2829021`; Thurner & Braun (2018) `arXiv:1802.01502`; IEC 60909-0:2016 (fuente secundaria). |
| **HiGHS vía `scipy.optimize.milp` (`scipy 1.16.3`)** | Optimización MILP de arbitraje en mercado diario OMIE (24 h y horizonte deslizante 48 h) con coste de ciclado (`10 €/MWh`), límite POI y restricción binaria de no carga/descarga simultánea. | Huangfu & Hall (2018) `10.1007/s12532-017-0130-5`; SciPy 1.16 `scipy.optimize.milp`. |
| **`ANDES 2.0.0`** (extra opcional `vega[dynamics]`) | Dinámica fasorial RMS en secuencia positiva (`Δt = 5 ms` y `1 ms`): contingencia de pérdida de generación (`REGF2` GFM frente a `REGCP1 + REECA1` GFL sobre equivalente `GENROU + TGOV1 + SEXS`) y hueco trifásico GFL (Orden TED/749/2020). Nunca EMT. | Cui et al. (2021) `10.1109/TPWRS.2020.3017019`; REE ET-GFM (nov. 2025, 33 págs.); Orden TED/749/2020 (`BOE-A-2020-8965`). |
| **Degradación LFP (NREL BLAST-Lite)** | Proyección calendario + ciclado a 10 años (`Lfp_Gr_250AhPrismatic`, `SoH` año 10 = `89,48 %`). | Gasper et al. (2023) `10.1016/j.est.2023.109042`; Safari & Delacourt (2011) `10.1149/1.3567007`; commit `fdd0c77` de `NatLabRockies/BLAST-Lite`. |
| **Modelos propios documentados en ADR** | Balance BESS, auxiliares y térmica RC (`vega.bess`), PPC híbrido y control Q/V (`vega.ppc`), EMS sombra reglas fijas / MPC D−1 (`vega.market.ems`), recorte ERNI y liquidación P.O. 7.4/14.4. | ADRs `0005`, `0007`, `0020`, `0022`, `0024`, `0029`, `0031`. |

## 4. Registro de parámetros

Medición sobre `apps/web/public/registry/registry.json` (`14` ficheros en `data/registry/`, `registry_hash: aee977ee8b4923f5da24cf0be15d4fc7a5d7150c07a67c59bb92342b3b6db8f6`):

| Tipo (`kind`) | Total | Con `source` | Con `source_url` | Con `cites` | Con `locator` | `verified: true` | Regla automática (`vega registry check`) |
|---|---:|---:|---:|---:|---:|---:|---|
| `normative` | 34 | 34 | 34 | 34 | 34 | **34 (100 %)** | Exige URL consolidada BOE (con ancla si aplica), cita en bibliografía, localizador y verificación. |
| `market` | 22 | 22 | 22 | 22 | 22 | **22 (100 %)** | Exige URL, cita en bibliografía, localizador y verificación. |
| `design` | 123 | 123 | 0 | 0 | 0 | 0 | Exige `decided_in` (ADR existente en `docs/adr/`) o `source_url`. |
| `illustrative` | 80 | 80 | 0 | 0 | 0 | 0 | Prohibido `verified: true`; exige `rationale` explícito y se lista en los manifiestos de cada run. |
| **Total registro** | **259** | **259** | **56** | **56** | **56** | **56** | `100 %` de los normativos y de mercado verificados (`56/56`). |

*(Además, fuera de `data/registry/` con el mismo formato existen `52` parámetros en `data/regulation/po74.yaml` y `data/dynamics/dip_ted749.yaml` — `37` `normative` verificados, `6` `design`, `9` `illustrative` — y `13` proyectos reales de hibridación verificados en `data/references/boe_projects.yaml`.)*

**Ejemplos verificados:**
- **Normativo (BOE):** `poi.reactive_q_over_p_min_ratio = 0,3` → Orden TED/749/2020 (`BOE-A-2020-8965`), localizador `Anexo I, apartado 2.3.2.1, Figuras 10 y 11 (págs. 62426–62428)`, URL consolidada con ancla `https://www.boe.es/buscar/act.php?id=BOE-A-2020-8965#ai`, `verified: true` (`2026-12-07`). Otro ejemplo: `poi.hybrid_limit_timer_s = 30 s` → RD 1064/2026 (`BOE-A-2026-24926`), `Anexo V y Anexo II, apartado 1.1.1`, `https://www.boe.es/buscar/act.php?id=BOE-A-2026-24926#av`.
- **Mercado:** `references.san_servan_bess_energy_mwh = 160,0 MWh` → anuncio público `BOE-B-2026-34144` (ALM HIB San Serván 2020, Mérida), `BOE núm. 260 de 20-10-2026, pág. 55438, apartado g)`, `https://www.boe.es/boe/dias/2026/10/20/pdfs/BOE-B-2026-34144.pdf`, `verified: true`; y `bess.deg_lfp_p1_ratio = 83700` → NREL BLAST-Lite (`NatLabRockies/BLAST-Lite` commit `fdd0c77`, líneas 96–109, Gasper et al. 2023), `verified: true`.

## 5. Validación, pruebas y comprobaciones automáticas

Medición directa sobre la última ejecución en verde de CI en `main` (run `50509891758`, commit `566c90a`, `2026-12-19T16:16:08Z`):

| Bloque de verificación | Conteo medido en CI | Qué cubre |
|---|---:|---|
| **Motor Python (`pytest` Linux y Windows)** | **`372` passed + `2` xfailed** (`374` total, `40` ficheros, `11` de validación) | Invariantes (`hypothesis`, balance `≤ 1,8e-17 pu`), FV vs Ineichen/PVGIS (`+0,48 %` POA, `+0,02 %` sin térmico, `+3,57 %` completo `xfail`), BESS RTE/BLAST-Lite (`±2 pp`), pandapower IEEE 9 barras/Thévenin/IEC 60909 (`< 0,001 %`), ANDES RMS (`RoCoF 0,71 %`, paso a la mitad `0,00017 %`), MILP vs enumeración `3^6`, ERNI, hueco TED/749 (`49,9 ms ≤ 50 ms`; GFM sin limitador `xfail`), P.O. 7.4 y coherencia de artefactos. |
| **Web y paquetes (`Vitest`)** | **`359` passed** (`303` `apps/web` + `33` `assets-src` + `16` `ui-tokens` + `7` `units`) | Store temporal, parsers Parquet/JSON, i18n ES/EN (guarda de claves idénticas), flujos de relato, `SourcePanel`, `gltf-validator` (`0` errores en `11` `.glb`), determinismo geométrico y tokens WCAG. |
| **Navegador E2E y regresión visual (`Playwright` CI)** | **`103` passed** (`43` visual + `16` resiliencia + `4` SEO + `20` rendimiento + `11` UI/responsive + `9` a11y teclado) | Capturas de referencia Linux, presupuesto de controles (`≤ 5` `[data-control]`), `404` real, `ErrorBoundary`, `CLS ≤ 0,1`, `LCP ≤ 2,5 s`, móvil `390×844` sin desbordamiento, foco con `Escape`. *(En local además: `audit.spec.ts` `60/60`, `prelaunch.spec.ts` `20/20`, `tour.spec.ts` `17/17`, `fps.spec.ts` `60,0 fps`.)* |
| **Total tests en verde por PR** | **`834` passed (`+ 2` xfailed documentados)** | Ejecutados en los 5 jobs de `.github/workflows/ci.yml` (`web`, `visual`, `engine`, `engine-windows`, `data`). |
| **Contraste externo real (ADR 0040, `input_crosscheck.json`)** | **3/3 fuentes verificadas** | CAMS ADS (`4.733` h con sol, sesgo `−10,616 W/m²`, RMSE `70,356 W/m²`, `r = 0,9745`, ratio anual `0,9731`); AEMET `4410X` Mérida (`364` d, sesgo `+0,081 °C`, RMSE `1,194 °C`, `r = 0,9911`); ENTSO-E 17.1.G (`69.935` filas a 15 min). |
| **Comprobaciones estáticas y periódicas** | 8 guardas automáticas | `check-no-domain-literals.mjs` (`0` en `179` ficheros web) + `test_no_domain_literals.py`; `check_citations.py` (`0` en `63` ficheros del motor); `check-contrast.mjs` (`57/57` WCAG AA); `check-budget.mjs` (`172,1/475 kB` entrada, `527,9/540 kB` todas las rutas, `88,0/120 kB` `.woff2`); `mypy --strict` (`69` ficheros); `ruff`; `link-check.yml` (lunes `06:17 UTC`); `vigencia.yml` (martes `06:47 UTC`, contrato `radar-normativo/vigencia` v1). |

## 6. Traza completa de una cifra protagonista (`56.653 €`)

Cadena verificable extremo a extremo de los ingresos brutos del día extremo (`2026-05-26`, previsión perfecta):

1. **Interfaz web:** `https://web-ekwi.vercel.app/` (portada) y `https://web-ekwi.vercel.app/planta?paso=4` muestran **`56.653 €`** (junto a `11.918 €` sin batería y `+44.735 €`). Al pulsar «Fuentes de estas cifras», `apps/web/src/story/SourcePanel.tsx` resuelve el identificador `kpi:hybrid_revenue_eur`.
2. **Artefacto publicado:** `apps/web/public/runs/2026-05-26.manifest.json` → `kpis.hybrid_revenue_eur: 56653.29`, sellado con `registry_hash: aee977ee8b4923f5da24cf0be15d4fc7a5d7150c07a67c59bb92342b3b6db8f6`.
3. **Mapa de trazabilidad fijado a commit:** `apps/web/public/runs/trace.json` → `figures["kpi:hybrid_revenue_eur"]` (fijado al commit `d93323f242bef8975dd01c298fcc7e091fa0be3e`, con `20` cifras trazadas).
4. **Código del motor (enlaces permanentes a línea exacta):**
   - `simulate_day`: `https://github.com/Alfonsomongee/central-fv-bess/blob/d93323f242bef8975dd01c298fcc7e091fa0be3e/engine/vega/sim/launch_day.py#L90-L449` (línea `415`: `"hybrid_revenue_eur": round(rev_cum_eur, 2)`).
   - `optimize_arbitrage`: `https://github.com/Alfonsomongee/central-fv-bess/blob/d93323f242bef8975dd01c298fcc7e091fa0be3e/engine/vega/market/arbitrage.py#L101-L281`.
5. **Parámetros del registro consultados (`market.*`, `bess.*`, `pv.*`, `poi.*`):** p. ej. `bess.power_mw = 96 MW`, `bess.energy_mwh = 384 MWh`, `market.bess_cycle_cost_eur_per_mwh = 10,0 €/MWh` (ADR 0022), `poi.access_capacity_mw = 120 MW`, y requisito normativo `poi.reactive_q_over_p_min_ratio = 0,3` (`BOE-A-2020-8965#ai`, Anexo I §2.3.2.1).
6. **Fuentes primarias y referencias:**
   - Precios OMIE: `data/market/omie_2026-05-26.csv` (`marginalpdbc_20260526.1`, `https://www.omie.es/es/file-access-list`; fila 58 `14:00` local = `−0,39 €/MWh`, fila 90 `22:00` local = `167,20 €/MWh`).
   - Meteorología Open-Meteo (ERA5 / C3S): `data/weather/open_meteo_merida_2026-05-26.csv` (`https://open-meteo.com/`, Hersbach et al. 2020 `doi:10.1002/qj.3803`; fila 16 `14:00` local = `984,0 W/m²`).
   - Optimizador HiGHS: SciPy `1.16` `scipy.optimize.milp` y Huangfu & Hall (2018) `doi:10.1007/s12532-017-0130-5`.
