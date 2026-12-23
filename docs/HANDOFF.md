# Relevo entre agentes

Documento vivo. Lo actualiza **cada agente** (Antigravity, Claude Code u otro) al acabar una tarea
o una sesión, para que el siguiente retome sin preguntar. Reglas del proyecto: `CLAUDE.md`.

## 1. Estado (sobrescribir al cambiar)

Última actualización: 2026-12-23, Claude Code.

**Publicado:** versión `v1.2` (2026-12-19, con DOI) en <https://web-ekwi.vercel.app>, y en `main` la
campaña de lanzamiento (PR #145). Todo lo hecho hasta entonces, tarea a tarea y con su PR, está en el
[archivo del relevo](handoff/2026-12-07-a-2026-12-21.md) §1.

**En curso:**

| Qué | Estado | Dónde |
|---|---|---|
| Motor fiable, días reales que no se pierden, web más clara y accesible | commits locales, sin publicar; falta que el autor revise y suba | rama `feat/max-level`; resumen en `CHANGELOG.md` y entrada de hoy en §5 |
| Rótulo del óptimo de la comparativa EMS | PR abierta | PR #149 (`fix/ems-optimum-label`) |
| Rediseño «maqueta» (ADR 0027) | espera al autor; no fusionar | PR #71 |

**Espera al autor:**
1. Aplicar en Supabase `supabase/migrations/0002_daily_ledger_additive.sql`. Hasta entonces, el motor y la
   web funcionan sin las columnas nuevas.
2. Regenerar las capturas de Linux con `update-visual-snapshots.yml` después de subir `feat/max-level`.
3. Definir `VIGENCIA_URL` o `RADAR_READ_TOKEN`: sin fuente, `vigencia.yml` avisa y no comprueba nada.
4. Decidir si `year_erni.json` puede seguir sirviéndose con la web (OPEN_QUESTIONS, ADR 0029).
5. Respuestas de Open-Meteo y de Red Eléctrica sobre el uso no comercial (ADR 0028); 8 boletines ERNI y
   el contraste de los 12 con su PDF (ADR 0029).
6. Medición de visitas (T22): elegir herramienta y crear la cuenta.
7. Issue #147: el servidor de DOI de la OSTI rechaza al comprobador, no el enlace. Se cierra sola en la
   próxima ejecución de `link-check.yml` si la copia archivada responde.

**Sin empezar y sin puerta:** lo que lista `docs/ROADMAP.md` y las líneas abiertas de
`docs/OPEN_QUESTIONS.md`.

## 2. Puertas: parar y preguntar al autor

- Cambios de modelo físico, esquema de datos o convenio de signos (`CLAUDE.md`, forma de trabajar 2).
- Publicar versiones o etiquetas `vX.Y`, y aplicar migraciones de Supabase.
- Fuentes nuevas de datos de terceros: antes, su fila en `docs/DATA_LICENSES.md`. Las series que no se
  pueden redistribuir viven en una caché local ignorada por git.
- Criterio del día de referencia: no se cambia. `docs/DAY_SELECTION.md` y el código deben decir
  exactamente lo mismo.
- Si un paso exige permisos de administrador: parar y proponer una alternativa a nivel de usuario.

Sin preguntar (autorizado por el autor): ramas de trabajo, push, abrir PR, **fusionar PR cuando lo
estimes oportuno** con las condiciones de `CLAUDE.md` («Forma de trabajar», punto 6) y encadenar
tareas. Nunca push directo a `main` ni `--force`. Un encargo concreto puede prohibir alguna de estas cosas,
y entonces manda el encargo.

## 3. Entorno de esta máquina (Windows, sin admin, Smart App Control activo)

- Repo: `%USERPROFILE%\dev\central-fv-bess`. Remoto público `Alfonsomongee/central-fv-bess`.
  La identidad de git está configurada a nivel de repo; no la cambies.
- Node 22 (fnm), pnpm 12.26.0 vía corepack, uv 0.13 (Python 3.12). Desde Git Bash, llama a
  `pnpm.cmd`, no a `pnpm`. Si `uv` no está en PATH, añade `%APPDATA%\Python\Python312\Scripts`.
  **Nota para agentes fuera de Claude Desktop (p. ej. Antigravity)**: `uv` y `fnm`/`node` se
  instalaron desde la app MSIX de Claude y residen en
  `%LOCALAPPDATA%\Packages\Claude_pzs8sxrjxfjjc\LocalCache\Roaming\` (`Python\Python312\Scripts\uv.exe`
  y `fnm\node-versions\v22.23.5\installation\node.exe`). El shim `pnpm.CMD` de esa carpeta usa
  una ruta relativa virtualizada; invoca `node.exe` sobre
  `%LOCALAPPDATA%\node\corepack\v1\pnpm\12.26.0\bin\pnpm.mjs` y usa
  `engine\.venv\Scripts\python.exe -m …` para herramientas Python.
- Smart App Control bloquea DLL y `.exe` sin reputación:
  - herramientas de Python siempre como módulo: `uv run --directory engine python -m vega|pytest|mypy|ruff`;
  - mypy fijado en 1.18, sin binarios;
  - HiGHS solo a través de `scipy.optimize.milp`;
  - scipy `>=1.16,<1.17` (1.18 está bloqueado y rompe pvlib y pandapower);
  - `andes>=2.0` (`2.0.0`, ADR 0011): instalado y en verde en Windows local y en CI Linux/Windows.
  Antes de añadir una dependencia compilada, comprueba que se importa.
- `gh` (GitHub CLI 2.106) instalado con `winget install --id GitHub.cli --scope user`, con sesión en
  el keyring. No queda en el `PATH` de shells abiertos antes de instalarlo: ruta completa
  `%LOCALAPPDATA%\Microsoft\WinGet\Packages\GitHub.cli_Microsoft.Winget.Source_8wekyb3d8bbwe\bin\gh.exe`.
  Desde agentes fuera de Claude Desktop, fija
  `GH_CONFIG_DIR=%LOCALAPPDATA%\Packages\Claude_pzs8sxrjxfjjc\LocalCache\Roaming\GitHub CLI`.
  - PR: `gh pr create --base main --head <rama> --title … --body-file …`.
  - CI: `gh pr checks <n> --watch`.
  - Merge: `gh pr merge <n> --merge`.
- `uv sync --directory engine --extra dynamics` quita del entorno lo que no pertenece a ese extra. Si
  usas los clientes de contraste (ADR 0040), sincroniza con `--extra dynamics --extra validation`.
- Un fichero de entorno local de `apps/web` puede apuntar los días reales a una dirección que no es la
  pública. Para probar o capturar la web como la ve un visitante, constrúyela con la dirección pública
  (`apps/web/e2e/README.md`).
- Los comandos están en `CLAUDE.md`. `pnpm check` completo ronda la media hora: mientras trabajas usa
  `pnpm check:fast`; en el CI, las simulaciones largas van en tres lotes en paralelo.

## 4. Equivalencias de lo que en Claude Code es automático

| En Claude Code | Si no eres Claude Code, hazlo así |
|---|---|
| Hook `protect-paths`: impide editar `data/legacy/`, `.env*`, `packages/schema/generated/` | No los edites a mano. `data/legacy/` se regenera con `node scripts/extract-legacy.mjs`; el código generado, con `pnpm schema:gen`. |
| Subagente `source-verifier` (`.claude/agents/source-verifier.md`) | Sigue ese fichero como procedimiento: abre la fuente primaria, comprueba valor, unidad, fecha y apartado. Solo entonces `verified: true`, con `source_url`, `verified_on` y `verified_by: <tu nombre de agente>`. Si no la encuentras: "no encontrado". Nunca inventes URL ni apartados. |
| Subagente `independent-reviewer` | Al cerrar un hito, deja anotado en la bitácora que falta la revisión independiente; la hará Claude Code. |
| `.claude/rules/engine.md`, `.claude/rules/web.md` | Léelos antes de tocar `engine/` o `apps/web/`. |
| Comandos `/devlog`, `/validate`, `/verify-source` (`.claude/commands/`) | Léelos y sigue sus pasos a mano. |

## 5. Bitácora (añadir arriba, nunca borrar)

Las entradas del 7 al 21 de diciembre de 2026 están íntegras en
[`handoff/2026-12-07-a-2026-12-21.md`](handoff/2026-12-07-a-2026-12-21.md) (sus enlaces relativos parten
de `docs/`). Cuando esta sección vuelva a crecer demasiado, muévela entera a otro fichero de `handoff/`.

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

### 2026-12-23 — Claude Code — motor fiable, archivo de días y web más clara (`feat/max-level`)
- Rama / PR / commit: rama local `feat/max-level`, sin subir ni PR, por encargo del autor. Un commit por bloque.
- Hecho: lo que resume `CHANGELOG.md` en «Sin publicar». Ninguna cifra física publicada cambia.
- No hecho o a medias: **falta parte de la verificación final**. Sobre el último commit no se han pasado la
  batería completa de pytest, `pnpm check:fast` de una vez ni las suites de Playwright `seo`, `perf`, `ui`,
  `a11y` y `visual`. Faltan las dos revisiones (`independent-reviewer`, `design-critic`) y abrir en la web, la
  nueva y la publicada, los datos que genera el motor nuevo.
- Decisiones tomadas: ADR 0042 a 0045 y enmiendas a la 0015 y la 0025.
- Desviaciones de CLAUDE.md o del plan: ninguna fusión ni subida, por encargo.
- Preguntas abiertas para el autor: las de §1, «Espera al autor».
- Salida de las comprobaciones: tipos, lint, contraste, literales, citas, `ruff`, `registry`, `topology`, `assets` y
  `vega verify` en verde sobre `a3bcbfc`; vitest de la web, 385 pasados. Última batería completa de pytest, en
  `9de9124`: 699 pasados y 2 xfail conocidos. Suite `resilience`, en `d99d6f7`: 56 pasados. Una ejecución real de
  `run real-days`, sin Supabase, publicó 2 días, rellenó 2 y pasó `vega verify --live-dir`.
