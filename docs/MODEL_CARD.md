# Ficha del modelo (model card) — motor `vega`

Documento para quien vaya a fiarse (o no) de los resultados. Se actualiza con `/validate` en cada
cambio de modelo y antes de cada publicación.

## Qué es
Simulador de una planta híbrida FV + BESS **ficticia** (ADR 0001) con meteorología, precios y
normativa reales. Pensado para divulgación técnica y como demostración de ingeniería.

## Para qué sirve
Implementado y validado:
- Producción FV diaria a 15 min, pérdidas desglosadas (incluida baja irradiancia de Huld para c-Si a 25 °C, ADR 0018) y recorte por límite de acceso.
- Operación del BESS (SoC, auxiliares, térmica RC ilustrativa, degradación a 10 años NREL BLAST-Lite según ADR 0023) y del PPC en régimen cuasiestático.
- Despacho de arbitraje con coste de ciclado (`10,0 €/MWh` descargado, ADR 0022) y comparativa de EMS en sombra (*reglas fijas causales frente a MPC predictivo D−1 y óptimo teórico*, ADR 0024), en el día extremo (`2026-05-26`), en los días reales diarios (`/operacion`, ADR 0014/0015/0025) y en un año real continuo con horizonte deslizante de 48 h y auxiliares/térmica (`/historico`, ADR 0020 enmendada).
- Respuesta fasorial **RMS** en secuencia positiva del BESS ante pérdida brusca de generación en red
  equivalente (`ANDES 2.0.0`, `REGF2` grid-forming frente a `REGCP1 + REECA1` grid-following;
  ADR 0011, con red normal y débil SCR 1,6 según ADR 0019).

Previsto, todavía no implementado:
- Eventos RMS adicionales de salto de fase e isla (actualizaciones posteriores).
- Integración en backend de servicios de ajuste REE (`aFRR`, `mFRR`) e intradiario vía `e·sios`.

## Para qué no sirve
- Estudios de conexión reales, dimensionado contractual o decisiones de inversión.
- Fenómenos electromagnéticos (EMT): armónicos, interacción de control rápida, conmutación ni
  protecciones subciclo.
- Representar el comportamiento de un equipo comercial concreto.

## Modelos y herramientas
| Bloque | Herramienta / modelo | Versión | Estado |
|---|---|---|---|
| FV | pvlib (seguidor, Perez, infinite_sheds, IAM Martin-Ruiz, Faiman, PVWatts + clipping) | fijada en `uv.lock` | validada en parte (§2.1 seguidor, día claro, irradiancia anual y cadena sin término térmico vs PVGIS; rendimiento anual completo +3,6 % fuera de tolerancia tras el término de baja irradiancia de Huld, ADR 0018, ver abajo) |
| BESS | propio (SoC, RC térmico, auxiliares) + degradación LFP NREL BLAST-Lite (`Lfp_Gr_250AhPrismatic`, ADR 0023) | — | validada (§2.2 RTE, descarga y degradación 10 años ± 2 pp) |
| PPC | propio (`vega.ppc`): límite POI, carga solo desde FV, control Q/V por estatismo (ADR 0007); acoplado a pandapower | — | validada (§1 balance, límites y Q/V) |
| Red estática | pandapower (flujo de cargas, IEC 60909) con equivalente de Thévenin tras el POI (ADR 0007) | fijada en `uv.lock` | validada (§2.3) |
| Dinámica RMS | ANDES (`GENROU + TGOV1 + SEXS`, `REGF2 + PLL2` 50 Hz BESS GFM, `REGCP1 + REECA1 + PLL1` GFL, red de 3 barras con impedancia interna de planta; ADR 0011) | `andes 2.0.0` (fijada en `uv.lock`) | validada (§2.4 los 5 contrastes + estabilidad a 30 s) |
| Mercado / EMS | HiGHS vía `scipy.optimize.milp` (`10 €/MWh` ciclado, ADR 0022) + EMS en sombra (`vega.market.ems`, reglas fijas y MPC D−1, ADR 0024) | fijada en `uv.lock` | validada (§2.5 enumeración con coste de ciclado, EMS y recálculo `2026-05-26`) |

