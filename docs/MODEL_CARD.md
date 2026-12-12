# Ficha del modelo (model card) — motor `vega`

Documento para quien vaya a fiarse (o no) de los resultados. Se actualiza con `/validate` en cada
cambio de modelo y antes de cada publicación.

## Qué es
Simulador de una planta híbrida FV + BESS **ficticia** (ADR 0001) con meteorología, precios y
normativa reales. Pensado para divulgación técnica y como demostración de ingeniería.

## Para qué sirve
Implementado y validado (`v1.1`):
- Producción FV diaria a 15 min, pérdidas desglosadas (incluida baja irradiancia de Huld para c-Si a 25 °C, ADR 0018) y recorte por límite de acceso.
- Operación del BESS (SoC, auxiliares, térmica RC ilustrativa) y del PPC en régimen cuasiestático.
- Despacho de arbitraje con previsión perfecta contra precios reales de OMIE (cota superior), tanto en el día extremo (`2026-05-26`) como en los días reales diarios (`/sala-de-control`) y en un año real a nivel de energía con recuento de recarga diaria (`/un-ano`, ADR 0020).
- Respuesta fasorial **RMS** en secuencia positiva del BESS ante pérdida brusca de generación en red
  equivalente (`ANDES 2.0.0`, `REGF2` grid-forming frente a `REGCP1 + REECA1` grid-following;
  ADR 0011, con red normal y débil SCR 1,6 según ADR 0019).

Previsto, todavía no implementado:
- Degradación del BESS a 10 años (VALIDATION §2.2), auxiliares/térmica en el año y coste de ciclado en el MILP.
- Eventos RMS adicionales de hueco de tensión, salto de fase e isla (actualizaciones posteriores).

## Para qué no sirve
- Estudios de conexión reales, dimensionado contractual o decisiones de inversión.
- Fenómenos electromagnéticos (EMT): armónicos, interacción de control rápida, conmutación ni
  protecciones subciclo.
- Representar el comportamiento de un equipo comercial concreto.

## Modelos y herramientas
| Bloque | Herramienta / modelo | Versión | Estado |
|---|---|---|---|
| FV | pvlib (seguidor, Perez, infinite_sheds, IAM Martin-Ruiz, Faiman, PVWatts + clipping) | fijada en `uv.lock` | validada en parte (§2.1 seguidor, día claro, irradiancia anual y cadena sin término térmico vs PVGIS; rendimiento anual completo +3,6 % fuera de tolerancia tras el término de baja irradiancia de Huld, ADR 0018, ver abajo) |
| BESS | propio (SoC, RC térmico, auxiliares; degradación en act. 2) | — | validada (§2.2 RTE y descarga) |
| PPC | propio (`vega.ppc`): límite POI, carga solo desde FV, control Q/V por estatismo (ADR 0007); acoplado a pandapower | — | validada (§1 balance, límites y Q/V) |
| Red estática | pandapower (flujo de cargas, IEC 60909) con equivalente de Thévenin tras el POI (ADR 0007) | fijada en `uv.lock` | validada (§2.3) |
| Dinámica RMS | ANDES (`GENROU + TGOV1 + SEXS`, `REGF2 + PLL2` 50 Hz BESS GFM, `REGCP1 + REECA1 + PLL1` GFL, red de 3 barras con impedancia interna de planta; ADR 0011) | `andes 2.0.0` (fijada en `uv.lock`) | validada (§2.4 los 5 contrastes + estabilidad a 30 s) |
| Mercado | HiGHS vía `scipy.optimize.milp` (MILP arbitraje diario 15 min) | fijada en `uv.lock` | validada (§2.5 enumeración y recálculo `2026-05-26`) |

