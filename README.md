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

![La planta al amanecer y, debajo, lo que ingresó el 26 de mayo de 2026 con batería, 56.653 €, y sin ella, 11.918 €](apps/web/public/og.png)

> La planta no existe. Los resultados no sirven para estudios de conexión ni decisiones de inversión.
> La dinámica es fasorial (RMS), no electromagnética (EMT). Límites del modelo:
> [`docs/MODEL_CARD.md`](docs/MODEL_CARD.md).

*English: an open digital twin of a fictional 162 MWp PV + 96 MW / 384 MWh grid-forming BESS plant
in Mérida (Spain), driven by real weather, real day-ahead prices and Spanish grid code. The site is
available in Spanish and English.*

## Qué se ve
**La portada** (`/`) pregunta qué gana una planta solar con una batería grande, y deja que la batería la lleve quien entra: se
mantiene pulsado para guardar el sol por el que nadie paga y se suelta para venderlo. **El recorrido**
(`/planta`) lo cuenta sobre ese mismo día real, el 26 de mayo de 2026, en cuatro pasos y un cierre:

1. **Mañana.** Sale el sol y la fotovoltaica entrega a la red; la batería ha vendido parte de lo que tenía.
2. **Mediodía.** El precio cae por debajo de cero: la batería guarda lo que puede y el resto se recorta.
   Un comparador enseña el mismo momento sin batería (contrafactual, etiquetado).
3. **Noche.** Sin sol y con la energía más cara, la batería entrega lo que guardó.
4. **El día.** Ingresos con batería y sin ella.
5. **Cierre: un año entero.** El mismo cálculo repetido día a día con un año de precios y meteorología reales.

