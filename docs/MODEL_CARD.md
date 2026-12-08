# Ficha del modelo (model card) — motor `vega`

Documento para quien vaya a fiarse (o no) de los resultados. Se actualiza con `/validate` en cada
cambio de modelo y antes de cada publicación.

## Qué es
Simulador de una planta híbrida FV + BESS **ficticia** (ADR 0001) con meteorología, precios y
normativa reales. Pensado para divulgación técnica y como demostración de ingeniería.

## Para qué sirve
Implementado y validado (semana 1):
- Producción FV diaria a 15 min, pérdidas desglosadas y recorte por límite de acceso.
- Operación del BESS (SoC, auxiliares, térmica RC ilustrativa) y del PPC en régimen cuasiestático.
- Despacho de arbitraje con previsión perfecta contra precios reales de OMIE (cota superior).

Previsto, todavía no implementado:
- Producción FV anual (8760 h), degradación del BESS y recarga diaria (actualización 2).
- Respuesta RMS de la planta ante eventos de frecuencia, tensión, salto de fase e isla (semana 3,
  ANDES; ver §2.4).

## Para qué no sirve
- Estudios de conexión reales, dimensionado contractual o decisiones de inversión.
- Fenómenos electromagnéticos (EMT): armónicos, interacción de control rápida, conmutación.
- Representar el comportamiento de un equipo comercial concreto.

## Modelos y herramientas
| Bloque | Herramienta / modelo | Versión | Estado |
|---|---|---|---|
| FV | pvlib (seguidor, Perez, infinite_sheds, IAM Martin-Ruiz, Faiman, PVWatts + clipping) | fijada en `uv.lock` | validada en parte (§2.1 seguidor, día claro, irradiancia anual y cadena sin término térmico vs PVGIS; rendimiento anual completo +4,3 % fuera de tolerancia, ver abajo) |
| BESS | propio (SoC, RC térmico, auxiliares; degradación en act. 2) | — | validada (§2.2 RTE y descarga) |
| PPC | propio (`vega.ppc`): límite POI, carga solo desde FV, control Q/V por estatismo (ADR 0007); acoplado a pandapower (REPCA1 en semana 3) | — | validada (§1 balance, límites y Q/V) |
| Red estática | pandapower (flujo de cargas, IEC 60909) con equivalente de Thévenin tras el POI (ADR 0007) | fijada en `uv.lock` | validada (§2.3) |
| Dinámica RMS | ANDES: REGCA1/REECA1 (FV), REGF2 o REGCV1 (BESS GFM), REGCP1 (GFL) | fijada | pendiente |
| Mercado | HiGHS vía `scipy.optimize.milp` (MILP arbitraje diario 15 min) | fijada en `uv.lock` | validada (§2.5 enumeración y recálculo `2026-05-26`) |

## Resultados de validación
| Apartado VALIDATION | Prueba | Resultado | Tolerancia | Fecha | Versión |
|---|---|---|---|---|---|
| §1 | Invariantes (red estática, FV, BESS, PPC y run publicado `2026-05-26`: balance P, conservación ΔE, SoC, límites POI y `|S|`, signos, determinismo, reproducibilidad ≤ 1e-9 relativo, control Q/V) | pasado (`balance ≤ 9,5e-17 pu` en run publicado; `ΔE ≤ 1e-6 MWh`; `|Q_POI − Q_ref| ≤ 1e-6 pu` en 10 puntos de red normal y débil) | 1e-6 pu / 1e-6 MWh / exacto | 2026-12-08 | `0.1.0` |
| §2.1 | Seguidor 1P (solsticios/equinoccios) + día claro `2026-05-26` vs Ineichen + anual vs PVGIS 5.3 (TMY de PVGIS, seguidor aislado monofacial; ADR 0007) | pasado: seguidor `≤ 1e-12°`; día claro `0,50 %` en 07–17 h CEST (`1258,1 MWh` AC, `121,5 MWh` recorte, bifacial `7,1 %`); PVGIS: irradiancia en el plano `+0,5 %`, cadena sin término térmico `+0,02 %`. **No cumple** el rendimiento anual completo: `+4,3 %` (modelo de módulo, ver Sesgos) | ≤ 0,1° / ≤ 2 % núcleo claro / ≤ 3 % | 2026-12-08 | `0.1.0` |
| §2.2 | RTE AC-AC BESS y tiempo de descarga (recarga anual y degradación en act. 2) | pasado (`88,00 %` en ciclo completo a `96 MW`; descarga `95→5 %` = `3,377 h` sobre `384 MWh` nominales BOL) | ± 0,5 pp / exacto | 2026-12-07 | `0.0.0` |
| §2.3 | Flujo de cargas vs cálculo manual (3 puntos) + IEEE 9 barras + IEC 60909 POI a través de `Z_th` + tensión POI vs solución analítica de fuente tras `Z_th` (red normal y débil, 6 puntos) | pasado (`< 0,001 %` V y pérdidas; KCL `< 1e-8 pu`; `S''_k = 540 / 192 MVA` para SCR `4,5 / 1,6` calculado desde la impedancia del flujo de cargas; tensión POI dentro de `0,5 %`) | ≤ 0,5 % V, ≤ 2 % pérdidas | 2026-12-08 | `0.1.0` |
| §2.4 | RoCoF inicial vs analítico | — | ≤ 1 % | — | — |
| §2.5 | Arbitraje MILP vs enumeración `3^6` (6 h) + prohibición carga/descarga simultánea a precios negativos + recálculo independiente del ingreso publicado `2026-05-26` (solo Parquet + CSV de OMIE, sin código de `vega`) | pasado (coincidencia exacta vs enumeración `3^6`; recálculo independiente de `57.525,76 €` sobre `p_poi_mw`: diferencia `< 0,5 %`) | exacto / ≤ 0,5 % | 2026-12-08 | `0.1.0` |
| §2.6 | Activos 3D paramétricos (`tracker-1p.glb`, `tracker-pile.glb`, `bess-container.glb`) + implantación `layout.json` (`test_layout_geometry.py` y `assets-src/generators/assets.test.ts`) | pasado (`gltf-validator` 0 errores, bounding box `≤ 4,8e-8` relativo, determinismo byte a byte; 4.380 seguidores, 20 bloques FV, 64 contenedores BESS sin solapes, línea `2,0 km`, frescura de `layout.json`, `registry.json` y `equipment.json`) | 0 errores / ≤ 1 % / exacto | 2026-12-08 | `0.2.0` |

