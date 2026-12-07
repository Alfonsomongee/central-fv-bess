# Relevo entre agentes

Documento vivo. Lo actualiza **cada agente** (Antigravity, Claude Code u otro) al acabar una tarea
o una sesión, para que el siguiente retome sin preguntar. Reglas del proyecto: `CLAUDE.md`.

## 1. Estado (sobrescribir al cambiar)

Última actualización: 2026-12-07, Claude Code.

| Tarea | Estado | Dónde |
|---|---|---|
| T1 Monorepo y CI | hecho | PR #1 |
| T1b Correcciones de docs y alcance semana 1 | hecho | PR #2 |
| T2 Extracción de la v0 a `data/legacy/` | hecho | PR #3 |
| T3 Esquema del registro + `vega registry check` + ADR 0006 | hecho | PR #4 |
| T4 Valores de ADR 0001/0002 en `data/registry/` (38 parámetros, 0 verificados) | hecho | PR #5 |
| T5 Topología `data/topology/plant.yaml` + red pandapower | **pendiente de aprobación del autor** (esquema de datos nuevo) | — |
| T6 Verificar con fuente las referencias de ADR 0001/0002 | pendiente | — |
| ADR 0005 Parámetros de diseño de la semana 1 | pendiente; **el autor la aprueba antes de T8** | — |
| T7 Selección del día (`docs/DAY_SELECTION.md` + script) | pendiente | — |
| T8–T12 FV (pvlib), BESS, PPC, MILP (`scipy.optimize.milp`), run del día | pendiente | — |

Siguiente paso: presentar al autor la propuesta de T5 y esperar su sí. La propuesta es
`plant.yaml` con barras y ramas (cables, trafos, interruptores), con sus parámetros eléctricos por
clave del registro, más un generador de la red pandapower, el test IEEE de 9 barras y la caída de
tensión comparada a mano. Las impedancias, SCR y X/R van como `illustrative` hasta aprobar la
ADR 0005.

## 2. Puertas: parar y preguntar al autor

- Cambios de modelo físico, esquema de datos o convenio de signos (`CLAUDE.md`, forma de trabajar 2).
- ADR 0005: el autor la aprueba antes de T8.
- T7: enseñar los 5 mejores días candidatos antes de fijar el día.
- Antes de publicar el run: contar qué condiciones de uso tienen OMIE y Open-Meteo. Las series
  crudas de terceros viven en una caché local ignorada por git hasta comprobarlo.
- Criterio del día: está fijado palabra por palabra en el mensaje de aprobación del plan;
  `docs/DAY_SELECTION.md` y el código deben decir exactamente lo mismo:
  - periodo 21-03-2026 a 21-06-2026;
  - precio: OMIE diario, zona España, 15 min; los 16 cuartos de 12:00 a 16:00 (hora local) ≤ 0 €/MWh;
  - cielo despejado: índice diario Σ GHI medida / Σ GHI Ineichen (orto a ocaso) ≥ 0,90, y ningún
    valor horario entre 10:00 y 17:00 por debajo de 0,80;
  - diferencial: precio máximo 19:00–23:00 menos la media 12:00–16:00; gana el mayor y, si hay
    empate, la fecha más temprana;
  - si ningún día cumple, se relaja solo el precio (≥ 12 de 16 cuartos ≤ 0) y se documenta.
- Si un paso exige permisos de administrador: parar y proponer una alternativa a nivel de usuario.

Sin preguntar (autorizado por el autor): ramas de trabajo, push, abrir PR y **hacer merge de tus
propios PR cuando el CI está en verde**, y encadenar tareas. Nunca push directo a `main` ni `--force`.

## 3. Entorno de esta máquina (Windows, sin admin, Smart App Control activo)

- Repo: `%USERPROFILE%\dev\central-fv-bess`. Remoto público `Alfonsomongee/central-fv-bess`.
  La identidad de git está configurada a nivel de repo; no la cambies.
- Node 22 (fnm), pnpm 12.26.0 vía corepack, uv 0.13 (Python 3.12). Desde Git Bash, llama a
  `pnpm.cmd`, no a `pnpm`. Si `uv` no está en PATH, añade `%APPDATA%\Python\Python312\Scripts`.