[La película del día](https://web-ekwi.vercel.app/?cine=1) cuenta lo mismo en minuto y medio. Lo llamativo de la
escena es un dato: la posición del sol, el ángulo de cada fila, la luz que recorre los cables (potencia), la línea de cada
contenedor (carga) y el rojo de los seguidores (energía que se pierde). Esas luces y ese rojo son representaciones. Las nubes
del día de referencia se deducen de su irradiancia; las de los días reales son de un modelo. La dirección visual está en la
[ADR 0046](docs/adr/0046-cal-y-zocalo-y-motor-grafico.md) y los planos, en el [guion](docs/GUION_PLANOS.md).

Un anexo (`/planta?anexo=red`) enseña la respuesta de la batería a una pérdida brusca de generación en
la red, grid-forming frente a grid-following, simulada en ANDES (RMS).

| Ruta | Qué hay |
|---|---|
| [`/operacion`](https://web-ekwi.vercel.app/operacion) | **Hoy**: la planta en este momento, con el sol, las nubes y el viento del día; unifilar con líneas tan gruesas como sus megavatios, estrategias de la batería, subastas y eventos |
| [`/historico`](https://web-ekwi.vercel.app/historico) | **El año**: 35.040 cuartos de hora pintados sobre el campo, registro diario y degradación de la batería a 10 años, con descargas en CSV y JSON |
| [`/como-esta-hecho`](https://web-ekwi.vercel.app/como-esta-hecho) | Modelos, validación, servicios de red, fuentes, límites y registro de parámetros |

Cada ruta tiene su versión en inglés bajo `/en`. Las direcciones antiguas `/sala-de-control` y `/un-ano`
siguen funcionando y llevan a `/operacion` y `/historico`. Los datos de los días reales se pueden usar
fuera de la web: [`docs/LIVE_DATA.md`](docs/LIVE_DATA.md) explica dónde están y qué significa cada columna.

## De dónde sale cada número
```mermaid
flowchart LR
  REG["data/registry<br/>parámetros con fuente"] --> ENG
  TOP["data/topology<br/>unifilar y red"] --> ENG
  MET["data/weather<br/>meteorología"] --> ENG
  OMIE["data/market<br/>precios OMIE"] --> ENG
  ENG["engine/vega<br/>pvlib · pandapower · HiGHS · ANDES"] --> RUN["runs publicados<br/>Parquet + manifiesto"]
  RUN --> WEB["apps/web<br/>escena 3D · operación · año"]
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
Hacen falta Node 22, [pnpm](https://pnpm.io/) y [uv](https://docs.astral.sh/uv/), que descarga Python
3.12 si falta. Todo se instala a nivel de usuario, sin permisos de administrador.

```bash
pnpm install && uv sync --directory engine --extra dynamics
pnpm dev                                              # web en http://localhost:5173
```

La web usa los resultados que ya están en el repositorio: no hay que calcular nada para verla. Para
recalcular el día publicado y comprobar que lo publicado es coherente:

```bash
uv run --directory engine python -m vega doctor       # qué puede ejecutar esta máquina
uv run --directory engine python -m vega run launch-day --date 2026-05-26
uv run --directory engine python -m vega verify       # contratos, hashes y cifras que deben coincidir
```

El segundo tarda unos minutos y escribe en `apps/web/public/runs/`. El Parquet sale con los mismos
valores; en el manifiesto solo cambia la versión del motor que lo ha calculado.

```bash
pnpm check:fast                                       # tipos, lint y tests, sin las simulaciones largas
pnpm check                                            # lo mismo con todas; del orden de media hora
pnpm build && pnpm test:visual                        # capturas de referencia (hechas en Linux)
```

## Qué hay aquí
```
engine/         motor de simulación en Python (vega) y sus tests
apps/web/       web: escena 3D, operación, año y página técnica
packages/       esquemas y tipos generados, formato de magnitudes, tokens de diseño
data/           registro de parámetros, topología, meteorología, precios y bibliografía, con su fuente
assets-src/     scripts de Blender de los modelos 3D
supabase/       migraciones SQL del registro diario (opcional: la web funciona sin él)
scripts/        publicación y vigilancia de los datos diarios, y comprobaciones de CI
docs/           decisiones (adr/), validación, ficha del modelo, diseño y diario de desarrollo
```

Tres sitios por los que empezar: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) (cómo encaja todo),
[`docs/MODEL_CARD.md`](docs/MODEL_CARD.md) (qué se modela y con qué resultado) y
[`docs/adr/`](docs/adr/) (por qué es así). Lo que falta, en [`docs/ROADMAP.md`](docs/ROADMAP.md) y
[`docs/OPEN_QUESTIONS.md`](docs/OPEN_QUESTIONS.md); los cambios, en [`CHANGELOG.md`](CHANGELOG.md).

## Límites
- La planta es ficticia y no representa a ningún equipo comercial. 80 de los 259 parámetros del registro
  son ilustrativos y la web los marca; los que influyen en cada resultado están en la ficha del modelo.
- Los ingresos son brutos y solo del mercado diario: sin intradiario, servicios de ajuste ni peajes. En
  el recorrido y en el año el despacho conoce los precios y el sol de antemano, así que son una cota
  superior. La estrategia que solo usa la previsión del día anterior se compara en `/operacion`.
- El rendimiento anual de la fotovoltaica queda un 3,57 % por encima de PVGIS, fuera de la tolerancia del
  3 %. Se publica así, con su explicación.
- La dinámica es fasorial (RMS). No sirve para armónicos, interacción de controles ni protecciones, y no
  es un ensayo de conformidad.
- No hay conexión con sistemas reales ni modo en vivo: los días reales se recalculan varias veces al día
  con datos publicados.

## Licencia
Código bajo [Apache-2.0](LICENSE). Documentación, datos propios y modelos 3D bajo
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Datos de terceros con su propia licencia
([docs/DATA_LICENSES.md](docs/DATA_LICENSES.md)). La parte dinámica del motor usa ANDES, con licencia
GPL-3.0-or-later, instalado como extra opcional ([avisos de terceros](THIRD_PARTY_NOTICES.md)).
