# ADR 0044 — Archivo de días: manifiesto, índice y huecos

- Estado: aceptada
- Fecha: 2026-12-22
- Relacionadas: ADR 0025 (registro diario), ADR 0037 (compactación mensual). Amplía la 0037 sin
  cambiar los ficheros que ya publica.

## Contexto
Del día observado se guardaban la fila del registro y el Parquet, pero no el manifiesto: ese día no
se puede volver a abrir en la web. Además, GitHub se salta ejecuciones programadas. Si un día no hay
ninguna, falta para siempre, porque solo se simulan ayer, hoy y mañana.

## Decisión
1. **Un día son tres cosas de la misma ejecución:** fila cerrada (`observed`), cuartos y manifiesto.
2. **Ficheros.** El mes en curso sigue en `history/days/<fecha>.parquet`, ahora con
   `<fecha>.manifest.json` al lado. Al cerrar el mes pasan a `history/months/<mes>.parquet` y
   `<mes>.manifests.json` (manifiestos por fecha). Un día simulado otra vez sustituye al suyo en los
   dos.
3. **`history/index.json`** dice en qué ficheros está cada día, con su `sha256` y tamaño. La web lo
   pide solo al abrir un día antiguo; `index.json`, que se consulta a menudo, no crece.
4. **Huecos.** `vega run backfill --from --to [--dry-run]` simula los días incompletos con la
   meteorología y los precios de su fecha. `real-days` rellena hasta dos en cada ejecución, del más
   reciente al más antiguo, entre el primer día del registro y anteayer.
5. **Lo que no se sabe no se inventa.** Sin previsión archivada el día anterior no hay controlador
   predictivo, y el manifiesto dice el motivo (`pv_forecast.missing_reason`).
6. **Nada empeora.** La fila nueva se combina con la que había (`merge_rows`): un valor conocido no
   se vacía. Y `history_guard` no deja publicar si falta un manifiesto que antes estaba.
7. **Un día cerrado con otro registro no se rehace solo.** Cambiarían sus cifras, así que hace falta
   pedirlo con `backfill`. El workflow lo permite a mano con las entradas `backfill_from` y
   `backfill_to`.

## Límites
- La temperatura y el viento de un día pasado salen de la Forecast API, que responde los últimos 92
  días. Más atrás el comando dice que no puede y no pide nada.
- Los días archivados antes del 2026-12-22 no tienen manifiesto hasta que se rellenan.

## Alternativas consideradas
- **Meter el manifiesto en los metadatos del Parquet.** Un solo fichero, pero la compactación los
  perdería y la web tendría que leer el Parquet para saber qué día es.
- **Añadir los días a `index.json`.** Lo leería cada visita, y crecería 365 entradas al año.
- **Rellenar todos los huecos de golpe.** Un día tarda decenas de segundos y el trabajo tiene límite
  de tiempo.
