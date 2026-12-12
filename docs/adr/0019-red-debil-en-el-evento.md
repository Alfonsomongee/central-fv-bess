# ADR 0019 — La red débil en el capítulo del evento

- Estado: aceptada
- Fecha: 2026-12-12
- Relacionada: ADR 0011 (evento RMS GFM frente a GFL), ADR 0013 (validación de red), ROADMAP bloque 3.

## Contexto
El capítulo 6 enseña la misma pérdida de generación con el BESS en grid-forming (REGF2) y en
grid-following (REGCP1), sobre un equivalente de red con `grid.scr_normal_ratio` (4,5). El registro
ya define un escenario de red débil, `grid.scr_weak_ratio` (1,6), que la validación estática usa
(§2.3) pero que ningún resultado visible enseñaba. La hoja de ruta pide «misma falta con SCR 4,5 y
1,6».

## Decisión
1. **Un segundo artefacto de evento**, `event-weak-grid`, generado con
   `vega run event --grid weak`. Solo cambia el SCR del equivalente de Thevenin en el POI; la
   contingencia, los modelos, el paso y el resto de parámetros son los mismos. El manifiesto lista
   `grid.scr_weak_ratio` entre sus parámetros ilustrativos y la cadena de supuestos dice qué SCR usó.
2. **Control contextual en el capítulo 6**, «Red fuerte / Red débil», junto al selector GFM/GFL del
   panel del evento. Como el comparador de los capítulos 3 y 5, no es un control persistente de la
   vista principal (PRODUCT §3.2). Los SCR de las etiquetas se leen del registro.
3. **Un valor nuevo en el panel**: la tensión mínima en el POI con cada control, que es donde la red
   débil se nota.
4. **Validación** (VALIDATION §2.4): convergencia, paso a la mitad y orden físico (hueco de tensión
   más profundo con red débil; GFM menos profundo que GFL). No hay referencia publicada de valor.

## Resultado (ANDES 2.0.0, paso 5 ms)
| SCR | Control | Nadir | RoCoF | V_POI mín. | Pico BESS |
|---|---|---|---|---|---|
| 4,5 | GFM | 49,534 Hz | −0,484 Hz/s | 0,974 pu | 74,7 MW |
| 4,5 | GFL | 49,424 Hz | −0,556 Hz/s | 0,967 pu | 48,1 MW |
| 1,6 | GFM | 49,530 Hz | −0,499 Hz/s | 0,949 pu | 73,7 MW |
| 1,6 | GFL | 49,426 Hz | −0,556 Hz/s | 0,914 pu | 48,7 MW |

La frecuencia apenas cambia: la dicta la inercia del equivalente del sistema, no la impedancia del
POI. Lo que cambia es la tensión. Medido desde la tensión previa de cada caso (0,9975 pu con red
normal y 0,9918 pu con red débil), el hueco del GFL pasa de 0,030 a 0,078 pu, unas 2,6 veces más.
El GFM, que se comporta como fuente de tensión tras su reactancia, lo deja en 0,043 pu, algo más
de la mitad. En la ventana de 12 s del evento la tensión se recupera sin llegar a régimen (GFL a
0,967 pu al final): con red débil no se comprueban la estabilidad a 30 s ni el estatismo de
VALIDATION §2.4, solo el orden de los huecos.

## Consecuencias
- Un artefacto más que la CI comprueba fresco (`registry_hash` y KPIs deterministas).
- El texto del capítulo 6 no cambia: sus cifras salen del evento cargado.
- Límites: RMS en secuencia positiva, sin EMT; el SCR 1,6 es ilustrativo. Con redes aún más
  débiles, los modelos genéricos (sobre todo el PLL del GFL) pueden dejar de converger, y el
  resultado no se extrapola.
