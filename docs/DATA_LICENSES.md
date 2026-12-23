# Datos de terceros: licencia, redistribución y atribución

Una fila por fuente (ADR 0028). **Ninguna fuente nueva entra en el repositorio, la web o
`live-runs` sin su fila aquí.** Los datos de terceros conservan su licencia: la Apache-2.0 y la
CC BY 4.0 del repositorio no los alcanzan. Las citas de cada aviso legal están en ADR 0028.

## En uso

| Fuente | Licencia o condiciones | Qué se redistribuye (repositorio y web) | Qué se redistribuye en `live-runs` | Atribución exacta | Restricciones | Verificado |
|---|---|---|---|---|---|---|
| OMIE, mercado diario y subastas intradiarias (`marginalpibc`) | [Aviso legal](https://www.omie.es/es/aviso-legal): uso libre respetando el contenido y citando la fuente | `data/market/*.csv`; precios e ingresos calculados en `apps/web/public/runs/` y en las descargas | Precios e ingresos en Parquet, manifiestos y `history/`; también en la tabla `daily_ledger` de Supabase. Precio de cada subasta intradiaria y su diferencia con el diario en `*.context.json` y `history/context/` | «Fuente: OMIE (https://www.omie.es/)» | No alterar los precios; lo calculado se presenta como cálculo del proyecto. El aviso no distingue entre mercado diario e intradiario | 2026-12-14; 2026-12-23 (intradiario) |
| Open-Meteo, datos (archivo ERA5 / IFS, satélite y previsión) | [CC BY 4.0](https://open-meteo.com/en/licence) | `data/weather/open_meteo_*.csv`; meteorología y series derivadas en los runs | Parquet, manifiestos y `history/`; aire del día en `*.context.json` y `history/context/` | «Weather data by Open-Meteo.com (https://open-meteo.com/)», con enlace a CC BY 4.0 e indicación de cambios | Enlace junto a los datos mostrados (en `/operacion` y en el registro diario de `/historico`) | 2026-12-14 |
| Open-Meteo, API gratuito | [Términos](https://open-meteo.com/en/terms) | No aplica (es el servicio, no el dato) | No aplica | — | Solo uso no comercial; menos de 10 000 llamadas al día; «actividades promocionales» cuentan como comerciales | 2026-12-14 |
| CAMS, previsión global de composición atmosférica (Copernicus), vía Open-Meteo Air Quality API | [CC BY](https://ads.atmosphere.copernicus.eu/datasets/cams-global-atmospheric-composition-forecasts), DOI 10.24381/04a0b097; [licencia de Copernicus](https://apps.ecmwf.int/datasets/licences/cams); Open-Meteo pide citar a los dos ([documentación](https://open-meteo.com/en/docs/air-quality-api)) | Nada | Polvo y espesor óptico de aerosoles por horas en `*.context.json` y `history/context/` | «Contains modified Copernicus Atmosphere Monitoring Service information [año]. Neither the European Commission nor ECMWF is responsible for any use that may be made of the information it contains.», junto a la de Open-Meteo | Visible junto al dato; el fichero la lleva en `source.attribution` | 2026-12-23 |
| EUMETSAT (irradiancia por satélite, vía Open-Meteo) | Sin texto de reconocimiento propio localizado | — | Irradiancia observada en Parquet | Se nombra como origen junto a Open-Meteo | Pendiente de verificar | 2026-12-10 (búsqueda sin resultado) |
| ERA5 (Copernicus C3S, ECMWF), vía Open-Meteo y PVGIS | [CC BY](https://cds.climate.copernicus.eu/licences/cc-by) | TMY de PVGIS y año real | — | «Contains modified Copernicus Climate Change Service information [año]. Neither the European Commission nor ECMWF is responsible for any use that may be made of the Copernicus information or data it contains.» | Cita bibliográfica (Hersbach et al.) sin verificar | 2026-12-14 (licencia), 2026-12-10 (texto) |
| PVGIS (JRC) | [Condiciones de uso](https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/general-information/usage-conditions-data-protection_en): sin restricciones de uso | `data/weather/pvgis/*.json`, `data/weather/pvgis/pvgis_seriescalc_merida_annual.csv`, `apps/web/public/validation/pvgis.json`, `apps/web/public/validation/pvgis_interannual.json` | — | «Data and calculations based on PVGIS – © European Union, Joint Research Centre» | Visible donde se muestren resultados; sin sugerir respaldo de la Comisión | 2026-12-14 |
| REData (Red Eléctrica) | [Aviso legal](https://www.ree.es/es/aviso-legal): publicación informativa y no comercial | **Nada**: el navegador del visitante consulta REE (ADR 0016) | Nada | «Fuente: Red Eléctrica (REData)», con la fecha de actualización o consulta | No comercial; no alterar el sentido; sin logotipos | 2026-12-14 |
| ESIOS, boletines mensuales ERNI | [Aviso legal de Red Eléctrica](https://www.ree.es/es/aviso-legal), el mismo que enlaza ESIOS | Cifras mensuales de un nudo (PDBF, ERNI, %ERNI) en `data/market/`, KPIs derivados en `docs/devlog/erni-merida220/year_erni.json` y una figura; la web no los sirve | Nada | «Fuente: Red Eléctrica (ESIOS)», URL del boletín y fecha del documento | Solo fines informativos y no comerciales; no CC BY; no redistribuir los boletines completos. ESIOS reutiliza los identificadores: `SOURCE.md` guarda URL, fecha, SHA-256 del PDF y periodo impreso | 2026-12-14 (aviso legal; los boletines, aún no abiertos) |
| BOE (normativa) | [Licencia de reutilización](https://www.boe.es/informacion/aviso_legal/index.php): comercial y no comercial | Citas y valores normativos en `data/registry/`, `data/dynamics/` y `data/regulation/`; cifras y citas de anuncios BOE-B en `data/references/boe_projects.yaml` (ADR 0036) | — | «Basado en datos de la Agencia Estatal Boletín Oficial del Estado» con enlace a https://www.boe.es | No desnaturalizar; los textos consolidados se declaran informativos | 2026-12-14 |
| AEMET OpenData | [Nota legal](http://www.aemet.es/es/nota_legal): «Autorizado el uso de la información y su reproducción citando a Aemet como autora de la misma» | Solo métricas de contraste en `data/validation/input_crosscheck.json` (ADR 0040) | Nada | «Fuente: AEMET» con el indicativo de la estación | Clave personal; los registros en bruto quedan en `data/cache/` (no versionado) | 2026-12-17 |
| CAMS solar radiation time-series (Copernicus ADS) | CC BY ([página del conjunto](https://ads.atmosphere.copernicus.eu/datasets/cams-solar-radiation-timeseries), DOI 10.24381/5cab0912) | Solo métricas de contraste en `data/validation/input_crosscheck.json` (ADR 0040) | Nada | «CAMS solar radiation time-series, DOI 10.24381/5cab0912» (**texto exacto de atribución de Copernicus pendiente**) | Clave ADS; límite de peticiones diario por usuario | 2026-12-17 |
| ENTSO-E Transparency Platform, 17.1.G precios de desbalance | CC BY 4.0, ítem #27 de la [lista de reutilización](https://transparencyplatform.zendesk.com/hc/en-us/articles/40921911218961-Legal-Terms-and-Conditions) | Solo un resumen estadístico en `data/validation/input_crosscheck.json` (ADR 0040) | Nada | «Fuente: ENTSO-E Transparency Platform» con enlace a CC BY 4.0 | Token personal; **no** se piden precios del mercado diario (Art. 12.1.d, excluidos de la lista) | 2026-12-17 |

## Muestras de investigación (`data/research/samples/`)

Las muestras adicionales de **OMIE** (`omie-intraday`, `omie-curves`), **Open-Meteo** (`open-meteo-ensemble`, `open-meteo-historical-forecast`) y **PVGIS 5.3** (`pvgis-seriescalc`, `pvgis-horizon`) en `data/research/samples/` se cubren bajo las filas anteriores de sus respectivos proveedores (verificadas el `2026-12-16`).

| Fuente | Licencia o condiciones | Qué se redistribuye (repositorio y web) | Qué se redistribuye en `live-runs` | Atribución exacta | Restricciones | Verificado |
|---|---|---|---|---|---|---|
| Ember, datos abiertos de electricidad | [CC BY 4.0](https://ember-energy.org/creative-commons/) ([OpenAPI](https://api.ember-energy.org/v1/openapi.json)) | Muestra recortada `data/research/samples/ember/2026-12-16.csv` | Nada | «Monthly wholesale electricity price data, Ember (CC BY 4.0)» | Sin restricciones comerciales; la API v1 (`/electricity-generation/monthly`, etc.) exige clave gratuita | 2026-12-16 |
| NLR / NREL Annual Technology Baseline (ATB 2025, vía OEDI) | Datos abiertos DOE / OEDI ([OEDI 8759](https://data.openei.org/submissions/8759), [ATB](https://atb.nlr.gov/)) | Muestra recortada `data/research/samples/nrel-atb/2026-12-16.csv` | Nada | «National Laboratory of the Rockies (NLR / NREL), 2025 Annual Technology Baseline (ATB), OEDI submission 8759» | Costes de referencia de EE. UU. en USD 2023; declarar siempre ámbito geográfico y año | 2026-12-16 |

## No se usan

| Fuente | Situación |
|---|---|
| API de ESIOS con token | Catálogo `/indicators` abierto (2 085 indicadores); la lectura de series `/indicators/{id}` devuelve `403` sin `x-api-key` personal y bajo aviso legal no comercial de REE (`2026-12-16`) |
| Energy-Charts API (Fraunhofer ISE) | **Descartada por licencia incompatible** (`2026-12-16`): la respuesta declara *«for private and internal use only. The utilization of any data, whether in its raw or derived form, for external or commercial purposes is expressly prohibited»* |

## Dentro de las descargas
CSV y JSON de `/historico` llevan el aviso de planta ficticia y el crédito de cada fuente
(`apps/web/src/data/attribution.ts`). Las líneas de crédito del CSV empiezan por `#`.

## Software de terceros
Ver `THIRD_PARTY_NOTICES.md` y ADR 0028 (ANDES, kvxopt, BLAST-Lite).
