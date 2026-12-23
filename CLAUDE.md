# CLAUDE.md — Planta Híbrida Vega del Guadiana (FV + BESS grid-forming)

Gemelo digital de una planta **ficticia**: 162 MWp FV + BESS 96 MW / 384 MWh (4 h, grid-forming),
acceso de 120 MW en 220 kV, término de Mérida (Badajoz). Física, mercado y normativa reales; planta
inventada. Diseño: `docs/adr/0001` a `0004`. Repositorio **público** (Apache-2.0 / CC BY 4.0).

## Documentos (léelos cuando la tarea los toque; no están importados para no gastar contexto)
| Si tocas… | Lee antes |
|---|---|
| Cualquier cosa visible para el usuario | `docs/PRODUCT.md` (alcance cerrado y presupuesto de controles) |
| Motor, datos, API, despliegue | `docs/ARCHITECTURE.md` |
| Lo que se publica en `live-runs` | `docs/LIVE_DATA.md` |
| Cualquier modelo físico o su test | `docs/VALIDATION.md` y `docs/MODEL_CARD.md` |
| UI, escena 3D, textos | `docs/DESIGN.md` |
| Qué toca ahora | **`docs/HANDOFF.md` (estado y bitácora entre agentes)**, `docs/ROADMAP.md`, `docs/OPEN_QUESTIONS.md` |
| Datos heredados de la v0 | `docs/LEGACY_AUDIT.md` |
| Activos 3D | `docs/adr/0003-activos-3d-con-agentes.md` |
| Una decisión ya tomada | `docs/adr/` |

## Reglas que no se negocian
1. **Ningún número sin origen.** Todo valor de dominio que vea el usuario sale de `data/registry/`
   o de un `sim_run`. Cero literales de dominio en `apps/web`. Cada parámetro del registro lleva
   `kind` (`normative | market | design | illustrative`), fuente y `verified`.
2. **No inventes fuentes.** Ni URLs, ni apartados de normas, ni fichas de fabricante. Si no hay
   fuente: `verified: false`, `kind: illustrative` y una línea en `docs/OPEN_QUESTIONS.md`.
   Para verificar una referencia usa el subagente `source-verifier`.
3. **Ningún modelo físico sin validación.** Primero el test de `docs/VALIDATION.md`, después el modelo.
4. **Convenio de signos único**: P > 0 hacia la red; `p_bess_mw > 0` descarga; Q > 0 inyección.
   Unidades en el nombre (`p_poi_mw`, `v_poi_pu`, `t_cell_c`). Tiempo en UTC.
5. **Repo público: cero secretos** (claves solo en `.env`, nunca en código ni logs).
   **Honestidad pública.** Disclaimer de planta ficticia siempre visible; contrafactuales etiquetados;
   el modelo dinámico es RMS, no EMT, y la UI lo dice. Nada de marcas reales de equipos.
6. **Simplicidad cerrada.** Vista principal con ≤ 5 controles y ≤ 5 valores; nada fuera de
   `docs/PRODUCT.md` sin cambiar antes ese documento. Estética sobria (DESIGN): sin degradados,
   glassmorphism, emojis, iconos decorativos ni copy de marketing; ISA-101 solo en la sala de control.
7. **Reutiliza herramientas validadas** antes que escribir solvers propios: pvlib (FV), pandapower
   (flujo de cargas, cortocircuito), ANDES con modelos genéricos WECC (dinámica RMS), HiGHS (optimización).

## Stack
pnpm workspaces + uv · TypeScript estricto · Python 3.12 · Vite 7 (ADR 0008) + React 19 + React Three Fiber ·
Zustand · uPlot · FastAPI · Supabase (Postgres + Storage) · Parquet para series · Vercel.
Dependencias nuevas fuera de esta lista: solo con ADR en `docs/adr/`.

El autor **no es administrador** de su PC: todo se instala a nivel de usuario (fnm, `uv`, pnpm vía
corepack o prefijo de usuario). Docker no es requisito para desarrollar.

**Smart App Control está activado** en el PC del autor: bloquea DLL y `.exe` compilados sin
reputación. En local, las herramientas de Python se llaman como módulo
(`uv run --directory engine python -m vega|pytest|mypy|ruff`), no por su lanzador `.exe`. mypy se
fija en 1.18 instalado como Python puro (≥ 1.19 depende de `librt`, bloqueado). HiGHS se usa a
través de `scipy.optimize.milp` (`highspy` está bloqueado). Antes de añadir una dependencia
compilada, comprueba que importa en esta máquina.

