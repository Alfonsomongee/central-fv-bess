# ADR 0020 — Un año real, a nivel de energía

- Estado: aceptada
- Fecha: 2026-12-12
- Relacionada: ADR 0002 (dimensionado BESS), ADR 0006 (MILP de arbitraje), ROADMAP actualización 2,
  VALIDATION §2.2.

## Contexto
El relato enseña un día extremo, y la sala de control enseña ayer, hoy y mañana. Falta la pregunta
natural de quien llega al balance del capítulo 5: «¿y en un año?». VALIDATION §2.2 pide además
publicar cuántos días la FV no puede recargar la batería, y eso exige un año entero.

El pipeline de un día (pvlib → MILP → PPC → pandapower en cada cuarto de hora) tarda unos 2 min por
día en el PC del autor: un año serían unas 12 h, demasiado para regenerarlo y comprobarlo en CI.

## Decisión
1. **Año real, no TMY.** Doce meses consecutivos, del `2025-12-01` al `2026-11-30`, con la
   meteorología horaria de Open-Meteo (mejor modelo disponible, ERA5 / IFS) y los precios OMIE de cada día. Todos esos días ya son
   de 15 minutos en OMIE. Un TMY no casa con precios reales: mezclaría el tiempo de un año con el
   mercado de otro. Los ficheros de entrada se guardan en `data/` con su `SOURCE.md`, igual que los
   del día publicado, para que el año sea reproducible sin red.
2. **Modelo de energía.** pvlib calcula la FV del año de una vez. Cada día local se despacha con el
   mismo MILP del relato (previsión perfecta de ese día). La energía de la batería al final de un
   día es la inicial del siguiente, pero el MILP no da valor a la energía que queda a medianoche:
   todos los días acaban en el SoC mínimo y el arrastre entre días no aporta nada. Así se
   infravalora, por ejemplo, cargar a precio bajo por la noche para descargar a la mañana
   siguiente. No hay flujo de cargas AC, PPC, reactiva, auxiliares ni modelo térmico del BESS:
   las pérdidas aguas abajo de los inversores y el consumo propio no se cuentan. Tarda unos 11 s.
3. **Contrafactual solo FV** con la misma regla que el día publicado: mismo límite en el POI y FV
   recortada a precio cero o negativo.
4. **Recarga diaria** (VALIDATION §2.2). Un día «no recarga» cuando la FV, limitada a la potencia
   de carga de la batería y con su rendimiento de carga, no llega a la energía útil
   (`E_nom · (SoC_max − SoC_min)`), sea cual sea el precio.
5. **Página `/un-ano`** en una columna, como `/como-esta-hecho`: siete cifras del año, cuatro
   gráficas diarias y una tabla mensual. No es un control de la barra superior; se llega desde el
   capítulo 5 y desde `/como-esta-hecho`.

## Resultado (registro `626708…`, tras ADR 0020 enmendada, ADR 0022 y ADR 0023)
- FV disponible: `324,413 GWh`. Entregada en el POI: `250,311 GWh` tras `4,086 GWh` de auxiliares del BESS.
- Descargada por la batería: `107,011 GWh`, `309,6` ciclos equivalentes (energía descargada en AC frente a la útil); `259` de `365` días arrastran carga más allá de medianoche.
- Temperatura máxima de celda LFP en el año: `32,47 °C` (`0` cuartos por encima del umbral de alarma de `45 °C`).
- Ingreso comparativo: `26,085 M€` (óptimo MILP, antes de `1,070 M€` de coste nocional de ciclado) frente a `21,777 M€` (EMS causal por reglas fijas, `+8,534 M€` sobre solo FV) y `13,243 M€` solo FV (`+12,842 M€` óptimo vs solo FV).
- Recorte: `55,48 GWh` con batería frente a `106,76 GWh` sin ella.
- `62` días en que la FV no puede recargar la batería, todos entre octubre y marzo; `121` días con algún precio negativo.
- Proyección a 10 años (ADR 0023): `SoH = 89,48 %` (`309,23 MWh` útiles tras `2.780,2 EFC` acumulados).

## Enmienda 2026-12-12 — Horizonte deslizante de 48 h, auxiliares y modelo térmico BESS
Por aprobación expresa del autor (propuestas #7 y #8 de `docs/PROPOSALS.md`), `engine/vega/sim/annual.py` incorpora:
1. **Horizonte deslizante de 48 h (`[d, d+1]`):** cada día `d` se optimiza sobre un horizonte de 48 h (solo 24 h en el último día) fijando únicamente los 96 cuartos del día `d` y manteniendo `e_final_min_mwh = E_min` en el cierre de la ventana, lo que permite arrastrar energía útil de días baratos/soleados al amanecer caro del día siguiente sin precios sombra arbitrarios.
2. **Auxiliares y modelo térmico paso a paso (`BessModel`):** sobre el despacho horario de cada día se ejecuta `BessModel.step` con `temp_air_c` de Open-Meteo, descontando `p_aux_mw` de `poi_export_mwh` y `revenue_eur` (en igualdad de criterio con el día del relato) y publicando `bess_aux_mwh`, `bess_temp_cell_max_c` y `bess_thermal_alarm_quarters`. Los cuatro coeficientes térmicos `bess.thermal_*` vuelven a figurar en `illustrative_parameters` del manifiesto anual.
3. **Proyección a 10 años (ADR 0023):** adjunta `degradation_10y` calculada a posteriori con NREL BLAST-Lite `Lfp_Gr_250AhPrismatic` sobre la serie anual real de SoC y temperatura de celda.

## Consecuencias y límites
- Las cifras del año siguen siendo una cota superior en mercado (previsión perfecta OMIE + sin pérdidas AC colectora/trafo aguas abajo de inversores, ni degradación acoplada dentro del MILP diario).
- Cambiar el registro obliga a regenerar `runs/year.json`: el test de frescura lo exige y no necesita red.
