# ADR 0040 — Clientes de contraste: AEMET, CAMS y ENTSO-E

- Estado: **aceptada** (2026-12-17). Las tres claves están en el `.env` del autor
- Fecha: 2026-12-17
- Relacionadas: ADR 0014 y 0020 (meteorología de entrada), ADR 0028 (licencias de datos), ADR 0033 (bibliografía), `docs/research/EXPLORACION_DATOS.md` (bloques B9 y meteorología).

## Contexto

La meteorología de todos los runs sale de un único proveedor: Open-Meteo, con ERA5 para el archivo, y su satélite y previsión para los días reales. No hay ningún contraste independiente de esa entrada. La exploración de datos (2026-12-16) propuso tres fuentes con licencia compatible, pero las tres piden clave personal:

- **CAMS solar radiation time-series** (Copernicus ADS, CC BY). Es irradiancia por satélite, independiente de ERA5.
- **AEMET OpenData**. Da valores diarios de una estación real cercana a Mérida.
- **ENTSO-E Transparency Platform**. Publica los precios de desbalance de España (17.1.G), que están en la lista CC BY 4.0 de reutilización (#27). Los precios del mercado diario quedan **excluidos** de esa lista y no se piden.

## Decisión

1. **Tres clientes en `engine/vega/data/`.** Cada uno sigue la documentación oficial leída el 2026-12-17:
   - `aemet.py`: la especificación OpenAPI de AEMET, con la clave en la cabecera `api_key` y las dos llamadas `datos`/`metadatos`.
   - `cams_radiation.py`: la petición que genera el formulario del ADS.
   - `entsoe.py`: la colección Postman oficial, con `documentType=A85`, `controlArea_Domain=10YES-REE------0` y la respuesta en ZIP de XML.
2. **Claves.** Se leen del entorno (`AEMET_API_KEY`, `CAMS_ADS_KEY`/`CAMS_ADS_URL`, `ENTSOE_API_KEY`). `vega.data.secrets.load_dotenv` puede rellenarlas desde `.env`. Ningún mensaje de error incluye la clave ni la URL, porque ENTSO-E lleva el token en la query.
3. **Dependencia opcional `cdsapi`.** El ADS solo documenta su cliente oficial: la API REST «no está soportada». `cdsapi` y sus dependencias (`ecmwf-datastores-client`, `multiurl`) son Python puro, y se comprobó que importan en el PC del autor con Smart App Control. Van en el extra `validation`, fuera de la instalación por defecto.
4. **Qué se publica.** Solo las métricas de `scripts/research/validate_weather_inputs.py`, en `data/validation/input_crosscheck.json`:
   - sesgo, RMSE y correlación de la GHI horaria frente a CAMS, y de la temperatura media diaria frente a la estación AEMET más cercana;
   - resumen de los precios de desbalance.

   Las descargas en bruto quedan en `data/cache/validation/`, que no está versionado.
5. **Nada de esto entra en el modelo ni en la web** sin otro ADR. Es un contraste de entrada, no una fuente nueva de los runs.

## Lo que la documentación no dice (OPEN_QUESTIONS)

- **AEMET.** La especificación no da los nombres de campo de los registros diarios (`tmed`, `prec`, `sol`…) ni el formato de coordenadas del inventario. El cliente descarga `metadatos` en cada llamada y `missing_fields` comprueba el mapeo contra él. El informe recoge los campos que falten.
- **CAMS.** La página no documenta las columnas del CSV. El parser toma la última línea `#` como cabecera y falla con un mensaje claro si no encuentra `Observation period`, `GHI`, `Clear sky GHI`, `DHI` o `BNI`.
- **ENTSO-E.** La documentación no da el significado de `imbalance_Price.category` (`A04`/`A05`). El cliente lo guarda tal cual.

## Consecuencias

- Por primera vez hay un contraste independiente de la irradiancia y la temperatura que alimentan los runs. El resultado se puede citar en `VALIDATION.md` cuando exista el primer informe.
- Es una dependencia opcional más. No afecta a la web, a Vercel ni al cron diario.
- El autor tiene que ejecutar el script la primera vez, porque las claves solo están en su `.env`. Sin claves los tests no tocan la red.
