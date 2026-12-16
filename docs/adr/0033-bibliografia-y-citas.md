# ADR 0033 — Bibliografía, citas del registro y huella por valores

- Estado: **propuesta** (2026-12-15). La decide el autor al revisar el PR; hasta entonces no se
  fusiona.
- Fecha: 2026-12-15
- Origen: encargo «Trazabilidad de fuentes y revisión estética», fase 2.1–2.2. Medidas de partida en
  `docs/AUDIT_TRAZABILIDAD_Y_ESTILO.md`.
- Toca: `packages/schema/registry.schema.json` (esquema de datos, regla 2 de «Forma de trabajar»
  de CLAUDE.md), `vega.registry.check.registry_hash` y todos los artefactos que guardan esa huella.

## Contexto
La auditoría midió lo siguiente:
- Las 56 cifras normativas y de mercado tienen `source_url`, pero ninguna norma enlaza el texto
  consolidado con ancla ni da la fecha de versión.
- 14 cifras de mercado no tienen localizador.
- 77 de las 80 cifras ilustrativas no dicen por qué lo son.
- No hay bibliografía: la misma obra aparece escrita de cinco maneras, y el motor no cita en ningún
  sitio los artículos de los modelos que usa (Perez 1990, Faiman 2008, HiGHS...).

Arreglarlo exige tocar metadatos en casi todas las claves del registro. Con la huella actual
(`registry_hash` = sha256 de los bytes de los YAML), eso cambia la huella de 27 artefactos
publicados, entre ellos 11 `.glb`, los manifiestos de las corridas y los JSON del año, sin que cambie
un solo número. El equipo ya lo esquivaba sacando parámetros del registro: `data/dynamics/` y
`data/regulation/` existen «para no cambiar registry_hash».

## Decisión

### 1. Bibliografía única en `data/bibliography/references.yaml`
- **Formato.** Una entrada por obra, validada por `packages/schema/bibliography.schema.json`.
- **Campos.** id, `type`, `group` (normativa, modelos, datos, mercado), `authors`, `year`, `title`,
  `container`, `volume`, `issue`, `pages`, `doi`, `url`, `version`, `consolidated_on`,
  `published_on`, `accessed`, `archive_url`, `license`, `status` (`ok | missing | secondary`),
  `verified`, `verified_against` y `notes`.
- **Qué significa `verified: true`.** Que los datos bibliográficos se cotejaron con un registro
  autoritativo, y que `verified_against` dice con cuál:
  - Crossref para los DOI;
  - la API de datos abiertos del BOE;
  - arXiv;
  - o la propia página.

  No dice nada de si la obra sostiene una cifra: eso lo dicen el `verified` y el `locator` de cada
  parámetro.
- **Lo que no se encuentra.** Ningún dato se escribe sin haberlo visto. Si falta, la entrada lleva
  `status: missing` y una línea en `OPEN_QUESTIONS.md`. Ahora están así:
  - el memorando de EPRI del modelo REGF2;
  - la norma IEC 60909-0, de pago, que se cita por fuente secundaria.
- **Estilo IEEE con formateador propio** (`vega.bibliography.ieee`), con tests. No se añade
  CSL/citeproc: sería una dependencia nueva para 45 entradas y cinco tipos.

  La web no formatea. Recibirá las cadenas ya formateadas en `apps/web/public/bibliography.json`,
  que generará `vega bibliography export` en la fase 2.4.

### 2. Citas en el registro: `cites` y `locator`
- **Campos.**
  - `cites: [id]` apunta a entradas de la bibliografía.
  - `locator` sustituye a `section`, con el mismo contenido: artículo, apartado, tabla, página o
    línea. El nombre deja de suponer que toda fuente tiene «secciones».
- **Reglas nuevas de `vega registry check`.**
  - `normative` y `market` exigen `cites` no vacío y `locator`.
  - Una norma cuya entrada tiene `consolidated_on` se enlaza al texto consolidado con ancla:
    `https://www.boe.es/buscar/act.php?id=…#<bloque>`. Los bloques se toman del índice de la API
    del BOE, no de la numeración del artículo (Art. 27 del RD 1183/2020 es `#a2-9`).
    El ancla solo hace falta cuando el localizador señala un bloque. Las claves `regulation.*_code`
    citan la norma entera y la enlazan sin ancla.
  - Las disposiciones que el BOE no consolida (resoluciones de la CNMC, órdenes modificadoras) se
    enlazan a su texto del diario, con la página en `locator`.
  - `illustrative` exige `rationale`: por qué no hay fuente y qué rango sería plausible, si se
    conoce.
  - Todo id de `cites` existe en la bibliografía.
- **Marcas de fabricante.** Dos cifras de mercado citan comunicados de fabricantes (entradas
  `fabricante-2024-contenedor-lfp` y `fabricante-2025-plataforma-bess`). El nombre queda en la bibliografía y en el
  registro, que son datos; la interfaz los muestra sin marca, con su grupo «mercado», y el panel de
  fuentes de la fase 2.4 tendrá un test que lo comprueba (CLAUDE.md, regla 5).

