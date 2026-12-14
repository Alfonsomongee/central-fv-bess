# ADR 0028 — Licencias de datos y frontera de licencias del código

- Estado: **aceptada** (2026-12-14, autor): frontera con ANDES por la opción B, en un PR propio antes
  de la entrega 2; las condiciones de Open-Meteo las consulta el autor con ellos y no se cambia nada
  entretanto
- Fecha: 2026-12-14
- Relacionada: ADR 0004 (repositorio público), ADR 0011 (ANDES), ADR 0014, 0016, 0020, 0023.
  Inventario operativo: `docs/DATA_LICENSES.md`.

## Contexto
ADR 0004 licencia el código bajo Apache-2.0 y la documentación y los datos propios bajo CC BY 4.0.
El repositorio, la web y la rama `live-runs` redistribuyen además datos de terceros y dependen de
software de terceros con condiciones propias. Las entregas de motor v1.3 añaden fuentes (ESIOS, BOE).
Nada de este ADR es asesoramiento jurídico.

## Condiciones vigentes (consultadas el 2026-12-14)

### OMIE — <https://www.omie.es/es/aviso-legal>
> «la Información de carácter público y gratuito puede ser utilizada libremente, siempre que se
> respete íntegramente su contenido original» […] «En caso de que se utilice la información de la
> página Web de OMIE en su formato original, se debe citar la fuente.»

### Red Eléctrica: REData y ESIOS — <https://www.ree.es/es/aviso-legal>
El pie de `esios.ree.es` enlaza este mismo aviso legal (§5.1).
> «el usuario podrá visualizar y obtener una copia privada temporal de los contenidos […]
> publicarlo en su página web o crear materiales corporativos o académicos siempre que sea con
> fines informativos y no con finalidad comercial.»

Obliga además a citar a la Sociedad como fuente, no desnaturalizar los datos y mencionar la fecha
de su última actualización. Fuera de ese supuesto, prohíbe reproducir, distribuir, extraer o
reutilizar sin autorización escrita. El token de la API de ESIOS se pide con nombre, correo y
motivo de uso; su formulario no muestra condiciones adicionales.

Esto corrige `docs/LICENSING.md`, que no recogía la excepción de publicación informativa y no
comercial.

### Open-Meteo — <https://open-meteo.com/en/terms> y <https://open-meteo.com/en/licence>
Son dos cosas distintas:
- **Los datos**: CC BY 4.0, que permite uso comercial. Exige crédito, enlace a la licencia e indicar
  los cambios, y añade: «You must include a link next to any location Open-Meteo data are displayed».
- **El API gratuito**: «You may only use the free API services for non-commercial purposes», con
  menos de 10 000 llamadas al día. Entre los ejemplos de uso comercial cita «Commercial products or
  promotional activities».

### ERA5 (C3S) y CAMS (ADS)
<https://cds.climate.copernicus.eu/licences/cc-by> y
<https://ads.atmosphere.copernicus.eu/licences/cc-by>: CC BY. Texto de reconocimiento de ECMWF ya
verificado el 2026-12-10 (`docs/DATA_LICENSES.md`). CAMS no se usa hoy.

### PVGIS —
<https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/general-information/usage-conditions-data-protection_en>
> «The information provided by PVGIS is free and there are no restrictions on its use.»

Pide reconocer la fuente, con atribución visible donde se muestren resultados, incluidos informes
exportados, sin sugerir respaldo de la Comisión.

### ENTSO-E Transparency Platform —
<https://transparencyplatform.zendesk.com/hc/en-us/articles/40921911218961-Legal-Terms-and-Conditions>
Los términos de uso remiten (cláusula 2.5) a una lista de datos de reutilización libre; su historial
indica que incorporó CC BY 4.0 el 18/02/2022. **No se usa hoy**, y el PDF de la lista no se ha
abierto: antes de usar un dato hay que comprobar que figura en ella.

### BOE — <https://www.boe.es/informacion/aviso_legal/index.php>
Reutilización permitida «para fines comerciales y no comerciales». Cita obligatoria con enlace a
`https://www.boe.es`: «Fuente de los datos: Agencia Estatal Boletín Oficial del Estado» para copia y
«Basado en datos de la Agencia Estatal Boletín Oficial del Estado» para extracciones o derivados.
En legislación consolidada hay que decir que es un texto consolidado de carácter informativo.

## Decisión (datos)
1. **Los datos de terceros no se relicencian.** Ni Apache-2.0 ni CC BY 4.0 del repositorio alcanzan
   a las cifras de terceros que haya en `data/`, en los runs publicados o en `live-runs`, aunque el
   fichero esté en un directorio con licencia propia (incluido `data/registry/`).
