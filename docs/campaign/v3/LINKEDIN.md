# Serie de LinkedIn · campaña v3

> **Sustituida por la campaña v4** ([`../v4/LINKEDIN.md`](../v4/LINKEDIN.md)): las imágenes y el vídeo de esta enseñan la web anterior.

Siete publicaciones en cuatro semanas, martes y jueves a las 08:30 (hora peninsular), desde el
martes 12 de enero de 2027. Cada texto se pega tal cual (≤ 1.300 caracteres, sin etiquetas). Las
imágenes son PNG 4:5 de 2160 × 2700 en `dist/campaign/v3/posts/final/` (se regeneran con los
scripts de `scripts/campaign/v3/`, ver `ENTREGA.md`). Cifras verificadas el 21/12/2026 contra los
artefactos publicados (`apps/web/public/runs`, `registry`, `validation`).

Antes del Post 1: fusionar `feat/campaign-launch` en `main` (con el PDF ya versionado en
`docs/campaign/v3/`) para que el enlace al PDF del primer comentario funcione.

| # | Fecha | Tema | Adjuntos |
|---:|---|---|---|
| 1 | mar 12/01/2027 | Lanzamiento | `dist/campaign/v3/vega_lanzamiento_4x5.mp4` |
| 2 | jue 14/01/2027 | La presentación | `dist/campaign/v3/vega_presentacion.pdf` (documento) |
| 3 | mar 19/01/2027 | El día extremo | `P3_1_sin_bateria.png`, `P3_2_con_bateria.png`, `P3_3_dia.png` |
| 4 | jue 21/01/2027 | El año | `P4_1_precio_capturado.png`, `P4_2_matriz.png`, `P4_3_historico.png` |
| 5 | mar 26/01/2027 | Operación diaria | `P5_1_operacion.png`, `P5_2_ems.png` |
| 6 | jue 28/01/2027 | Trazabilidad y validación | `P6_1_registro.png`, `P6_2_validacion.png` |
| 7 | mar 02/02/2027 | Dinámica de red y límites | `P7_1_anexo.png`, `P7_2_limites.png` |

---

## Post 1 · Lanzamiento · martes 12 de enero de 2027, 08:30

Adjunto: vídeo nativo `dist/campaign/v3/vega_lanzamiento_4x5.mp4` (sin subtítulos; título del
vídeo en LinkedIn: «Vega del Guadiana»).

```text
He publicado Vega del Guadiana, un simulador híbrido auditable de una planta fotovoltaica con batería en Mérida (Badajoz).

La planta es ficticia: 162 MWp de fotovoltaica, una batería de 96 MW / 384 MWh y un acceso de 120 MW en 220 kV. Los datos y los cálculos son reales: meteorología de Open-Meteo, precios de OMIE y normativa del BOE.

El 26 de mayo de 2026, a las 14:00, el mercado diario pagó −0,39 €/MWh. Sin batería, la planta tendría que recortar 120 MW; con batería guarda 96 MW y los entrega por la noche, con el precio hasta 167,20 €/MWh. Ese día ingresa 56.653 € con batería y 11.918 € sin ella: ingresos brutos de un día extremo, con previsión perfecta.

Repetido día a día durante un año real (diciembre de 2025 a noviembre de 2026), la batería añade 12.842.092 € brutos y sube el precio medio cobrado por MWh de 60,84 € a 104,21 €.

Cada parámetro sale de un registro de 259 con su fuente y su estado de verificación. Con el año tipo de PVGIS, el rendimiento anual del modelo queda un 3,57 % por encima del de PVGIS, fuera de la tolerancia del 3 %: se publica como límite abierto. La dinámica de red es fasorial (RMS), no EMT.

El código, los datos propios y el método están publicados con licencia abierta; los datos de terceros, con la suya. Enlaces en el primer comentario.
```

Primer comentario:

```text
Web: https://web-ekwi.vercel.app
Presentación (PDF, 12 páginas): https://github.com/Alfonsomongee/central-fv-bess/blob/main/docs/campaign/v3/vega_presentacion.pdf
Código y datos: https://github.com/Alfonsomongee/central-fv-bess
Cita: https://doi.org/10.5281/zenodo.25417452
```

---

## Post 2 · La presentación · jueves 14 de enero de 2027, 08:30

Adjunto: documento nativo `dist/campaign/v3/vega_presentacion.pdf`, título «Vega del Guadiana ·
Presentación del proyecto».