## Resultados de validación
| Apartado VALIDATION | Prueba | Resultado | Tolerancia | Fecha | Versión |
|---|---|---|---|---|---|
| §1 | Invariantes (red estática, FV, BESS, PPC y run publicado `2026-05-26`: balance P, conservación ΔE, SoC, límites POI y `|S|`, signos, determinismo, reproducibilidad ≤ 1e-9 relativo, control Q/V) | pasado (`balance ≤ 9,5e-17 pu` en run publicado; `ΔE ≤ 1e-6 MWh`; `|Q_POI − Q_ref| ≤ 1e-6 pu` en 10 puntos de red normal y débil) | 1e-6 pu / 1e-6 MWh / exacto | 2026-12-12 | `0.1.0` |
| §2.1 | Seguidor 1P (solsticios/equinoccios) + día claro `2026-05-26` vs Ineichen + anual vs PVGIS 5.3 (TMY de PVGIS, seguidor aislado monofacial; ADR 0007, ADR 0018) | pasado: seguidor `≤ 1e-12°`; día claro `0,50 %` en 07–17 h CEST (`1250,0 MWh` AC, `121,1 MWh` recorte, bifacial `7,1 %`); PVGIS: irradiancia en el plano `+0,48 %`, cadena sin términos térmico ni de baja irradiancia `+0,02 %`. **No cumple** el rendimiento anual completo: `+3,57 %` con el término de baja irradiancia de Huld c-Si (ADR 0018; `+4,33 %` sin él), ver Sesgos | ≤ 0,1° / ≤ 2 % núcleo claro / ≤ 3 % | 2026-12-12 | `0.1.0` |
| §2.2 | RTE AC-AC BESS y tiempo de descarga (degradación en act. futura) | pasado (`88,00 %` en ciclo completo a `96 MW`; descarga `95→5 %` = `3,377 h` sobre `384 MWh` nominales BOL) | ± 0,5 pp / exacto | 2026-12-07 | `0.0.0` |
| §2.2 | Año real a nivel de energía (ADR 0020, `test_annual_validation.py`): balance diario en el POI, límites de SoC, ingreso híbrido ≥ solo FV cada día, balance anual con el RTE y recuento de días sin recarga FV | pasado (balance diario `≤ 2,5e-3 MWh` por redondeo; balance anual `≤ 1e-4` relativo; **62 de 365 días** sin recarga FV completa de `345,6 MWh` útiles, todos entre octubre y marzo) | 1e-4 relativo | 2026-12-12 | `0.1.0` |
| §2.3 | Flujo de cargas vs cálculo manual (3 puntos) + IEEE 9 barras + IEC 60909 POI a través de `Z_th` + tensión POI vs solución analítica de fuente tras `Z_th` (red normal y débil, 6 puntos) | pasado (`< 0,001 %` V y pérdidas; KCL `< 1e-8 pu`; `S''_k = 540 / 192 MVA` para SCR `4,5 / 1,6` calculado desde la impedancia del flujo de cargas; tensión POI dentro de `0,5 %`) | ≤ 0,5 % V, ≤ 2 % pérdidas | 2026-12-08 | `0.1.0` |
| §2.4 | Dinámica RMS ANDES `2.0.0` (`test_dynamics_validation.py`, 6 pruebas): (1) caso oficial `ieee14_solar.xlsx` cuantitativo (`f`, `V`, `P_FV`); (2) `GENCLS + TGOV1` vs ODE analítica de 2.º orden (`RoCoF_0` y `Δf_nadir`); (3) VSM `REGF2` vs 2.º orden + amortiguamiento medido en producción (`ζ ≥ 10 %` ET-GFM); (4) parámetros GFM en rangos REE ET-GFM (`x_Eff` terminales `0,25 ≤ 0,27 pu` y POI `0,397 ≤ 0,50 pu`); (5) paso a la mitad `5 ms → 2,5 ms` sobre `Δf_nadir` en GFM y GFL + estabilidad a `30 s` y estatismo estacionario | pasado: `ieee14_solar` `exit=0` (`60,00 Hz`, `35,0 MW`); `RoCoF` `0,71 %` y `Δf_nadir` `0,007 %` (`≤ 1 %`); VSM 2.º orden `≤ 5 %` y `REGF2` producción `ζ = 13,8 % ≥ 10 %` (extremos oscilatorios tras `t ≥ 1,1 s`); paso a la mitad **`0,00017 %`** (`≤ 0,1 %`); estabilidad a `30 s` (`V_POI ∈ [0,967, 1,002] pu`, estatismo estacionario `0,44 %` sobre `P_total` / `2,37 %` sobre `ΔP`) | ≤ 1 % / ≤ 5 % / ≤ 0,1 % | 2026-12-09 | `0.1.0` (`andes 2.0.0`) |
| §2.5 | Arbitraje MILP vs enumeración `3^6` (6 h) + prohibición carga/descarga simultánea a precios negativos + recálculo independiente del ingreso publicado `2026-05-26` (solo Parquet + CSV de OMIE, sin código de `vega`) | pasado (coincidencia exacta vs enumeración `3^6`; recálculo independiente de `56.706,53 €` sobre `p_poi_mw`: diferencia `< 0,5 %`) | exacto / ≤ 0,5 % | 2026-12-12 | `0.1.0` |
| §2.6 | Activos 3D paramétricos (`tracker-1p`, `tracker-pile`, `bess-container`, `bess-cutaway`, `bess-skid`, `mv-station`, `tr-30-220`, `substation-ais`, `substation-gis`, `ohl-tower-220kv`, `meteo-station`) + implantación `layout.json` (`test_layout_geometry.py` y `assets-src/generators/assets.test.ts`; ADR 0012) | pasado (`gltf-validator` 0 errores en los 11 `.glb`, cajas envolventes `≤ 1 %`, determinismo byte a byte; 4.380 seguidores, 20 bloques FV, 64 contenedores BESS sin solapes, línea `2,0 km`, frescura de `layout.json`, `registry.json` y `equipment.json`) | 0 errores / ≤ 1 % / exacto | 2026-12-12 | `0.2.0` |