## Definiciones de los indicadores

- **Ciclos equivalentes** = energía descargada en AC / energía útil, con energía útil = `bess.energy_mwh`
  × (`bess.soc_max_pct` − `bess.soc_min_pct`) = `345,6 MWh`. Es la única definición del motor
  (`vega.bess.equivalent_full_cycles`): la usan el día, la comparativa de EMS, el año, la matriz de
  sensibilidad y el registro diario. El manifiesto de un día conserva `bess_equivalent_cycles`, que
  divide por la energía **nominal** (`384 MWh`), para no cambiar ficheros ya publicados;
  `bess_equivalent_cycles_usable` es el canónico. El mismo despacho del 2026-05-26 da `0,8443`
  sobre nominal y `0,9381` sobre útil. Las filas del registro diario llevan `cycle_basis: "usable"`.
- **Coste del error de previsión** = óptimo − MPC, en dos versiones: `forecast_error_cost_eur` compara
  ingresos brutos de mercado; `forecast_error_net_eur` resta además el ciclado que paga cada
  estrategia, que es lo que optimiza el MILP. El 2026-12-21 son `175,66 €` y `40,74 €`. Puede salir
  ligeramente negativo: el óptimo no ve el consumo de auxiliares y debe terminar el día con la carga
  de reserva, y el MPC puede acabar por debajo si no llega el sol previsto (`final_soc_pct`).
- **De dónde sale el ingreso añadido** (`added_value` de cada estrategia, ADR 0042) = venta desplazada
  − energía de carga a su precio de oportunidad + recorte evitado − auxiliares. Suma exacta, sin
  «otros», en la frontera del EMS (sin pérdidas de red). El 2026-05-26 el óptimo añade `45.195,26 €`:
  `45.911,47 €` de venta, `0 €` de carga (se cargó con precios ≤ 0), `0 €` por el recorte en el
  momento de evitarlo (`368,411 MWh` que se venden después) y `−716,21 €` de auxiliares.

- **Acierto de la previsión** (`history/forecast-skill.json`, ADR 0043): previsión D−1 contra energía
  disponible, antes de recortes. La mejora sobre la persistencia es `1 − RMSE(previsión) /
  RMSE(repetir el día anterior)` en las horas con sol. Con menos de 30 días es una muestra corta y no
  sostiene conclusiones. El 2026-12-22 hay 5 días: sesgo `−76,1 MWh`, MAE `87,7 MWh`, mejora `0,39`.

