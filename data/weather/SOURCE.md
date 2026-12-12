# Fuente — Meteorología histórica Open-Meteo (`open_meteo_merida_2026-05-26.csv`)

- **Fichero:** `open_meteo_merida_2026-05-26.csv` (24 horas del día local `2026-05-26` en `Europe/Madrid`, indexadas por inicio del intervalo horario en UTC `interval_start_utc`).
- **Origen:** Open-Meteo Historical Weather API (reanálisis ERA5 / IFS de Copernicus C3S).
- **Coordenadas solicitadas:** `38,92° N, 6,34° O` (término municipal de Mérida, `data/registry/site.yaml`; altitud devuelta por Open-Meteo: `218,0 m`).
- **URL de descarga:** `https://archive-api.open-meteo.com/v1/archive?latitude=38.92&longitude=-6.34&start_date=2026-03-20&end_date=2026-06-22&hourly=shortwave_radiation,direct_normal_irradiance,diffuse_radiation,temperature_2m,wind_speed_10m&wind_speed_unit=ms&timezone=UTC`
- **Fecha de descarga:** `2026-12-07`.
- **Licencia y atribución:** **CC BY 4.0** para uso no comercial (`https://open-meteo.com/en/terms`, verificado el `2026-12-07`). Atribución: *Weather data provided by [Open-Meteo.com](https://open-meteo.com/) (ERA5 / Copernicus Climate Change Service), licensed under CC BY 4.0.*
- **Transformaciones aplicadas:** en Open-Meteo, `shortwave_radiation`, `direct_normal_irradiance` y `diffuse_radiation` en el sello `t` corresponden a la media de la hora precedente `[t − 1 h, t]`; el CSV los indexa por el inicio de intervalo `interval_start_utc = t − 1 h` sin alterar los valores físicos (viento ya solicitado en `m/s`).

## Días reales diarios (ADR 0014)
Los días de `/sala-de-control?day=observed|scheduled` no se guardan en este directorio. Cada día,
`.github/workflows/daily-run.yml` descarga:

- **Ayer:** GHI, DNI y DHI de la Open-Meteo Satellite Radiation API
  (`https://satellite-api.open-meteo.com/v1/archive`, `models=satellite_radiation_seamless`,
  productos de EUMETSAT) y temperatura y viento del Open-Meteo Forecast API
  (`https://api.open-meteo.com/v1/forecast`, `past_days`).
- **Mañana:** todas las variables del Open-Meteo Forecast API (previsión).

Mismo convenio de tiempo que el fichero anterior (media de la hora precedente, indexada por
`interval_start_utc`). URL, variables y fecha de descarga (`retrieved_utc`) quedan en
`sources.weather` del manifest de cada run publicado en la rama `live-runs`. Licencia: CC BY 4.0,
API gratuito no comercial (`docs/LICENSING.md`).

## Un año real (ADR 0020)
- **Fichero:** `open_meteo_merida_year_2025-12_2026-11.csv` (horario, días locales del
  `2025-12-01` al `2026-11-30`, mismo formato que el fichero del día publicado).
- **Origen:** Open-Meteo Historical Weather API (`archive-api.open-meteo.com/v1/archive`),
  mejor modelo disponible de Open-Meteo (sin fijar `models`: reanálisis ERA5 e IFS de Copernicus
  C3S; los últimos días, descargados a dos semanas, pueden no ser ERA5 definitivo), en las
  coordenadas del registro (`site.latitude_deg`,
  `site.longitude_deg`).
- **Fecha de descarga:** `2026-12-12`. **Licencia:** CC BY 4.0, con atribución a Open-Meteo y a
  Copernicus C3S (ver `docs/LICENSING.md`).
- **Transformaciones:** las mismas que el fichero del día publicado (sello al inicio del intervalo
  horario, en UTC). Se regenera con `vega annual --prepare`.
