# live-runs

Rama de datos generada por `.github/workflows/daily-run.yml` (ADR 0014, ADR 0015, ADR 0025)
desde `main@d7ac008703c71658406d0fce3239522f2513293e`. Se publica cada hora con un único commit de tamaño acotado que
conserva los ficheros acumulados en `history/` (ledger diario, previsiones D-1 y Parquets
observados: los días del mes en curso en `history/days/` y los meses cerrados compactados
en `history/months/YYYY-MM.parquet`, ADR 0037). Planta ficticia; meteorología y precios reales (atribución en cada manifest).

Datos de terceros, con su propia licencia (docs/DATA_LICENSES.md en main):
Weather data by Open-Meteo.com (https://open-meteo.com/), CC BY 4.0, modificados por este
proyecto; irradiancia de satélite de productos EUMETSAT. Precios, fuente: OMIE
(https://www.omie.es/).