## Estructura
```
apps/web          visor 3D + HMI + modo cine        apps/engine-api   FastAPI + WebSocket
engine/vega       motor de simulación (Python)     packages/schema   JSON Schema → tipos TS + pydantic
packages/units    formato de magnitudes            packages/ui-tokens  tokens de diseño
data/registry     parámetros con fuente            data/topology     unifilar + red pandapower/ANDES
data/assets       equipos (IEC 81346)              data/legacy       v0 extraída (solo lectura)
data/weather      meteorología + SOURCE.md         data/market       precios de mercado + SOURCE.md
assets-src/       generadores TS y scripts bpy     .mcp.json         MCP de Blender (opcional)
supabase/         migraciones SQL                  docs/             arquitectura, validación, ADRs, devlog
```

## Comandos
```bash
pnpm install && uv sync --directory engine --extra dynamics   # instalación
pnpm dev                                             # web en :5173
pnpm check                                           # typecheck + lint + test (TS y Python)
pnpm check:fast                                      # lo mismo sin las simulaciones largas de pytest
pnpm test:visual                                     # regresión visual (Playwright)
uv run --directory engine vega registry check        # valida registro, unidades y fuentes
uv run --directory engine vega run --scenario M1 --date 2025-06-21
uv run --directory engine vega annual --year tmy     # 8760 h a 15 min
node scripts/extract-legacy.mjs                      # regenera data/legacy/
pnpm schema:gen                                      # regenera tipos desde JSON Schema
```
Si un comando aún no existe, créalo cuando toque con ese nombre exacto.

## Convenciones
- Código, identificadores y commits en inglés (Conventional Commits). Docs en español. UI en ES y EN.
- TS sin `any`; Python con `mypy --strict` en `vega/`.
- Señales: `<asset_id>.<magnitud>_<unidad>`, con alias IEC 61850 cuando exista
  (p. ej. `POI-REE.p_mw` ↔ `MMXU.TotW`).
- Equipos: `legacy_id` de la v0 + designación `rds` (IEC 81346).
- Un PR = una cosa. Nunca mezclar modelo físico y estética en el mismo commit.

## Forma de trabajar
1. Lee los archivos que vas a tocar y sus tests antes de editar.
2. Tareas de más de un archivo: plan breve (pasos, archivos, tests) antes de escribir. **Para** y
   pide confirmación si cambias el modelo físico, el esquema de datos o el convenio de signos.
3. Verifica con comandos reales y muestra la salida. No declares "hecho" sin evidencia.
4. Cambios visuales: captura con Playwright y compárala con la referencia.
5. Al cerrar un hito: `/devlog`, revisión con el subagente `independent-reviewer`, tag `vX.Y`.
6. **Fusión autónoma.** El agente puede fusionar PR (propios o de otros agentes del repo) cuando lo
   estime oportuno, sin pedir permiso, si: el CI está en verde (un job que falla igual en `main` no
   bloquea, pero se anota en el PR), no hay conflictos sin resolver, y el PR no tiene una puerta
   explícita del autor (p. ej. «no fusionar hasta…», ADR pendiente de aprobación) ni cambia el
   modelo físico, el esquema de datos o el convenio de signos sin su confirmación (punto 2).
   Siempre `gh pr merge <n> --merge`; nunca push directo a `main` ni `--force`. Respeta el orden de
   PR apilados y registra cada fusión en `docs/HANDOFF.md`.

### Hecho = todo esto
- [ ] `pnpm check` en verde.
- [ ] Ningún literal de dominio nuevo fuera del registro.
- [ ] Validación física con tolerancia documentada (si aplica) y `MODEL_CARD.md` actualizado.
- [ ] Regresión visual y presupuesto de rendimiento (si aplica).
- [ ] Textos ES y EN sin tono comercial.
- [ ] Docs y `CHANGELOG.md` actualizados.

## Estado y siguiente tarea
Otros agentes (p. ej. Antigravity) trabajan este repo por turnos (`AGENTS.md`). **Al empezar una
sesión, lee `docs/HANDOFF.md` y retoma desde su bitácora; al acabar, actualízala.**
La v0 (`central-fv-bess.vercel.app`) es material de referencia, no base de código. Objetivo actual:
**lanzamiento v1.0 "Un día en la planta"**, semana 1 (ver `docs/ROADMAP.md`). Orden:
1. Monorepo y CI (`.github/workflows/ci.yml` ya existe como punto de partida).
2. `node scripts/extract-legacy.mjs` → commit de `data/legacy/`.
3. `packages/schema/registry.schema.json` + migración a `data/registry/` con los valores de las ADR 0001 y 0002.
4. `data/topology/plant.yaml` como única fuente de unifilar y modelos de red.
5. Cerrar con evidencia las verificaciones pendientes de la ADR 0001.
6. Script de selección del día (PRODUCT §6) con OMIE y meteorología; descargar sus datos con `SOURCE.md`.
No empieces la escena hasta tener registro, topología y el run del día publicado.