### 3. `registry_hash` sobre clave, valor y unidad
- **Nueva definición.** La huella es sha256 sobre la lista ordenada de `(clave, valor en JSON,
  unidad)`; los metadatos no entran. Un fichero que no es un mapeo válido entra por sus bytes, de
  modo que un YAML roto sigue cambiando la huella.
- **Migración en dos pasos, cada uno en su commit.**
  1. Se cambia la definición y, en el mismo commit, la huella vieja por la nueva en los 27 ficheros
     que la guardan. Es lícito porque en ese commit no cambia ningún YAML: los datos son los mismos
     y solo cambia el nombre que se les da. En los `.glb`, la huella va en el bloque JSON y tiene la
     misma longitud, así que se sustituye byte a byte sin alterar el formato. Lo comprueban los
     tests de frescura (`test_assets.py`, `test_*_artifacts.py`, `test_launch_day_run.py`).
  2. Se migran los metadatos. **La huella no cambia, y esa es la prueba de que ningún valor ni
     unidad cambió.** El script de migración la comprueba antes de escribir.
- **Alcance.** `data/dynamics/` y `data/regulation/` usan la misma función, así que siguen la misma
  definición.

### 4. Trazas publicadas y panel «Fuente» (fase 2.4)
- **`vega bibliography export`** escribe `apps/web/public/bibliography/bibliography.json`. Contiene
  cada obra formateada en IEEE (ES y EN), las claves del registro que la citan y los recuentos de
  cobertura.
- **Marcas de fabricante.** Las notas de prensa de fabricantes de equipos se publican con una
  descripción neutra; el enlace a la fuente se mantiene. Sus identificadores pasan a
  `fabricante-2024-contenedor-lfp` y `fabricante-2025-plataforma-bess`, porque la página muestra los
  identificadores. Un test comprueba que el JSON publicado no nombra ninguna marca.
- **`vega trace export`** escribe `apps/web/public/runs/trace.json`. Para cada cifra de la historia
  (KPI del día, señales, KPI del año y del evento) recoge:
  - las funciones que la calculan, como permalinks fijados a un commit (nunca a `main`);
  - los prefijos del registro que la alimentan;
  - sus obras.

  Se fija a `HEAD` y no se exporta si algún fichero trazado difiere de `HEAD`. Por eso va en un
  commit propio, justo después del código. Cada corrida publicada aparece con su `registry_hash`.
- **Panel «Fuente».** Cada paso con cifras lleva el enlace «Fuentes de estas cifras». Al pulsarlo se
  despliega, dentro del mismo panel, la lista de obras, código y parámetros. No es un control
  persistente, así que no consume presupuesto de PRODUCT §3. Desde la cifra, la fuente primaria
  queda a dos clics. **Enmienda propuesta a PRODUCT §2.2**, que hoy admite un único control
  contextual de paso (el comparador): el desplegable de fuentes y los enlaces de referencia del
  paso (`.story__links`) son consulta, no controles de la historia, y el test de presupuesto los
  excluye como excluye el comparador. Si el autor la rechaza, el panel se convierte en un enlace a
  `/como-esta-hecho?q=<paso>#hiw-bibliography` y desaparece el botón.
- **«Cómo está hecho».** Gana una bibliografía con buscador y una línea de cobertura calculada del
  registro. Las claves del registro enlazan a sus obras (`#ref-<id>`).

## Consecuencias
- Corregir una fuente deja de invalidar las corridas y los activos 3D, y ya no hace falta sacar
  parámetros del registro para proteger la huella. Mover `data/dynamics/` y `data/regulation/` de
  vuelta al registro queda abierto en `OPEN_QUESTIONS.md`; no se hace aquí.
- Cambiar de fuente sin cambiar de valor ya no queda registrado en la huella. Ese cambio lo registra
  git, y el `trace.json` de cada corrida (fase 2.4) guardará el commit.
- **Riesgo.** Los días en vivo de «Hoy» (Supabase) llevan la huella vieja hasta que el flujo
  programado los regenere. Durante ese día, «Hoy» muestra su respaldo, como tras cualquier cambio
  del registro.
- El campo `section` desaparece del esquema. Nada en `apps/web` lo leía, y `registry.json` no lo
  publicaba.

## Alternativas descartadas
- **Mantener la huella por bytes y regenerar los 27 artefactos.** Cada mejora de una fuente
  repetiría lo mismo, y cada `.glb` regenerado en otra máquina cambia por la versión de Blender.
- **Usar BibTeX o CSL-JSON.** El YAML con esquema se valida igual que el registro, se lee en una
  revisión y no pide dependencias. Si un día hace falta BibTeX, es una exportación más.
- **Usar citeproc-py para el formato IEEE.** Es una dependencia nueva (CLAUDE.md, Stack) y no se
  justifica con cinco tipos de entrada.

## Decisiones que quedan al autor
1. Aceptar la huella por valores (§3). Si se rechaza, se deshace el primer commit y el PR
   regenera los artefactos con la huella por bytes.
2. Aceptar la sustitución de `section` por `locator`. La alternativa es añadir `locator` y dejar
   `section` como alias obsoleto durante una versión.
3. Aceptar la enmienda a PRODUCT §2.2 de §4: el desplegable «Fuentes de estas cifras» como
   segundo elemento contextual del paso, fuera del presupuesto de controles.
