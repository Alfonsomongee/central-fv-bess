# ADR 0016 — La red de verdad: demanda peninsular de REData en la sala de control

- **Estado:** aceptada (2026-12-12; el autor pidió seguir con la fase 2 de la propuesta sin
  preguntar por el camino)
- **Amplía:** ADR 0014 y ADR 0015. No cambia el modelo físico, el registro, el esquema del run ni
  el convenio de signos.

## Contexto
La fase 2 de la propuesta al autor pedía poner la planta ficticia junto al sistema real: demanda
real frente a prevista, el precio de 15 min (ya está en el run) y lo que aportaría la planta.

Red Eléctrica publica la demanda peninsular en su API REData (`apidatos.ree.es`). El *widget*
`demanda/demanda-tiempo-real` da la demanda real, la prevista y la programada en MW cada 5 min,
con instantes en hora local. Comprobado el 2026-12-12:
- Para hoy, la serie real llega hasta los últimos minutos y la prevista cubre el día entero.
- Para mañana, la API responde con un error («no hay datos») hasta que REE publica la previsión.
- La API responde con `Access-Control-Allow-Origin: *`.

Condiciones de uso (subagente `source-verifier`, 2026-12-12, sobre `ree.es/es/datos/apidatos` y
`ree.es/es/aviso-legal`):
- El aviso legal permite usar la información con fines informativos y no comerciales si se cita
  de forma clara a Red Eléctrica como fuente, no se altera su sentido y se indica la fecha de
  actualización.
- El mismo aviso prohíbe reproducir o distribuir contenidos sin autorización escrita, y no
  distingue entre los datos de la API y el resto de la web.
- No se encontró ningún límite de peticiones publicado.

## Decisión
1. **El navegador del visitante pide los datos a REE.** La rama `live-runs`, el workflow y los
   tests no guardan ni redistribuyen series de REE; los tests usan respuestas sintéticas con la
   misma forma. Así la web solo *muestra* la información de REE, citada y con su hora de
   consulta, que es el uso que el aviso legal permite sin ambigüedad.
2. **Una quinta tendencia en la sala de control, solo en días reales** (ayer, hoy y mañana):
   - «Demanda peninsular (REE)» en GW, con la serie real (trazo continuo) y la prevista por REE
     (discontinuo).
   - Lectura en el cursor: la demanda real y la parte que cubriría la planta,
     `100 · max(0, P_POI) / demanda real`. Sin dato real todavía, muestra la previsión y lo dice.
   - Pie: «Fuente: Red Eléctrica (REData), consultado el DD/MM/AAAA, HH:MM» (fecha y hora locales
     completas) y la aclaración de que la planta es ficticia y no cambia la demanda.
3. **Alineado con el run, sin rellenar huecos.** Cada muestra de 5 min se toma como la media de
   `[t, t + 5 min)`. El valor de un paso de 15 min es la media de sus tres muestras, o `null` si
   falta alguna, así que el futuro de hoy queda vacío y nunca se extrapola.
4. **Hoy se refresca cada 5 min** mientras la sala está abierta. Si un refresco falla, se queda
   la última serie buena. Si la primera lectura falla, el panel lo dice y las cuatro tendencias
   del run siguen como estaban.
5. **El día extremo no cambia.** Sigue con cuatro tendencias: es un día de primavera de 2026 y el
   relato no depende de la red real.

## Alternativas descartadas
- **Descargar REData en el workflow horario y publicarlo en `live-runs`.** Habría sido más
  homogéneo con OMIE y Open-Meteo, pero redistribuir ficheros derivados es justo lo que el aviso
  legal deja en duda. Si REE lo autoriza por escrito (`OPEN_QUESTIONS.md`), se puede mover al
  motor sin cambiar la web.
- **e·sios.** Exige un token personal, que no puede ir en una web estática pública.
- **Mostrarlo en la portada.** La portada ya enseña cinco valores (PRODUCT §3.6).

## Consecuencias
- La sala de control hace una petición más a un tercero en los días reales. Si REE no responde,
  no se rompe nada.
- Las regresiones visuales siguen sobre el día extremo, que no pide nada a REE.
- `packages/units` gana la unidad `GW`.