## Resultados de validación
| Apartado VALIDATION | Prueba | Resultado | Tolerancia | Fecha | Versión |
|---|---|---|---|---|---|
| §1 | Invariantes (red estática, FV, BESS, PPC, EMS y run publicado `2026-05-26`: balance P, conservación ΔE, SoC, límites POI y `|S|`, signos, determinismo, reproducibilidad ≤ 1e-9 relativo, control Q/V) | pasado (`balance ≤ 1,8e-17 pu` en run publicado; `ΔE ≤ 1e-6 MWh`; `|Q_POI − Q_ref| ≤ 1e-6 pu` en 10 puntos de red normal y débil) | 1e-6 pu / 1e-6 MWh / exacto | 2026-12-13 | `0.1.0` |
| §2.1 | Seguidor 1P (solsticios/equinoccios) + día claro `2026-05-26` vs Ineichen + anual vs PVGIS 5.3 (TMY de PVGIS, seguidor aislado monofacial; ADR 0007, ADR 0018) | pasado: seguidor `≤ 1e-12°`; día claro `0,50 %` en 07–17 h CEST (`1250,0 MWh` AC, `121,1 MWh` recorte, bifacial `7,1 %`); PVGIS: irradiancia en el plano `+0,48 %`, cadena sin términos térmico ni de baja irradiancia `+0,02 %`. **No cumple** el rendimiento anual completo: `+3,57 %` con el término de baja irradiancia de Huld c-Si (ADR 0018; `+4,33 %` sin él), ver Sesgos | ≤ 0,1° / ≤ 2 % núcleo claro / ≤ 3 % | 2026-12-12 | `0.1.0` |
| §2.2 | RTE AC-AC BESS, tiempo de descarga y degradación a 10 años (NREL BLAST-Lite `Lfp_Gr_250AhPrismatic`, `doi:10.1016/j.est.2023.109042`, ADR 0023) | pasado (`88,00 %` en ciclo completo a `96 MW`; descarga `95→5 %` = `3,377 h` sobre `384 MWh` nominales BOL; 1 ciclo/día 25 °C a 10 años: `89,17 %` SoH vs referencia exacta `±2 pp`) | ± 0,5 pp / exacto / ± 2 pp | 2026-12-13 | `0.1.0` |
| §2.2 | Año real a nivel de energía con horizonte 48 h + auxiliares/térmica + EMS reglas fijas (ADR 0020 enmendada, `test_annual_validation.py`) | pasado (balance diario con aux `≤ 3,5e-3 MWh`; balance anual con `(E_0 − E_fin)·η_dis` `≤ 1e-4` relativo; `4,086 GWh` aux; pico celda `32,47 °C` < `45 °C`; `259/365` días con arrastre nocturno; **62/365** días sin recarga FV completa; SoH año 10 = **`89,48 %`**) | 1e-4 relativo | 2026-12-13 | `0.1.0` |
| §2.3 | Flujo de cargas vs cálculo manual (3 puntos) + IEEE 9 barras + IEC 60909 POI a través de `Z_th` + tensión POI vs solución analítica de fuente tras `Z_th` (red normal y débil, 6 puntos) | pasado (`< 0,001 %` V y pérdidas; KCL `< 1e-8 pu`; `S''_k = 540 / 192 MVA` para SCR `4,5 / 1,6` calculado desde la impedancia del flujo de cargas; tensión POI dentro de `0,5 %`) | ≤ 0,5 % V, ≤ 2 % pérdidas | 2026-12-08 | `0.1.0` |
| §2.4 | Dinámica RMS ANDES `2.0.0` (`test_dynamics_validation.py`, 6 pruebas): (1) caso oficial `ieee14_solar.xlsx` cuantitativo (`f`, `V`, `P_FV`); (2) `GENCLS + TGOV1` vs ODE analítica de 2.º orden (`RoCoF_0` y `Δf_nadir`); (3) VSM `REGF2` vs 2.º orden + amortiguamiento medido en producción (`ζ ≥ 10 %` ET-GFM); (4) parámetros GFM en rangos REE ET-GFM (`x_Eff` terminales `0,25 ≤ 0,27 pu` y POI `0,397 ≤ 0,50 pu`); (5) paso a la mitad `5 ms → 2,5 ms` sobre `Δf_nadir` en GFM y GFL + estabilidad a `30 s` y estatismo estacionario | pasado: `ieee14_solar` `exit=0` (`60,00 Hz`, `35,0 MW`); `RoCoF` `0,71 %` y `Δf_nadir` `0,007 %` (`≤ 1 %`); VSM 2.º orden `≤ 5 %` y `REGF2` producción `ζ = 13,8 % ≥ 10 %` (extremos oscilatorios tras `t ≥ 1,1 s`); paso a la mitad **`0,00017 %`** (`≤ 0,1 %`); estabilidad a `30 s` (`V_POI ∈ [0,967, 1,002] pu`, estatismo estacionario `0,44 %` sobre `P_total` / `2,37 %` sobre `ΔP`) | ≤ 1 % / ≤ 5 % / ≤ 0,1 % | 2026-12-09 | `0.1.0` (`andes 2.0.0`) |
| §2.5 | Arbitraje MILP vs enumeración `3^6` (con coste de ciclado `0` y `10 €/MWh`), supresión de zigzag por debajo de `RTE + ciclado`, EMS en sombra (`test_ems.py`) y recálculo independiente del ingreso publicado `2026-05-26` | pasado (coincidencia exacta vs enumeración `3^6`; recálculo independiente de `56.653,29 €` sobre `p_poi_mw`: diferencia `< 0,5 %`; jerarquía `reglas ≤ óptimo` y `MPC ≤ óptimo`) | exacto / ≤ 0,5 % | 2026-12-13 | `0.1.0` |
| §2.5 | Desglose del ingreso añadido (ADR 0042, `test_added_value_validation.py`) | pasado (4 cuartos a mano; 6 días sintéticos y el 2026-05-26: las partidas suman al céntimo) | `1e-9 €` / exacto al céntimo | 2026-12-22 | `0.1.0` |
| §2.12 | Acierto de la previsión D−1 (ADR 0043, `test_forecast_skill_validation.py`) | pasado (dos días a mano, huecos, días de 23 y 25 h, 20 días aleatorios contra las fórmulas) | `1e-9` | 2026-12-22 | `0.1.0` |
| §2.13 | Irradiancia satelital de 10 min por cuartos de hora (ADR 0047, `test_native_satellite_validation.py`) | pasado (respuesta real del 21 al 23 de diciembre de 2026 y 20 series aleatorias: la energía de cada media hora se conserva; la media horaria de los valores de 10 min reproduce la respuesta horaria con `0,033 W/m²` de diferencia máxima; sin respuesta válida, el día es el del modo horario) | `1e-9` relativo / `≤ 0,1 W/m²` / exacto | 2026-12-23 | `1.2.0` |
| §2.7 | Ráster del año (`runs/year-raster.*`, ADR 0047, `test_year_raster_validation.py` y `vega verify`): los 35.040 cuartos cuantizados contra los 365 días de `year.json` | pasado (energía disponible, recortada, cargada y descargada, precio y SoC de cada día). Es otra forma de publicar el mismo año, no un modelo | `n · q/2 · 0,25 h + 0,0005` por día | 2026-12-24 | `0.1.0` |
| §2.15 | Programas de la portada (`runs/2026-05-26.hold-plans.json`, ADR 0049, `test_hold_plans_validation.py` y `vega verify`): guardar desde las 12:00 y vender desde cada cuarto de hora | pasado (la misma frontera da los `57.568,51 €` del óptimo del manifiesto; 49 programas dentro de `96 MW`, `120 MW` y límites de carga; ninguno supera al óptimo neto). Desde las 12:00: `5.598 €` sin batería, `45.032 €` soltando a las 20:45 y `5.386 €` sin soltar. Son otra frontera y otro periodo que los `56.653 €` del día | `≤ 0,05 €` / `≤ 1e-6` | 2026-12-29 | `1.2.0` |
| §2.8 | Escenario de recorte por restricciones (ADR 0029, `test_erni_validation.py`), con cifras de prueba: límite neutro = año base, calibración mensual, cotas diarias y propiedades | pasado (igualdad exacta sin límite; `%ERNI` reproducido `≤ 0,1 pp` en 12 meses; `0 ≤ R ≤ L`; exportación `≤` límite en cada cuarto). **Datos parciales** (`year_erni.json`, 2 de 12 boletines con cifra, sin contrastar con su PDF): en junio de 2026 la solo FV perdería 11,46 GWh y la batería rescata 5,21 GWh; en noviembre, 0,83 y 0,80 GWh | exacto / ≤ 0,1 pp / 1e-6 | 2026-12-14 | `0.1.0` |
| §2.9 | Hueco trifásico en el POI, GFL `REGCP1 + REECA1` (ADR 0030, `test_dip_validation.py`), SCR `4,5` y `1,6`, contra los requisitos de la Orden TED/749/2020 | pasado en RMS: `|I| ≤ 1,00 pu`, reactiva al `90 %` en `≤ 49,9 ms`, potencia al `95 %` `0,1 s` después de recuperar `0,85 pu`, paso a la mitad `≤ 0,02 %`. El GFM `REGF2` **no** pasa (sin limitador, unas `3 pu`): `xfail` estricto. No es ensayo de conformidad | ≤ 50 ms / banda +20 −10 % / ≤ 1 % | 2026-12-14 | `0.1.0` |
| §2.10 | Control de tensión (ADR 0031, `test_voltage_control_validation.py`): precios, penalizaciones y término fijo a mano, capacidad P-Q dentro de convertidores, transformadores y tensiones, lazo `Q(U)` y pérdidas contra pandapower | pasado |
| §2.6 | Activos 3D paramétricos (`tracker-1p`, `tracker-pile`, `tracker-drive`, `bess-container`, `bess-cutaway`, `bess-skid`, `mv-station`, `tr-30-220`, `substation-ais`, `substation-gis`, `ohl-tower-220kv`, `meteo-station`) + implantación `layout.json` (`test_layout_geometry.py` y `assets-src/blender/assets.test.ts`; ADR 0003 y 0012) | pasado (`gltf-validator` 0 errores en los 12 `.glb`, cajas envolventes `≤ 1 %` (la peor, `0,76 %`), huellas del modelo, su script y sus dimensiones; 4.380 seguidores, 20 bloques FV, 64 contenedores BESS sin solapes, línea `2,0 km`, frescura de `layout.json`, `registry.json` y `equipment.json`) | 0 errores / ≤ 1 % / exacto | 2026-12-24 | `0.2.0` |
| §2.11 | Contraste de entradas externas (ADR 0040, `data/validation/input_crosscheck.json`, `2025-12-01` a `2026-11-30`) | pasado: CAMS (`4.733` h, sesgo `−10,616 W/m²`, RMSE `70,356 W/m²`, `r = 0,9745`, ratio anual `0,9731`), AEMET `4410X` `MÉRIDA` (`364` d, sesgo `+0,081 °C`, RMSE `1,194 °C`, `r = 0,9911`, `0` campos ausentes) y ENTSO-E 17.1.G (`69.935` filas a `15 min`; `A04` `66,78 €/MWh`, `A05` `101,65 €/MWh`) | informativo | 2026-12-19 | `0.1.0` |

