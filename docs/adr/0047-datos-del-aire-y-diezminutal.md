# ADR 0047 — Irradiancia de 10 minutos, aire del día, subastas intradiarias y ráster del año

- Estado: aceptada
- Fecha: 2026-12-23
- Relacionadas: ADR 0014 y 0015 (días reales), ADR 0020 (año real), ADR 0025 (previsiones D−1), ADR 0028
  (licencias), ADR 0037 y 0044 (archivo de días). No cambia el modelo FV, el despacho ni ningún resultado
  publicado: el día de referencia, el año, los eventos y los días ya cerrados quedan como estaban.

## Contexto
Los días reales usan irradiancia satelital por horas. Dentro de cada hora, el motor la reparte con la forma
del cielo claro, así que una nube de 20 minutos desaparece. El satélite publica cada 10 minutos. Además, la
web no tiene con qué dibujar el cielo del día (altura de las nubes, viento, visibilidad, polvo), no enseña
los mercados posteriores al diario y solo conoce el año por días.

## Decisión

### 1. Irradiancia a su paso nativo
- Se pide a la Satellite Radiation API de Open-Meteo con `temporal_resolution=native`. Según su
  [documentación](https://open-meteo.com/en/docs/satellite-radiation-api), los valores son medias hacia
  atrás del propio intervalo. Se comprobó con una respuesta real: la media de los seis valores de cada
  hora coincide con la respuesta horaria (diferencia máxima `0,033 W/m²`); con las etiquetas corridas un
  paso, no.
- De 10 a 15 min se reparte por solape: con tres valores `a, b, c` de una media hora, los cuartos son
  `(2a + b)/3` y `(b + 2c)/3`. La energía de cada media hora no cambia.
- Temperatura y viento siguen siendo los de antes, cuarto a cuarto. Hoy, la observación acaba en un cuarto
  y no en una hora en punto.
- Si la petición falla, llega con otro paso, tiene un hueco o un valor imposible, el día usa el modo
  horario de siempre. El manifiesto guarda el paso (`satellite_resolution_min`) y el motivo
  (`satellite_resolution_fallback`).
- **Lo publicado no cambia.** Un día cerrado cuyo manifiesto no dice el paso, o que no tiene manifiesto, se
  rehace por horas. No hay una fecha de corte escrita en el código. Y al revés: si un día cerrado con 10
  minutos se repite cuando esa petición falla, no baja a horas. Se queda como estaba y el índice anota el
  intento (`last_attempt`). Solo hay un cambio posible: un día nuevo que se cerró con la alternativa horaria
  (su manifiesto dice 60 y el motivo) pasa a 10 minutos si la petición responde al repetirlo. Lo mismo con las subastas: una que ya se archivó no se pierde si luego falla.

Medido el 2026-12-22, con los mismos precios, aire y previsión D−1:

| Magnitud | Horaria | 10 min | Diferencia |
|---|---|---|---|
| Irradiación global del día | 2.525,0 Wh/m² | 2.525,0 Wh/m² | 0 |
| Energía FV disponible | 490,27 MWh | 482,91 MWh | −7,36 MWh (−1,5 %) |
| Ingreso de la planta híbrida | 67.293,34 € | 66.412,86 € | −880,48 € (−1,3 %) |
| Ingreso del contrafactual solo FV | 37.474,58 € | 36.459,75 € | −1.014,83 € (−2,7 %) |
| Rampa FV máxima entre cuartos | 29,1 MW | 44,2 MW | +15,1 MW |
| Rampa FV media de día | 4,95 MW | 8,58 MW | +3,63 MW |

La irradiación global es la misma. Cambia su reparto entre directa y difusa y en qué momento llega: la
irradiancia efectiva en el plano baja un 1,4 %. Es un solo día nublado y no permite hablar de un sesgo.

### 2. Aire del día y subastas, en un fichero aparte
`<día>.context.json`, y `history/context/AAAA-MM-DD.json` para los cerrados. No son columnas del Parquet
porque tienen otro paso (horas) y otra procedencia, el modelo no los lee y un fallo de su fuente no debe
tocar los ficheros de la simulación.

- **Aire**: nubes bajas, medias y altas, viento, racha, humedad, visibilidad y precipitación (Forecast API);
  polvo y espesor óptico de aerosoles (Air Quality API, que sirve CAMS). Peticiones distintas de las del
  modelo, para no alterarlas. Se publican por horas, como llegan. **Ninguna es una observación**: son salida
  de modelos, y el fichero lo dice en cada señal. Se añade la velocidad del viento a la dirección, que sola
  no sirve para nada.
- **Subastas intradiarias (IDA)**: ficheros `marginalpibc` de OMIE. El orden de las columnas se contrastó
  con la [página rotulada de OMIE](https://www.omie.es/es/market-results/daily/ida-market/intraday-price-by-session?scope=daily&date=2026-12-15&session=1)
  del 2026-12-15. Salen la madrugada siguiente, así que solo los tienen los días cerrados. Se publica el
  precio de cada subasta y su diferencia con el diario. No es ingreso de la planta, que no participa.
- **Si algo falla**, la sección lleva `available: false` y el motivo, y el día se publica igual. Una sección
  que ya se archivó no se pierde porque su fuente falle más tarde.
- `history/index.json` lista estos ficheros en `context_files` y no en `files`: el lector de la web publicada
  rechaza un índice con rutas que no conoce en `files`.

### 3. Ráster del año
`vega raster` escribe `runs/year-raster.bin` y `runs/year-raster.json`: precio, FV entregada, batería, SoC y
recorte, en 365 × 96 cuartos.

- Vuelve a simular el año y se niega a escribir si su tabla diaria no es la de `year.json`.
- Enteros de 16 bits, orden señal, día y cuarto, con paso `0,01` en todas las unidades. El error es como
  mucho `0,005`, y cero en los precios, que tienen dos decimales. Son `104 kB`.
- El `.bin` ya va comprimido con gzip. La [lista de tipos que Vercel comprime](https://vercel.com/docs/compression)
  no incluye los binarios genéricos, y el navegador lo abre con `DecompressionStream`. El hash es el de los
  bytes sin comprimir: los comprimidos pueden variar con la versión de zlib.
- Cada columna es un cuarto del reloj local. El día de 92 cuartos deja vacías las de 02:00 a 02:45. En el de
  100, el ráster lleva la primera pasada y la cabecera la segunda, para que los totales cuadren.

## Alternativas consideradas
- **Rehacer el histórico a 10 min.** Cambiaría cifras publicadas y citables. El manifiesto distingue unos días
  de otros.
- **Llevar el modelo a 10 min.** El mercado va por cuartos, y cambiaría el despacho y todos los contratos.
- **Interpolar el aire a cuartos.** Inventa una resolución que la fuente no da. La escena puede interpolar al
  dibujar.
- **Compactar el contexto por meses.** Son unos 11 kB por día, unos 4 MB al año; no compensa todavía.
- **Un JSON o un Parquet para el ráster.** El JSON pesa varias veces más y el Parquet obliga a cargar su lector
  para pintar una imagen.

## Consecuencias
- Cada publicación hace hasta nueve peticiones más (seis a Open-Meteo y tres a OMIE).
- Los días cerrados desde este cambio tienen rampas más bruscas que los anteriores. No son comparables.
- Después de `vega annual` hay que ejecutar `vega raster`; `vega verify` avisa si la tabla diaria ya no es la
  misma.

## Validación (`VALIDATION.md` §2.7, §2.13 y §2.14)
`test_native_satellite_validation.py`, `test_year_raster_validation.py`, `test_day_context.py` y
`test_omie_intraday.py`, con respuestas reales guardadas y sin red.
