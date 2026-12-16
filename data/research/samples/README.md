# Muestras verificadas de investigación (`2026-12-16`)

Respuestas reales recortadas a un máximo de `5 120 B` (`5 kB`), obtenidas mediante llamadas HTTP reales el `2026-12-16` sobre fuentes cuya licencia permite redistribuir la muestra en un repositorio público (véase `docs/DATA_LICENSES.md` y `docs/research/EXPLORACION_DATOS.md`).

## Muestras incluidas

| Ruta | Fuente y endpoint | Fecha consulta | Tamaño (B) | Licencia y atribución |
|---|---|---|---:|---|
| `ember/2026-12-16.csv` | Ember wholesale electricity prices monthly (`https://files.ember-energy.org/public-downloads/price/outputs/european_wholesale_electricity_price_data_monthly.csv`) | `2026-12-16` | 855 | CC BY 4.0 («Monthly wholesale electricity price data, Ember») |
| `nrel-atb/2026-12-16.csv` | NLR / NREL ATB 2025 vía OEDI (`https://data.openei.org/files/8759/2025_v1_Model_Parameters_08-27-2026.csv`) | `2026-12-16` | 3 321 | Datos abiertos DOE/OEDI |
| `omie-curves/2026-12-16.csv` | OMIE curvas agregadas del mercado diario (`https://www.omie.es/es/file-download?parents=curva_pbc&filename=curva_pbc_20261215.1`) | `2026-12-16` | 5 095 | Aviso legal OMIE («Fuente: OMIE (https://www.omie.es/)») |
| `omie-intraday/2026-12-16.csv` | OMIE subastas intradiarias europeas IDA1 (`https://www.omie.es/es/file-download?parents=marginalpibc&filename=marginalpibc_2026121501.1`) | `2026-12-16` | 2 889 | Aviso legal OMIE («Fuente: OMIE (https://www.omie.es/)») |
| `open-meteo-ensemble/2026-12-16.json` | Open-Meteo Ensemble API `ecmwf_ifs025` (`https://ensemble-api.open-meteo.com/v1/ensemble`) | `2026-12-16` | 801 | CC BY 4.0 (datos) / uso no comercial API gratuito |
| `open-meteo-historical-forecast/2026-12-16.json` | Open-Meteo Historical Forecast API (`https://historical-forecast-api.open-meteo.com/v1/forecast`) | `2026-12-16` | 1 613 | CC BY 4.0 (datos) / uso no comercial API gratuito |
| `pvgis-horizon/2026-12-16.json` | PVGIS 5.3 horizonte (`https://re.jrc.ec.europa.eu/api/v5_3/printhorizon`) | `2026-12-16` | 833 | Condiciones de uso PVGIS (© European Union, JRC) |
| `pvgis-seriescalc/2026-12-16.json` | PVGIS 5.3 serie horaria multi-año SARAH3/ERA5 (`https://re.jrc.ec.europa.eu/api/v5_3/seriescalc`) | `2026-12-16` | 4 943 | Condiciones de uso PVGIS (© European Union, JRC) |

## Muestras probadas en vivo pero **excluidas** del repositorio por licencia

- **REData (`apidatos.ree.es`, probada `2026-12-16`):** El aviso legal de Red Eléctrica (ADR 0016 y `docs/DATA_LICENSES.md`) solo permite consulta directa no comercial sin redistribución en el repositorio. No se incluye ninguna muestra en git.
- **Energy-Charts API (`api.energy-charts.info`, probada `2026-12-16`):** El propio campo `license_info` de la respuesta prohíbe expresamente cualquier uso externo (*«for private and internal use only. The utilization of any data, whether in its raw or derived form, for external or commercial purposes is expressly prohibited»*). Descartada automáticamente y no incluida en git.