Cifras del run `2026-05-26` (no son una prueba de validación, sino un resultado bajo las hipótesis
de «Sesgos»): `57.525,76 €` híbrida frente a `12.734,91 €` del **contrafactual** solo FV
(`+351,7 %`), `335,8 MWh` desplazados con `137,31 €/MWh` de diferencial captado y `368,4 MWh` de
recorte evitado. Es una **cota superior de un día extremo**, no un resultado esperado.

## Parámetros ilustrativos que influyen en resultados publicados
Lista generada por `vega registry check --illustrative` (rellenar en cada publicación). Estado
actual (cierre semana 2): **18 parámetros `illustrative`** en el registro (`7` intervienen en el
run `vega-launch-2026-05-26`; `11` solo en la escena 3D e implantación):
- En el run (`7`):
  - `grid.scr_normal_ratio` (`4,5`), `grid.scr_weak_ratio` (`1,6`) y `grid.x_over_r_ratio` (`10,0`) —
    equivalente de red de transporte ficticia en 220 kV (se mantienen `illustrative` de forma explícita).
  - `bess.thermal_time_constant_h` (`0,75 h`), `bess.thermal_rise_full_load_c` (`3,5 °C`),
    `bess.thermal_load_exponent_ratio` (`1,5`) y `bess.thermal_ambient_coupling_ratio` (`0,08`) —
    modelo térmico RC del BESS; solo determinan `bess_temp_cell_c`, no el despacho ni la energía.
- Solo en la escena 3D (`11`, fuera del manifiesto del run):
  - `layout.*` (`7` parámetros de `data/registry/layout.yaml`: separación de columnas, vial interno, retranqueo de vallado, separación de contenedores/bloques BESS, huella de subestación).
  - `asset.*` (`4` parámetros de `data/registry/asset.yaml`: espesor de módulo, tubo de torsión, sección y paso de hincados).

## Sesgos y riesgos conocidos
- **Módulo FV**: con el TOPCon del registro (−0,30 %/K, PVWatts sin pérdida por baja irradiancia)
  el rendimiento anual queda un +4,3 % por encima de PVGIS (c-Si genérico); la irradiancia y el
  resto de la cadena coinciden con PVGIS (+0,5 % y +0,02 %). Ver ADR 0007 y OPEN_QUESTIONS.
- **Filas de seguidores**: `infinite_sheds` con GCR 0,38 resta un 12,9 % de irradiancia frontal
  anual frente a un seguidor aislado; la planta rinde `2.003 kWh/kWp·año` AC en el TMY de PVGIS.
  Pendiente de contraste con plantas reales.
- **Red débil**: con SCR 1,6 la planta no tiene régimen permanente a 120 MW sin aportar reactiva
  (punta de la curva P-V); el control Q/V la sostiene dentro de ±0,3·P_acceso.
- **Previsión perfecta**: el MILP conoce de antemano precios y producción FV del día; los ingresos
  son una cota superior, no un resultado de operación esperable.
- **Coste de ciclado nulo** (`market.bess_cycle_cost_eur_per_mwh = 0`) y **sin degradación**: el
  arbitraje no descuenta desgaste de celdas.
- **Día extremo**: el `2026-05-26` es el mejor de 47 candidatos por diferencial (DAY_SELECTION), con
  16/16 cuartos centrales ≤ 0 €/MWh. El `+352 %` no es extrapolable a un año.
- **Contrafactual solo FV**: escenario no simulado como operación real; misma red, BESS
  desconectado y recorte total en cuartos con precio ≤ 0 (definición en el manifiesto).
- **Solo mercado diario** de OMIE: sin intradiario, servicios de balance ni mecanismo de capacidad.
- La bifacialidad nominal sobrestima la ganancia real; se usa un factor efectivo (ADR 0001).
- Los parámetros de red (H del sistema, SCR) son ilustrativos y dominan los resultados dinámicos.
- Los modelos genéricos WECC representan comportamiento típico, no el de un fabricante.
