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

## Datos y software de terceros
Los datos de terceros conservan su licencia: ni Apache-2.0 ni CC BY 4.0 los alcanzan. La tabla por
fuente (condiciones, qué se redistribuye, atribución y restricciones) está en
`docs/DATA_LICENSES.md`; las citas de cada aviso legal y la frontera del motor con ANDES (GPLv3),
en ADR 0028; los avisos de software, en `THIRD_PARTY_NOTICES.md`.

Tipografía: Archivo variable (ADR 0021), SIL OFL 1.1. Texturas y HDRI de Poly Haven y ambientCG:
CC0, con `SOURCE.md` junto a cada recurso.

Cada fichero en `data/weather/` y cada serie de precios lleva al lado un `SOURCE.md` con URL,
fecha de descarga y licencia.

## Marcas y nombres
- Ningún equipo lleva marca comercial real en la UI ni en los modelos 3D.
- "Vega del Guadiana" es una comarca real y existen proyectos reales con nombres parecidos (por
  ejemplo, plantas "La Vega I y II" en Málaga). El disclaimer de planta ficticia es suficiente, pero
  evita logotipos o identidades que imiten a un promotor real.
