# ADR 0006 — Dependencias de la semana 1 y restricciones de Smart App Control

- Estado: aceptada (el autor aprueba las dependencias a través de esta ADR, conversación del 2026-12-07)
- Fecha: 2026-12-07

## Contexto
CLAUDE.md exige un ADR para cualquier dependencia fuera del stack declarado. La semana 1 necesita
leer YAML, validar el registro contra un JSON Schema, generar tipos TypeScript y pydantic desde ese
esquema, una CLI para el motor y un cliente HTTP para descargar datos de mercado y meteorología.

El PC del autor tiene **Smart App Control** activado: Windows bloquea DLL y ejecutables sin
reputación. Comprobado el 2026-12-07 con Python 3.12 en esa máquina:

| Paquete | Resultado |
|---|---|
| numpy, pandas, pyarrow, pydantic-core, pyyaml, pint, requests, jsonschema, datamodel-code-generator | importan |
| scipy 1.18.1 (última) | **bloqueado** (`scipy.linalg._solve_toeplitz`), y con él pvlib y pandapower |
| scipy 1.14.1, 1.15.3, 1.16.3 | importan, incluido `scipy.optimize.milp` |
| pvlib 0.16.1 y pandapower 3.5.6 con scipy 1.16.3 | importan |
| highspy | **bloqueado** |
| librt (dependencia de mypy ≥ 1.19) | **bloqueado** |
| ANDES | se instala pero no arranca (`os error 3`); pendiente de diagnóstico para la semana 3 |
| Lanzadores `.exe` que genera uv (`pytest.exe`, `vega.exe`) | **bloqueados**; `python -m …` funciona |

## Decisión

| Necesidad | Elección | Alternativas descartadas | Motivo |
|---|---|---|---|
| YAML en Python | **PyYAML** (`yaml.safe_load`) | ruamel.yaml | La más usada; `safe_load` no ejecuta etiquetas arbitrarias; funciona sin su extensión C |
| Modelo y validación del registro | **pydantic v2** (ya en el stack) con modelos generados desde el JSON Schema | jsonschema en tiempo de ejecución | Una sola validación tipada; el JSON Schema sigue siendo la fuente |
| JSON Schema → pydantic | **datamodel-code-generator** (solo desarrollo) | escribir los modelos a mano | El más usado para este fin; evita dos definiciones que divergen |
| JSON Schema → TypeScript | **json-schema-to-typescript** (npm, solo desarrollo) | quicktype | El más usado para este fin; salida simple |
| Unidades | **pint** (ya en el stack) | — | Comprueba que cada unidad del registro es válida y coherente con el sufijo de la clave |
| CLI del motor | **argparse** (biblioteca estándar) | Typer, Click | Cero dependencias; basta para `vega registry check`, `vega run`, `vega select-day` |
| Cliente HTTP | **requests** | httpx | pvlib ya depende de requests: no añade nada al entorno |
| Optimización (HiGHS) | **`scipy.optimize.milp`** | highspy | Es HiGHS empaquetado en scipy; highspy está bloqueado en la máquina del autor |
| scipy | **fijado a `>=1.16,<1.17`** | última versión | La última está bloqueada por Smart App Control; revisar al subir de versión |
| mypy | **`>=1.18,<1.19`, instalado sin binarios** | última versión | ≥ 1.19 depende de `librt`, bloqueado |

Reglas que se derivan:
- En local, las herramientas de Python se ejecutan como `uv run --directory engine python -m <herramienta>`.
- Antes de añadir o subir de versión una dependencia con código compilado, se comprueba que importa
  en la máquina del autor; si no, se busca una versión anterior que sí lo haga y se documenta aquí.
- Las versiones exactas viven solo en `uv.lock` y `pnpm-lock.yaml`.

## Consecuencias
- El CI (Linux y Windows sin Smart App Control) usa las mismas versiones fijadas que el autor, de modo
  que lo que pasa en CI también pasa en local.
- Subir scipy, mypy o añadir highspy exige repetir la comprobación y actualizar esta ADR.
- Enmienda 2026-12-09 (ADR 0011): comprobado que `andes==2.0.0` instala y ejecuta PFlow + TDS con `scipy==1.16.3` sin bloqueo; pasa a dependencia directa de `engine` con validación automática en CI Linux y Windows.