Cifras del run diario `2026-05-26` (resultado bajo las hipótesis de «Sesgos», con `10 €/MWh` de coste de ciclado según ADR 0022): `56.653 €` híbrida
(`56.653,29 €` brutos en manifiesto; `53.411,27 €` netos tras `3.242,02 €` de ciclado nocional) frente a `11.918 €` (`11.918,12 €`) del **contrafactual** solo
FV (`+375,35 %`), `324,2 MWh` desplazados con `141,69 €/MWh` de diferencial captado y `368,4 MWh` de
recorte evitado (en contorno EMS de energía sin red AC: reglas fijas `50.596 €` vs óptimo MILP `57.569 €` y solo FV `12.373 €`). Es una **cota superior de un día extremo**, no un resultado esperado.

Cifras del evento dinámico RMS `event-gfm-vs-gfl` (equivalente externo ilustrativo, disparo de
`120 MW` en `t = 1 s`, BESS inicial en `48,0 MW`): en grid-forming (`REGF2`) el BESS aporta
`+26,7 MW` (pico `74,7 MW`) y frena la frecuencia en `49,53 Hz` (`RoCoF −0,48 Hz/s`), frente a
`49,42 Hz` (`RoCoF −0,56 Hz/s`, `48,1 MW`) en grid-following (`REGCP1 + REECA1`), una mejora de
`+111 mHz` bajo los parámetros ilustrativos declarados.

