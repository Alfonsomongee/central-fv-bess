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
| FV | pvlib (seguidor, Perez, infinite_sheds, Faiman, PVWatts + clipping) | fijada en `uv.lock` | validada (§2.1 día claro y seguidor) |
| BESS | propio (SoC, RC térmico, auxiliares; degradación en act. 2) | — | validada (§2.2 RTE y descarga) |
| PPC | propio (`vega.ppc`) acoplado a pandapower (REPCA1 en semana 3) | — | validada (§1 balance y límites) |
| Red estática | pandapower (flujo de cargas, IEC 60909) | fijada en `uv.lock` | validada (§2.3) |
| Dinámica RMS | ANDES: REGCA1/REECA1 (FV), REGF2 o REGCV1 (BESS GFM), REGCP1 (GFL) | fijada | pendiente |
| Mercado | HiGHS vía `scipy.optimize.milp` (MILP arbitraje diario 15 min) | fijada en `uv.lock` | validada (§2.5 enumeración y recálculo `2026-05-26`) |

## Resultados de validación
| Apartado VALIDATION | Prueba | Resultado | Tolerancia | Fecha | Versión |
|---|---|---|---|---|---|
| §1 | Invariantes (red estática, FV, BESS, PPC y run publicado `2026-05-26`: balance P, conservación ΔE, SoC, límites POI y `|S|`, signos, determinismo) | pasado (`balance ≤ 4,74e-17 pu` en run publicado; `ΔE ≤ 1e-6 MWh`; 85 casos `hypothesis`) | 1e-6 pu / 1e-6 MWh / exacto | 2026-12-07 | `0.0.0` |
| §2.1 | Seguidor 1P (solsticios/equinoccios) + día claro `2026-05-26` vs Ineichen (anual PVGIS en act. 2) | pasado (seguidor `≤ 1e-12°`; día claro `0,57 %` en 07–17 h CEST, `1264,7 MWh` AC, `126,6 MWh` recorte, ganancia bifacial `7,1 %`) | ≤ 0,1° / ≤ 2 % núcleo claro | 2026-12-07 | `0.0.0` |
| §2.2 | RTE AC-AC BESS y tiempo de descarga (recarga anual y degradación en act. 2) | pasado (`88,00 %` en ciclo completo a `96 MW`; descarga `95→5 %` = `3,377 h` sobre `384 MWh` nominales BOL) | ± 0,5 pp / exacto | 2026-12-07 | `0.0.0` |
| §2.3 | Flujo de cargas vs cálculo manual (3 puntos) + IEEE 9 barras + IEC 60909 POI | pasado (`< 0,001 %` V y pérdidas; KCL `< 1e-8 pu`; `S''_k = 540 / 192 MVA` para SCR `4,5 / 1,6`) | ≤ 0,5 % V, ≤ 2 % pérdidas | 2026-12-07 | `0.0.0` |
| §2.4 | RoCoF inicial vs analítico | — | ≤ 1 % | — | — |
| §2.5 | Arbitraje MILP vs enumeración `3^6` (6 h) + prohibición carga/descarga simultánea a precios negativos + recálculo independiente del ingreso publicado `2026-05-26` (solo Parquet + CSV de OMIE, sin código de `vega`) | pasado (coincidencia exacta vs enumeración `3^6`; recálculo independiente de `57.951,34 €` sobre `p_poi_mw`: diferencia `< 0,5 %`) | exacto / ≤ 0,5 % | 2026-12-08 | `0.1.0` |

Cifras del run `2026-05-26` (no son una prueba de validación, sino un resultado bajo las hipótesis
de «Sesgos»): `57.951,34 €` híbrida frente a `13.161,62 €` del **contrafactual** solo FV
(`+340,3 %`), `336,1 MWh` desplazados con `137,21 €/MWh` de diferencial captado y `368,4 MWh` de
recorte evitado. Es una **cota superior de un día extremo**, no un resultado esperado.

## Parámetros ilustrativos que influyen en resultados publicados
Lista generada por `vega registry check --illustrative` (rellenar en cada publicación). Estado
actual (cierre semana 1, run `vega-launch-2026-05-26`): **7 parámetros `illustrative`**:
- `grid.scr_normal_ratio` (`4,5`), `grid.scr_weak_ratio` (`1,6`) y `grid.x_over_r_ratio` (`10,0`) —
  equivalente de red de transporte ficticia en 220 kV (se mantienen `illustrative` de forma explícita).
- `bess.thermal_time_constant_h` (`0,75 h`), `bess.thermal_rise_full_load_c` (`3,5 °C`),
  `bess.thermal_load_exponent_ratio` (`1,5`) y `bess.thermal_ambient_coupling_ratio` (`0,08`) —
  modelo térmico RC del BESS; solo determinan `bess_temp_cell_c`, no el despacho ni la energía.

## Sesgos y riesgos conocidos
- **Previsión perfecta**: el MILP conoce de antemano precios y producción FV del día; los ingresos
  son una cota superior, no un resultado de operación esperable.
- **Coste de ciclado nulo** (`market.bess_cycle_cost_eur_per_mwh = 0`) y **sin degradación**: el
  arbitraje no descuenta desgaste de celdas.
- **Día extremo**: el `2026-05-26` es el mejor de 47 candidatos por diferencial (DAY_SELECTION), con
  16/16 cuartos centrales ≤ 0 €/MWh. El `+340 %` no es extrapolable a un año.
- **Contrafactual solo FV**: escenario no simulado como operación real; misma red, BESS
  desconectado y recorte total en cuartos con precio ≤ 0 (definición en el manifiesto).
- **Solo mercado diario** de OMIE: sin intradiario, servicios de balance ni mecanismo de capacidad.
- La bifacialidad nominal sobrestima la ganancia real; se usa un factor efectivo (ADR 0001).
- Los parámetros de red (H del sistema, SCR) son ilustrativos y dominan los resultados dinámicos.
- Los modelos genéricos WECC representan comportamiento típico, no el de un fabricante.
