# Datos de terceros: licencia, redistribución y atribución

Una fila por fuente (ADR 0028). **Ninguna fuente nueva entra en el repositorio, la web o
`live-runs` sin su fila aquí.** Los datos de terceros conservan su licencia: la Apache-2.0 y la
CC BY 4.0 del repositorio no los alcanzan. Las citas de cada aviso legal están en ADR 0028.

## En uso

| Fuente | Licencia o condiciones | Qué se redistribuye (repositorio y web) | Qué se redistribuye en `live-runs` | Atribución exacta | Restricciones | Verificado |
|---|---|---|---|---|---|---|
| OMIE, mercado diario | [Aviso legal](https://www.omie.es/es/aviso-legal): uso libre respetando el contenido y citando la fuente | `data/market/*.csv`; precios e ingresos calculados en `apps/web/public/runs/` y en las descargas | Precios e ingresos en Parquet, manifiestos y `history/`; también en la tabla `daily_ledger` de Supabase | «Fuente: OMIE (https://www.omie.es/)» | No alterar los precios; lo calculado se presenta como cálculo del proyecto | 2026-12-14 |
| Open-Meteo, datos (archivo ERA5 / IFS, satélite y previsión) | [CC BY 4.0](https://open-meteo.com/en/licence) | `data/weather/open_meteo_*.csv`; meteorología y series derivadas en los runs | Parquet, manifiestos y `history/` | «Weather data by Open-Meteo.com (https://open-meteo.com/)», con enlace a CC BY 4.0 e indicación de cambios | Enlace junto a los datos mostrados (**pendiente en la interfaz**) | 2026-12-14 |
| Open-Meteo, API gratuito | [Términos](https://open-meteo.com/en/terms) | No aplica (es el servicio, no el dato) | No aplica | — | Solo uso no comercial; menos de 10 000 llamadas al día; «actividades promocionales» cuentan como comerciales | 2026-12-14 |
| EUMETSAT (irradiancia por satélite, vía Open-Meteo) | Sin texto de reconocimiento propio localizado | — | Irradiancia observada en Parquet | Se nombra como origen junto a Open-Meteo | Pendiente de verificar | 2026-12-10 (búsqueda sin resultado) |
| ERA5 (Copernicus C3S, ECMWF), vía Open-Meteo y PVGIS | [CC BY](https://cds.climate.copernicus.eu/licences/cc-by) | TMY de PVGIS y año real | — | «Contains modified Copernicus Climate Change Service information [año]. Neither the European Commission nor ECMWF is responsible for any use that may be made of the Copernicus information or data it contains.» | Cita bibliográfica (Hersbach et al.) sin verificar | 2026-12-14 (licencia), 2026-12-10 (texto) |
| PVGIS (JRC) | [Condiciones de uso](https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/general-information/usage-conditions-data-protection_en): sin restricciones de uso | `data/weather/pvgis/*.json`, `apps/web/public/validation/pvgis.json` | — | «Data and calculations based on PVGIS – © European Union, Joint Research Centre» | Visible donde se muestren resultados; sin sugerir respaldo de la Comisión | 2026-12-14 |
| REData (Red Eléctrica) | [Aviso legal](https://www.ree.es/es/aviso-legal): publicación informativa y no comercial | **Nada**: el navegador del visitante consulta REE (ADR 0016) | Nada | «Fuente: Red Eléctrica (REData)», con la fecha de actualización o consulta | No comercial; no alterar el sentido; sin logotipos | 2026-12-14 |
| BOE (normativa) | [Licencia de reutilización](https://www.boe.es/informacion/aviso_legal/index.php): comercial y no comercial | Citas y valores normativos en `data/registry/` | — | «Basado en datos de la Agencia Estatal Boletín Oficial del Estado» con enlace a https://www.boe.es | No desnaturalizar; los textos consolidados se declaran informativos | 2026-12-14 |

## Previstas (motor v1.3)

| Fuente | Licencia o condiciones | Qué se redistribuirá | Atribución exacta | Restricciones | Verificado |
|---|---|---|---|---|---|
| ESIOS, boletines mensuales ERNI (entrega 1) | [Aviso legal de Red Eléctrica](https://www.ree.es/es/aviso-legal), el mismo que enlaza ESIOS | Cifras mensuales de un nudo (PDBF, ERNI, %ERNI) en `data/`, KPIs derivados y una figura | «Fuente: Red Eléctrica (ESIOS)», URL del boletín y fecha del documento | Solo fines informativos y no comerciales; no CC BY; no redistribuir los boletines completos. ESIOS reutiliza los identificadores: `SOURCE.md` guarda URL, fecha, SHA-256 del PDF y periodo impreso | 2026-12-14 (aviso legal; los boletines, aún no abiertos) |

## No se usan

| Fuente | Situación |
|---|---|
| ENTSO-E Transparency Platform | Antes de usar un dato, comprobar que figura en la [lista de reutilización libre](https://transparencyplatform.zendesk.com/hc/en-us/articles/40921911218961-Legal-Terms-and-Conditions) |
| CAMS (Atmosphere Data Store) | [CC BY](https://ads.atmosphere.copernicus.eu/licences/cc-by) |
| API de ESIOS con token | Exige token personal; no se ha pedido |

## Dentro de las descargas
CSV y JSON de `/historico` llevan el aviso de planta ficticia y el crédito de cada fuente
(`apps/web/src/data/attribution.ts`). Las líneas de crédito del CSV empiezan por `#`.

## Software de terceros
Ver `THIRD_PARTY_NOTICES.md` y ADR 0028 (ANDES, kvxopt, BLAST-Lite).