- Smart App Control bloquea DLL y `.exe` sin reputación:
  - herramientas de Python siempre como módulo: `uv run --directory engine python -m vega|pytest|mypy|ruff`;
  - mypy fijado en 1.18, sin binarios;
  - HiGHS solo a través de `scipy.optimize.milp`;
  - scipy `>=1.16,<1.17` (1.18 está bloqueado y rompe pvlib y pandapower);
  - ANDES no arranca aquí (riesgo abierto, ver OPEN_QUESTIONS).
  Antes de añadir una dependencia compilada, comprueba que se importa.
- `gh` no está instalado.
  - Para abrir un PR: abre en el navegador
    `https://github.com/Alfonsomongee/central-fv-bess/compare/main...<rama>?quick_pull=1&title=…&body=…`
    (título y cuerpo con escape URL) y pulsa "Create pull request".
  - Para seguir el CI: `curl -s https://api.github.com/repos/Alfonsomongee/central-fv-bess/commits/<sha>/check-runs`.
  - Para hacer merge: en la página del PR, "Merge pull request" y luego "Confirm merge".
- Comandos: `pnpm check` (todo, debe salir verde antes de cada PR), `pnpm schema:gen` (tras tocar
  `packages/schema/registry.schema.json`), `uv run --directory engine python -m vega registry check`.

## 4. Equivalencias de lo que en Claude Code es automático

| En Claude Code | Si no eres Claude Code, hazlo así |
|---|---|
| Hook `protect-paths`: impide editar `data/legacy/`, `.env*`, `packages/schema/generated/` | No los edites a mano. `data/legacy/` se regenera con `node scripts/extract-legacy.mjs`; el código generado, con `pnpm schema:gen`. |
| Subagente `source-verifier` (`.claude/agents/source-verifier.md`) | Sigue ese fichero como procedimiento: abre la fuente primaria, comprueba valor, unidad, fecha y apartado. Solo entonces `verified: true`, con `source_url`, `verified_on` y `verified_by: <tu nombre de agente>`. Si no la encuentras: "no encontrado". Nunca inventes URL ni apartados. |
| Subagente `independent-reviewer` | Al cerrar un hito, deja anotado en la bitácora que falta la revisión independiente; la hará Claude Code. |
| `.claude/rules/engine.md`, `.claude/rules/web.md` | Léelos antes de tocar `engine/` o `apps/web/`. |
| Comandos `/devlog`, `/validate`, `/verify-source` (`.claude/commands/`) | Léelos y sigue sus pasos a mano. |

## 5. Bitácora (añadir arriba, nunca borrar)

Formato de cada entrada:

```
### AAAA-MM-DD — <agente> — <tarea>
- Rama / PR / commit:
- Hecho:
- No hecho o a medias (y por qué):
- Decisiones tomadas (y si necesitan ADR):
- Desviaciones de CLAUDE.md o del plan:
- Preguntas abiertas para el autor:
- Salida de `pnpm check`: verde / rojo (pega el resumen)
```

### 2026-12-07 — Claude Code — T3 y T4
- Rama / PR / commit: PR #4 (`e4982c6`), PR #5 (`bb3009a`).
- Hecho: esquema del registro con generación de TS y pydantic, comprobación en CI de que el código
  generado está al día, `vega registry check`, ADR 0006, 38 parámetros migrados desde las
  ADR 0001/0002 y tests de coherencia. `ruff format --check` añadido a `pnpm check`.
- No hecho: ningún parámetro verificado (es T6). Ni el número de estaciones MT ni la potencia
  concreta del módulo: el primero lo calcula el layout y la segunda va en la ADR 0005.
- Decisiones: los valores de texto usan claves `_code` con unidad "1"; longitud con signo positivo
  al este; `references.*` sin marcas de equipos en el texto (algunas URL de prensa sí las nombran).
- Desviaciones: ninguna.
- Preguntas abiertas: aprobación del esquema de `plant.yaml` (T5).
- `pnpm check`: verde (62 tests de Python, 4 de TS).