## Parámetros ilustrativos que influyen en resultados publicados
Lista generada por `vega registry check --illustrative` (actualizada tras ADR 0023 y ADR 0024). Estado
actual: **80 parámetros `illustrative`** sobre 259 totales del registro (`7` intervienen en el run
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
- **Días reales con irradiancia de 10 min (ADR 0047)**: los cerrados antes de este cambio usan la horaria,
  que reparte cada hora con la forma del cielo claro y suaviza las nubes. Las rampas de unos y otros no
  son comparables; el manifiesto dice el paso (`satellite_resolution_min`). El 2026-12-22 la horaria da
  `490,27 MWh` y una rampa máxima de `29,1 MW` por cuarto; la de 10 min, `482,91 MWh` y `44,2 MW`.
- **Hueco de tensión (ADR 0030)**: falta con reactancia ilustrativa, sin protecciones y solo seguidor
  de red. La sobretensión tras el despeje (hasta `1,43 pu` con SCR `1,6`) no está validada, y el
  tiempo de respuesta de la reactiva queda a `0,1 ms` del límite con retardos ilustrativos.
- **Escenario de recorte ERNI (ADR 0029, datos parciales)**: es un contraste, no una conexión real. No
  hay perfil horario publicado: un límite de exportación igual en todos los cuartos del mes es
  `illustrative` y decide en qué horas cae el recorte y cuánto puede rescatar la batería; al aplicar
  las 24 horas frena también la descarga nocturna. El `%ERNI`
  es de toda la renovable del nudo y se aplica a una planta FV. El despacho conoce el límite, los
  precios y la FV: lo rescatado es una cota superior. El horizonte de 48 h cruza el cambio de mes,
  así que un mes sin límite puede mostrar una diferencia pequeña respecto al año base.
- **Año real (ADR 0020 enmendada)**: modelo de energía con horizonte deslizante de 48 h y auxiliares/térmica RC de `BessModel` (`4,086 GWh` aux., pico celda `32,47 °C`), sin flujo de cargas AC ni pérdidas aguas abajo de los inversores; las cifras del año (`26,08 M€` óptimo vs `21,78 M€` reglas fijas vs `13,24 M€` solo FV) incluyen proyección separada a 10 años (`SoH = 89,48 %`, `309,2 MWh`), sin reposición DC ni acoplamiento de degradación dentro del despacho diario.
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
- **Previsión perfecta en el despacho óptimo vs reglas causales / MPC D−1**: el MILP óptimo conoce de antemano precios y producción FV del día; su ingreso es una cota superior teórica. La comparativa `vega.market.ems` (ADR 0024) muestra el despacho causal con reglas fijas (`21,78 M€/año` frente a `26,08 M€/año`) y el coste del error de previsión solar en los días reales.
- **Coste de ciclado (`market.bess_cycle_cost_eur_per_mwh = 10,0 €/MWh`, ADR 0022)**: suprime las alternancias por diferenciales inferiores al desgaste estimado de celdas LFP (`324,2 MWh` desplazados en `2026-05-26`), con ingreso diario bruto publicado antes de descontar el coste nocional (`56.653 €` brutos / `53.411 €` netos). La capacidad dentro de cada día sigue evaluándose a inicio de vida (BOL), reservándose el envejecimiento a la proyección plurianual de ADR 0023 (`degradation_10y`).
- **Día extremo**: el `2026-05-26` es el mejor de 47 candidatos por diferencial (DAY_SELECTION), con
  16/16 cuartos centrales ≤ 0 €/MWh. El `+375,35 %` no es extrapolable a un año.
- **Contrafactual solo FV**: escenario no simulado como operación de la planta; misma red, BESS
  parado (sin P, sin Q y sin consumo de auxiliares) con sus transformadores energizados, y recorte
  total en cuartos con precio ≤ 0 (definición en el manifiesto). Se publica por paso (columnas
  `pv_only_*` del Parquet) y la web lo muestra en el comparador del paso 2 del recorrido y en la
  tendencia P POI de «Hoy». Los ingresos de ambos escenarios son brutos del mercado
  diario.
- **Energía desplazada frente a recorte evitado**: la batería carga `368,4 MWh`, que coinciden con los `368,4 MWh` de recorte evitado al desaparecer la micro-carga de `12,4 MWh` con precio positivo gracias al coste de ciclado de `10 €/MWh` (ADR 0022).
- **Carga «solo desde FV»**: se cumple en bornes de los convertidores, no en el punto de conexión. Cuando
  la batería se lleva toda la producción, las pérdidas de la red interna y los auxiliares se toman de la
  red: el `2026-05-26`, entre `0,60` y `2,60 MW` en los 54 cuartos con `p_poi_mw` negativa, noche incluida.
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
- **Control de tensión (ADR 0031)**: ingreso **potencial** bajo tensión de red y consigna
  ilustrativas (REE no las publica por nudo); con `±0,005 pu` en la tensión cambia entre un `13 %` y
  un `25 %`. El término fijo (más de la mitad en consigna en tiempo real) depende de leer la potencia
  instalada como `FV AC + BESS`. Cumplimiento perfecto, modelo horario, sin rampas ni tiempos de
  respuesta.
