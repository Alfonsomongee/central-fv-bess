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

## Resultado (registro `dbfe5d…`, tras ADR 0018)
- FV disponible: 324,4 GWh. Entregada en el POI: 254,4 GWh.
- Descargada por la batería: 111,3 GWh, 322 ciclos equivalentes (energía descargada en AC frente
  a la útil; medidos en energía almacenada serían unos 343).
- Ingreso: 26,09 M€ con batería frente a 13,24 M€ solo FV (+12,85 M€).
- Recorte: 54,8 GWh con batería frente a 106,8 GWh sin ella.
- 62 días en que la FV no puede recargar la batería, todos entre octubre y marzo.
- 121 días con algún precio negativo.

## Consecuencias y límites
- Las cifras del año son una cota superior: hay previsión perfecta, no hay pérdidas AC de planta
  ni degradación, y son ingresos brutos del mercado diario. La página lo dice antes de las cifras.
- La degradación a 10 años (VALIDATION §2.2) sigue pendiente: necesita una referencia publicada.
- Cambiar el registro obliga a regenerar `runs/year.json`: el test de frescura lo exige. Son 11 s
  y no necesitan red.