2. **Ninguna fuente nueva entra sin su fila** en `docs/DATA_LICENSES.md`.
3. **Las descargas de la web llevan el crédito dentro del fichero**: líneas `#` antes de la cabecera
   en CSV (se leen con `comment="#"`) y los campos `notice` y `data_sources` en JSON
   (`apps/web/src/data/attribution.ts`).
4. El README de `live-runs` lleva el crédito de Open-Meteo y OMIE.
5. El proyecto se mantiene **no comercial**: sin publicidad, suscripciones ni venta. De ello
   dependen el API gratuito de Open-Meteo y la publicación de datos de Red Eléctrica.

## Frontera de licencias del código

### Cómo se usa hoy ANDES
- `andes>=2.0` es dependencia directa de `engine/pyproject.toml` (instalada `2.0.0`,
  **GPL-3.0-or-later** según sus metadatos). Arrastra `kvxopt 1.3.3.4`, también
  **GPL-3.0-or-later**. Son las dos únicas dependencias de Python instaladas que declaran copyleft
  GPL en sus metadatos.
- Se **importa en el mismo proceso** (`engine/vega/dynamics/event.py`, `import andes`), no por
  subproceso. `engine/vega/cli.py` importa `vega.dynamics` al cargar, así que **cualquier** orden
  `vega` carga ANDES.
- El repositorio no contiene ni redistribuye código de ANDES: se instala desde PyPI. La web no lo
  incluye.
- Los artefactos (trazas en Parquet y manifiestos) son salida del programa; la FAQ de la GPL
  (`#GPLOutput`) indica que, en general, la licencia del programa no alcanza a su salida.

### Lectura
- Según la FAQ de la GPL (`#IfInterpreterIsGPL`, `#GPLStaticVsDynamic`), un programa interpretado
  que usa bibliotecas GPL mediante enlaces debe publicarse de forma compatible con la GPL.
- Apache-2.0 es compatible con GPLv3 en un solo sentido
  (<https://www.apache.org/licenses/GPL-compatibility.html>): publicar el código de `vega` bajo
  Apache-2.0 encaja, pero quien **distribuya el conjunto** con ANDES (imagen, instalador, paquete
  con dependencias) tiene que hacerlo en los términos de la GPLv3.

### Opciones
| Opción | Qué implica | Coste | Qué gana y qué pierde |
|---|---|---|---|
| A. Dejarlo y documentarlo | Aviso en `THIRD_PARTY_NOTICES.md` y README | hecho en este PR | Sin trabajo. Quien instale el motor recibe GPL sin haberlo elegido |
| B. ANDES como extra opcional | `vega[dynamics]`, importación diferida en el CLI, CI con el extra | medio día, sin cambio de modelo | El motor base queda sin dependencias GPL. La parte dinámica sigue siendo GPL al combinarse |
| C. Proceso separado | Paquete aparte bajo GPL que habla con `vega` por ficheros | 2 a 3 días | Frontera más nítida; la FAQ advierte que depende de lo estrecha que sea la comunicación |
| D. Relicenciar `vega.dynamics` o el motor como GPL-3.0-or-later | Enmienda de ADR 0004 | bajo | Sin ambigüedad; se pierde la permisividad de esa parte |

**Decidido: B.** ANDES pasa al extra `vega[dynamics]`, el CLI lo importa solo al pedir un evento y
el CI instala el extra. Va en un PR propio antes de la entrega 2, que añade más código sobre ANDES.
Aplicado el 2026-12-14 (`engine/tests/test_optional_andes.py`); «Cómo se usa hoy ANDES» describe el
estado anterior.

### NREL BLAST-Lite
`engine/vega/bess/degradation.py` porta ecuaciones, coeficientes y la estructura de actualización de
estado de BLAST-Lite (ADR 0023), licencia BSD-3-Clause
(<https://github.com/NatLabRockies/BLAST-Lite/blob/main/LICENSE>). La licencia exige conservar el
aviso de copyright: se añade en `THIRD_PARTY_NOTICES.md`.

## Consecuencias
- Quien lea los CSV descargados por programa tiene que ignorar las líneas `#`.
- Queda sin cumplir la petición de Open-Meteo de un enlace junto a los datos en las pantallas: hoy
  se nombra la fuente pero no se enlaza. Se resuelve en la integración de interfaz (entrega 5 o el
  rediseño de ADR 0027), no en este PR de datos.
- Preguntas abiertas en `docs/OPEN_QUESTIONS.md`.
