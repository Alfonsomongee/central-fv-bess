# Licencias y uso de datos

## Licencias del proyecto (decididas en ADR 0004)
| Parte | Licencia | Motivo |
|---|---|---|
| Código (`apps/`, `engine/`, `packages/`, `scripts/`) | Apache-2.0 | Permisiva y con cláusula de patentes; habitual en software de ingeniería |
| Documentación y datos propios (`docs/`, `data/registry/`, `data/topology/`) | CC BY 4.0 | Reutilizable con atribución |
| Generadores 3D (`assets-src/`) | Apache-2.0 | Son código |
| Modelos 3D generados (`.glb`) | CC BY 4.0 | Reutilizables con atribución |

El repositorio es público. `LICENSE` contiene el texto de Apache-2.0; la licencia CC BY 4.0 se
declara en el README y en la cabecera de los documentos y ficheros de datos.

## Datos de terceros (verificar condiciones antes de publicar)
| Fuente | Uso | Qué comprobar |
|---|---|---|
| PVGIS (JRC, Comisión Europea) | TMY y `PVcalc` para la validación §2.1 (`data/weather/pvgis/`) | **Verificado (2026-12-08, página «Usage conditions & data protection» del JRC, apartado 1)**: uso libre, con atribución visible («Data and calculations based on PVGIS – © European Union, Joint Research Centre») y sin sugerir respaldo de la Comisión. Los datos ERA5 incluidos llevan licencia CC BY de Copernicus (fila siguiente). La atribución se muestra bajo la tabla del contraste PVGIS en `/como-esta-hecho` |
| ERA5 (Copernicus C3S, ECMWF), vía Open-Meteo y el TMY de PVGIS | Origen de la meteorología del run y del TMY | **Verificado (2026-12-10)**: licencia **CC BY 4.0** (`cds.climate.copernicus.eu/licences/cc-by`). Atribución según la guía de ECMWF «How to acknowledge and cite a Climate Data Store (CDS) catalogue entry» (paso 3): «Contains modified Copernicus Climate Change Service information [año]» —los datos llegan procesados por Open-Meteo y PVGIS— más la exención «Neither the European Commission nor ECMWF is responsible for any use that may be made of the Copernicus information or data it contains.» Se muestra en `/como-esta-hecho` bajo las series de terceros. Pendiente: la cita bibliográfica de ERA5 (Hersbach et al.), no verificada |
| Open-Meteo | Meteorología histórica | **Verificado (2026-12-07, `open-meteo.com/en/terms`)**: datos bajo **CC BY 4.0**; el **API gratuito** es solo para **uso no comercial** (webs divulgativas/educativas sin publicidad ni suscripciones, < 10.000 llamadas/día) con atribución obligatoria a Open-Meteo y datos ERA5/Copernicus; uso comercial exige suscripción de pago |
| Open-Meteo Satellite Radiation API y Forecast API | Días reales diarios (ADR 0014): irradiancia observada por satélite (productos EUMETSAT) y previsión | **Verificado (2026-12-10, `open-meteo.com/en/terms` y `open-meteo.com/en/docs/satellite-radiation-api`)**: mismas condiciones que la fila anterior (CC BY 4.0, API gratuito no comercial, < 10.000 llamadas/día; el workflow hace 3). Pendiente: no se ha encontrado texto de reconocimiento específico de EUMETSAT; se atribuye a Open-Meteo y se nombra EUMETSAT como origen en cada manifest |
| OMIE | Precios de mercado | **Verificado (2026-12-07, `omie.es/es/aviso-legal`)**: información pública y gratuita de **uso libre** respetando íntegramente el contenido original y **citando la fuente (OMIE)**; uso divulgativo, sin responsabilidad de OMIE |
| REData (REE, `apidatos.ree.es`) | Demanda peninsular real y prevista en la sala de control (ADR 0016) | **Verificado en parte (2026-12-12, `ree.es/es/datos/apidatos` y `ree.es/es/aviso-legal`)**: uso informativo y no comercial citando de forma clara a Red Eléctrica, sin alterar el sentido y con la fecha de actualización. El aviso prohíbe reproducir o distribuir sin autorización escrita, así que **no se redistribuye nada**: el navegador del visitante consulta REE y la web muestra «Fuente: Red Eléctrica (REData)» con la hora de consulta. No hay límite de peticiones publicado |
| e·sios (REE) | No se usa (exige token personal) | Condiciones del token y atribución |
| BOE, REE, CNMC | Normativa | Cita con referencia y fecha |
| Fuentes tipográficas IBM Plex | UI | SIL OFL 1.1: incluir licencia al autoalojar |
| Poly Haven, ambientCG | Texturas y HDRI | CC0; `SOURCE.md` junto a cada recurso |

Cada fichero en `data/weather/` y cada serie de precios lleva al lado un `SOURCE.md` con URL,
fecha de descarga y licencia.

## Marcas y nombres
- Ningún equipo lleva marca comercial real en la UI ni en los modelos 3D.
- "Vega del Guadiana" es una comarca real y existen proyectos reales con nombres parecidos (por
  ejemplo, plantas "La Vega I y II" en Málaga). El disclaimer de planta ficticia es suficiente, pero
  evita logotipos o identidades que imiten a un promotor real.
