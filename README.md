# live-runs

Rama de datos generada por `.github/workflows/daily-run.yml` (ADR 0014, ADR 0015, ADR 0025)
desde `main@b5600fac2f2f67466cd6140a12d58141b68ebb42`. La ejecución está programada cada hora, pero GitHub puede saltarse
ejecuciones: la hora real de esta publicación es `2027-01-02T15:30:16Z` (`generated_utc` en
`index.json`).

Un único commit de tamaño acotado conserva los ficheros acumulados en `history/`: registro
diario, previsiones D-1 y días observados (los del mes en curso en `history/days/` y los meses
cerrados en `history/months/`, ADR 0037). Planta ficticia; meteorología y precios reales, con su
atribución en cada manifiesto. El contrato de estos ficheros está en `docs/LIVE_DATA.md` de `main`.

Datos de terceros, con su propia licencia (`docs/DATA_LICENSES.md` en `main`):
Weather data by Open-Meteo.com (https://open-meteo.com/), CC BY 4.0, modificados por este
proyecto; irradiancia de satélite de productos EUMETSAT. Precios, fuente: OMIE
(https://www.omie.es/).
