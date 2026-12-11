# ADR 0014 — Días reales: ayer observado y mañana programado, cada día

- **Estado:** aceptada (2026-12-10); ampliada por la ADR 0015 (día de hoy, ejecución horaria)
- **Contexto previo:** `docs/PRE_LAUNCH_AUDIT.md` (eje 3, tarea 3.1, opción 3A), ADR 0004
  (arquitectura estática), `docs/LICENSING.md`.

## Contexto
La web muestra un único día real fijo, el 26 de mayo de 2026, elegido por extremo
(`docs/DAY_SELECTION.md`). El motor ya simula cualquier día a partir de meteorología horaria y
precios OMIE, pero nada lo alimenta con datos nuevos: la web no cambia nunca.

El autor pidió que la planta reaccione a datos reales. Se descartó el «tiempo real» literal:

- **No existen en abierto las consignas que recibe el controlador de una planta real** (P, Q, V
  de REE). Se pueden calcular a partir de señales públicas (precio → despacho), pero son
  consignas calculadas, no recibidas.
- **La web es estática** (ADR 0004). Tiempo real exigiría un servidor permanente con pandapower,
  con coste y mantenimiento que el proyecto no tiene.
- **El dato limitante llega con retraso:** la irradiancia observada por satélite tarda entre
  20 min y 2 h, y los precios OMIE se publican por días.

## Decisión
1. **Dos días reales, una vez al día.**
   - **Ayer, observado** (`observed`): irradiancia GHI/DNI/DHI de la *Satellite Radiation API*
     de Open-Meteo (`satellite_radiation_seamless`, productos de EUMETSAT MSG/MTG); temperatura
     y viento del *Forecast API* de Open-Meteo (`past_days`: previsiones a corto plazo
     archivadas de las horas pasadas, no un análisis); precios OMIE del día.
   - **Mañana, programado** (`scheduled`): todas las variables meteorológicas del *Forecast API*
     (previsión) y los precios OMIE del día siguiente, que OMIE publica hacia las 13:00 de
     Madrid. Es el programa del día anterior, no una medida.
2. **Mismo motor, mismas comprobaciones.** `vega.sim.real_day` llama a `simulate_day`, la misma
   función que produce el día extremo (refactorizada sin cambiar su salida: el Parquet y el
   manifest del 26 de mayo son idénticos byte a byte). Cada paso comprueba el balance de
   potencia, el límite del POI y la convergencia del flujo de cargas (`VALIDATION §1`). Los datos
   de entrada se rechazan si falta alguna hora del día local o si un valor sale de un rango
   físico plausible (difusa mayor que global, temperaturas imposibles…).
3. **Procedencia explícita en el manifest.** `real_day_kind`, `sources.*.retrieved_utc`, la URL
   de cada proveedor y supuestos propios: «Not selected» para la selección del día, y despacho
   con conocimiento perfecto (ayer) o con previsión (mañana). El disclaimer de planta ficticia
   se mantiene en cada run.
4. **Publicación sin servidor y sin tocar `main`.** `.github/workflows/daily-run.yml` se ejecuta
   a las 13:20 UTC con el motor de `main`, escribe `observed.*`, `scheduled.*` e `index.json`
   (esquema `schema_version: 1`) y los publica en la rama de datos **`live-runs`**. Esa rama
   tiene un solo commit que el workflow reescribe con `git push --force`: es el **único push
   forzado del repositorio**, solo a esa rama, para que su tamaño no crezca cada día (dos
   Parquet de ≈40 kB). Nunca apunta a `main` ni a ramas de trabajo.
5. **La web los lee en tiempo de ejecución** desde `raw.githubusercontent.com/<repo>/live-runs/`
   (CORS abierto, caché de unos minutos; configurable con `VITE_LIVE_RUNS_URL`). Solo ofrece un
   día real si `index.json` es válido y su `registry_hash` y `topology_hash` coinciden con los
   que la web ha cargado; si no, sigue con el día extremo y lo dice. Un día que falta (p. ej.
   OMIE aún no ha publicado mañana) queda en el índice con su motivo; el workflow solo falla si
   no hay ningún día que publicar, y entonces la rama conserva los datos del día anterior.
6. **Dónde se ven.** En `/sala-de-control`, un selector «Día» (día extremo · ayer, observado ·
   mañana, programado) con enlace compartible `?day=observed|scheduled` y una nota de
   procedencia del día mostrado. **El relato de `/planta` sigue sobre el día extremo**: sus
   capítulos (precios negativos, recorte) no tienen sentido en un día cualquiera, y su
   presupuesto de 5 controles no cambia.

## Alternativas descartadas
- **Opción 3B (ERA5 con `D-6`)**: datos homogéneos con el día extremo, pero con casi una semana
  de retraso; no responde a la petición.
- **Servidor permanente (FastAPI + WebSocket)**: tiempo real de verdad, con coste, secretos y
  mantenimiento; el modelo dinámico (ANDES) no puede ejecutarse en continuo de todos modos.
- **Commit diario en `main`**: rompe la regla de no empujar a `main` y llena la historia.
- **GitHub Pages o Supabase Storage**: requieren activar ajustes o secretos del repositorio; la
  rama de datos funciona sin nada de eso. Se puede migrar sin cambiar la web (solo la URL base).
- **Frecuencia de red en directo**: hay medidores públicos, pero sus condiciones de uso no están
  verificadas; queda en `docs/OPEN_QUESTIONS.md`.

## Consecuencias
- La sala de control cambia cada día con datos reales y lo dice: qué es observación, qué es
  modelo y qué es previsión.
- Los resultados de un día real son, como los del día extremo, una cota superior (despacho con
  conocimiento perfecto) o un programa; no son una operación medida.
- Licencias: Open-Meteo gratuito exige uso no comercial y atribución CC BY 4.0 (verificado de
  nuevo el 2026-12-10 en `open-meteo.com/en/terms`; < 10.000 llamadas/día, el workflow hace 3);
  OMIE, uso libre citando la fuente.
- **Abierto:** el significado exacto de `satellite_radiation_seamless` (qué satélite elige para
  Mérida) no está documentado por Open-Meteo; la página del API lista MTG (DWD, ~20 min), MSG
  (LSA SAF, ~2 h) y SARAH-3. Tampoco hay texto de reconocimiento específico de EUMETSAT en las
  páginas consultadas. Ambos quedan en `docs/OPEN_QUESTIONS.md`.
- Si cambia el registro, los días reales publicados dejan de coincidir y la web vuelve al día
  extremo hasta la siguiente ejecución (o una ejecución manual del workflow).