Cifras del run diario `2026-05-26` (resultado bajo las hipótesis de «Sesgos»): `56.707 €` híbrida
(`56.706,53 €` exacto en manifiesto) frente a `11.918 €` (`11.918,12 €`) del **contrafactual** solo
FV (`+375,8 %`), `335,1 MWh` desplazados con `137,53 €/MWh` de diferencial captado y `368,4 MWh` de
recorte evitado. Es una **cota superior de un día extremo**, no un resultado esperado.

Cifras del evento dinámico RMS `event-gfm-vs-gfl` (equivalente externo ilustrativo, disparo de
`120 MW` en `t = 1 s`, BESS inicial en `48,0 MW`): en grid-forming (`REGF2`) el BESS aporta
`+26,7 MW` (pico `74,7 MW`) y frena la frecuencia en `49,53 Hz` (`RoCoF −0,48 Hz/s`), frente a
`49,42 Hz` (`RoCoF −0,56 Hz/s`, `48,1 MW`) en grid-following (`REGCP1 + REECA1`), una mejora de
`+111 mHz` bajo los parámetros ilustrativos declarados.

## Parámetros ilustrativos que influyen en resultados publicados
Lista generada por `vega registry check --illustrative` (actualizada tras ADR 0012 y ADR 0018). Estado
actual: **80 parámetros `illustrative`** sobre 243 totales del registro (`7` intervienen en el run
diario `vega-launch-2026-05-26`, `41` en el evento RMS `event-gfm-vs-gfl` — con `2` compartidos en
ambos — y `34` solo en la escena 3D e implantación; `7 + 41 − 2 + 34 = 80`):
- Compartidos entre run diario y evento RMS (`2`):
  - `grid.scr_normal_ratio` (`4,5`) y `grid.x_over_r_ratio` (`10,0`) — equivalente de red de
    transporte ficticia en 220 kV.
- Solo en el run diario (`5`):
  - `grid.scr_weak_ratio` (`1,6`) — escenario de red débil en `vega.grid`.
  - `bess.thermal_time_constant_h` (`0,75 h`), `bess.thermal_rise_full_load_c` (`3,5 °C`),
    `bess.thermal_load_exponent_ratio` (`1,5`) y `bess.thermal_ambient_coupling_ratio` (`0,08`) —
    modelo térmico RC del BESS; solo determinan `bess_temp_cell_c`, no el despacho ni la energía.
- Solo en el evento dinámico RMS (`39` en `data/registry/dynamics.yaml`):
  - Equivalente síncrono externo `GENROU + TGOV1 + SEXS` (`dynamics.sys_equiv_*`, `25` parámetros),
    contingencia y despacho inicial (`dynamics.contingency_trip_mw`, `dynamics.bess_initial_power_mw`),
    lazos genéricos GFM `REGF2 + PLL2` (`dynamics.gfm_damping_dd_pu`, `dynamics.gfm_rf_pu`,
    `dynamics.gfm_plim_*`, `dynamics.gfm_pll_*`, `7` parámetros) y GFL `REGCP1 + REECA1 + PLL1`
    (`dynamics.gfl_*`, `5` parámetros).