```text
La presentación completa de Vega del Guadiana, en 12 páginas: la planta, un día extremo, el año, el precio capturado, los tamaños de batería, la operación diaria, cómo está hecho, la trazabilidad, la validación, la dinámica de red y los límites.

Algunas cifras que no caben en el vídeo:

- En el año simulado hubo 121 días con algún precio negativo. En 4.298 de los 35.040 cuartos de hora el precio fue cero o negativo.
- La batería hace 309,6 ciclos equivalentes al año. Tras diez años de ese uso conservaría el 89,48 % de su capacidad (modelo BLAST-Lite de NREL).
- Con reglas fijas en lugar del despacho óptimo, la planta con batería ingresa 21.776.788 € en el año, frente a 26.084.997 €.
- Ante la pérdida repentina de 120 MW de generación, la frecuencia baja hasta 49,53 Hz si la batería forma la red y hasta 49,42 Hz si solo la sigue (simulación RMS con un equivalente de red ilustrativo).

La planta es ficticia y los ingresos son brutos del mercado diario, calculados con previsión perfecta. Cada página indica el artefacto del que sale cada cifra.

La web, en el primer comentario.
```

Primer comentario:

```text
https://web-ekwi.vercel.app
```

---

## Post 3 · El día extremo · martes 19 de enero de 2027, 08:30

Adjuntos, en este orden: `P3_1_sin_bateria.png`, `P3_2_con_bateria.png`, `P3_3_dia.png`.

```text
Por qué el recorrido de Vega del Guadiana es el 26 de mayo de 2026.

El día no se eligió a mano. Antes de descargar los datos se fijó el criterio: un día despejado de la primavera de 2026, con precio igual o inferior a cero en las cuatro horas centrales y el mayor diferencial entre la tarde y el mediodía. El script lo concreta así: del 21 de marzo al 21 de junio, los 16 cuartos de 12:00 a 16:00 a cero o menos; al menos el 90 % de la irradiancia de cielo claro, sin ninguna hora de 10:00 a 17:00 por debajo del 80 %; y el mayor salto entre el precio máximo de 19:00 a 23:00 y la media del mediodía. Cumplieron 47 días y ganó el 26 de mayo.

A las 14:00 la fotovoltaica podría entregar 120 MW y el precio es −0,39 €/MWh. Sin batería, verter no compensa y se recortan los 120 MW. Con batería se guardan 96 MW y solo se recortan 24. Por la noche la batería entrega 270 MWh, con el precio hasta 167,20 €/MWh.

Resultado: 56.653 € con batería y 11.918 € sin ella. Es una cota superior: un día extremo, con previsión perfecta y sin descontar el coste de ciclado (3.242 € ese día). No se extrapola a un año; el año tiene su propio cálculo.

La regla, el código y los candidatos están en el repositorio (docs/DAY_SELECTION.md).
```

Primer comentario:

```text
https://web-ekwi.vercel.app/planta?paso=2
Nota: la pestaña «El día del recorrido» de /operacion usa el balance del motor EMS, sin pérdidas de red (57.569 € y 12.373 €), y el histórico arrastra la carga de la noche anterior (66.379 €). El recorrido es la referencia: 56.653 € y 11.918 €.
```

---

## Post 4 · El año · jueves 21 de enero de 2027, 08:30

Adjuntos, en este orden: `P4_1_precio_capturado.png`, `P4_2_matriz.png`, `P4_3_historico.png`.

```text
Un año real con la misma planta: de diciembre de 2025 a noviembre de 2026, con los precios de OMIE y el tiempo de cada día.

La fotovoltaica vende cuando hay sol, que es cuando el precio cae. Sin batería, cada MWh vendido se cobra de media a 60,84 €, el 67,6 % de la media del mercado (90,00 €/MWh). Con batería, a 104,21 €, porque desplaza energía a las horas caras.

Tres cifras menos visibles:

- La batería tiene 346 MWh útiles. En 62 días del año la fotovoltaica sola no llega a recargarla, ni cargando a plena potencia en todas las horas de sol.
- Tras diez años de este uso conservaría el 89,48 % de su capacidad.
- Con la misma fotovoltaica y el mismo acceso, una batería de 30 MW y 1 h añadiría 1,1 millones de euros al año; la de esta planta, 96 MW y 4 h, 12,8; una de 120 MW y 6 h, 21,3.

La matriz no descuenta inversión, mantenimiento ni ciclado, así que no dice qué tamaño es más rentable. Todas las cifras son ingresos brutos del mercado diario con previsión perfecta.
```

Primer comentario:

```text
https://web-ekwi.vercel.app/historico
```

---

## Post 5 · Operación diaria · martes 26 de enero de 2027, 08:30

Adjuntos, en este orden: `P5_1_operacion.png`, `P5_2_ems.png` (capturas del 21/12/2026).

```text
Además del día y del año, Vega del Guadiana se recalcula cada día.

Un proceso automático toma la irradiancia observada por satélite, la previsión meteorológica y los precios publicados de OMIE, y recalcula ayer, hoy y mañana. La sala de control compara tres formas de operar la misma batería con la fotovoltaica sola: reglas fijas por umbral de precio, control predictivo con la previsión del día anterior y el óptimo a posteriori con la irradiancia observada. Al lado, la demanda peninsular que publica Red Eléctrica.

Un día de invierno muestra el otro extremo del 26 de mayo. El 21 de diciembre de 2026 no hubo ningún cuarto de hora con precio cero o negativo: el mínimo fue 106,93 €/MWh y el máximo, 170,69 €/MWh. Ese día ninguna estrategia con batería superó a la fotovoltaica sola: el control predictivo quedó 443 € por debajo y el óptimo a posteriori, 436 €. La referencia sin batería no paga el consumo de los auxiliares de la batería, y ese día el diferencial de precios no lo cubrió.

Las capturas son de ese día. La web muestra ayer y hoy, y mañana en cuanto OMIE publica sus precios.
```

Primer comentario:

```text
https://web-ekwi.vercel.app/operacion
```

---

## Post 6 · Trazabilidad y validación · jueves 28 de enero de 2027, 08:30

Adjuntos, en este orden: `P6_1_registro.png`, `P6_2_validacion.png`.

```text
Cómo se comprueba cada cifra de Vega del Guadiana.

Todos los parámetros del modelo salen de un registro de 259: 123 de diseño, 34 normativos, 22 de mercado y 80 ilustrativos. Cada uno lleva su tipo, su fuente y su estado de verificación; 56 están verificados contra su fuente primaria. Las normas publicadas en el BOE se comprueban allí: por ejemplo, la reactiva mínima en el punto de conexión, 0,3 de Q/Pmáx, de la Orden TED/749/2020. Otros 21 valores normativos vienen de la propuesta de Red Eléctrica para grid-forming, aún no vinculante. Los 80 valores sin fuente se marcan como ilustrativos en el registro y en la interfaz.

Los modelos se contrastan con referencias externas. Frente a PVGIS 5.3, la irradiancia en el plano difiere un +0,48 % y el rendimiento sin efectos térmicos, un +0,02 %. Con el año tipo de PVGIS, el rendimiento anual completo queda un +3,57 % por encima, fuera de la tolerancia del 3 %, y se publica como límite abierto.

También se contrastan los datos de entrada: la irradiancia frente a CAMS (correlación horaria de 0,975) y la temperatura frente a la estación de AEMET en Mérida (correlación diaria de 0,991).

Cada equipo de la escena abre una ficha con sus parámetros y la fuente de cada uno, o su marca de ilustrativo.
```

Primer comentario:

```text
https://web-ekwi.vercel.app/como-esta-hecho
```

---

## Post 7 · Dinámica de red y límites · martes 2 de febrero de 2027, 08:30

Adjuntos, en este orden: `P7_1_anexo.png`, `P7_2_limites.png`.

```text
Un anexo de Vega del Guadiana simula la pérdida repentina de 120 MW de generación en la red, con la batería entregando 48 MW.

Si la batería forma la red (grid-forming), responde al instante: su potencia sube hasta 74,7 MW y la frecuencia baja hasta 49,53 Hz. Si solo la sigue (grid-following), apenas cambia y la frecuencia baja hasta 49,42 Hz. En una red débil (SCR 1,6) el resultado es parecido: 49,53 Hz frente a 49,43 Hz.

Es una simulación fasorial (RMS) con ANDES y modelos genéricos, no una simulación de transitorios electromagnéticos. El equivalente de red y la pérdida de generación son ilustrativos: no tienen fuente verificada, y la web lo indica junto a cada lectura.

Con esta publicación termina la serie. Los límites del simulador están declarados: planta ficticia, previsión perfecta, ingresos brutos del mercado diario, dinámica RMS y 80 parámetros ilustrativos. El código, los datos propios y el método están publicados con licencia abierta, con las instrucciones para recalcular el día publicado; los datos de terceros conservan su licencia.
```

Primer comentario:

```text
https://web-ekwi.vercel.app/planta?anexo=red
```
