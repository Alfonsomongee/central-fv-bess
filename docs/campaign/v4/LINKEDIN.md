# Paquete de LinkedIn · campaña v4

Sustituye a la campaña v3, que enseña la web anterior. Cifras tomadas de `apps/web/public/runs`, `registry` y `validation`.

| Pieza | Archivo | Uso |
|---|---|---|
| Vídeo | `dist/campaign/v4/vega_web_4x5.mp4` | Publicación 1 |
| Portada del vídeo | `dist/campaign/v4/portada_video.png` | Miniatura |
| Presentación | `docs/campaign/v4/vega_presentacion.pdf` | Publicación 2, como documento |

## Locución (ElevenLabs)

Audio usado: `media/campaign/v4/vo_es.mp3`. La duración de cada plano (`scripts/campaign/v4/guion.json`) sale de sus pausas.

```text
¿Cuánto más gana una planta solar por tener una batería? Vega del Guadiana lo calcula con una planta ficticia en Mérida, y con el tiempo y los precios reales de cada día.

A las dos de la tarde del veintiséis de mayo, el mercado paga menos de cero. La batería se lleva noventa y seis megavatios que no compensa vender.

Sin batería, esa energía se pierde. Lo rojo es la potencia que la planta tendría que recortar: el campo entero.

Por la noche, el precio sube a ciento sesenta y siete euros el megavatio hora, y la batería vende lo que guardó.

Ese día ingresa cincuenta y seis mil seiscientos euros, en lugar de once mil novecientos. Es un día extremo, y el cálculo supone previsión perfecta.

La web también calcula la planta de hoy, con el sol que ve el satélite, la previsión y los precios publicados. Y compara cuánto gana la batería con reglas fijas, con previsión o con el óptimo.

En un año completo, la batería añade doce coma ocho millones de euros brutos. El color dice a dónde va la energía en cada cuarto de hora: a la red, a la batería o perdida.

También responde cuánto se cobra por cada megavatio hora, y qué cambiaría con una batería mayor o menor.

Ninguna cifra va sin origen. Cada equipo abre su ficha.

Hay doscientos cincuenta y nueve parámetros, con su fuente o marcados como ilustrativos.

El modelo se contrasta con una herramienta de la Comisión Europea, y donde se desvía, también se publica.

Un anexo simula qué pasa cuando la red pierde una central de golpe, y cómo la batería frena la caída de la frecuencia.

El código y los datos propios son abiertos. El enlace está en el primer comentario. La planta es ficticia; los datos y los cálculos, reales.
```

## Publicación 1 · el vídeo

```text
A las dos de la tarde del 26 de mayo de 2026, vender electricidad en España costaba dinero: −0,39 €/MWh.
A las diez de la noche, el mismo megavatio hora valía 167,20 €.

¿Cuánto más gana una planta solar si puede guardar ese sol unas horas?

Para responder he hecho Vega del Guadiana, un simulador abierto de una planta solar con batería en Mérida. La planta no existe. El tiempo, los precios y la normativa, sí.

Ese día ingresa:
– 11.918 € sin batería
– 56.653 € con batería

Es un día extremo, elegido con una regla publicada. En un año completo, la batería añade 12,8 millones de euros a los 13,2 del sol solo. Son ingresos brutos con previsión perfecta, sin descontar lo que cuesta la batería: un techo, no una promesa.

En la web puedes mover la hora, quitar la batería, ver la planta de hoy y seguir las cifras hasta su fuente. También está lo que no me cuadra: la producción anual me sale un 3,57 % por encima de PVGIS, fuera del 3 % que me puse como límite.

Si trabajas en fotovoltaica, almacenamiento o red: ¿qué corregirías?

Enlaces en el primer comentario.
```

Primer comentario:

```text
Web: https://web-ekwi.vercel.app
Presentación en PDF: https://github.com/Alfonsomongee/central-fv-bess/blob/main/docs/campaign/v4/vega_presentacion.pdf
Código y datos: https://github.com/Alfonsomongee/central-fv-bess
Cita: https://doi.org/10.5281/zenodo.25417452
```

Título del vídeo: «¿Qué gana una planta solar por tener una batería?»

Texto alternativo: «Recorrido por la web Vega del Guadiana: la planta a mediodía y de noche, los ingresos con y sin batería, la planta de hoy, el año completo, las fuentes y la simulación de red.»

## Publicación 2 · la presentación (dos o tres días después)

```text
Doce páginas para entender qué hace una batería en una planta solar.

Dos cifras del año simulado (diciembre de 2025 a noviembre de 2026):

– En 121 días hubo algún precio negativo.
– Sin batería, cada MWh solar se cobra a 60,84 €, con una media de mercado de 90,00 €. Con batería, a 104,21 €.

Y una que conviene no olvidar: con reglas fijas en lugar de previsión perfecta, la batería añade 8,5 millones al año, no 12,8.

La última página dice lo que este simulador no es.

La planta es ficticia. Los precios son de OMIE y el tiempo, de Open-Meteo.
```

Primer comentario: `https://web-ekwi.vercel.app`

## Versión en inglés de la publicación 1

```text
At 2 pm on 26 May 2026, selling electricity in Spain cost money: −€0.39/MWh.
At 10 pm, the same megawatt-hour was worth €167.20.

How much more does a solar plant earn if it can store that sun for a few hours?

I built Vega del Guadiana to answer that: an open simulator of a solar plant with a battery in Mérida, Spain. The plant does not exist. The weather, the prices and the grid rules do.

Revenue that day:
– €11,918 without the battery
– €56,653 with it

It is an extreme day, picked with a published rule. Over a full year the battery adds €12.8 million to the €13.2 million of solar alone. Gross revenue with perfect foresight, before the cost of the battery: a ceiling, not a promise.

You can move the hour, remove the battery, see the plant today and follow the figures to their source. What does not fit is there too: annual yield comes out 3.57% above PVGIS, outside my own 3% limit.

If you work in solar, storage or grids: what would you correct?

Links in the first comment.
```

## Respuestas a lo que van a preguntar

- **¿Es rentable la batería?** El simulador no lo dice: no descuenta inversión ni mantenimiento. Da el ingreso bruto del mercado diario.
- **¿Cuánto infla la previsión perfecta?** Con reglas fijas la batería añade 8.533.883 € al año, frente a 12.842.092 € con el óptimo.
- **¿Por qué ese día?** Lo eligió una regla escrita antes de bajar los datos: día despejado de primavera, precio a cero o menos de 12:00 a 16:00 y el mayor salto hasta la noche. Cumplieron 47 días. Está en `docs/DAY_SELECTION.md`.
- **¿Es un gemelo digital?** De una planta que no existe. No hay equipos ni medidas reales detrás.
- **¿Vale para un estudio de conexión?** No. La red equivalente es ilustrativa y la dinámica es fasorial (RMS), no electromagnética (EMT).
- **¿Lo has hecho con IA?** Sí, dirigiendo agentes de programación. Las cifras salen de modelos validados y de datos con fuente, y cada paso está en el repositorio.

## Proyecto en el perfil

```text
Vega del Guadiana: simulador abierto de una planta solar de 162 MWp con una batería de 96 MW / 384 MWh, en Mérida. Planta ficticia con tiempo, precios y normativa reales. Calcula el despacho óptimo, un año completo a 15 minutos, la planta de cada día y la respuesta de la batería ante un fallo de la red. Python (pvlib, HiGHS, pandapower, ANDES) y una web 3D en TypeScript. 259 parámetros con su fuente o marcados como ilustrativos.
```
