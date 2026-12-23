# Planta Híbrida Vega del Guadiana

[![CI](https://github.com/Alfonsomongee/central-fv-bess/actions/workflows/ci.yml/badge.svg)](https://github.com/Alfonsomongee/central-fv-bess/actions/workflows/ci.yml)
[![Código: Apache-2.0](https://img.shields.io/badge/c%C3%B3digo-Apache--2.0-informational)](LICENSE)
[![Datos y docs: CC BY 4.0](https://img.shields.io/badge/datos%20y%20docs-CC%20BY%204.0-informational)](https://creativecommons.org/licenses/by/4.0/)
[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25417452.svg)](https://doi.org/10.5281/zenodo.25417452)

Gemelo digital de una planta **ficticia** de 162 MWp fotovoltaica y 96 MW / 384 MWh de baterías
grid-forming, conectada a 220 kV con 120 MW de acceso, en el término de Mérida (Badajoz).
Meteorología, precios OMIE y normativa reales; dimensionado contrastado con hibridaciones reales en
Extremadura ([ADR 0002](docs/adr/0002-emplazamiento-y-dimensionado.md)).

**Demo:** <https://web-ekwi.vercel.app>

![La planta al amanecer del 26 de mayo de 2026, con los seguidores inclinados hacia el este](apps/web/public/og.png)

> La planta no existe. Los resultados no sirven para estudios de conexión ni decisiones de inversión.
> La dinámica es fasorial (RMS), no electromagnética (EMT). Límites del modelo:
> [`docs/MODEL_CARD.md`](docs/MODEL_CARD.md).

*English: an open digital twin of a fictional 162 MWp PV + 96 MW / 384 MWh grid-forming BESS plant
in Mérida (Spain), driven by real weather, real day-ahead prices and Spanish grid code. The site is
available in Spanish and English.*

## Qué se ve
Un día real, el 26 de mayo de 2026, en cinco capítulos y un evento:

1. **Antes del amanecer.** La batería espera con carga baja; la energía todavía se paga.
2. **Amanecer.** Los seguidores giran desde el este con backtracking para no sombrearse.
3. **Mediodía.** El precio del mercado diario cae a valores negativos; la batería absorbe y se recorta el resto.
4. **Atardecer.** La batería descarga hacia la red cuando la energía vuelve a pagarse.
5. **El balance.** Energía desplazada y recorte evitado frente a un escenario sin batería (contrafactual, etiquetado).
6. **El evento.** Pérdida brusca de generación en la red: grid-forming frente a grid-following, simulado en ANDES (RMS).

La [sala de control](https://web-ekwi.vercel.app/sala-de-control) muestra el mismo día
con criterios ISA-101, y [cómo está hecho](https://web-ekwi.vercel.app/como-esta-hecho)
explica modelos, fuentes y validación.

## De dónde sale cada número
```mermaid
flowchart LR
  REG["data/registry<br/>parámetros con fuente"] --> ENG
  TOP["data/topology<br/>unifilar y red"] --> ENG
  MET["data/weather<br/>meteorología"] --> ENG
  OMIE["data/market<br/>precios OMIE"] --> ENG
  ENG["engine/vega<br/>pvlib · pandapower · HiGHS · ANDES"] --> RUN["runs publicados<br/>Parquet + manifiesto"]
  RUN --> WEB["apps/web<br/>escena 3D · sala de control"]
  REG --> WEB
```
Ningún valor de dominio está escrito en la web: sale del registro (`kind`, fuente y `verified` en
cada parámetro) o de un run publicado. Un script lo comprueba en CI.

## Validación
Resumen de [`docs/MODEL_CARD.md`](docs/MODEL_CARD.md); los tests están en `engine/tests/`.

| Bloque | Contraste | Resultado | Tolerancia |
|---|---|---|---|
| Invariantes | balance de potencia, energía, signos, límites del POI | balance `≤ 1,8e-17 pu` en el run publicado | 1e-6 pu |
| FV | día claro frente a Ineichen; anual frente a PVGIS 5.3 | día claro `0,50 %`; irradiancia en el plano `+0,48 %`; rendimiento anual `+3,57 %` (**no cumple**, ver sesgos) | ≤ 2 % / ≤ 3 % |
| BESS | rendimiento AC-AC, tiempo de descarga y degradación 10 años | `88,00 %` a 96 MW; BLAST-Lite 10 años `89,17 %` SoH vs referencia (`±2 pp`) | ± 0,5 pp / ± 2 pp |
| Red estática | flujo de cargas frente a cálculo manual, IEEE 9 barras, IEC 60909 | `< 0,001 %` en tensión y pérdidas | ≤ 0,5 % |
| Dinámica RMS | ANDES frente a soluciones analíticas y caso oficial | `RoCoF` `0,71 %`; paso a la mitad `0,00017 %` | ≤ 1 % / ≤ 0,1 % |
| Mercado y EMS | MILP frente a enumeración exhaustiva (`cycle_cost` 0 y 10); EMS y recálculo del ingreso | coincidencia exacta; diferencia `< 0,5 %` (`56.653 €` el `2026-05-26`) | exacto / ≤ 0,5 % |

## Reproducir
Requiere Node 22, pnpm y [uv](https://docs.astral.sh/uv/); sin permisos de administrador.
```bash
pnpm install && uv sync --directory engine --extra dynamics     # dependencias
uv run --directory engine python -m vega run launch-day --date 2026-05-26   # recalcula el día publicado
pnpm dev                                        # web en http://localhost:5173
```
`pnpm check` ejecuta tipos, lint, tests de TypeScript y Python, y la comprobación de literales.
`pnpm check:fast` hace lo mismo sin las simulaciones largas del motor (días y años enteros y dinámica).
`pnpm test:visual` compara la escena con capturas de referencia.

## Qué hay aquí
- **Motor de simulación** (`engine/`): FV con pvlib, BESS, controlador de planta, red con
  pandapower, dinámica RMS con ANDES y despacho contra precios de OMIE con HiGHS.
- **Visor y SCADA** (`apps/web/`): escena 3D a escala real gobernada por la simulación y pantallas
  de operación.
- **Datos con fuente** (`data/`): cada parámetro indica de dónde sale y si está verificado.
- **Decisiones** (`docs/adr/`): emplazamiento, dimensionado, modelos y arquitectura.

Estado y siguientes pasos: [`docs/ROADMAP.md`](docs/ROADMAP.md). Cambios:
[`CHANGELOG.md`](CHANGELOG.md). Arquitectura: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).
Diseño: [`docs/DESIGN.md`](docs/DESIGN.md).

## Licencia
Código bajo [Apache-2.0](LICENSE). Documentación, datos propios y modelos 3D bajo
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Datos de terceros con su propia licencia
([docs/DATA_LICENSES.md](docs/DATA_LICENSES.md)). La parte dinámica del motor usa ANDES, con licencia
GPL-3.0-or-later, instalado como extra opcional ([avisos de terceros](THIRD_PARTY_NOTICES.md)).