- Solo en la escena 3D (`34`, fuera de los manifiestos de simulación):
  - `layout.*` (`7` parámetros de `data/registry/layout.yaml`) y `asset.*` (`27` parámetros de
    `data/registry/asset.yaml`, ADR 0012).

## Sesgos y riesgos conocidos
- **Año real (ADR 0020)**: modelo de energía, sin flujo de cargas AC ni pérdidas aguas abajo de
  los inversores, con previsión perfecta de cada día y sin degradación. Sobrestima la energía
  entregada y el ingreso; las cifras del año son una cota, no una previsión de negocio.
- **Módulo FV**: con el TOPCon del registro (−0,30 %/K en PVWatts) y el término de baja
  irradiancia de Huld para c-Si a 25 °C (ADR 0018), el rendimiento anual queda un +3,57 % por
  encima de PVGIS (antes +4,33 %); la irradiancia y el resto de la cadena coinciden con PVGIS
  (+0,48 % y +0,02 %). El resto de la diferencia es coherente con el coeficiente térmico del
  TOPCon (−0,30 %/K), que pierde menos con el calor que el c-Si genérico de PVGIS: esperable por
  tecnología, pero no aislado con un contraste propio. El test del rendimiento completo sigue `xfail(strict=True)`
  (ADR 0013). Ver ADR 0007, 0018 y OPEN_QUESTIONS.
- **Filas de seguidores**: `infinite_sheds` con GCR 0,38 resta un 12,9 % de irradiancia frontal
  anual frente a un seguidor aislado; la planta rinde `1.983 kWh/kWp·año` AC en el TMY de PVGIS.
  Pendiente de contraste con plantas reales.
- **Red débil**: con SCR 1,6 la planta no tiene régimen permanente a 120 MW sin aportar reactiva
  (punta de la curva P-V); el control Q/V la sostiene dentro de ±0,3·P_acceso.
- **Previsión perfecta**: el MILP conoce de antemano precios y producción FV del día; los ingresos
  son una cota superior, no un resultado de operación esperable.
- **Coste de ciclado nulo** (`market.bess_cycle_cost_eur_per_mwh = 0`) y **sin degradación**: el
  arbitraje no descuenta desgaste de celdas.
- **Día extremo**: el `2026-05-26` es el mejor de 47 candidatos por diferencial (DAY_SELECTION), con
  16/16 cuartos centrales ≤ 0 €/MWh. El `+375,8 %` no es extrapolable a un año.
- **Contrafactual solo FV**: escenario no simulado como operación de la planta; misma red, BESS
  parado (sin P, sin Q y sin consumo de auxiliares) con sus transformadores energizados, y recorte
  total en cuartos con precio ≤ 0 (definición en el manifiesto). Se publica por paso (columnas
  `pv_only_*` del Parquet) y la web lo muestra en el comparador de los capítulos 3 y 5 y en la
  tendencia P POI de la sala de control. Los ingresos de ambos escenarios son brutos del mercado
  diario.
- **Energía desplazada frente a recorte evitado**: la batería carga `380,8 MWh`, de los que
  `368,4 MWh` son recorte evitado; el resto (`12,4 MWh`) lo carga con precio positivo por la mañana
  para descargarlo poco después, arbitraje correcto bajo previsión perfecta.
- **Solo mercado diario** de OMIE: sin intradiario, servicios de balance ni mecanismo de capacidad.
- La bifacialidad nominal sobrestima la ganancia real; se usa un factor efectivo (ADR 0001).
- Red débil en el evento (ADR 0019): con SCR 1,6 el nadir apenas cambia (`49,530` frente a
  `49,534 Hz` en GFM), pero la tensión mínima en el POI cae a `0,949 pu` con GFM y a `0,914 pu`
  con GFL (`0,974` / `0,967 pu` con SCR 4,5).
- Los parámetros del equivalente de red (`dynamics.sys_equiv_*`, SCR) son ilustrativos y dominan la
  magnitud exacta del nadir de frecuencia; sirven para ilustrar la diferencia física entre GFM y GFL,
  no para certificar cumplimiento de red.
- Los modelos genéricos WECC/EPRI (`REGF2`, `REGCP1`, `REECA1`) representan comportamiento fasorial
  RMS típico, nunca modelos EMT ni cajas negras de fabricante.
