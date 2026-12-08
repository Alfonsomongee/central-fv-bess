# PVGIS 5.3 — benchmark anual de VALIDATION §2.1 (ADR 0007)

Data and calculations based on PVGIS – © European Union, Joint Research Centre.
Photovoltaic Geographical Information System (PVGIS) - Joint Research Centre:
https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis_en

La Comisión Europea no respalda este proyecto ni es responsable del uso de esta información.

## Ficheros
| Fichero | Herramienta | Petición (2026-12-08) |
|---|---|---|
| `pvgis_tmy_merida.json` | `tmy` | `https://re.jrc.ec.europa.eu/api/v5_3/tmy?lat=38.92&lon=-6.34&usehorizon=0&outputformat=json` |
| `pvgis_pvcalc_merida_tracker1.json` | `PVcalc` | `https://re.jrc.ec.europa.eu/api/v5_3/PVcalc?lat=38.92&lon=-6.34&peakpower=1&loss=6.72&pvtechchoice=crystSi&mountingplace=free&inclined_axis=1&inclinedaxisangle=0&usehorizon=0&outputformat=json` |

- Emplazamiento: `site.latitude_deg`, `site.longitude_deg` del registro (38,92° N, 6,34° O).
- Radiación PVGIS-SARAH3 y meteorología ERA5, 2005–2023 (según el bloque `inputs` de cada respuesta).
- `loss = 6,72 %` equivale a las pérdidas DC y al rendimiento del inversor del registro; el test
  reescala el resultado a la cadena exacta.
- Se guardan sin modificar. El motor los lee con `vega.data.pvgis`.

## Condiciones de uso
- PVGIS: uso libre con atribución visible donde se muestren los resultados y sin sugerir respaldo
  de la Comisión Europea. Página «Usage conditions & data protection», apartado 1 (verificado el
  2026-12-08): https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/general-information/usage-conditions-data-protection_en
- ERA5 (Copernicus C3S): la ficha del dataset declara licencia CC BY (DOI 10.24381/cds.adbb2d47).
  El texto exacto de atribución de ERA5 está pendiente de verificar (OPEN_QUESTIONS).
