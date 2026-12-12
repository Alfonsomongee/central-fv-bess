# Fuente — Precios mercado diario OMIE (`omie_2026-05-26.csv`)

- **Fichero:** `omie_2026-05-26.csv` (96 cuartos de hora del día local `2026-05-26` en `Europe/Madrid`, indexados por inicio de intervalo en UTC).
- **Origen:** OMI-Polo Español, S.A. (OMIE), mercado diario de electricidad (MIBEL), resolución de 15 minutos.
- **URL de descarga:** `https://www.omie.es/es/file-download?parents=marginalpdbc&filename=marginalpdbc_20260526.1`
- **Verificación cruzada:** `https://www.omie.es/sites/default/files/dados/AGNO_2026/MES_05/TXT/INT_PBC_EV_H_1_26_05_2026_26_05_2026.TXT` (confirma columna `price_es_eur_per_mwh` = España y `price_pt_eur_per_mwh` = Portugal).
- **Fecha de descarga:** `2026-12-07`.
- **Condiciones de uso / licencia:** Aviso Legal de OMIE (`https://www.omie.es/es/aviso-legal`, verificado el `2026-12-07`): información pública y gratuita de uso libre respetando íntegramente el contenido original y citando la fuente (OMIE). Uso divulgativo, sin responsabilidad de OMIE.
- **Transformaciones aplicadas:** conversión del índice de periodo `1..96` (hora local `Europe/Madrid`, CEST = UTC+2) a sello temporal UTC de inicio de intervalo (`timestamp_utc`); los precios originales en €/MWh no se modifican.

## Días reales diarios (ADR 0014)
Los precios de ayer y de mañana de `/sala-de-control` se descargan cada día del mismo fichero
público `marginalpdbc_YYYYMMDD.1` de OMIE y no se guardan en este directorio; la URL y la fecha
de descarga quedan en `sources.market` de cada manifest de la rama `live-runs`.

## Un año real (ADR 0020)
- **Fichero:** `omie_year_2025-12_2026-11.csv` (35 040 cuartos de hora de los días locales del
  `2025-12-01` al `2026-11-30`, mismo formato que el fichero del día publicado).
- **Origen y URL:** los mismos ficheros diarios `marginalpdbc_YYYYMMDD.1` de OMIE, uno por día.
- **Fecha de descarga:** `2026-12-12`. **Condiciones:** las del Aviso Legal de OMIE citadas arriba
  (uso libre citando la fuente, sin modificar el contenido original).
- **Transformaciones:** las mismas que arriba (periodo local → sello UTC de inicio de intervalo);
  los precios no se modifican. Se regenera con `vega annual --prepare`.
