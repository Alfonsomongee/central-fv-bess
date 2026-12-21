# Relevo entre agentes

Documento vivo. Lo actualiza **cada agente** (Antigravity, Claude Code u otro) al acabar una tarea
o una sesión, para que el siguiente retome sin preguntar. Reglas del proyecto: `CLAUDE.md`.

## 1. Estado (sobrescribir al cambiar)

Última actualización: 2026-12-20, Antigravity.

| Tarea | Estado | Dónde |
|---|---|---|
| T1 Monorepo y CI | hecho | PR #1 |
| T1b Correcciones de docs y alcance semana 1 | hecho | PR #2 |
| T2 Extracción de la v0 a `data/legacy/` | hecho | PR #3 |
| T3 Esquema del registro + `vega registry check` + ADR 0006 | hecho | PR #4 |
| T4 Valores de ADR 0001/0002 en `data/registry/` (38 parámetros, 0 verificados) | hecho | PR #5 |
| T5 Topología `data/topology/plant.yaml` + red pandapower + validación §2.3 | hecho | PR #7 (`52cf7dd`) |
| T6 Verificar con fuente las referencias de ADR 0001/0002 y normativa | hecho | PR #8 (`5501e3e`) |
| ADR 0005 Parámetros de diseño de la semana 1 | hecho (aprobada por el autor) | PR #9 (`docs/adr-0005-design-params`) |
| T7 Selección del día (`docs/DAY_SELECTION.md` + script + datos `2026-05-26`) | hecho | PR #10 (`4671b29`) |
| T8 Modelo FV (`vega.pv` con `pvlib` + layout + validación §2.1) | hecho | PR #11 (`4dd1c06`) |
| T9–T10 Modelo BESS (`vega.bess`) + PPC híbrido (`vega.ppc`) + validación §1 y §2.2 | hecho | PR #12 (`7eee2f0`) |
| T11–T12 MILP (`scipy.optimize.milp`) + validación §2.5 + run publicado `2026-05-26` | hecho | PR #13 (`feat/milp-launch-run-t11-t12`) |
| Revisión independiente semana 1, bloque A (honestidad y trazabilidad) | hecho | PR #14 (`875895c`) |
| Revisión independiente semana 1, bloque B (Thévenin, Q/V, PVGIS; ADR 0007) | hecho | PR #15 (`3b52926`) |
| Cierre semana 1: devlog y tag `v0.1` | hecho | PR #17, tag `v0.1` |
| ADR 0008 dependencias de la web | hecho (aprobada por el autor) | PR #19 |
| W2-1 esqueleto `apps/web` + `packages/ui-tokens` | hecho | PR #20 (`221ce08`) |
| W2-2 capa de datos (run Parquet + manifiesto, store de tiempo) | hecho | PR #21 (`6b0306d`) |
| ADR 0009 colores por nivel de tensión | hecho (aprobada) | PR #22 |
| W2-3 `data/assets/equipment.yaml` + esquema + `vega assets check` | hecho (aprobado) | PR #23 |
| ADR 0010 implantación del campo | hecho (aprobada) | PR #24 |
| W2-4 `vega.layout` + `layout.json` | hecho | PR #25 (`7f33805`) |
| W2-5 generadores de activos (seguidor, hincado, contenedor) + §2.6 | hecho | PR #26 (`5c0be33`) |
| W2-6 escena (campo instanciado, sol y seguidores del run) | hecho | PR #27 (`d19c53e`) |
| W2-7 relato (capítulos 0–5, línea de tiempo ×600, 5 valores, URL, intro) | hecho | PR #28 (`e2c36cf`) |
| W2-8 ficha de equipo (`vega assets export`, selección en la escena, `?eq=`) | hecho | PR #29 (`e0d0c63`) |
| W2-9 cierre semana 2 (Playwright + FPS, `design-critic`, `independent-reviewer`, devlog) | hecho | PRs #30–#33 |
| W3-1 sala de control ISA-101 (`/sala-de-control`, `topology.json`, SLD, 4 uPlot, eventos) | hecho | PR #34 (`94da35e`) |
| W3-2 página metodología (`/como-esta-hecho`, registro buscable, KPIs, contrafactual) | hecho | PR #35 (`513f461`) |
| W3-3 glosario inline, etiquetas legibles ES/EN y directorio accesible de 52 equipos | hecho | PR #36 (`2258890`) |
| W3-4 dinámica RMS con ANDES `2.0.0` (ADR 0011, `REGF2` vs `REGCP1`, Capítulo 6) | hecho (aprobado Plan A) | PR #37 (`0629817`) |
| W3-5 móvil, sonda WebGL + vídeo fallback, `render:video`, `og.png`, vídeo 4:5 | hecho | PR #38 (`b2a5ca4`) |
| W3-6 cierre semana 3 (auditorías `independent-reviewer` + `design-critic`, Lighthouse, FPS, devlog `v1.0`) | hecho | PR #39 (`chore/week3-review-close-w3-6`) |
| Bloque 0 — Fix `webglcontextlost` (`/` → `/planta`) + reproducción continua 60 fps + vuelos Bézier | hecho | PR #40 (`fix/3d-playback-and-context-loss`) |
| Bloques 1–2 — Escena 3D fotorrealista (11 `.glb`, cielo Rayleigh/Mie + PMREM, SET 30/220 kV + catenaria, flujos 3D ADR 0009, corte 3D BESS, sync RMS Cap. 6, ADR 0012) | hecho | PR #41 (`feat/3d-photorealism-and-substation`) |
| Auditoría prelanzamiento `docs/PRE_LAUNCH_AUDIT.md` | hecho | PR #42 |
| Auditoría 1.1 — regla cronológica (Alternativa A) | hecho | PR #43 |
| Auditoría 1.2 — cero draw calls en reposo, flujos solo donde el relato los usa | hecho | PR #44 |
| Auditoría 1.3 — HUD de primera impresión, notas RMS, móvil | hecho | PR #45 |
| Auditoría 1.4 — fichas (5 datos, VSM en BESS, `MET-STATION`), encuadre y foco | hecho | PR #46 |
| Auditoría 1.5 — terreno anti-repetición y bruma de horizonte | hecho | PR #47 |
| Auditoría 1.6 — vídeo 4:5 animado, `og.png` al amanecer, URLs absolutas, favicon, README; cierre documental | hecho | PR #48 |
| Auditoría 2.1 — encinas de dehesa fuera del vallado y fusión de mallas (línea, vallado); báculos, arquetas y bordillos no hechos | hecho en parte | PR #49 (`48383e9`) |
| Auditoría 2.2 — sala de control (recorte sombreado, filtro de prioridad) y `/como-esta-hecho` (enlaces, tabla PVGIS desde `vega validation export`) | hecho | PR #49 (`48383e9`) |
| Auditoría 2.4 (parte sin puerta) — atribuciones PVGIS y ERA5/Copernicus verificadas y visibles en `/como-esta-hecho`; c_max = 1,10 confirmado con fuentes secundarias (el `verified: true` espera a la próxima regeneración de runs) | hecho | PR de `docs/block2-source-checks` |
| Auditoría 2.3 — comparador «Con batería / Sin batería» en capítulos 3 y 5 (texto, número, valores y flujos 3D) y serie contrafactual en la tendencia P POI de la sala de control; 4 columnas `pv_only_*` nuevas en el Parquet; `PRODUCT.md` §3.2, §5, §6 y §7 enmendado (aprobado por el autor); `c_max` pasa a `verified: true` | hecho | PR #51 (`707e10f`) |
| Auditoría 2.4 (ADR de tolerancias) — ADR 0013 y VALIDATION; PVGIS como `xfail` estricto; política de normas de pago (`c_max` pasa a `normative`); correcciones de la revisión independiente y de `design-critic` del candidato `v1.1` | hecho | PR de `fix/v1.1-review-tolerances` |
| Auditoría 3.1 — días reales diarios (ADR 0014): ayer observado por satélite y mañana programado con previsión y OMIE publicado; `vega run real-days`, `daily-run.yml` → rama `live-runs`; selector «Día» en `/sala-de-control`; `PRODUCT.md` §4, §7 y §11 enmendado (aprobado por el autor) | hecho | PR de `feat/real-days` |
| Fase 2 — demanda peninsular de REData en la sala de control (ADR 0016) | hecho | PR #58 |
| Fase 3 — nubosidad real en la escena, vuelo de apertura y `og` a la v1 (ADR 0017); presupuesto de bundle partido en entrada y todas las rutas (enmienda de ADR 0012) | hecho | PR #59 |
| Bloque 3.3 — red débil SCR 1,6 en el capítulo 6 (ADR 0019) | hecho | PR #60 |
| Bloque 3.4 — un año real a nivel de energía, página `/un-ano` (ADR 0020) | hecho | PR #61, integrado en PR #65 (`6299cc9`) |
| Auditoría 2.1 (resto) — bordillos, báculos de alumbrado y CCTV, arquetas de MT | hecho | PR #62, integrado en PR #65 (`6299cc9`) |
| Lenguaje visual de instrumento: Archivo y bisel de grafito (ADR 0021) | hecho | PR #63, integrado en PR #65 (`6299cc9`) |
| Bloque 3.2 — término de baja irradiancia de Huld en FV (ADR 0018) **[modelo]** | hecho | `feat/pv-low-irradiance`, integrado en PR #65 (`6299cc9`) |
| Relevo `docs/handoff-2026-12-12` | hecho | PR #64, integrado en PR #65 (`6299cc9`) |
| Fase 1 «La planta, ahora» (ADR 0015) | hecho | PR de `feat/live-today` |
| Propuestas de mejora (`docs/PROPOSALS.md`) y relevo tras `v1.1` | hecho | PR #66 (`039dd69`) |
| Lote motor v1.2 — coste de ciclado (ADR 0022), horizonte 48 h + térmica/auxiliares (ADR 0020), degradación LFP 10 años NREL BLAST-Lite (ADR 0023), EMS sombra reglas vs MPC vs óptimo (ADR 0024), ledger diario + Supabase (ADR 0025) **[modelo]** | hecho (aprobado por el autor) | PR #67 (`f17dfcc`) |
| Lote web/UX v1.2 — 4 áreas (`/planta`, `/operacion`, `/historico`, `/como-esta-hecho`, ADR 0026 + PRODUCT enmendado), pie REData con fecha, panel EMS, histórico CSV/JSON + Supabase, degradación 10 años, puestas a tierra 3D y ergonomía móvil `390×844` | hecho | PR #68 (`797810f`) |
| Supabase `central-fv-bess` (`cssuiuqnlhmlcxkduimx`, `eu-west-1`) aprovisionado + rediseño visual de `/operacion` y pestañas de horizonte en `/historico` | hecho | PR de `feat/ux-clarity-v1.2` |
| Rediseño integral de claridad UX, refactor estructural de `global.css`, dirección de arte 3D/portada y precisión de instrumento (`/`, `/planta`, `/operacion`, `/historico`, `/como-esta-hecho`) | hecho | PR de `refactor/ux-instrument-clarity` |
| Motor v1.3, entrega 0: licencias y procedencia (ADR 0028, `DATA_LICENSES.md`, crédito en las descargas) | hecho; ANDES es el extra `dynamics` | PR #73, #75 |
| Motor v1.3, entrega 1: recorte ERNI MERIDA 220 kV (ADR 0029) **[modelo]** | hecho con **datos parciales**: faltan 8 de 12 boletines y contrastar los PDF | PR #74, #77 |
| Motor v1.3, entrega 2: hueco de tensión RMS, solo seguidor de red (ADR 0030) **[modelo]** | hecho; sin nada en la web | PR #78, #79 |
| v1.3 entrega 3: control de tensión (ADR 0031, `vega volt`) | hecho; sin nada en la web | PR #80, #81 (correcciones de la revisión), #82 |
| Relanzamiento: correcciones previas T01–T09 (backlog del 2026-12-14) | PR abierta | PR #83 (`fix/pre-launch`) |
| Relanzamiento: T10, reglas fijas frente a solo FV | PR abierta sobre `fix/pre-launch` | `fix/ems-aux-note` |
| Relanzamiento: T00, ADR 0032 (recorrido de una pregunta) | aceptada por delegación del autor | PR #86 |
| Relanzamiento: T11, recorrido de cuatro pasos + cierre + anexo | hecho | PR #88 |
| Relanzamiento: T12, portada nueva | hecho | PR #89 |
| Relanzamiento: T13 (lecturas llanas) y T14 (gráfica de dos carriles) | hecho | PR #90 |
| Relanzamiento: T23, interior 3D oculto hasta tener fuentes | hecho | PR #93 |
| Relanzamiento: T25, ficha con «toda la batería» | PR abierta | PR #91 (`feat/sheet-whole-battery`) |
| Relanzamiento: T15–T21 | en PR (bloque recorrido #95, T17 #96, T18 #94, T20 #97) | — |
| Relanzamiento: T24, `og.png` sin monoespaciada ni versales | PR abierta (falta revisión del autor y el inspector de LinkedIn) | `feat/og-image` |
| Relanzamiento: T19, barra superior renombrada y de una fila en móvil | PR abierta (bloque #95) | `feat/topbar-views` |
| Relanzamiento: T16, el evento como anexo | PR abierta (bloque #95) | `feat/annex` |
| Relanzamiento: T22 (medición) | espera a que el autor elija herramienta y cree la cuenta | — |
| Relanzamiento: T23–T25 (P2, sin puerta) | pendientes, después del relanzamiento | — |
| Revisión de las 13 filas del BOE (ADR 0036) | hecho | PR #108 (`7b71a21`) |
| Cámara del recorrido y enlaces `?eq=` del unifilar | hecho | PR #109 (`b850745`) |
| Gráficas interactivas en «El año» (cursor, zoom y barras) | hecho | PR #110 (`1048395`) |
| Exploración de datos — Fase 1 (inventario y calidad) | hecho | PR #112 (`e058676`) |
| Exploración de datos — Fase 2 (propuestas, muestras y ADRs 0037–0039) | hecho | PR #113 (`d2f752b`) |
| Exploración de datos — Fase 3 prototipo 1 (precio capturado, motor) | hecho | PR #114 (`44ab61f`) |
| Exploración de datos — Fase 3 prototipo 2 (matriz sensibilidad, motor) | hecho | PR #115 |
| Fusión autónoma en `CLAUDE.md` §6 | hecho | PR #117 (`a5ba872`) |
| A3 Precio capturado en «El año» (ADR 0038 aceptada) | hecho | PR #118 |
| Bug de `live-runs`: previsión D−1 perdida al cambiar el registro | hecho | PR #119 |
| B3 Año interanual PVGIS 2005–2023 en `/como-esta-hecho` | hecho | PR #120 |
| A7 Conjunto de datos citable (`vega dataset export`, Zenodo) | hecho | PR #121, release `v1.2`, DOI [`10.5281/zenodo.25417452`](https://doi.org/10.5281/zenodo.25417452) |
| ADR 0037 compactación mensual de `live-runs` (aceptada) | hecho | PR #122 |
| A1 + A6 Matriz de batería y coste de ciclado en «El año» (ADR 0039 aceptada) | hecho | PR #123 (`656a930`) |
| B4 Open-Meteo Ensemble | no empezado: espera la respuesta sobre uso no comercial de Open-Meteo | — |
| Clientes de contraste AEMET / CAMS / ENTSO-E (ADR 0040) | hecho; falta la primera descarga real con las claves (`scripts/research/validate_weather_inputs.py`) | PR #126 |
| Cliente ESIOS | aplazado por el autor («deja ESIOS por ahora») | — |
| Correcciones de la revisión independiente del hito de datos | hecho | PR #121 (C3S), #126 (claves), #128 (resto) |
| e2e: selectores ambiguos y gráficas de «Hoy» en móvil (T17) | hecho | PR #124 |
| Tono A de la escena (colores reales apagados, velo) y capturas Linux regeneradas | hecho | PR #125 |
| ADR 0041 relato en scroll, un capítulo por pantalla | hecho (aprobada por el autor) | PR #127 (ADR), #129 (código) |
| Encargo 4: auditoría pre-lanzamiento | hecho (Fase 0–3 completas, release `v1.2` y DOI publicados) | `docs/prompts/04-auditoria-prelanzamiento.md` |
| Fase 0 · 0-3 Dominio canónico único (`https://web-ekwi.vercel.app`) | hecho | PR #132 (`3039807`) |
| Fase 0 · 0-2 Release `v1.2` y DOI en Zenodo (`CITATION.cff`, `.zenodo.json`, `vega dataset export`) | hecho (release `v1.2` + `vega-dataset-v1.2.zip` + DOI concepto `10.5281/zenodo.25417452` / versión `10.5281/zenodo.25417453`) | PR #132, PR #144 |
| Fase 0 · 0-1 Contraste real ADR 0040 (`input_crosscheck.json`) | hecho (3/3 fuentes verificadas: ENTSO-E, AEMET y CAMS) | PR #133 (`71b991c`), PR #143 (`3e68873`) |
| Fase 1 · Auditoría pre-lanzamiento (26 hallazgos: 3 S1, 12 S2, 10 S3, 1 S4) | hecho | PR #134 (`dc10ba0`) |
| Fase 2 · Bloque A (Robustez y errores: `A-01`–`A-08`) | hecho | PR #135 (`472d0de`); HTTP 404 verificado en `web-ekwi.vercel.app/no-existe` |
| Fase 2 · Bloque B (Seguridad y limpieza: `A-09`, `A-10`) | hecho | PR #136 (`24915ca`); cabeceras y caché verificadas en producción |
| Fase 2 · Bloque C (SEO y compartición: `A-11`, `A-12`, `A-13`) | hecho | PR #137 (`1a4a250`); `robots.txt`, `sitemap.xml` y `apple-touch-icon.png` verificados en producción |
| Fase 2 · Bloque D (Rendimiento: `A-14`, `A-15`, `A-16`) | hecho | PR #138 (`3eb909d`); preload de fuente y lazy 3D verificados en producción |
| Fase 2 · Bloque E (Interfaz y responsive: `A-17`, `A-19`–`A-22`) | hecho | PR #139 (`cad6606`); capturas Linux regeneradas y verificadas en producción |
| Bloque F — Accesibilidad, `A-18`, contraste WCAG AA y textos | hecho | PR #140 (`5515eef`) |
| Fase 3 · Verificación final y correcciones de revisión independiente | hecho | PR #141 (`d7ac008`) y PR #142 (`423c966`) |
| Encargo 4: auditoría pre-lanzamiento (`04-auditoria-prelanzamiento.md`) | hecho (`6/6` preguntas del autor resueltas; release `v1.2` publicada) | [`docs/audit/PRELANZAMIENTO.md`](audit/PRELANZAMIENTO.md) |
| Campaña LinkedIn (Fases 1–5: inventario, guion, producción de vídeos 4:5/16:9/15 s, carrusel PDF, 7 posts con 14 capturas reales, docs y entrega) | hecho (rama `feat/campaign-launch` con PR abierto sin fusionar; vídeos finales en `dist/campaign/` ignorados por git) | Rama `feat/campaign-launch` (`docs/campaign/`, `scripts/campaign/`, `dist/campaign/`) |

Siguiente paso:
1. **Release `v1.2` publicada y archivada en Zenodo** (`10.5281/zenodo.25417452` / `10.5281/zenodo.25417453`). Futuros tags siguen exigiendo confirmación expresa del autor.
2. **Claves externas restantes**: `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` ya guardados en GitHub Secrets; confirmar `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` en Vercel + Redeploy si se activa el ledger en la web.

Revisión independiente del 2026-12-12 (estado tras PR #65 y v1.2):
- **Cerrada en PR B (`feat/web-v1.2-ux`):** el pie REData incluye ahora fecha y hora completas en `Europe/Madrid` (ADR 0016). Queda pendiente únicamente una nueva pasada formal de `independent-reviewer` sobre v1.2 cuando el autor lo solicite antes de crear tag.

### Relevo 2026-12-14: el autor sigue desde casa
Orden: #80 (control de tensión), #81 (correcciones de la revisión) y #82 (artefactos, devlog y esta
nota). Si lees esto en `main`, las tres están dentro.
- PR #71 (rediseño): no fusionar hasta que el autor apruebe el ADR 0027.
- Pendiente del autor: enviar los dos borradores de Gmail (Open-Meteo y REE); descargar desde su
  navegador los 8 boletines ERNI que faltan y contrastar los PDF (la fila de noviembre puede ser de
  julio); añadir las claves de Supabase; decidir si se etiqueta versión.
- Pendiente de trabajo: entregas 4 y 5 sin empezar.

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

Sin preguntar (autorizado por el autor): ramas de trabajo, push, abrir PR, **fusionar PR cuando lo
estimes oportuno** con las condiciones de `CLAUDE.md` («Forma de trabajar», punto 6) y encadenar
tareas. Nunca push directo a `main` ni `--force`.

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

### 2026-12-21 — Claude Code (Opus 5.5) — Etiqueta del óptimo teórico del EMS

- **Motivo:** la revisión independiente de la campaña v3 detectó que el texto del PDF «Óptimo teórico · con los precios ya publicados, a posteriori» era erróneo; venía de la etiqueta de la interfaz «Óptimo teórico (OMIE ex post)». Las cuatro estrategias del EMS sombra usan los mismos precios OMIE del mercado diario; el óptimo se distingue porque conoce la irradiancia observada (ADR 0024, `engine/vega/market/ems.py`). Los textos de campaña se corrigieron en `feat/campaign-launch`.
- **Cambio (rama `fix/ems-optimum-label`):** `emsStrategyOptimum` en `apps/web/src/i18n/es.json` → «Óptimo teórico (irradiancia observada)» y en `en.json` → «Theoretical optimum (observed irradiance)». Misma redacción en `docs/PRODUCT.md` y entrada en `CHANGELOG.md`. No quedan más apariciones de «ex post» en `apps/web/src`; ningún test unitario ni e2e dependía del texto.
- **Medición:** a 375 px la fila de barras del óptimo ocupa 2 líneas y 42 px de alto, igual que con la etiqueta anterior, sin desbordamiento; a 1280 px cabe en una línea (columna de 273 px). Sin cambios de modelo físico, esquema ni convenio de signos.
- **Cierra** el pendiente «Óptimo teórico (OMIE ex post)» anotado en la entrada de la campaña v3 (Fase 3, PR #145).
- **Fusión de PR #145 (`feat/campaign-launch`):** fusionado en `main` el 2026-12-21 con `gh pr merge 145 --merge` (commit de fusión `5d13ffd`), con todo el CI en verde (`data`, `engine`, `engine-windows`, `visual`, `web`, Vercel). Trae la campaña v3: vídeos sin subtítulos 4:5 y 16:9 (renderizados en `dist/`, no versionados), el PDF `docs/campaign/v3/vega_presentacion.pdf`, `docs/campaign/v3/LINKEDIN.md` y `ENTREGA.md`, y la decisión D21 (`docs/campaign/DECISIONES.md`). Esta rama ya incluye `main` con esa fusión.

### 2026-12-21 — Claude Code — Campaña v3, Fase 3: vídeo, PDF y serie de LinkedIn entregados (`feat/campaign-launch`, PR #145)
- **Qué:** con la locución de ElevenLabs (`media/campaign/v3/vo_es.mp3`, 2 min 45 s) alineada palabra a palabra, captura de la web en producción con reloj virtual y montaje sin subtítulos en 4:5 y 16:9 (−14 LUFS). PDF de 12 páginas, 7 entregas de LinkedIn con 12 imágenes. Índice y QA en [`docs/campaign/v3/ENTREGA.md`](campaign/v3/ENTREGA.md); decisión `D21`.
- **Revisión independiente:** cuatro bloqueos corregidos (de noche salen 270 MWh, no 324; la regla de selección solo estaba fijada antes de los datos en su forma general; el óptimo teórico conoce la irradiancia observada, no «los precios»; PDF y scripts sin versionar) y 16 matices de texto. La locución ya grabada se matiza con tres rótulos (normativos de la propuesta ET-GFM, PVGIS con seguidor aislado y año tipo, RMS y no EMT).
- **Fusiones:** PR #148 (instantánea `intro-hud.png` del job `visual`, CI en verde) fusionado en `main` con `--merge` (f9167bf). En la rama: f044791 arregla ESLint en los scripts de campaña v2.
- **Pendiente para el autor:** la etiqueta de la interfaz «Óptimo teórico (OMIE ex post)» (`apps/web/src/i18n/es.json`) induce a error por la misma razón que el texto del PDF; fusionar `feat/campaign-launch` antes del Post 1.

### 2026-12-21 — Claude Code — Campaña v3, Fase 1 (investigación y plan) cerrada; esperando la locución
- **Qué:** recorrida la web en producción (portada, los 4 pasos y el cierre, interruptor con/sin batería, fichas, «Fuentes de estas cifras», anexo RMS, «Hoy», «El año», «Cómo está hecho») y verificadas contra los artefactos publicados todas las cifras de la campaña. Plan cerrado en [`docs/campaign/v3/PLAN.md`](campaign/v3/PLAN.md) y locución en [`docs/campaign/v3/LOCUCION.md`](campaign/v3/LOCUCION.md) (437 palabras, ~2 min 30 s). Decisión `D20`.
- **Hallazgos:** job `visual` rojo en `main` desde el PR #146 (instantánea `intro-hud.png`); job `web` rojo en el PR #145 por ESLint en `scripts/campaign/*.mjs`; el cierre del recorrido muestra «Cargando el año…» ~5 s; la escena tarda 6–10 s en aparecer por enlace profundo. «834 pruebas» ya no es exacto (CI `50609539154`: 373 motor + 2 `xfail`, 362 Vitest).
- **Siguiente paso:** cuando el autor deje el audio en `media/campaign/v3/vo_es.*`, ejecutar la Fase 3 del plan (correcciones F1–F3, captura, montaje, PDF, posts y QA).

### 2026-12-20 — Antigravity — Vídeo de lanzamiento v2.1 sin subtítulos quemados y QA visual completo (`feat/campaign-launch`, PR #145)
- **Qué:** ensamblados los `3` MP4 limpios sin subtítulos quemados (`D19`, a petición explícita del autor) y las `2` portadas sobre capturas reales nativas de la web (`plates-v2.mjs`, `compose-v2.py`, `render-campaign.mjs`), enmarcadas en escenario Apple minimalista (`#0A0A0C`, esquinas redondeadas `4×` AA, borde `1 px`, cabecera propia sin solapes) con `xfade` `0,18 s`/`0,22 s` y `BT.709 tv`.
- **Causa raíz `/operacion`:** `apps/web/.env.local` tenía `VITE_LIVE_RUNS_URL=/live-test/`, impidiendo cargar `live-runs` y `REData` en local. Se recompiló `apps/web/dist` con la URL de producción (`raw.githubusercontent.com/.../live-runs/`, sin tocar `.env.local`) y ambos formatos confirmaron `day=today ("Hoy20/12/2026") ems=true redata=true`.
- **QA y correcciones:** `ffprobe` OK (`vega_lanzamiento_4x5.mp4`: `28,73 MB`, `66,47 s`; `vega_lanzamiento_16x9.mp4`: `32,99 MB`, `66,47 s`; `vega_15s_4x5.mp4`: `8,17 MB`, `14,97 s`; todos `h264/High`, `yuv420p tv bt709`, `30 fps`, `aac 48 kHz`, `faststart=True`). Audio: `−14,15 LUFS / −1,50 dBTP` (principal) y `−14,25 LUFS / −1,50 dBTP` (`15 s`). Revisados `33` fotogramas y `2` portadas; corregidos pines `.scene-label` en portadas, franja inferior móvil en `4x5 B2b` (`800×1000` + `height: 100%`), recorte izquierdo y barra móvil en `4x5 B5b` y overlay tenue en `B5a`. Actualizados `DECISIONES.md` (`D19`), `PRODUCCION.md` y `ENTREGA.md`.
- **Estado Git:** todo en `feat/campaign-launch` (PR #145 abierto sin fusionar; `dist/campaign/` ignorado por git).

### 2026-12-20 — Antigravity — PR #146 fusionado en `main` (bugs de producción) y guion/locución v2
- **Correcciones en producción (PR #146, fusionado en `main` en `805bd7a`):**
  - Conciliada la fila `2026-12-13` en Supabase (`public.daily_ledger`) a `observed` (`109.914,3 €`, `updated_utc = 2026-12-14T17:42:33Z`), verificando con `SELECT` que `2026-12-12..19` figuran en `observed` y únicamente `2026-12-20` en `today`.
  - Blindaje en web (`dayKind.ts` / `dayKind.test.ts` / `es.json` / `en.json` / `YearView.tsx`: filas pasadas aún en `today` se rotulan como `parcial (sin cerrar)` / `partial (unclosed)`) y autorreparación en motor (`load_daily_ledger_rows` en `ledger.py` + `real_day.py` sincronizando el histórico completo hacia Supabase).
  - `TopBar.tsx` + `TopBar.test.tsx`: mantiene `topbar--tour` en `/` y `/en`, pero deja de marcar activo `El día` / `The day` en portada (`isPlant` en vez de `isTour`).
  - Verificación local completa en verde (`typecheck`, `eslint`, `vitest`, `check:contrast` `57/57`, `build`, `check:budget`, `check-no-domain-literals.mjs` `0/180`, `ruff check`, `ruff format --check` `109` ficheros, `mypy vega` `69` ficheros, `check_citations.py` `63` ficheros, `pytest test_ledger.py test_real_day.py` `25` passed). Por indicación expresa del autor se omitió subir los snapshots Linux regenerados (`update-visual-snapshots.yml` `50608380395`) para agilizar la fusión; si algún futuro PR toca `visual`, `intro-hud.png` deberá actualizarse en Linux.
- **Vídeo promocional v2 (`feat/campaign-launch`, sin renderizar todavía):** actualizados [`docs/campaign/GUION.md`](campaign/GUION.md), [`docs/campaign/PLANOS.md`](campaign/PLANOS.md), [`docs/campaign/LOCUCION_ELEVENLABS.md`](campaign/LOCUCION_ELEVENLABS.md) y [`docs/campaign/DECISIONES.md`](campaign/DECISIONES.md) (`D18`) con la escaleta aprobada de 8 bloques (`~62,0 s`, respaldo `B4–B7` `51,1 %`, capturas reales en movimiento con zoom dirigido `1,25×–1,6×` en `4:5`, cursor + pausas `~0,5 s`, hidratación obligatoria, única lámina `B7` y cierre `B8` con estética del carrusel v1.2, «simulador híbrido auditable», coma decimal española). Pendiente de revisión del texto ES por el autor antes de generar el nuevo audio en ElevenLabs.

### 2026-12-20 — Antigravity — Rediseño editorial del carrusel PDF (`1080×1350`, 10 págs.) y conciliación ERNI
- **Qué se hizo (rama `feat/campaign-launch`, PR #145 sin fusionar):**
  - Creado [`scripts/campaign/carousel.mjs`](../scripts/campaign/carousel.mjs) con estética minimalista Tono A oscuro (`#0A0A0C` / `#141417`, bordes `1 px rgba(255,255,255,0.08)`, único acento BESS `#88C888`, puntos sobrios `#FF9F0A`/`#FF453A` para `xfail` e incidencias, sin brillos ni cajas recargadas ni reclamos sociales).
  - Incorporadas fuentes locales `Inter` y `JetBrains Mono` variables (SIL OFL 1.1) en `scripts/campaign/fonts/` y documentadas en [`docs/campaign/LICENCIAS_MEDIA.md`](campaign/LICENCIAS_MEDIA.md); `v0` en minúscula con cero barrado (`font-feature-settings: "zero" 1`) y `tabular-nums` en todas las cifras.
  - Actualizado `scripts/campaign/render-hilo.mjs` para servir `/__campaign_fonts/*`, usar `carousel.mjs` y admitir `--only-pdf` (las `7` fichas `01..07` y `14` capturas reales quedan intactas).
  - Regenerado [`docs/campaign/hilo/carrusel_vega_construccion.pdf`](campaign/hilo/carrusel_vega_construccion.pdf) (`903,7 kB`, `10` páginas `1080×1350`): sustituido «gemelo digital» por «simulador híbrido auditable», retiradas métricas de vanidad y expresiones promocionales/defensivas, corregidas todas las erratas (`scipy.optimize.milp y mypy`, `«§2 PROMPT»`, coma decimal `167,20 €/MWh`, `CÁLCULOS` con tilde en todos los pies, `docs/MODEL_CARD.md`, `1.779 → 10 bordes en /como-esta-hecho`).
  - **Conciliación ERNI (págs. 6 y 9):** verificado en `data/market/esios_erni_merida220_2025-12_2026-11.csv`, `data/market/SOURCE.md`, `ADR 0029` y `docs/OPEN_QUESTIONS.md`: de 12 meses (`2025-12`–`2026-11`), `2` tienen cifra facilitada por el autor (`2026-06`: `44,65 %`, `2026-11`: `6,86 %`), `2` figuran como `not_published` (`2025-12`, `2026-01`), `8` como `pending` y **`0/12` están contrastados con su PDF original** (sin SHA-256 ni fecha de descarga). Corregida la pág. 6 que antes insinuaba `2/12` contrastados.
  - Actualizados [`docs/campaign/HILO.md`](campaign/HILO.md) (índice del carrusel) y [`docs/campaign/ENTREGA.md`](campaign/ENTREGA.md) (`903,7 kB`, `carousel.mjs`, `fonts/`).
- **QA visual:** las 10 páginas del PDF real rasterizadas a PNG `1080×1350` (WinRT `Windows.Data.Pdf.PdfDocument`) e inspeccionadas una por una; corregidos el espaciado interno en la leyenda RMS de la pág. 4 (`(REGF2)` / `(REGCP1)`) y la preservación de minúsculas en rutas de cabecera (`/planta?paso=4` en pág. 7 y `docs/OPEN_QUESTIONS.md` en pág. 9), regenerado y reinspeccionadas págs. 4, 7 y 9.

### 2026-12-19 — Antigravity — Campaña de lanzamiento LinkedIn: Fases 3, 4 y 5 completas
- **Vídeo y audio:** incorporada `media/campaign/vo_es.mp3` (`65,07 s`), instalado `Gyan.FFmpeg 9.1` a nivel de usuario y creado el pipeline reproducible `pnpm campaign:render` (`scripts/campaign/`: `export-series.py`, `align-vo.py`, `audio-mix.py`, `easing.mjs`, `plates.mjs`, `render-campaign.mjs`). Alineación determinista `scipy-acoustic-vad-dp-forced-aligner` (`67,07 s` totales; respaldo `P5–P10 = 35,47 s = 52,9 %`; aviso de planta ficticia `13,07 s`). Mezcla EBU R128 sin música externa: principal **`−14,11 LUFS` / `−1,49 dBTP`**, corte 15 s **`−14,23 LUFS` / `−1,50 dBTP`**.
- **Exportaciones en `dist/campaign/` (gitignored, todas `H.264 High`, `yuv420p tv`, `30 fps`, `AAC 48 kHz`, `+faststart`, `< 11 MB`):** `vega_lanzamiento_4x5.mp4` (`8,13 MB`), `vega_lanzamiento_4x5_en.mp4` (`7,96 MB`), `vega_lanzamiento_16x9.mp4` (`10,46 MB`), `vega_lanzamiento_16x9_en.mp4` (`10,46 MB`), `vega_15s_4x5.mp4` (`2,98 MB`), `portada_4x5.png`, `portada_16x9.png` y 4 `.srt` ES/EN. QA visual sobre los 25 fotogramas + 7 parches (`P2/P3` ejes, `P5` 4:5 margen sobre subtítulos y limpieza residual, `P8` `0,3 pu` / `DISEÑO`, `yuv420p tv`): cero defectos.
- **Hilo de construcción (`pnpm campaign:hilo`):** `docs/campaign/HILO.md` (Opción c: carrusel PDF de 10 págs. + 7 posts `≤ 1.300` car.) y `docs/campaign/hilo/` con `carrusel_vega_construccion.pdf` (`984,5 kB`), `7` fichas editoriales `1080×1350` y **`14` capturas reales `1440×900`** de la web (2 por post, incluyendo unifilar ISA-101, `SourcePanel`, `BOE-A-2020-8965`, PVGIS y anexo RMS).
- **Entrega y PR:** escritos `POST_LANZAMIENTO.md`, `PRODUCCION.md`, `LICENCIAS_MEDIA.md`, `ENTREGA.md` y actualizadas `DECISIONES.md` (`D14–D17`). Verificado `check-no-domain-literals.mjs` (`0` hits). Rama `feat/campaign-launch` subida con PR abierto sin fusionar (nada publicado en LinkedIn).

### 2026-12-19 — Antigravity — Campaña de lanzamiento LinkedIn: Fases 1 y 2 completas

- **Qué se hizo (rama `feat/campaign-launch`, sin push a `main`):**
  - **Fase 1 (material verificado):** creados [`docs/campaign/PRODUCTO.md`](campaign/PRODUCTO.md), [`docs/campaign/RESPALDO.md`](campaign/RESPALDO.md), [`docs/campaign/CRONOLOGIA.md`](campaign/CRONOLOGIA.md), [`docs/campaign/FUENTES_CIFRAS.md`](campaign/FUENTES_CIFRAS.md) y [`docs/campaign/DECISIONES.md`](campaign/DECISIONES.md) con cifras medidas directamente en el repositorio (`259` parámetros, `56/56` normativos y mercado verificados, `48` referencias, `20` cifras en `trace.json`, `79.843` líneas fuente) y en GitHub (`144` PRs / `142` fusionados, `40` ADRs en `main`, `25` ejecuciones `daily-run.yml` con `88,0 %` de éxito y `242,7 s` de media, `834` pruebas en verde en el CI `50509891758` + `2` `xfail` estrictos).
  - **Fase 2 (guion, locución y planos):** creados [`docs/campaign/GUION.md`](campaign/GUION.md) (11 planos, ~`72 s`, `> 51 %` de respaldo real, más corte reutilizable de `15 s`), [`docs/campaign/LOCUCION_ELEVENLABS.md`](campaign/LOCUCION_ELEVENLABS.md) (`160` palabras ES + versión EN de `161` palabras añadida a petición del autor, `6` pausas SSML verificadas en ElevenLabs para Multilingual v2) y [`docs/campaign/PLANOS.md`](campaign/PLANOS.md) (encuadres nativos `4:5` y `16:9` a `2×`, todos los planos de respaldo con fuentes reales del repositorio).
  - Creada la carpeta `media/campaign/` para recibir `vo_es.*` (y `vo_en.*`) del autor.
- **Verificación:** `node scripts/check-no-domain-literals.mjs` limpio (`0` literales en `179` ficheros).
- **Siguiente paso:** en cuanto el autor deposite `media/campaign/vo_es.*`, ejecutar Fases 3, 4 y 5 completas (pipeline reproducible `pnpm campaign:render`, alineación de audio por palabra, renders `4:5` + `16:9` + `15 s` + portadas + subtítulos ES/EN, mezcla `−14 LUFS`, hilo de construcción + carrusel PDF + imágenes, post principal, `ENTREGA.md` y PR abierto sin fusionar).

### 2026-12-19 — Antigravity — Release `v1.2`, paquete de datos y DOI de Zenodo (Fase 0 · 0-2)

- **Release publicada:** tras la confirmación expresa del autor (`«si»`), se publicó [`v1.2`](https://github.com/Alfonsomongee/central-fv-bess/releases/tag/v1.2) sobre `main` en `3e68873be8d2e58bb96dceeffb31118e6df10c5c`.
- **Paquete de datos adjunto:** `dataset-release.yml` (run `50487304552`, `20 s`, verde) subió `vega-dataset-v1.2.zip` (`853 904 B`, `sha256:a4d2c1ccf609a7c354ddedd1f08db2e5df15eb4880414ea6ccf03b8eddbfc66d`, `datapackage.json` + `SHA256SUMS`, sin REData ni ESIOS ERNI).
- **Archivo en Zenodo y DOIs verificados:**
  - Registro `25417453` (`Alfonsomongee/central-fv-bess-v1.2.zip`, `12 527 232 B`, licencia `apache2.0`).
  - **DOI de concepto:** [`10.5281/zenodo.25417452`](https://doi.org/10.5281/zenodo.25417452) (`HTTP 302` → `200 OK`).
  - **DOI de versión `v1.2`:** [`10.5281/zenodo.25417453`](https://doi.org/10.5281/zenodo.25417453) (`HTTP 302` → `200 OK`).
- **Metadatos actualizados (PR #144):** `CITATION.cff` (`version: "1.2"`, `date-released: 2026-12-19`, `doi` e `identifiers`), *badge* DOI en `README.md`, sección `## [1.2] - 2026-12-19` en `CHANGELOG.md`, pregunta **#2** cerrada en `docs/audit/PRELANZAMIENTO.md` (`6/6` resueltas) y este relevo en `docs/HANDOFF.md`. Sin cambios de modelo físico ni de esquema.

### 2026-12-19 — Antigravity — Contraste real completo AEMET + CAMS (ADR 0040) y decisiones del autor (#1, #3, #4, #5, #6)

- **CAMS ADS + AEMET (`data/validation/input_crosscheck.json`, PR #143):** tras añadir el autor `AEMET_API_KEY` en `.env` local y aceptar las licencias de CAMS en Copernicus ADS, se completó `validate_weather_inputs.py` con las **tres fuentes verificadas** (`2025-12-01` a `2026-11-30`):
  - **CAMS (`cams-radiation: verified: true`):** `4.733` horas con sol, media de referencia `394,061 W/m²`, sesgo **`−10,616 W/m²`**, RMSE **`70,356 W/m²`**, `r = 0,9745`, integral anual `1.814,8` frente a `1.865,1 kWh/m²` (ratio **`0,9731`**).
  - **AEMET (`aemet-opendata: verified: true`):** estación `4410X` `MÉRIDA` (`228 m`), **`364`** días, temperatura media de referencia **`18,789 °C`**, sesgo **`+0,081 °C`**, RMSE **`1,194 °C`**, `r = 0,9911`, `fields_missing_from_metadatos: []`.
  - **ENTSO-E (`entsoe-tp: verified: true`):** `69.935` filas a `15 min` (`A04` y `A05`).
- Regenerado `apps/web/public/bibliography/bibliography.json` y actualizados `VALIDATION.md`, `MODEL_CARD.md` y `CHANGELOG.md`. Sin cambios de modelo físico.
- **Verificaciones de cuenta y decisiones:** webhook Zenodo activo (#1, `id: 727133100`, evento `release`); GitHub Secrets confirmados (#4: `AEMET_API_KEY`, `CAMS_ADS_KEY`, `ENTSOE_API_KEY`, `ESIOS_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL`); #5 mantener el velo Tono A (`DESIGN.md §6`); #6 mantener `https://web-ekwi.vercel.app` y la CSP actual por ahora.
- **Pendiente del autor:** únicamente **#2** confirmación expresa para publicar la *release*/tag `v1.2`.

### 2026-12-19 — Antigravity — Encargo 4 · Fase 3 (Verificación final, correcciones de revisión y cierre)

- **Qué se hizo:**
  - Fusionado el **Bloque F (PR #140, `5515eef`)** y ejecutada la **Fase 3 completa** sobre `main`, incluida revisión de código independiente (`0` S1, `0` S2, `2` S3 menores) y revisión visual `design-critic` sobre capturas reales de `https://web-ekwi.vercel.app/`.
  - **PR `#141` (`d7ac008`, CI 7/7 en verde)** corrigió los bloqueantes reales detectados en la revisión visual y los 2 `S3` de código:
    - En `/planta` móvil (`390×844`): `.hud--tour .ruler__marks { height: 44px }` y centrado de `.ruler__mark` para que `Mañana`/`Mediodía`/`Noche` midan `>= 44 px` sin sobresalir sobre la escena 3D; `NEEDLE_LABEL_GAP_MOBILE = 0.14` (`Timeline.tsx`) evitando `1214:00`; anclaje `data-edge="start|end"` en `.ruler__needle` para que `23:45` no desborde en móvil ni escritorio (4 capturas Linux `cierre-*` y `paso-4-*` regeneradas mediante `update-visual-snapshots.yml`).
    - `otherLocalePath()` (`i18n/index.ts`) normaliza barras iniciales repetidas; `.skip-directory` (`PlantView.tsx`) usa `handleOpenDirectory`; `apps/web/public/404.html` adopta escala tipográfica coherente y `min-height: 44px` en móvil (`46 px` medidos en vivo).
  - **Verificación medida final sobre `main` (`d7ac008`) y producción (`https://web-ekwi.vercel.app/`):**
    - Estático, motor y presupuesto: `check-contrast.mjs` **`57/57`**; `check-no-domain-literals.mjs` **`0`** (`179` ficheros); Vitest `ui-tokens` `16/16`, `units` `7/7`, `assets-src` `33/33`, `apps/web` **`303/303`** (`56` ficheros); `tsc`, `eslint .` y `vite build` limpios (`0` avisos); `check:budget` **`172,1 / 475 kB`** inicial gzip, **`527,9 / 540 kB`** todas las rutas, **`88,0 / 120 kB`** `.woff2`; Python `check_citations` (`63` ficheros), `ruff`, `mypy` (`69`), `vega registry/topology/assets check` y `pytest` en CI (`engine` / `engine-windows`) en verde.
    - Matriz `15×4` (`audit.spec.ts` sobre `d7ac008`): **`60/60`** en verde (`0` errores de consola/página/red, `0/60` desbordamiento horizontal, máximo CLS **`0,018`** `<= 0,1`, `h1 = 1` y `main = 1` en `60/60`, aviso de planta ficticia en `60/60`, cierre `1280×720` `495/495` y `768×1024` `799/799`).
    - E2E funcionales/resiliencia/SEO/rendimiento/teclado/visual: en CI `visual` (Linux) del PR `#141` pasaron los 7 bloques; en local pasaron `a11y-keyboard` (`9/9`), `seo` (`4/4`), `ui-responsive` (`11/11` tras dividir A-17 por tamaño de pantalla), `resilience` (`16/16`), `perf` (`20/20`), `prelaunch` (`20/20`) y `tour` (`17/17`, excluyendo `dragging the scene` en SwiftShader Windows según protocolo de Fase 3).
    - Producción (`https://web-ekwi.vercel.app/`): `/` (`200`), `/planta` (`200`), `/no-existe` (**`404`**), `/robots.txt` (`200`), `/sitemap.xml` (`200`, `10` URL), `og.png` (`200`, `497 151 B`, `1200×627`), cabeceras CSP/`nosniff`/`Referrer-Policy`/`Permissions-Policy`/`X-Frame-Options: DENY`, y capturas en vivo móvil (`390×844`) y escritorio (`headless: false` `1440×900`) sin franja negra ni recortes.
- **Qué quedó sin verificar y por qué:**
  - Pasada formal con el agente nativo `independent-reviewer` de Claude Code (en esta sesión ejecutada con subagente `research` independiente sin contexto del autor según §4 «Equivalencias»).
  - Descarga CAMS ADS (`HTTP 403`: aceptación de licencias del conjunto pendiente en portal ADS) y descarga local de AEMET (`AEMET_API_KEY` ausente en el `.env` local; `ENTSOE_API_KEY` también ausente en GitHub Secrets).
  - Enlace OAuth con Zenodo (`hooks: []`) y publicación de release/tag `v1.2` (requiere confirmación expresa del autor).
  - Inspección externa en los validadores en línea de LinkedIn Post Inspector, X Card Validator y WhatsApp (se verificó `og.png` `1200×627` y etiquetas `og:*`/`twitter:*` directamente en HTML servido y curl).
- **PRs del Encargo 4:**
  - Fusionados en `main`: `#132` (0-3), `#133` (0-1), `#134` (Fase 1), `#135` (Bloque A), `#136` (Bloque B), `#137` (Bloque C), `#138` (Bloque D), `#139` (Bloque E), `#140` (Bloque F), `#141` (correcciones revisión Fase 3), `#142` (cierre documental Fase 3).
  - Abierto sin tocar: `#71` (`design/maqueta-fase-0`).
- **Resultado de la Fase 0:**
  - `0-3`: dominio canónico único **`https://web-ekwi.vercel.app`** (`apps/web/src/siteConfig.ts`, `gen-sitemap.mjs`, `CITATION.cff`), sirviendo la v1.
  - `0-1`: `data/validation/input_crosscheck.json` publicado con ENTSO-E 17.1.G verificada (`69 935` filas, `2025-12-01`–`2026-11-30`, `entsoe-tp` `verified: true`); CAMS (`403` ADS) y AEMET (`AEMET_API_KEY` ausente) permanecen `verified: false` con su motivo.
  - `0-2`: `.zenodo.json`, `CITATION.cff` y `vega dataset export` validados y listos; bloqueado únicamente en OAuth de Zenodo y «sí» del autor al tag `v1.2`.
- **Preguntas pendientes para el autor:** las 6 recogidas en [`docs/audit/PRELANZAMIENTO.md`](audit/PRELANZAMIENTO.md) (1. Zenodo OAuth en `zenodo.org/account/settings/github/`; 2. confirmación de release/tag `v1.2`; 3. aceptación de licencias CAMS ADS; 4. `AEMET_API_KEY` local y secreto `ENTSOE_API_KEY` en GitHub; 5. contraste de borde derecho del velo Tono A en `DESIGN.md §6`; 6. dominios futuros en CSP si añade dominio propio).
- **Orden recomendado para seguir:**
  1. Responder a las 6 preguntas pendientes (especialmente activar el webhook de Zenodo y confirmar la release `v1.2` para obtener e incorporar el DOI en `CITATION.cff` y `README.md`).
  2. Ejecutar, si el autor desea confirmación adicional antes del tag `v1.2`, una pasada de `/devlog` y `independent-reviewer` desde Claude Code.
  3. Mantener el seguimiento de `daily-run.yml`, Supabase y REData tras publicar el enlace.

### 2026-12-18 — Antigravity — Encargo 4 · Fase 2 Bloque F (Accesibilidad, contraste, continuidad de idioma y textos)

- **Bloque E (PR #139) fusionado** en `main` (`cad6606`), CI 7/7 en verde con 14 capturas Linux regeneradas y producción verificada (`https://web-ekwi.vercel.app/`).
- **Hallazgos cerrados (`A-18`, `A-23`, `A-24`, `A-25`, `A-26`):**
  - `A-18`: [`TopBar.tsx`](../apps/web/src/TopBar.tsx) conserva `window.location.hash` mediante `useLocationHash` al alternar ES↔EN; [`ControlRoomView.tsx`](../apps/web/src/control-room/ControlRoomView.tsx) conserva el día seleccionado (`day=extreme`) en `persistedDay` entre `/operacion` y `/en/operacion` (limpiándolo al salir de sala de control) sin romper el contrato URL `?t=14:00` de `visual.spec.ts`.
  - `A-23`: [`PlantView.tsx`](../apps/web/src/PlantView.tsx), [`StoryReel.tsx`](../apps/web/src/story/StoryReel.tsx) y [`global.css`](../apps/web/src/global.css) (`.story-reel--hidden` con `opacity: 0`, `inert`, `aria-hidden="true"` y sin `visibility: hidden` para no disparar transición heredada bajo `prefers-reduced-motion: reduce`) mantienen `<StoryReel>` montado al abrir el directorio o ficha técnica y devuelven el foco exacto al botón disparador (o al título del capítulo activo en enlaces `?eq=`) al pulsar `Escape`.
  - `A-24`: subido `.story-section` inactivo en [`global.css`](../apps/web/src/global.css) de `opacity: 0.6` a `opacity: 0.78`; creado [`scripts/check-contrast.mjs`](../scripts/check-contrast.mjs) (fallaba `52/57` con `0.6` y pasa **`57/57`** pares WCAG AA con `0.78`, incluido sobre el velo más claro `4,68:1`) e integrado en `pnpm check` y en el job `web` de [`.github/workflows/ci.yml`](../.github/workflows/ci.yml). El borde derecho del Tono A (`rgba(21,25,28,0.6)`) se mantiene intacto como decisión vigente (`DESIGN.md §6`, pregunta #5 para el autor).
  - `A-25`: [`StoryReel.tsx`](../apps/web/src/story/StoryReel.tsx) cancela el bloqueo de `SCROLL_SETTLE_MS` (`1500 ms`) en cuanto recibe `wheel` o `touchstart` del usuario.
  - **Lector de pantalla en gráficas:** añadidas etiquetas `role="img"` + `aria-label` con lectura actual a los contenedores uPlot de [`TrendCharts.tsx`](../apps/web/src/control-room/TrendCharts.tsx) y [`EventChartPanel.tsx`](../apps/web/src/story/EventChartPanel.tsx) (sin `aria-live` para no saturar durante la reproducción).
  - `A-26`: traducido `hiwColVerified` a `"Verified"` en [`en.json`](../apps/web/src/i18n/en.json); añadida guarda de claves idénticas ES/EN en [`src/i18n/index.test.ts`](../apps/web/src/i18n/index.test.ts) (fallaba con `"Verif."` antes del arreglo y pasa `9/9` después); detallados 6 mensajes de error y estados vacíos (`runLoadError`, `eventLoadError`, `yearLoadError`, `sourcesError`, `dirEmpty`, `ledgerEmptyNote`) en `es.json`/`en.json` sin alterar los capítulos (`chapters.*.json`); añadido glosario ES/EN en [`docs/DESIGN.md`](DESIGN.md) §7.1.
  - **Corrección auxiliar en `e2e/ui-responsive.spec.ts`:** espera directa a `.event-panel` tras cargar `/planta?anexo=red` para evitar carrera de `<Suspense>` con `.event-mobile-tabs`.
- **Pruebas y presupuesto:**
  - `check-contrast.mjs`: **57/57** pares WCAG AA.
  - `check-no-domain-literals.mjs`: 0 literales (`179` ficheros); `eslint .` limpio; `typecheck` limpio.
  - Vitest: `16/16` (`ui-tokens`), `7/7` (`units`), `303/303` (`apps/web`, 56 ficheros).
  - Python: `check_citations.py` (`63` ficheros, 0 problemas); `pytest` en `engine` (`345 passed, 2 xfailed` en sandbox + `31 passed, 1 xfailed` al ejecutar `test_dip_validation.py` y `test_dynamics_validation.py` con caché `.andes` accesible).
  - `vite build` limpio + `sitemap.xml`/`robots.txt` sin diff; `check:budget`: **`171,9 / 475 kB`** entrada, **`527,7 / 540 kB`** todas las rutas, **`88,0 / 120 kB`** `.woff2`.
  - Playwright sobre `vite preview`: nuevo [`e2e/a11y-keyboard.spec.ts`](../apps/web/e2e/a11y-keyboard.spec.ts) (**9/9** flujos solo con teclado e interrupción `wheel`, integrado en `ci.yml` como `test:a11y`); `perf.spec.ts` **20/20**; `prelaunch.spec.ts` **20/20**; `resilience.spec.ts` **16/16**; `seo.spec.ts` **4/4**; `ui-responsive.spec.ts` **8/8**; `tour.spec.ts` **17/17** funcionales y `visual.spec.ts` **13/13** funcionales en verde (diferencia esperada de `0,04` solo en rasterización tipográfica Windows vs snapshots Linux de `control-room-1400` y `how-it-works`).
- **Siguiente:** abrir PR en GitHub, verificar CI 7/7 en verde (incluyendo `visual` en Linux sin cambios en capturas de referencia), fusionar a `main` y ejecutar la **Fase 3 · Verificación final obligatoria** (`PRELANZAMIENTO.md` antes/después, verificación completa en `https://web-ekwi.vercel.app/` y revisión independiente).

### 2026-12-18 — Antigravity — Encargo 4 · Fase 2 Bloque E (Acabado de interfaz y responsive)

- **Bloque D (PR #138) fusionado** en `main` (`3eb909d`), CI 7/7 en verde (capturas Linux intactas en `visual`) y verificada en producción (`https://web-ekwi.vercel.app/`, `Vercel: success`: preload `.woff2` y sin `three-*.js` inicial).
- **Hallazgos cerrados (`A-17`, `A-19`, `A-20`, `A-21`, `A-22`) en [`apps/web/src/global.css`](../apps/web/src/global.css) y [`docs/DESIGN.md`](DESIGN.md) §4.1:**
  - `A-17` (`1280×720`): compactado el espaciado vertical en `@media (min-width: 768px) and (max-height: 800px)` con `--space-half` / `--space-1` para que las 5 secciones del relato (especialmente el cierre en ES y EN, antes `605/606 px > 495 px`) quepan completas dentro de `.story-reel` sin recortar «Ver el año completo» ni los enlaces inferiores.
  - `A-19` (`390×844`): en el anexo de red móvil, `.ruler__event-caption` pasa a `white-space: normal` y `height: auto` para envolver el texto completo sin truncar con puntos suspensivos.
  - `A-20` (`390×844`): elevada a `min-height: 44px` toda zona táctil móvil fuera de la barra superior (`--event-tabs-h: 44px`, `.event-mode-btn`, `.cr-prio-filter__btn`, `.cr-day-tab`, `.history-tab`, `.year-btn`, `.hiw-pill`, `.hiw-back-link`, `.cr-events__more`, `.run-error__btn`, `.sheet__cutaway-btn`, `.directory__item`, `.timeline__button`, `.sheet__close`), respetando la barra T19 de `40 px` y el tope T17 de `<= 2200 px` en `/operacion`.
  - `A-21`: añadidos estados `:active:not(:disabled)` coherentes sobre los 8 grupos interactivos usando exclusivamente los neutros de `@vega/ui-tokens` y documentada la gramática de 5 estados en `DESIGN.md` §4.1.
  - `A-22` y reservas de hueco: añadidos `--space-half` (`calc(var(--space-1)/2)`) y `--space-1-5`, corregidas 3 variables CSS indefinidas de Bloque A (`--fs-sm` y `--color-focus`), sustituidos 138 literales `px` en propiedades de espaciado por tokens `--space-*`, y reservadas alturas mínimas en `.view-loading`, `.directory__empty`, `.history-panel__empty` y `.hiw-table-wrap--scroll`.
  - **Separación de PR:** `A-18` (conservar `#hash` y `day=extreme` al cambiar idioma en `TopBar.tsx` / `ControlRoomView.tsx`) se traslada al **Bloque F** para no mezclar cambios de comportamiento con estética.
- **Verificación y presupuesto:** `typecheck`, `eslint .`, `check-no-domain-literals.mjs` (`178` ficheros), `check_citations.py` (`63` ficheros), Vitest (`302` `apps/web`, `33` `assets-src`, `16` `ui-tokens`, `7` `units`), `vite build` limpio, `check:budget` (`171,4 / 475 kB` entrada, `527,1 / 540 kB` total, `88,0 / 120 kB` `.woff2`) y Playwright **68/68** (`e2e/ui-responsive.spec.ts` 8/8 incluyendo 14×4 sin desbordamiento horizontal + `prelaunch.spec.ts` 20/20 + `perf.spec.ts` 20/20 + `resilience.spec.ts` 16/16 + `seo.spec.ts` 4/4).
- **Siguiente:** abrir PR en GitHub, regenerar las capturas de referencia en Linux con `update-visual-snapshots.yml`, revisar los PNG regenerados (`design-critic`), subir las capturas en commit aparte, fusionar con CI 7/7 en verde y pasar a planificar el **Bloque F (Accesibilidad, `A-18`, contraste y textos)**.

### 2026-12-18 — Antigravity — Encargo 4 · Fase 2 Bloque D (Rendimiento)

- **Bloque C (PR #137) fusionado** en `main` (`1a4a250`), CI 7/7 en verde y `/robots.txt`, `/sitemap.xml` (10 `<url>`) y `/apple-touch-icon.png` verificados en producción (`https://web-ekwi.vercel.app`).
- **Hallazgos cerrados (`A-14`, `A-15`, `A-16`):**
  - `A-14` (red): añadidos `loadRegistryOnly()` en [`sceneData.ts`](../apps/web/src/data/sceneData.ts) (evita `layout.json` y `equipment.json` en `/operacion`, `/historico` y `/como-esta-hecho`), `loadRunManifest()` / `loadEventManifest()` en [`run.ts`](../apps/web/src/data/run.ts) y [`event.ts`](../apps/web/src/data/event.ts) (evita `.parquet` en `/como-esta-hecho`), guarda `BALANCE_CHAPTER..CLOSE_CHAPTER` sobre `loadYear()` en [`PlantView.tsx`](../apps/web/src/PlantView.tsx) (evita `year.json` en `/planta?anexo=red`), y extracción de `TrackerPiles` en [`PlantScene.tsx`](../apps/web/src/scene/PlantScene.tsx) para omitir `tracker-pile.glb` en móvil (`quality="low"`).
  - `A-15` (paquete, fuentes, re-renders y arranque 3D): sustituido `drei/useGLTF` por `useLoader(GLTFLoader, ...)` en [`SiteAndEquipment.tsx`](../apps/web/src/scene/SiteAndEquipment.tsx); carga perezosa con prefetch de `PlantScene`, `EquipmentDirectory` y `EquipmentSheet` en `PlantView.tsx`; precarga `<link rel="preload" as="font" type="font/woff2">` de `archivo-*.woff2` en [`criticalStyle.ts`](../apps/web/src/build/criticalStyle.ts); suscripciones estrechas a `step` (`StoryValues`, `Timeline`, `EquipmentSheet`, `VideoFallback`), `useEventStore.subscribe` en [`EnergyFlows.tsx`](../apps/web/src/scene/EnergyFlows.tsx) y `React.memo` en `StoryReel`/`PlantScene`. En [`SkyDome.tsx`](../apps/web/src/scene/SkyDome.tsx), `directionalShadowState()` mantiene `castShadow=true` y modula `shadow.intensity`/`shadow.autoUpdate` sin recompilar shaders PBR al cruzar al crepúsculo/noche, precalienta IBL en `high` y `FrameReadySignal` llama `gl.compile(scene, camera)` en escritorio; `preloadSceneAssets()` dispara los 9 GLB en paralelo al cargar `PlantScene` y [`textures.ts`](../apps/web/src/scene/textures.ts) descarta vueltas fuera de lienzo (paridad exacta en `high`) y reduce resolución/muestras en `low`.
  - `A-16` (activos `.glb`): [`assets-src/generators/mesh.ts`](../assets-src/generators/mesh.ts) y [`build.ts`](../assets-src/generators/build.ts) añaden `capped=false` en diagonales/celosías, índices `Uint16` cuando `< 65535` vértices y fusión de cordones del pórtico AIS (`-88` cilindros); regenerados los 11 `.glb` en `apps/web/public/assets/`.
- **Comparativa antes → después (local `vite preview` + Playwright):**

| Métrica | Antes (pre-D / `1a4a250`) | Después (Bloque D) | Objetivo |
|---|---|---|---|
| `check:budget` entrada JS+CSS (gzip) | `468,0 kB` (`462,9 kB` Fase 1) | **`171,0 kB`** (`-297,0 kB`) | `≤ 475 kB` |
| `check:budget` todas las rutas (gzip) | `532,7 kB` | **`526,7 kB`** (`13,3 kB` margen) | `≤ 540 kB` |
| Fuentes `.woff2` | `88,0 kB` (sin preload) | **`88,0 kB`** + `preload` en `<head>` | `≤ 120 kB` |
| `substation-ais.glb` / total 11 `.glb` | `849 452 B` / `1 397 592 B` | **`437 164 B` (`−48,5 %`) / `892 860 B` (`−36,1 %`)** | — |
| FPS escritorio `playbackX600` (Intel D3D11) | `58,0 fps` | **`60,0 fps`** (`p95 16,9 ms`, `0` caídos) | `≥ 55 fps` (60 fps) |
| FPS escritorio `cameraFlights` (Intel D3D11) | `51,1 fps` (`3→4` `466,7 ms`) | **`59,1 fps`** (`3→4` **`60,0 fps`**, `max 17,2 ms`) | `≥ 55 fps` (60 fps) |
| WebGL en reposo (`frameloop="demand"`, 3 s) | — | **`0` draw / `0` clear** | `0` |
| CLS / LCP escritorio (16 rutas) | — | **`CLS ≤ 0,1` y `LCP ≤ 2,5 s`** en 16/16 | `≤ 0,1` / `≤ 2,5 s` |
| Móvil `390×844` 4× CPU + Fast 4G (GPU real) | `/` `14 419 ms`, `/planta` `11 295 ms` | **`/` `3 271 ms`, `/planta` `2 826 ms`** (`9` GLB en `11–14 ms`) | `< 6 000 ms` (`PRODUCT §12`) |
| Móvil `390×844` 4× CPU + Slow 4G (GPU real) | `/` `19 928 ms`, `/planta` `16 140 ms` | **`/` `8 692 ms`, `/planta` `9 081 ms`** | — |

  *(Nota móvil SwiftShader sin GPU con 4× CPU: `10 380 ms` `/planta`, `30 045 ms` `/` por rasterización por software.)*
- **Verificación:** `typecheck`, `eslint .`, `check-no-domain-literals.mjs` (`177` ficheros), `check_citations.py` (`63` ficheros), Vitest (`302/302` `apps/web` en 56 ficheros incluyendo `SkyDome.test.ts`, `SiteAndEquipment.test.ts` y `sceneData.test.ts`, `33` `assets-src`, `16` `ui-tokens`, `7` `units`), `vite build` sin avisos de tamaño, `check:budget` y Playwright **60/60** (`e2e/perf.spec.ts` 20/20 integrado en `.github/workflows/ci.yml`, `prelaunch.spec.ts` 20/20, `resilience.spec.ts` 16/16, `seo.spec.ts` 4/4) más `e2e/fps.spec.ts --headed` en verde.
- **Siguiente:** abrir PR en GitHub, comprobar CI 7/7 en verde (capturas Linux en `visual` sin regresiones), fusionar a `main`, verificar `https://web-ekwi.vercel.app/`, y pasar a planificar el **Bloque E (Acabado de interfaz y responsive: `A-17`–`A-22`)**.

### 2026-12-18 — Antigravity — Encargo 4 · Fase 2 Bloque C (SEO y compartición)

- **Bloque B (PR #136) fusionado** en `main` (`24915ca`), CI 7/7 en verde y cabeceras de seguridad + caché verificadas en producción (`https://web-ekwi.vercel.app`).
- **Hallazgos cerrados (`A-11`, `A-12`, `A-13`):**
  - `A-11`: [`PlantView.tsx`](../apps/web/src/PlantView.tsx) envuelve la vista principal en `<main className="plant-main">` con nombre accesible y mantiene exactamente un `<h1>` (`.sr-only` fuera de la portada, también durante la pestaña móvil RMS), pasando los títulos de [`StoryPanel.tsx`](../apps/web/src/story/StoryPanel.tsx) a `<h2>` sin alterar el diseño. Añadidos `aria-label` únicos en los `<main>` y `<nav>` de [`ControlRoomView.tsx`](../apps/web/src/control-room/ControlRoomView.tsx), [`YearView.tsx`](../apps/web/src/year/YearView.tsx), [`HowItWorksView.tsx`](../apps/web/src/how-it-works/HowItWorksView.tsx), [`NotFoundView.tsx`](../apps/web/src/errors/NotFoundView.tsx) y [`App.tsx`](../apps/web/src/App.tsx).
  - `A-12`: ampliado `useDocumentLocale()` y exportado `routeMeta()` en [`apps/web/src/i18n/index.ts`](../apps/web/src/i18n/index.ts) para fijar títulos únicos por ruta e idioma (`es.json` / `en.json`), `meta[name="description"]`, `<link rel="canonical">`, enlaces bidireccionales `<link rel="alternate" hreflang="es|en|x-default">`, `og:title`, `og:description`, `og:locale` (`es_ES` / `en_GB`), `og:locale:alternate` y `twitter:*` (eliminando `canonical` y `hreflang` en 404). [`criticalStyle.ts`](../apps/web/src/build/criticalStyle.ts) y `RouteLoading` en [`App.tsx`](../apps/web/src/App.tsx) completan la entrega inicial.
  - `A-13`: añadido [`scripts/gen-sitemap.mjs`](../scripts/gen-sitemap.mjs) en el script `build` de `@vega/web` para generar de forma determinista [`public/sitemap.xml`](../apps/web/public/sitemap.xml) (10 URLs canónicas sin alias ni parámetros) y [`public/robots.txt`](../apps/web/public/robots.txt) desde [`App.tsx`](../apps/web/src/App.tsx) y [`siteConfig.ts`](../apps/web/src/siteConfig.ts). Añadido [`public/apple-touch-icon.png`](../apps/web/public/apple-touch-icon.png) (`180×180`, 689 bytes, colores de `@vega/ui-tokens`) en `index.html` y `404.html` junto con `theme-color`.
- **Verificación local y presupuesto:** `typecheck`, `eslint .`, `check-no-domain-literals.mjs` (173 ficheros), `check_citations.py` (63 ficheros), XML check (10 `<url>`), Vitest (295/295 en `apps/web`, 16 `ui-tokens`, 7 `units`, 33 `assets-src`), `check:budget` (`468,0 / 475 kB` inicial gzip, `532,7 / 540 kB` total, `88,0 / 120 kB` `.woff2`) y [`e2e/seo.spec.ts`](../apps/web/e2e/seo.spec.ts) (4/4) en verde, integrado en `.github/workflows/ci.yml`.
- **Siguiente:** abrir PR en GitHub, esperar CI 7/7 en verde, fusionar a `main`, verificar `/robots.txt`, `/sitemap.xml` y `/apple-touch-icon.png` en `https://web-ekwi.vercel.app`, y pasar a planificar el **Bloque D (Rendimiento)**.

### 2026-12-18 — Antigravity — Encargo 4 · Fase 2 Bloque B (Seguridad y limpieza de producción)

- **Bloque A (PR #135) fusionado** en `main` (`472d0de`), CI 7/7 en verde y verificación `curl -sI` en producción (`https://web-ekwi.vercel.app`): `/no-existe` devuelve `HTTP/1.1 404 Not Found` (`404.html`), `/planta` y `/` devuelven `200 OK` (las Vercel Previews mostraron `302 -> vercel.com/sso-api` por SSO activo en previews).
- **Cabeceras de seguridad y caché (`A-09`):** añadidas en [`apps/web/vercel.json`](../apps/web/vercel.json) y documentadas en [`docs/ARCHITECTURE.md`](ARCHITECTURE.md) §8.1 (`Content-Security-Policy` con `script-src 'self' 'wasm-unsafe-eval'` por `meshopt_decoder` en `useGLTF`, sin `'unsafe-inline'` ni `'unsafe-eval'` en JS, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `X-Frame-Options: DENY`; caché `immutable` solo para `/assets/*.js|css|woff2`, revalidación en `.glb`, `/media/*` y datos JSON/Parquet). Probado en `Report-Only` y modo estricto con Playwright (`0` violaciones `securitypolicyviolation` y `0` `pageerror`).
- **Barrido de secretos:** `git grep` sobre el árbol, historial reciente y `apps/web/dist/assets/*.js` limpio (`0` credenciales o tokens expuestos; `ledger.ts:191` solo usa `VITE_SUPABASE_ANON_KEY` pública).
- **Limpieza verificada (`A-10`):** eliminado `useLiveToday.ts` (0 usos), eliminado el último `console.warn` de producción en [`dayKind.ts`](../apps/web/src/year/dayKind.ts) (`0` `console.*` en `apps/web/src` no test), eliminadas 11 claves i18n huérfanas de `es.json`/`en.json` y 4 clases CSS huérfanas de `global.css` (`.story__number`, `.cr-strip__model`, `.cr-trend--empty`, `.cr-ems__rev-cell`). Se conserva `observedUntil` (`live.ts`) por estar en uso en [`ControlRoomView.tsx`](../apps/web/src/control-room/ControlRoomView.tsx).

### 2026-12-17 — Antigravity — Encargo 4 · Fase 2 Bloque A (Robustez y errores)

- **PR #134 (Fase 1) fusionado** en `main` (`dc10ba0`). Rama de trabajo: `fix/block-a-resilience`.
- **Hallazgos cerrados (`A-01`–`A-08`):**
  - `A-01` / `A-06`: [`ErrorBoundary`](../apps/web/src/errors/ErrorBoundary.tsx) en raíz, vistas perezosas y escena 3D (con `VideoFallback` y aviso de planta ficticia) + [`StatusNotice`](../apps/web/src/errors/StatusNotice.tsx) con acciones «Volver a cargar» / «Ir al inicio» y estados explícitos de carga en las vistas.
  - `A-02`: [`NotFoundView`](../apps/web/src/errors/NotFoundView.tsx) (`noindex`, enlaces a las 4 áreas y aviso ficticio), [`public/404.html`](../apps/web/public/404.html) estático sin scripts inline y reescrituras explícitas + `trailingSlash: false` en [`apps/web/vercel.json`](../apps/web/vercel.json).
  - `A-03` / `A-05`: [`ControlRoomView.tsx`](../apps/web/src/control-room/ControlRoomView.tsx) y [`live.ts`](../apps/web/src/data/live.ts) eliminan la doble descarga `.parquet` al iniciar sin `?day=`, muestran aviso explícito si falla `live-runs` o si `today` está desfasado y muestran horas de observación/publicación; [`TrendCharts.tsx`](../apps/web/src/control-room/TrendCharts.tsx) explicita que se muestran las curvas propias ante caída de REData.
  - `A-04`: capa común [`apps/web/src/data/http.ts`](../apps/web/src/data/http.ts) (`AbortController` timeout, backoff en red/5xx, sin reintento en 4xx/timeout/abort, deduplicación por URL) conectada en los 15 archivos `src/data/*.ts`, y `error` expuesto en `yearStore.ts`, `sources.ts` y `boeProjects.ts`.
  - `A-07` / `A-08`: validación/limpieza de URL en `urlState.ts`, `useStoryUrl.ts` (preservando `quality`/`render`), `YearView.tsx` y `HowItWorksView.tsx` (`sanitizeRegistryQuery`); eliminados los 3 `console.error` de `YearView.tsx`; deduplicación de `hourTicks` y pruebas DST de `92` y `100` cuartos.
- **Pruebas y presupuesto en local:**
  - `typecheck`, `lint`, `check-no-domain-literals.mjs` (`171` ficheros), `check_citations.py` (`63` ficheros), `51` archivos Vitest (`286/286` en `apps/web`, incluyendo `http.test.ts`, `ErrorBoundary.test.tsx` y DST `92`/`100`, más `ui-tokens` 16, `units` 7, `assets-src` 33) en verde.
  - `vite build` limpio y `check:budget`: `466,8 / 475 kB` inicial, `531,5 / 540 kB` total, `88,0 / 120 kB` `.woff2`.
  - Playwright [`e2e/resilience.spec.ts`](../apps/web/e2e/resilience.spec.ts) (14 casos) + `e2e/prelaunch.spec.ts` (20 casos): **34/34 passed** (`2.3 m`), integrado en `.github/workflows/ci.yml`.
- **Siguiente:** abrir PR en GitHub, verificar HTTP 404 en Vercel Preview (`curl -sI`), confirmar CI en verde, fusionar a `main` y pasar a planificar el Bloque B.

### 2026-12-17 — Antigravity — Encargo 4 · Fase 1 (Auditoría pre-lanzamiento sin código de producto)

- **Alcance:** ejecutada la auditoría completa §§1.1–1.8 sobre el build de producción (`vite preview` con `VITE_LIVE_RUNS_URL=https://raw.githubusercontent.com/Alfonsomongee/central-fv-bess/live-runs/`, commit `71b991c`) mediante [`apps/web/e2e/audit.spec.ts`](apps/web/e2e/audit.spec.ts) (`serial`, excluido de CI hasta Fase 3). Cero cambios en `apps/web/src/`.
- **Resultados medidos:**
  - Matriz `15` rutas × `4` tamaños (`1440×900`, `1280×720`, `768×1024`, `390×844`): `overflowX: false` en `60/60`, `0` peticiones duplicadas en las 15 rutas tras aislar la navegación de inspección, aviso de planta ficticia visible y `4` controles persistentes en `/planta`. Avisos WebGL upstream (`THREE.Clock` / `PCFSoftShadowMap`) de `r3f`/`drei` sobre `three ~0.187.0`.
  - Presupuesto (`check:budget`): `462,9 / 475 kB` inicial (`12,1 kB` de margen), `526,1 / 540 kB` total, `88,0 / 120 kB` `.woff2`. `idleWebGl`: `0` draw calls y `0` clears en `3 s` tras `data-frame-ready="true"` + `1,5 s`.
  - Hallazgos catalogados en [`docs/audit/PRELANZAMIENTO.md`](docs/audit/PRELANZAMIENTO.md): **26** en total (**3 S1**, **12 S2**, **10 S3**, **1 S4**):
    - **S1:** falta de `ErrorBoundary` (`A-01`), fallback silencioso a `extreme` en `/operacion` ante caída de `live-runs` (`A-03`), y ausencia de timeout/`AbortController`/reintentos en los `18` `fetch(` de `src/data/` (`A-04`).
    - **S2:** falso HTTP 200 en `/no-existe` (`A-02`), `.run-error` sin recuperación (`A-06`), parámetros de URL sucios (`A-07`), `console.error` en 404/esquema de `/historico` (`A-08`), `vercel.json` sin cabeceras ni caché (`A-09`), `h1`/`main` faltantes en rutas de escena y tab móvil RMS (`A-11`), metadatos SEO/hreflang/og:locale sin variar por ruta/idioma (`A-12`), descargas 3D/parquet/year innecesarias (`A-14`), corte vertical del cierre en `1280×720` (`605 > 495 px`, `A-17`), pérdida de `#hash` y `day=` (`A-18`), foco perdido a `BODY` tras `Escape` al desmontar `<StoryReel>` (`A-23`), y contraste `< 4,5:1` en `.story-section` inactiva y borde derecho Tono A (`A-24`).
    - **S3/S4:** doble descarga inicial en `/operacion` (`A-05`), código muerto y 11 claves i18n sin uso (`A-10`), `robots.txt`/`sitemap.xml`/`apple-touch-icon` (`A-13`), peso de `index-*.js` y falta de preload de fuente (`A-15`), `substation-ais.glb` `849 kB` (`A-16`), truncamiento `.ruler__event-caption` en móvil (`A-19`), áreas táctiles `< 44 px` fuera del tour (`A-20`), ausencia de `:active` (`A-21`), `px` literales en `global.css` (`A-22`), bloqueo de scroll tras `PageDown` (`A-25`), e i18n/glosario (`A-26`, `hiwColVerified`).
- **Preguntas abiertas para el autor (en `PRELANZAMIENTO.md` §1.9):** Zenodo OAuth, confirmación de release `v1.2`, licencia ADS de CAMS, `AEMET_API_KEY` / `ENTSOE_API_KEY`, contraste del borde derecho del velo Tono A frente a `DESIGN.md §6`, y orígenes externos permitidos en CSP.
- **Siguiente:** abrir y fusionar PR de Fase 1 (`docs/audit-prelaunch`) y pasar a planificación del **Bloque A (Robustez y errores)**.

### 2026-12-17 — Antigravity — Encargo 4 · Fase 0 (0-1 Contraste real ADR 0040 y 0-2 Zenodo)
- **0-3 fusionado:** PR #132 (`chore/canonical-domain`) en verde en los 7 jobs de CI y fusionado en `main` (`3039807`).
- **0-2 (Zenodo, sin tag ni release):**
  - `gh api repos/Alfonsomongee/central-fv-bess/hooks` → `[]` (integración OAuth de Zenodo pendiente del autor).
  - Validados `.zenodo.json` (`Apache-2.0`, `creators`, `keywords`, atribución C3S) y `CITATION.cff` (`1.2.0`, `url: https://web-ekwi.vercel.app`).
  - `vega dataset export` probado en scratch: 17 ficheros, `SHA256SUMS` verificado y 0 ficheros de REData/ESIOS/ERNI.
  - Queda pendiente del autor activar el interruptor OAuth en Zenodo y confirmar expresamente el tag `v1.2`.
- **0-1 (ADR 0040, `data/validation/input_crosscheck.json`):**
  - **ENTSO-E 17.1.G** (`10YES-REE------0`, `2025-12-01` a `2026-11-30`): descarga real completada (`69.935` filas a `15 min`; `A04`: `n=34.946`, media `66,78 €/MWh`, `p05 −10,0`, `p95 200,31`, `23,46 %` negativos; `A05`: `n=34.989`, media `101,65 €/MWh`, `p05 −3,98`, `p95 227,38`, `9,17 %` negativos). `entsoe-tp` pasa a `verified: true`.
  - **CAMS (`cams-radiation`)**: `HTTP 403 Forbidden` (`required licences not accepted`: el autor debe aceptar las licencias de `cams-solar-radiation-timeseries` en su cuenta de Copernicus ADS). Sigue en `verified: false`.
  - **AEMET (`aemet-opendata`)**: `MissingKeyError` (`AEMET_API_KEY` ausente en el `.env` local, aunque consta en `gh secret list`). Sigue en `verified: false`.
  - Regenerada `apps/web/public/bibliography/bibliography.json`, verificadas las citas con `scripts/check_citations.py` y comprobado `0` coincidencias de secretos en `input_crosscheck.json`.

### 2026-12-17 — Antigravity — Encargo 4 · Fase 0 (0-3 Dominio canónico)
- Decisión del dominio canónico (delegada por el autor): `https://web-ekwi.vercel.app`.
  - CLI `vercel` no instalado en esta máquina (`Get-Command vercel` vacío).
  - `gh api repos/Alfonsomongee/central-fv-bess -q .homepage` → `https://web-ekwi.vercel.app`.
  - `curl -s https://web-ekwi.vercel.app` → `<title>Vega del Guadiana · planta ficticia</title>` (v1).
  - `curl -s https://central-fv-bess.vercel.app` → `<title>Planta Híbrida Vega del Guadiana — FV + BESS Grid-Forming</title>` (v0, material de referencia; nunca canónico).
- Definición única en `apps/web/src/siteConfig.ts` (`DEFAULT_SITE_URL`, `VITE_SITE_URL`, `canonicalPath`, `canonicalUrl`).
  - `apps/web/src/build/criticalStyle.ts` y `apps/web/vite.config.ts` inyectan `og:url`, `og:image`, `twitter:image` y `<link rel="canonical">` en `index.html` al compilar; `useDocumentLocale` en `apps/web/src/i18n/index.ts` actualiza `canonical` y `og:url` por ruta; `CITATION.cff` añade `url`.
  - Comprobado `git grep -n "vercel\.app" apps/web/src apps/web/index.html apps/web/public`: una sola coincidencia en `apps/web/src/siteConfig.ts`.

### 2026-12-17 — Claude Code (Opus 5.5) — Mejoras de la exploración de datos, tono A y relato en scroll
- Encargos del autor:
  - «procede a implementar todas las mejoras» y «deja ESIOS por ahora y haz todo lo demás»;
  - «vamos con la elección A» (tono de la escena) y el token de ENTSO-E;
  - «Aprobado» para la ADR 0041, con dos condiciones: primero escritorio y revisar el móvil antes de cerrar;
  - redactar el prompt del encargo 4.
- Fusionados, en este orden: #112, #113, #114, #117, #118, #115, #116, #123, #119, #120, #127, #124,
  #122, #121, #125, #128, #126 y #129.
  - Hasta #125, el único job rojo fue `visual`, que fallaba igual en `main` por capturas antiguas; se
    anotó en cada PR.
  - #125 trae las capturas regeneradas en Linux, y #129 las vuelve a regenerar sin los botones del
    recorrido.
  - Desde #125, `main` está en verde en los 7 jobs. #128, #126 y #129 se fusionaron con los 7 jobs en
    verde.
  - Para no repetir conflictos del CHANGELOG, se encadenaron: #126 contenía #128, y #129 contenía #126.
- Incidencia: un script de resolución automática dejó marcas de conflicto en el CHANGELOG de la rama
  de #126 (commit `5f1ee45`). Se corrigió en `7cc43a1` antes de fusionar. Tras resolver un conflicto,
  hay que comprobar `grep '^<<<<<<<'` antes de subir.
- Incidencia: al fusionar #115 después de #118, `main` se quedó sin `import tempfile` en
  `engine/vega/cli.py` unas horas; lo arregló #123. Lección: volver a traer `main` y esperar la CI
  antes de fusionar un PR que toque los mismos ficheros que uno recién fusionado.
- Qué hay nuevo:
  - **A3** (#118): «Cuánto cobra cada MWh» en «El año».
  - **A1 + A6** (#123): matriz de 16 tamaños de batería y 7 costes de ciclado. La referencia reproduce
    12 842 092 € y 89,48 % de SoH al año diez.
  - **B3** (#120): PVGIS 2005–2023, P50 2152,0 y P90 interanual 2103,5 kWh/kWp.
  - **A7** (#121): `vega dataset export` y `dataset-release.yml`, con la atribución de Copernicus
    C3S para los datos ERA5 (hallazgo bloqueante de la revisión).
  - **ADR 0037** (#122): compactación mensual de `live-runs`. La primera real será el 1 de enero de
    2027: ese día hay que revisar que se hizo.
  - **ADR 0040** (#126): clientes AEMET, CAMS y ENTSO-E solo para métricas de contraste.
    - La clave de AEMET solo se envía a `https://opendata.aemet.es`.
    - El token de ENTSO-E nunca aparece en un error.
    - Las tres fuentes siguen en `verified: false` hasta la primera descarga real.
  - **#128**: P90 rotulado «interanual», columna €/(MWh·año) y prueba de coherencia de
    `capture_prices.json` y `bess_sensitivity.json` frente a `year.json` (VALIDATION §2.7).
  - **Tono A** (#125): colores reales apagados (55 % de saturación) y velo en la columna.
  - **ADR 0041** (#129):
    - el recorrido se lee bajando, con un capítulo por pantalla y la columna como zona de scroll;
    - cuatro controles persistentes;
    - en móvil la escena queda fija y las lecturas bajo la gráfica: revisado a 375 × 812 y aceptado.
- Pruebas que fallan solo en esta máquina: «dragging the scene» (`tour.spec.ts`) también falla en
  `main` en local (WebGL lento); en el CI de Linux pasa.
- Pendiente del autor:
  - Ya hecho por el autor: puso las claves en `.env` y en GitHub Secrets. `gh secret list` no muestra
    todavía `ENTSOE_API_KEY`. `CAMS_ADS_URL` no hace falta: es la dirección de la API, con valor por
    defecto en el código.
  - Delegado al agente (Fase 0 del encargo 4):
    - la primera descarga real de AEMET, CAMS y ENTSO-E y el `verified` de esas fuentes;
    - el DOI de Zenodo: el autor solo activa el interruptor OAuth y dice «sí» al tag;
    - la elección del dominio canónico.
  - Sigue siendo del autor:
    - responder a Open-Meteo (uso no comercial) antes de B4;
    - poner `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en Vercel;
    - añadir los nombres de las claves a `.env.example`;
    - confirmar cada tag.
- Siguiente: el encargo 4 (`docs/prompts/04-auditoria-prelanzamiento.md`). Hallazgo ya visto para su
  bloque E: a 1280 × 720 la sección del cierre es más alta que la columna y «Ver el año completo»
  solo aparece al seguir bajando (captura `cierre-hud.png`).
- Sin tocar: PR #71, `docs/ux-brief/`, `tmp-design-audit/`, `.claude/launch.json`.

### 2026-12-16 — Antigravity — Exploración de datos, APIs y prototipos de motor (Fases 1–3)
- Ramas / PR abiertos (ninguno fusionado, siguiendo las reglas del encargo):
  - **PR #112** (`research/inventario-datos`, Fase 1): `docs/research/INVENTARIO_DATOS.md` + `scripts/research/check_data_quality.py`.
  - **PR #113** (`research/exploracion-datos`, Fase 2): `docs/research/EXPLORACION_DATOS.md`, `data/research/samples/` (8 muestras verificadas `<= 5 kB` + `README.md`), `docs/DATA_LICENSES.md`, `scripts/research/explore_line_a.py` y ADRs en borrador `0037-almacenamiento-historico`, `0038-precio-capturado-y-canibalizacion` y `0039-matriz-sensibilidad-bess`.
  - **PR #114** (`research/precio-capturado`, Fase 3 · **borrador**): prototipo de motor `vega.sim.capture` (`python -m vega capture`), fixtures/tests offline en `engine/tests/test_capture_prices.py` e informe `docs/research/prototipo-precio-capturado.md` (cero cambios en `apps/web/`).
  - **PR #115** (`research/sensibilidad-bess`, Fase 3 · **borrador**): prototipo de motor `vega.sim.sensitivity` (`python -m vega sensitivity`), fixtures/tests offline en `engine/tests/test_bess_sensitivity.py` e informe `docs/research/prototipo-sensibilidad-bess.md` (cero cambios en `apps/web/`).
  - Este relevo en rama `docs/handoff-exploracion-datos`.
- Hecho:
  - Inventario completo de fuentes, artefactos derivados (señalando en negrita lo calculado no mostrado y lo descargado no usado), calidad cuantitativa (`0` huecos en OMIE/ERA5, DST `92/96/100` cuartos, desfase medio centroides solares `−1,85 min`), fallo de cruce de `registry_hash` en `live-runs` (`2026-12-15` con `pv_forecast_mwh: null`), *throttling* de GitHub Actions (`1,14 runs/día` reales frente a `720/mes` nominales) y crecimiento de `live-runs` (`359,0 kB` hoy, `~19,5 / 58,2 / 96,9 MB` a 1/3/5 años).
  - Cálculos empíricos reales de Línea A (`explore_line_a.py`), auditoría real de Línea B (`2026-12-16`: 2 085 indicadores ESIOS catalogados, `ENTSO-E` PDF CC BY 4.0 con exclusión DA, `REData` `400` horario y `200` diario, `Ember` CC BY 4.0, `Energy-Charts` descartada por licencia, `Open-Meteo Ensemble/Hist-Forecast`, `PVGIS 5.3 seriescalc/horizon`, `NLR ATB 2025`), comparativa de almacenamiento a 1/3/5 años (`ADR 0037` recomendando `live-runs` con compactación mensual de Parquets frente a DuckDB-WASM `8,3 MB` gzip, Supabase Postgres y Cloudflare R2) y tabla de puntuación de 19 ideas.
  - Prototipo 1 (`capture`): *baseload* `90,00 €/MWh` vs FV disponible `40,56 €/MWh` (`45,07 %`; `1,24 €/MWh` en feb 2026) vs solo FV exportada `60,84 €/MWh` vs híbrida neta POI `104,21 €/MWh` (`+43,37 €/MWh`), reproduciendo `26 084 996,71 €` / `13 242 905,01 €`.
  - Prototipo 2 (`sensitivity`): malla `4×4` (`30..120 MW × 1..6 h`), de `+1,10 M€` a `+21,25 M€` anuales brutos, reproduciendo en la celda de referencia `96 MW / 384 MWh` los `12 842 091,69 €`, `309,6 EFC` y `89,48 %` de SoH al año 10 de `year.json`.
- No verificado (pendiente a `2026-12-16`):
  - **ESIOS API valores (`403` sin `x-api-key`):** IDs de aFRR/mFRR/desvíos/ERNI localizados en catálogo, pero falta `ESIOS_API_KEY` personal y localizar en catálogo la reserva de sustitución (`RR`) y banda aFRR a subir.
  - **ENTSO-E API (`401` sin token)** para series `CC BY 4.0` (#18, #22–#27), **Ember API v1** (pide clave; los CSV mensuales sí están verificados), **AEMET OpenData** (bloqueado por WAF sin token), **CAMS McClear/ADS** (exige cuenta), **OMIE SIDC** (`precios_mibc` dio `404`), **REE capacidad nodal JSON/CSV** y **MITECO PRETOR** (`404`), y descarga CSV en **BatteryArchive** (apex `200`, `www.` error SSL).
- Decisiones y puertas abiertas para el autor (listadas también en `EXPLORACION_DATOS.md` §8):
  1. Decidir si solicitar tokens personales (`ESIOS_API_KEY`, `ENTSO-E`, `AEMET`, `CAMS`, `Ember API v1`) y confirmar postura sobre el aviso no comercial de REE/ESIOS y Open-Meteo.
  2. Compartir la URL del Radar Normativo y secretos `VIGENCIA_URL`/`RADAR_READ_TOKEN` (`ADR 0035`/`0036`).
  3. Aprobar o enmendar los borradores `ADR 0037` (compactación mensual en `live-runs`), `ADR 0038` (`capture`), `ADR 0039` (`sensitivity`), el enlace con Zenodo (`A7`) y la futura integración visual en `PRODUCT.md`.
- Salida de comprobaciones:
  - PR #112 en GitHub Actions: `engine` (`pass`), `engine-windows` (`pass`), `web` (`pass`), `data` (`pass`), `Vercel` (`pass`), `visual` (`fail` preexistente en `main`).
  - PR #113 en GitHub Actions: `web` (`pass`), `data` (`pass`), `Vercel` (`pass`), `visual` (`fail` preexistente), `engine` y `engine-windows` lanzados al cierre.
  - PR #114 (`precio-capturado`) y PR #115 (`sensibilidad-bess`) verificados localmente antes de abrir PR: `ruff check .`, `ruff format --check .`, `mypy vega` (`strict`, `61` archivos), `pytest` (`25 passed` en #114, `24 passed` en #115), `scripts/check_citations.py` (`55` archivos, `0` problemas) y workspace `pnpm` (`typecheck`, `317` tests en `vitest`, `eslint`, `check-no-domain-literals.mjs` sobre `155` ficheros) todos en verde; cero cambios en `apps/web/`.
- Orden recomendado para seguir:
  1. Revisar y fusionar **PR #112** (Fase 1 inventario).
  2. Revisar **PR #113** (Fase 2 exploración, muestras, `DATA_LICENSES.md` y ADRs `0037`–`0039` en estado `propuesta`) y decidir las preguntas abiertas (§8).
  3. Si se aprueban `ADR 0038` y `ADR 0039`, sacar de borrador y fusionar **PR #114** (`capture`) y **PR #115** (`sensitivity`), empezando por #114 y resolviendo la línea menor de `cli.py` al fusionar el segundo.
  4. Enmendar `docs/PRODUCT.md` y abrir PRs separados para la integración visual en «El año» (junto al bug de `registry_hash` de `2026-12-15` en `live-runs`).

### 2026-12-16 — Antigravity — Fusión de PR #109 y PR #110
- Rama / PR / commit: PR #109 (`fix/camera-targets` → `b850745`), PR #110 (`feat/year-charts-interactive` → `1048395`), rama de relevo `docs/handoff-merges-109-110`.
- Hecho:
  - Fusionados en `main` con merge commit (`--merge`) los PR #109 y #110.
  - En #110: integrado `origin/main` resolviendo el conflicto en `CHANGELOG.md` (se conservan ambos apartados bajo `## [Sin publicar]`) y corregido `apps/web/e2e/visual.spec.ts:310` (`.year-bars svg rect:not(.year-bars__hit)`) para excluir los 12 rectángulos de área táctil de `MonthlyBars`, dejando en verde el test de `/historico`.
- No hecho o a medias (y por qué):
  - PR #71 (`design/maqueta-fase-0`, ADR 0027) queda abierto sin fusionar: tiene puerta explícita del autor («No fusionar hasta que el autor apruebe el ADR»), presenta conflictos con `main` y está superado por el ADR 0034 (PR #104).
- Decisiones tomadas (y si necesitan ADR): ninguna; solo reconciliación y mantenimiento de tests.
- Desviaciones de CLAUDE.md o del plan: ninguna.
- Preguntas abiertas para el autor: ¿se cierra el PR #71 (`design/maqueta-fase-0`) al haber quedado sustituido por el ADR 0034?
- Salida de `pnpm check`: en CI de GitHub (`web`, `data` y `Vercel` en verde en #109 y #110; `engine` y `engine-windows` en verde en #109). El job `visual` sigue rojo en `main` por causas preexistentes: instantáneas visuales sin regenerar, `e2e/prelaunch.spec.ts:85` (2260 px > 2200 px), `e2e/visual.spec.ts:380` (modo estricto sobre `.story__source`) y `e2e/visual.spec.ts:460` (modo estricto sobre `.hiw-search`).

### 2026-12-16 — Claude Code (Opus 5.5) — Revisión de las 13 filas del BOE (ADR 0036)
- El autor pidió que la revisión la hiciera el agente. Rama `data/boe-verify`.
- Método:
  - los 9 PDF se volvieron a bajar de boe.es y eran idénticos byte a byte a los de la extracción;
  - cada cifra se leyó en su página, con contexto: valor en la cita, cita del proyecto correcto,
    `basis` bien puesto;
  - en los anuncios con varios módulos, cada párrafo se asignó por título o término municipal.
- Resultado: las 13 pasan.
  - Se publican con `verified_by: Claude Code (Opus 5.5), a petición del autor`.
  - La web lo dice bajo la tabla (export y tabla con `verified_by` y `verified_on`).
  - ADR 0036 pasa a aceptada, con la sección «Revisión de las 13 filas».
- Pendiente: no es una revisión independiente. Si el autor quiere la suya, basta con poner
  `verified: false` en las filas que no haya visto y ejecutar `vega references export`.

### 2026-12-16 — Claude Code (Opus 5.5) — Fusión del encargo de trazabilidad y estética
- El autor delegó las decisiones y autorizó fusionar. Fusionados en `main` con merge commit, en orden:
  #100, #101, #102, #103, #104, #105 y #106; en el radar, radar-normativo#1.
- Conflictos resueltos:
  - `docs/HANDOFF.md`: se conservan las entradas de las fases 1 y 2.
  - `scripts/audit/out/style.json`: se queda la medida de la fase 3, que es la posterior.
- Vercel desplegó `main` (07d38d7) en `web-ekwi.vercel.app`. Comprobado en el navegador:
  - la escena carga sin errores de consola;
  - «Cómo está hecho» muestra «Bibliografía (45)» y la línea de pendientes del BOE (13 leídos, 0 revisados).
- Sigue pendiente:
  - revisar a mano las 13 filas de `data/references/boe_projects.yaml` (ADR 0036);
  - configurar `VIGENCIA_URL` o `RADAR_READ_TOKEN`;
  - regenerar las capturas visuales. El job `visual` ya fallaba en `main` antes de esta fusión.
  - en el radar, el job «Carrusel semanal (PDF)» falla por desbordamiento. Ese fallo no viene de radar-normativo#1.

### 2026-12-16 — Claude Code (Opus 5.5) — BOE, fase 4.2 (proyectos reales de hibridación)
- PR #106 apilado sobre #105 (rama `feat/boe-projects`); ADR 0036 en estado propuesta.
- Fuente: 13 anuncios BOE-B del radar (2026-10-22 a 2026-11-25). Se descartan cuatro híbridos con
  eólica. Los 9 restantes dan 13 proyectos FV + BESS.
- Abrí los 13 PDF del BOE y extraje el texto por página. Cada cifra lleva página impresa y cita
  literal. Un script comprobó que las 40 citas aparecen tal cual en su página.
- `vega.references.boe` comprueba el enlace, que la cifra esté en su cita, que no haya marcas de
  equipos y quién verificó. `vega references export` publica solo las filas verificadas.
- Web: subapartado en «Cómo está hecho» › «Diseño de la planta». Dos tiras (baterías/acceso y horas)
  con la planta como línea de referencia sacada del registro, y la tabla con PDF y páginas.
  Comprobado en el navegador con una copia temporal de las 13 filas, después restaurada.
- Medidas: proyectos reales con cifra, página y cita, de 0 a 13. Publicados en la web: 0, a la
  espera de revisión.
- **Sin verificar: decide el autor.**
  - Ninguna fila está verificada. Las leí yo, no una persona. El procedimiento está en ADR 0036.
  - Solo un anuncio da la potencia de acceso como cifra. En los demás el cociente usa la potencia
    instalada de la FV existente, con asterisco y nota.
  - Esquema de datos nuevo (aditivo): CLAUDE.md pide que lo apruebe el autor.
  - Instantáneas visuales sin regenerar: el texto nuevo cambia la de «Cómo está hecho».
- 4.3 (novedades normativas) sigue sin hacerse, por lo que midió la fase 1 (ver la entrada de 4.1).

### 2026-12-16 — Claude Code (Opus 5.5) — BOE, fase 4.1 (vigencia de normas citadas)
- La fase 1 justificaba 4.1 y 4.2; la 4.3 (novedades normativas) **no se hace**: solo 2 de 120
  títulos en 5 semanas eran disposiciones generales (auditoría §3).
- Radar: PR Alfonsomongee/radar-normativo#1, rama `feat/contrato-vigencia`.
  - Contrato `radar-normativo/vigencia` v1 y esquema en `packages/contracts/`.
  - `radar consolidada` escribe `data/consolidada/vigencia.json`.
  - Seis anclas nuevas, resueltas por la API.
  - Pasan 207 tests y ruff.
- Aquí: PR apilado sobre #104 (rama `feat/vigencia-watch`).
  - `scripts/check_vigencia.py` y sus 8 tests sin red.
  - Flujo `vigencia.yml` (martes) y ADR 0035, en estado propuesta.
- Comprobado con datos reales: `radar consolidada` contra la API del BOE, el 2026-12-16 y en una
  copia temporal; después, este lector sobre su salida.
  - Las 7 normas consolidadas citadas coinciden con `consolidated_on`: 0 hallazgos.
  - TED/82/2026 y el P.O. 7.4 aparecen como fuera de control (sin texto consolidado).
- Medidas: normas citadas bajo vigilancia automática, 0 de 9 antes y 7 de 9 después. Las 2
  restantes no tienen texto consolidado.
- **Sin hacer: decide el autor.**
  - El radar es privado y su sitio de Vercel devuelve 404, así que el flujo no tiene fuente.
    Falla con un error que dice qué configurar y no abre issues.
  - Para dárselo: variable `VIGENCIA_URL` (sitio publicado) o secret `RADAR_READ_TOKEN` (solo
    lectura).
  - `vigencia.json` no existirá hasta fusionar radar#1 y que corra su flujo del lunes.

### 2026-12-16 — Claude Code (Opus 5.5) — Estética, fase 3 (ADR 0034)
- PR apilado sobre #103 (rama `feat/visual-direction`). Orden de fusión: #101, #102, #103 y este.
- ADR 0034, **propuesta**: cinco neutros + acento, cinco tamaños, dos pesos, rejilla de 4/8 px,
  espacio en vez de filetes fuera de «Hoy», una cifra protagonista por vista. Se presenta como
  alternativa a ADR 0027 (PR #71, tono claro). Decide el autor.
- Hecho:
  - tokens en `@vega/ui-tokens` y sus tests; los que no se usaban, fuera;
  - migración de `global.css` y de 5 componentes a los tokens nuevos;
  - DESIGN §2.0, §3 y §4 actualizados.
- Arreglado de paso en #103 (commit `5fb72b5`): el test de presupuesto contaba el botón «Fuentes de
  estas cifras» como control sin grupo. ADR 0033 §4 propone la enmienda a PRODUCT §2.2 y el test
  excluye `.story__links`. **Decide el autor.**
- Medidas (mismo script, antes/después, tabla completa en ADR 0034):
  - bordes en «Cómo está hecho» de 1779 a 10;
  - pesos de 3–4 a 2 en todas las vistas;
  - espaciados fuera de la rejilla de 4 px de 7–9 a 0–2;
  - línea mediana en «Cómo está hecho» de 92 a 60 caracteres;
  - 0 fallos de contraste AA antes y después.
- Comprobado:
  - `typecheck`, `lint`, `check:literals` y 303 tests TS en verde;
  - e2e de presupuesto (ES y EN) y de vídeo móvil en verde;
  - en el navegador: recorrido, «Hoy» y «Cómo está hecho» en escritorio, y recorrido en 375 px.
- FPS (`test:fps`, local, Intel integrada):
  - reproducción 60 antes y después;
  - vuelos de cámara 55,6–55,7 antes y después, por un tirón de 383 ms en el paso 3→4 que ya existía;
  - **el objetivo de 59 en los vuelos no se cumple, ni antes ni después**.
- Sin hacer:
  - líneas base visuales: cambian todas; regenerarlas con el flujo `update-visual-snapshots`;
  - en el panel del navegador de esta máquina la escena 3D sale sin equipos también sin este cambio
    (entorno, no regresión); el e2e y el test de FPS sí la renderizan;
  - el tirón del paso 3→4 queda para otra tarea.

### 2026-12-16 — Claude Code (Opus 5.5) — Trazabilidad, fase 2.4
- PR apilado sobre #102 (rama `feat/source-panel`). Orden de fusión: #101, #102 y este.
- Motor:
  - `vega bibliography export` → `public/bibliography/bibliography.json`.
  - `vega trace export` → `public/runs/trace.json`, fijado al commit `d93323f`.
  - Si vuelves a exportar la traza, hazlo con el código ya en un commit.
- Web:
  - Botón «Fuentes de estas cifras» en cada paso con cifras.
  - Bibliografía buscable con línea de cobertura en «Cómo está hecho».
  - `?q=` rellena el buscador del registro.
- Medidas:
  - Clics de la cifra a la fuente primaria: 3 y una búsqueda antes, 2 ahora.
  - Enlaces a código fijados a commit en la web: 0 antes; ahora todos los del panel.
  - Cobertura publicada: 56/56 cifras citadas, 80/80 ilustrativas explicadas, 41/45 obras cotejadas.
- Datos:
  - Dos identificadores de obra llevaban marca de fabricante y la página los mostraba; renombrados.
  - El tipo «informe técnico» pasa del dato al formateador para que salga en cada idioma.
  - La huella del registro no cambia.
- Comprobado en el navegador (ES y EN, escritorio y 375 px):
  - el panel se abre y enlaza a DOI, BOE y permalinks;
  - la página no contiene marcas;
  - el ancla `#hiw-bibliography` funciona.
- Sin hacer:
  - Las líneas base visuales cambian por el botón nuevo. Hay que regenerarlas con el flujo
    `update-visual-snapshots`; no las regeneré en local.
  - Los permalinks de `d93323f` solo resuelven cuando la rama está en GitHub (ya subida). Tras un
    *squash merge* siguen resolviendo por la referencia del PR.
  - Los enlaces a código del resto de la web (`blob/main`, 38) siguen igual: están fuera del panel.

### 2026-12-16 — Claude Code (Opus 5.5) — Trazabilidad, fase 2.3
- PR apilado sobre #101 (rama `feat/engine-references`, base `feat/bibliography-registry-citations`).
- Bloques `References:` en 16 módulos de `engine/vega/`. Yo fijé la lista de citas y un subagente
  Sonnet la aplicó. Revisé su diff: solo docstrings, sin código.
- `scripts/check_citations.py`: 19 reglas, cada una une una llamada a un modelo externo con los ids
  que la sostienen. Está en `pnpm check` (`check:citations`) y en el CI. Resultado: 50 ficheros, 0
  problemas (eran 32 antes de los bloques).
- `.github/workflows/link-check.yml`: comprobación semanal (lunes 06:17 UTC) con
  `scripts/check_links.py`. Respeta robots.txt, espera 1 s por host y no reintenta. Si hay enlaces
  rotos abre o comenta una incidencia; nunca falla un PR. Los 401/403/429 cuentan como aviso.
- Medida local (2026-12-16), 45 URL: 1 rota (DOI de dobos2014, ya con `archive_url`) y 13 avisos
  (6 por robots.txt, 3 por 403 de Wiley, 4 por 202).
- Sin verificar: el workflow no se ha ejecutado en GitHub; corre al fusionarse o con
  `workflow_dispatch`.

### 2026-12-15 — Claude Code (Opus 5.5) — Trazabilidad, fase 2.1–2.2 (bibliografía y citas)
- Rama / PR: `feat/bibliography-registry-citations`; PR abierto, **sin fusionar**: lo decide el autor
  (ADR 0033 en estado «propuesta»). La fase 1 (auditoría) está en el PR #100. Los dos PR añaden una
  entrada en esta bitácora, así que el segundo en fusionarse tendrá un conflicto trivial: hay que
  conservar ambas.
- Hecho:
  - `data/bibliography/references.yaml` (45 obras) con su esquema. Cotejé autores, volumen, número,
    páginas y año de los 15 DOI con Crossref por script, y título, departamento, páginas y fechas de
    los 11 documentos del BOE con su API.
  - El cotejo encontró errores en el borrador, ya corregidos:
    - autores partidos por comas;
    - RD 1183/2020 atribuido a la Jefatura del Estado;
    - páginas de la TED/749 (62406–62458) y de los dos anuncios BOE-B;
    - títulos abreviados;
    - números de informe NREL que no estaban en Crossref (retirados).
  - `vega.bibliography`: cargador, reglas y formateador IEEE en ES y EN, con 11 tests.
  - `registry_hash` cubre ahora solo clave, valor y unidad, en un commit propio que cambia la huella
    vieja por la nueva en 27 artefactos. La suite completa (286 passed, 2 xfailed) pasó antes de ese
    commit.
  - Migración `scripts/migrations/0033_registry_citations.py`: `section` → `locator`, `cites`, URL
    consolidadas del BOE con ancla, permalink de BLAST-Lite y 77 razones de cifras ilustrativas
    escritas por mí. Las tres huellas no cambian (registry `aee977ee…`, regulation `a71ed6a7…`,
    dynamics `44b7ccf4…`). El script es idempotente y reproduce lo mismo desde los datos originales.
- Medidas antes → después:
  - normativas y de mercado con cita a la bibliografía: 0 → 56 de 56 (más 37 de 37 en `data/regulation` y
    `data/dynamics`);
  - cifras que enlazan el texto consolidado (`buscar/act.php`): 0 → 26 (10 en el registro, 16 fuera);
  - ilustrativas con razón: 3 → 80 de 80;
  - obras con DOI: 0 → 15.
- No verificado: el memorando EPRI de REGF2 (`status: missing`) y la norma IEC 60909-0, de pago
  (`secondary`). No abrí los PDF del BOE de los artículos: los anclajes salen del índice de la API.
  El `verified` de los parámetros no cambia en este PR, y ninguna cifra pasó a verificada.
- Siguiente: fase 2.3, con `References:` en el motor y `scripts/check_citations.py`, que ya marca 32
  llamadas a modelos y datos sin cita.
- Salida de las comprobaciones (Windows local, 2026-12-16):
  - TypeScript: typecheck, lint y `check:literals` en verde; tests `apps/web` 240, `assets-src` 33,
    `ui-tokens` 13 y `units` 7.
  - Python: ruff y mypy en verde. La suite completa dio `298 passed, 3 failed, 2 xfailed` (48 min).
    Los 3 fallos eran tests que aún leían `section`; ya renombrados, pasan aislados (90 passed en
    los ficheros afectados). No volví a correr la suite entera: lo hace el CI del PR.
  - Aviso para quien pruebe en local: `test_real_day_run_keeps_the_run_invariants` tarda unos
    4,5 min. Una noche con el PC suspendido parece un cuelgue y no lo es.
  - `scripts/check_links.py` (2.3) encontró un DOI roto, el de dobos2014, que redirige a
    `docs.nlr.gov` y devuelve 404. Añadí `archive_url` a la ficha de OSTI.

### 2026-12-15 — Claude Code (Opus 5.5) — Trazabilidad y estilo, fase 1 (auditoría)
- Rama / PR: `docs/audit-traceability-style` (PR de fase 1). **No se fusiona por el agente**: el
  encargo lo prohíbe y prevalece sobre la autorización general de fusionar PR propios.
- Hecho: `docs/AUDIT_TRAZABILIDAD_Y_ESTILO.md` y scripts en `scripts/audit/` (registro, enlaces y
  BOE por API; estilos computados del DOM; volumen del Radar Normativo).
- Medidas clave: 56/259 parámetros con URL; 0/71 normas con URL consolidada con ancla ni fecha de
  versión; 0/178 funciones del motor con `References:`; 38 enlaces de la web a `blob/main`, 0 a
  commit; fuente primaria a 3 clics y una búsqueda. Estética: 12 colores y saturación 0,12 (bien);
  incumple tamaños (32, 13,5, 14 px), pesos (600, 700), anchura de lecturas (112,5 frente a 125 de
  DESIGN), rejilla de 8 px y bordes (1.776 en «Cómo está hecho»); medida de línea ~100 car.
- Choques: no existe `BACKLOG_RELANZAMIENTO.md`; el PR #71 (ADR 0027, sin aprobar) choca con la ADR
  de dirección visual de la fase 3.
- No verificado: ninguna publicación de los modelos abierta todavía (fase 2); arXiv sin respuesta
  local; gradación tonal de la escena (no se miden píxeles).
- Radar Normativo: solo 30 días de histórico (no 6 meses); precisión de la regla 68 % (17/25).

### 2026-12-14 — Claude Code (Sonnet 5.5) — Cierre de v1.3, entregas 0 a 3
- Rama / PR: `artifacts/voltage-control`; PR #80, #81 y #82.
- Hecho: el CI de las tres PR fallaba por un solo test (`€/Mvarh` se convertía en `MVAh`, que `pint`
  no conoce); corregido en el test, sin tocar el registro. Devlog con las cifras del hueco de los
  manifiestos nuevos (`0,899 pu`; `49,9` y `49,0 ms`; sobretensión `1,43 pu`) y post de la
  entrega 3. Las mismas cifras en `MODEL_CARD.md` y `OPEN_QUESTIONS.md`.
- No hecho: `independent-reviewer` sobre la entrega 3 y tag (pendientes de que el autor lo pida).
  El ADR 0030 conserva la cifra de sobretensión de cuando se decidió (`1,46 pu`).
- Salida de `pnpm check`: verde en `artifacts/voltage-control` (Windows local): `280 passed, 2 xfailed` en
  Python; en TypeScript, `apps/web` 152, `assets-src` 33, `ui-tokens` 10 y `units` 6.

### 2026-12-14 — Claude Code (Sonnet 5.5) — ANDES como extra opcional (ADR 0028)
- Rama: `chore/andes-optional-extra`, sobre `docs/data-licenses`.
- Hecho: extra `vega[dynamics]`, importación diferida en `vega run event`, CI con el extra. El job
  diario ya no instala ANDES. Sin el extra, toda la batería menos la de dinámica pasa.
- Para desarrollar: `uv sync --directory engine --extra dynamics` (sin él, `pytest` falla al
  recoger `test_dynamics_validation.py`, a propósito: no se salta en silencio).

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

### 2026-12-15 — Claude Code (Sonnet 5.5) — Cámara estilo Google Earth
- Rama `feat/earth-controls`. A petición del autor («moverse es complicado»): `zoomToCursor`, `panSpeed` 1,4, flechas del
  teclado, doble clic = volar al punto del suelo (`scene/EarthGestures.tsx`, `scene/groundPoint.ts` con test); botón
  izquierdo desplaza, derecho/central orbita. Sin controles nuevos en pantalla.
- Pendiente: que el autor pruebe la sensación (velocidad de desplazamiento) en su equipo.

### 2026-12-15 — Claude Code (Sonnet 5.5) — Cámara: desplazamiento por el mapa
- Rama `fix/map-pan`. Queja del autor: se podía acercar y girar, pero no desplazarse por el mapa. Ahora
  `OrbitControls` usa clic izquierdo = desplazar sobre el suelo (`screenSpacePanning` desactivado), derecho = orbitar,
  táctil: un dedo desplaza, dos dedos acercan y giran. `scene/panLimits.ts` (con test) limita el punto de mira al
  recinto más un margen y lo mantiene sobre el suelo. Sin controles nuevos en pantalla (PRODUCT §3).
- Pendiente: revisar con el autor si prefiere el botón izquierdo para orbitar y el derecho para desplazar.

### 2026-12-15 — Claude Code (Sonnet 5.5) — Relanzamiento, T20 (un solo flujo de energía en el recorrido)
- Rama: `feat/single-flow`. En el recorrido (todo menos el anexo) la capa eléctrica se dibuja con un único color,
  el acento de la batería (`color.battery`, DESIGN §2.4), y solo la ruta del paso: paso 1 sol → red (colectores FV,
  enlace GIS–transformador–POI y línea de 220 kV), paso 2 sol → batería (colectores FV y bloques BESS), paso 3
  batería → red (bloques BESS, enlace y línea). Paso 4 y cierre, sin flujo. El anexo (`?anexo=red`) y «Hoy» conservan
  la paleta por tensiones (ADR 0009) y todas las rutas.
- `scene/tourFlows.ts` (`tourFlowClasses`) decide qué clases se dibujan; `EnergyFlows.tsx` oculta las demás mallas,
  recolorea los materiales y apaga el tinte ámbar del recorte (la misma ruta no cambia de color). La velocidad y la
  longitud del paquete siguen la carga real; el bucle sigue siendo `frameloop="demand"` (test de reposo en verde).
- Honestidad: el sentido y el tamaño del flujo salen del run (`p_pv_mw`, `p_bess_mw`, `p_poi_mw`); en el paso 2 el
  flujo FV → batería comparte los colectores con el que iría a la red, el recorte se explica en el texto del paso.
- Pendiente: snapshots de Linux (pasos 1–3), FPS ≥ 59 en CI (en local el GL es por software y no sirve de medida).

### 2026-12-15 — Claude Code (Sonnet 5.5) — Pie del gráfico de demanda en Hoy
- El autor vio cortada la nota «Fuente: Red Eléctrica (REData)…» del gráfico de demanda en
  `/operacion`: el panel de tendencias se estira a la altura de la columna izquierda y la última
  fila (`0,85fr`) era más baja que su contenido. Ahora es `auto`. La prueba usa `stubRedata`
  (`apps/web/e2e/liveRuns.ts`), sin red.
- Las claves de Supabase ya están en Vercel (solo Production) y en GitHub; producción lee
  `daily_ledger`. T11 sigue pendiente: el manifiesto ya trae 09:00, 14:00 y 22:00, así que no hace
  falta tocar el motor.

### 2026-12-14 — Claude Code (Sonnet 5.5) — Revisión independiente y decisiones delegadas
- El autor delegó las decisiones pendientes. ADR 0032 aceptada: `paso=`, números protagonistas y
  acento `#88C888` (el azul propuesto era casi el color de MT 30 kV).
- Revisión independiente de las PR 83, 84 y 86: corregidos «Solar entregada» (sumaba lo que carga la
  batería), la descarga sin decir que es del óptimo, el paso de tiempo escrito a mano, el verbo de la
  línea del evento, la región accesible «en este instante», la prueba T07 y, en la ADR, `cap=0`, `t`,
  `cf`, el color y las decisiones que faltaban.
- Claves que faltan y pone el autor: `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en Vercel (no
  tiene ninguna variable) y `SUPABASE_SERVICE_ROLE_KEY` en GitHub. RLS de `daily_ledger` comprobado:
  la clave anónima solo lee.

### 2026-12-14 — Claude Code (Sonnet 5.5) — Relanzamiento, T00 (ADR 0032)
- Rama: `docs/one-question-tour-clean`, apilada sobre `fix/ems-aux-note`. **No fusionar sin el autor.**
- Incidencia: la primera rama (`docs/one-question-tour`, PR #85, cerrada) incluyó por error
  `docs/ux-brief/`, que no estaba en el repo, con un `git add docs`. El autor pidió borrar la rama
  remota y está borrada; GitHub conserva el commit en `refs/pull/85/head`, que solo puede purgar
  GitHub Support. No reabrir la PR 85. Añadir siempre los ficheros por su ruta.
- Hecho: ADR 0032 (propuesta) y enmienda de PRODUCT §1, §3–§9, §12 y DESIGN §0, §2, §4.
- Decisiones propuestas fuera del backlog: parámetro `paso=` (reutilizar `cap=` cambiaría el sentido
  de los enlaces antiguos), acento `#8FB0F0` y los números protagonistas.
- Preguntas abiertas: las tres del final de la ADR; faltan en el repo las secciones 7, 9 y 10 del
  documento de revisión.

### 2026-12-15 — Claude Code (Sonnet 5.5) — Relanzamiento, T18 («El año» abre en el año)
- Rama: `feat/year-first` (desde `main`; independiente del resto de la pila).
- `/historico` abre siempre en «Año completo»: se quitó el salto automático al registro diario.
- Cabecera con la pregunta («¿Cuánto cambia la batería en un año?»); el recuadro técnico es un
  `<details>` «Cómo se ha simulado». El titular antiguo y «El año en diez cifras» desaparecen.
- Cifra protagonista: `bess_added_revenue_eur` (ingreso con batería menos solo FV), con los dos totales y
  la base rotulada. **Comprobado en `engine/vega/sim/annual.py:269`: `revenue_eur` suma precio × potencia
  neta sin restar `cycle_cost_eur`**, así que se quitó la palabra «neto» (la etiqueta antigua era «Ingreso
  neto añadido (MILP)»). Test en `data/year.test.ts`: el total publicado es la suma bruta diaria y ninguna
  cadena `year*` dice «neto»/«net».
- Vocabulario de base unificado (paso 4, cierre y año): «sin coste de ciclado ni degradación y con previsión
  perfecta» (antes el cierre decía «con despacho óptimo»). Test que lo exige.
- Barras agrupadas por mes (SVG propio, 24 rectángulos; no uPlot, para que se lea igual en móvil), tres cifras
  de apoyo (desplazada y ciclos, recorte con y sin batería, SoH a diez años) y el resto en `<details>` «Más
  cifras». «Reglas fijas frente a MILP» pasa a «Ingreso con reglas sencillas de despacho» (sin la sigla).
- La tabla mes a mes sigue debajo de «Día a día» (renombrada «Tabla mes a mes», con su CSV).
- Pendiente: snapshots de Linux de `historico` (se regeneran con el workflow al abrir la PR).
### 2026-12-15 — Claude Code (Sonnet 5.5) — Relanzamiento, T25 (ficha: «toda la batería»)
- Rama: `feat/sheet-whole-battery` (desde `main`).
- El título de la minigráfica de la ficha dice «Potencia de toda la batería (no solo de este bloque)» y, para
  la FV, «Potencia de toda la fotovoltaica (no solo de este bloque)»; va en la primera línea, antes de la
  nota de alcance. El convenio de signo pasa a una nota propia (`sheetSignBess`). El código IEC 81346 ya
  estaba en texto secundario bajo el título.
- Test sobre los textos ES y EN. Pendiente: captura revisada de `BESS-B07` (la comparación de la ficha en
  Linux no está en los snapshots; se revisa a ojo).
### 2026-12-15 — Claude Code (Sonnet 5.5) — Relanzamiento, T21 (recorrido en móvil)
- Rama: `feat/mobile-tour`, apilada sobre `feat/annex`.
- Disposición (≤ 767 px, solo pasos 1–5): escena arriba (42 % del alto, `.scene--tour`), gráfica de un
  carril debajo (`.hud--tour`: el precio sobre la energía tenue, play como icono de 44 px) y, abajo, el
  texto (`.story--tour`) con las lecturas en una línea y Anterior / Siguiente pegados al borde inferior.
  Las alturas de las barras son vivas (`--topbar-live-h`, `--hud-live-h`); el texto ocupa el resto.
- Las lecturas pasan a la columna de texto en móvil (`StoryValues compact`: Sol, Batería y Red; el precio
  se lee en la aguja de la gráfica) mediante `usePhone` (`matchMedia`). **Decisión:** en el balance y el
  cierre no hay lecturas en móvil (hablan del día entero y dejan sitio a la cifra grande).
- Navegación: deslizar en horizontal sobre el texto cambia de paso (antes era vertical, que chocaba con
  el desplazamiento del texto). Sobre la escena el gesto sigue siendo la órbita de la cámara.
- Cámara en móvil: sin desplazamiento de proyección (la escena ya es su propia banda).
- Áreas táctiles ≥ 44 px: Anterior, Siguiente, play, marcas de la gráfica y selector «Con/Sin batería»
  (test sobre el alto real). La barra superior sigue en 40 px por T19.
- Pruebas e2e a 390×844 con `hasTouch`: escena ≥ 40 % del alto, Siguiente en los 120 px inferiores,
  orden gráfico → lecturas → texto, tres lecturas en una fila, un solo carril, `scrollWidth ≤ innerWidth`,
  deslizar a izquierda y a derecha por CDP.
- Pendiente: en el paso 4 a 390×844 la cifra grande queda bajo el pliegue y se llega con un desplazamiento
  corto del texto; no he encontrado hueco sin sacrificar la gráfica. Los snapshots móviles se generan con
  el flujo de Linux al abrir la PR.
- Preguntas abiertas para el autor: ninguna.

### 2026-12-15 — Claude Code (Sonnet 5.5) — Relanzamiento, T16 (el evento como anexo)
- Rama: `feat/annex`, apilada sobre `feat/topbar-views`.
- La ruta `/planta?anexo=red` y la redirección de `?cap=6` ya venían de T11; aquí cambia el contenido.
- Panel: se quita el selector «Grid-forming / Grid-following» (las gráficas muestran ambos); queda
  «Red fuerte / Red débil». Dos indicadores a la vista (nadir y pico de la batería); RoCoF y tensión
  mínima pasan a un `<details>` «Para ingenieros». Sin `.figure--illustrative` en el panel: una sola nota
  encima («Cifras ilustrativas: …»).
- Texto del anexo reescrito en ES y EN: ya no repite la cifra del titular (`bessSurge`); se quita la
  exclusión del anexo en el test «nunca repite una cifra».
- Escena: atenuada (`.scene--annex`, `filter` en CSS). **Decisión:** se quita el halo circular de la
  batería en `EnergyFlows.tsx` (era solo del modo grid-forming, que deja de ser seleccionable); se
  conserva la onda de perturbación a lo largo de la línea.
- Entradas: desde el cierre (ya estaba), desde «Hoy» (enlace tras las bandas, T17 lo recolocará en el pie)
  y desde «Cómo está hecho» (tras la tabla de validación).
- Pendiente: el `mode` del store del evento sigue existiendo (por defecto grid-forming) aunque ya no
  hay selector; si más adelante nadie lo usa, retirarlo. La barra inferior del anexo conserva el
  comportamiento de T08 sin cambios.
- Preguntas abiertas para el autor: ninguna.

### 2026-12-15 — Claude Code (Sonnet 5.5) — Relanzamiento, T19 (barra superior)
- Rama: `feat/topbar-views`, apilada sobre `feat/fixed-panel`.
- Las tres vistas se llaman «El día · Hoy · El año» (EN: «The day · Today · The year»); «Cómo está hecho» y
  «EN» se quedan. Solo cambian textos (`navScene`, `navControlRoom`, `navHistory`, `navViewSwitch`).
- Móvil (≤ 767 px): barra de una fila de 40 px. Fuera del recorrido muestra «Vega» (nombre corto,
  `plantNameShort`), «planta ficticia» y las tres pestañas; en el recorrido solo el nombre completo, el
  aviso y el idioma, y las vistas se alcanzan desde la portada y el cierre. **Decisión:** en móvil
  «Cómo está hecho» sale de la barra en todas las rutas (no cabe en una fila); queda enlazado desde la
  portada y el cierre del recorrido. El aviso de planta ficticia está en todas las rutas.
- Pruebas: e2e a 390×844 en seis rutas (altura ≤ 44 px, aviso visible, sin desbordamiento horizontal).
- Preguntas abiertas para el autor: ninguna.

### 2026-12-15 — Claude Code (Sonnet 5.5) — Relanzamiento, T15 (columna fija, encuadre, sujeto)
- Rama: `feat/fixed-panel`, apilada sobre `feat/plain-readings` (T13/T14) hasta que esa se fusione.
- Columna de texto: 400 px (360 px por debajo de 1366 px), del borde de la barra superior al de la
  inferior; las medidas viven en `@vega/ui-tokens` (`layout.storyPanel*`, variables `--story-w*`). Anterior
  y Siguiente quedan en la misma `y` en los cuatro pasos (test e2e con ±1 px).
- Encuadre: la escena rellena la pantalla y la cámara desplaza su proyección (`camera.setViewOffset`, en
  `scene/viewOffset.ts`) para que el punto objetivo del paso caiga en el centro del área libre que dejan
  columna, barra superior y barra inferior. Test unitario con la cámara real de three: ≤ 40 px del centro
  en 1440×900 y en 1280×720. Intro, anexo, equipo elegido y corte de la batería conservan su encuadre.
- Cada paso declara su `camera` y su `subject` (`story.ts`): 1 seguidores, 2 batería, 3 subestación,
  4 y cierre planta entera. Presets nuevos `substation` y `plant` en `scene/cameras.ts`.
- Etiqueta: un único `<span class="scene-label">` junto al lienzo, proyectado en cada fotograma, con el
  nombre del sujeto y sin cifras. **Decisión:** no uso `<Html>` de drei (el backlog lo nombra): su raíz de
  React no llegaba a montarse con React 19 y `frameloop="demand"`; un nodo DOM propio es más simple y
  sigue el vuelo de cámara.
- Glosario: subrayado sólido de 1 px al 60 %, desplazado 3 px. La «solo primera aparición» ya la
  cumplía `annotateGlossary` con el conjunto `seen`.
- **Decisión sobre el 70 %:** la columna ocupa todo el alto libre (primer criterio) y el criterio de «≤ 70 %
  del alto libre» no es compatible con él; lo traduzco por «el texto cabe sin desplazarse dentro de la
  columna» en los cuatro pasos a 1280×720 (test e2e). Para el paso 4 hay un ajuste de espaciado en
  pantallas de menos de 800 px de alto.
- Pendiente: el recorrido en móvil (≤ 767 px) no usa columna ni desplazamiento de proyección hasta T21.
- Preguntas abiertas para el autor: ninguna.

### 2026-12-15 — Claude Code (Sonnet 5.5) — Relanzamiento, T24 (`og.png`)
- Rama: `feat/og-image` (desde `main`). Cambia `scripts/render-video.mjs` (`renderOgImage`) y regenera
  `apps/web/public/og.png` con `node scripts/render-video.mjs --only=og` (1200×627).
- Texto: la pregunta del sitio (`introTitle`, leída de `i18n/es.json`, no escrita en el script) y una sola
  línea («Vega del Guadiana · planta ficticia · Mérida (Badajoz)»), en Archivo en caja normal. Sin
  monoespaciada, sin versales, sin cifras ni el kit de rótulos anterior. El aviso de planta ficticia sigue en
  la imagen.
- Imagen: amanecer (08:00) en el paso 1 del recorrido (antes usaba `?cap=2`, que ya era una redirección),
  con los seguidores inclinados al este en backtracking, renderizada desde el propio visor.
- **Pendiente del autor:** revisar la imagen y pasar `og:image` por el inspector de publicaciones de LinkedIn
  una vez desplegado en producción (la URL de `og:image` apunta al dominio de producción).
### 2026-12-15 — Claude Code (Sonnet 5.5) — Relanzamiento, T23 (interior 3D)
- Rama: `feat/cutaway-labels` (desde `main`).
- **Decisión:** se oculta «Ver interior 3D». De las cuatro etiquetas del backlog, celdas (`bess.chemistry_code`),
  conversión de potencia (`bess.container_power_mw`) y refrigeración (`bess.cell_temp_nominal_c`) tienen
  parámetro con fuente, pero la protección contra incendios no (solo existe una separación entre bloques
  «Sin fuente»). El backlog manda ocultar el botón si falta la fuente de alguna; añadir un parámetro nuevo
  habría cambiado el hash del registro e invalidado los runs publicados.
- `scene/cutawayLabels.ts` (con test) declara las cuatro etiquetas y su clave; `PlantView` solo ofrece el
  interior si `cutawayLabelsSourced(registry)`. El componente `BessCutaway` queda en el código. Para volver a
  ofrecerlo: añadir el parámetro con fuente y poner su clave allí (línea nueva en `OPEN_QUESTIONS.md`).
- El e2e del interior se convierte en «la ficha de un bloque no ofrece el interior».
### 2026-12-15 — Claude Code (Sonnet 5.5) — Relanzamiento, T13 y T14 (lecturas y gráfica)
- Rama: `feat/plain-readings`, desde `main` tras T12; T13 y T14 van juntas porque la hora pasa de la
  barra de valores a la aguja de la gráfica.
- T13: cuatro lecturas (Sol, Batería, Red, Precio) en `plainReadings` (función pura con test de los
  tres signos de cada magnitud). `p_bess_mw < 0` es «guarda», `> 0` «entrega», 0 «en espera»;
  la red «entrega» o «toma … consumo propio»; el precio negativo lleva «precio negativo». Sin siglas ni
  signos menos salvo el del precio. Claves viejas sin uso retiradas.
- T14: `Timeline` dibuja en el recorrido dos carriles (`DayLanes`): precio con el cero y la trama ≤ 0,
  y potencia con el sol disponible punteado, el sol a la red en gris y la batería en `color.battery`
  (arriba guarda, abajo entrega). Marcas con nombre (Mañana, Mediodía, Noche), aguja con la hora,
  sin leyenda de esquina, sin números ni botón «6 Evento». «Reproducir» dice «24 h en 2,4 min»
  (calculado: `playbackMinutes`). Cada carril es una imagen con resumen generado (`profileSummary`);
  el control de arrastre lleva `aria-valuetext` con hora, precio y estado de la batería. Barra ≤ 120 px.
- Decisiones: «Hoy» conserva su perfil de un carril hasta T17, para no llevar el acento fuera de la
  sala de control (DESIGN §2.4). La marca «El día» (23:45) no existe: el balance cae al borde derecho.
  Las marcas siguen dentro del grupo `timeline`, no en `chapters`: el presupuesto de controles no cambia.
- Pendiente: la prueba con lector de pantalla real no se ha hecho; el resumen se comprueba por atributo.
- Preguntas abiertas para el autor: ninguna.

### 2026-12-15 — Claude Code (Sonnet 5.5) — Relanzamiento, T17 («Hoy» alrededor de la comparativa EMS)
- Rama: `feat/today-reorder` (desde `main`). Orden de `/operacion`: cabecera con pregunta («¿Cuánto añade la
  batería según cómo se despache?») y selector de día → comparativa EMS → resumen del día (T07) → curvas con
  la línea de tiempo dentro del bloque → unifilar con las tarjetas del instante → eventos → pie con la nota
  del día y sus fuentes.
- Selector de día: Ayer · Hoy · Mañana · «El día del recorrido» (con su fecha, leída de la constante del run
  publicado). Mismo `data-day` y mismas reglas de disponibilidad que antes.
- Comparativa EMS: cifra protagonista (ingreso de la estrategia predictiva D-1 menos solo FV; si el run no la
  trae, las reglas fijas, con su propio rótulo), barras horizontales de ingreso bruto por estrategia y la
  tabla completa dentro de un `<details>` (con las notas de alcance). El óptimo teórico queda como techo.
- Línea de tiempo: ya no es `sticky` ni `fixed`; vive al final del bloque de curvas (`TrendCharts` acepta
  `children`). En `/operacion` el único elemento fijo es la barra superior (test).
- Demanda de REE: si no está disponible es una línea (`cr-trends__note`), no un bloque; mientras carga no
  reserva sitio.
- Eventos: cinco filas (la ventana sigue al evento actual, `collapsedWindowStart`) y «Ver los N eventos».
- Móvil (≤ 767 px): el unifilar se sustituye por una lista de los ocho grupos con su potencia (`sld__list`);
  tarjetas del instante en dos columnas sin la hora (la lleva la aguja); curvas de 104 px. Página de
  390×844: 2.190 px (criterio ≤ 2.200; margen justo: un día real con la curva de demanda es más alta).
- **Decisión:** el enlace al anexo desde «Hoy» (T16) se coloca en el pie al fusionar con la rama del recorrido.
- Pendiente: snapshot `control-room-1400` de Linux (workflow al abrir la PR).

### 2026-12-15 — Claude Code (Sonnet 5.5) — Relanzamiento, T12 (portada nueva)
- Rama: `feat/new-cover`, desde `main` tras T11.
- Hecho: la portada es la pregunta («¿Qué gana una planta solar por tener una batería?»), una línea
  con los ingresos del día con y sin batería (`hybrid_revenue_eur` y `pv_only_revenue_eur` del
  manifiesto), una línea de planta ficticia con precios y meteorología reales (cifras del registro),
  un solo botón «Ver el día en 4 pasos» y un pie con las herramientas y el enlace a «Cómo está
  hecho». El texto sale del capítulo 0 (`body` y `points[0]`); el 4 sale de `BALANCE_CHAPTER`.
  Fuera de la portada: «Operación hoy en directo» (la portada ya no llama a `useLiveToday`) y el
  rango de precios. «Mérida» en caja normal.
- Pruebas: dos de texto en `story.test.ts` y una e2e por tamaño (1440×900 y 390×844) en
  `tour.spec.ts`: un solo botón, resultado y botón sin scroll, sin versales.
- Pendiente de T12: la «prueba de 5 segundos» de la sección 9 de la revisión, que no está en el repo.
- Preguntas abiertas para el autor: ninguna.

### 2026-12-15 — Claude Code (Sonnet 5.5) — Relanzamiento, T11 (recorrido de cuatro pasos)
- Rama: `feat/tour-four-steps`, desde `main`. Sin cambios de motor ni de esquema: los cuatro
  momentos salen de `manifest.chapters` (09:00, 14:00, 22:00, 23:45) y las cifras del cierre de
  `runs/year.json`.
- Hecho: ids de capítulo 0 portada, 1 mañana, 2 mediodía, 3 noche, 4 el día, 5 cierre, 6 anexo
  (`story.ts`: `slug`, `BALANCE_CHAPTER`, `CLOSE_CHAPTER`, `EVENT_CHAPTER`, `nextChapterId`,
  `previousChapterId`; el anexo no se alcanza caminando). URL `?paso=1..4`, `?paso=cierre`,
  `?anexo=red`; los `?cap=` antiguos se redirigen y se reescriben en la barra de direcciones
  (tabla en la ADR 0032 y PRODUCT §4). Fuentes nuevas de valor: `kpiDiff` (lo que añade la batería
  al día), `yearKpi` y `atKey` (SoC de madrugada); fechas del periodo del año en palabras.
  Barras del balance (`BalanceBars`, desde cero, con alternativa de texto), cierre con tres ideas, botón
  «Ver el año completo» y enlaces de salida. Capturas renombradas a `paso-N`, `cierre`,
  `anexo-red`; pruebas e2e nuevas en `e2e/tour.spec.ts`.
- Lo que sigue sin hacer (otras tareas): lecturas llanas y cuatro valores (T13), barra de dos carriles
  (T14), panel de altura fija (T15), texto del anexo (T16). El texto del anexo es todavía el del
  evento antiguo y repite su cifra principal; la prueba lo excluye con una nota.
- Visto en la captura `cierre` a 1280×720: el botón «Ver el año completo» queda cortado por la
  navegación del panel (el panel se desplaza). Lo resuelve T15 (panel de altura fija).
- Preguntas abiertas para el autor: ninguna.

### 2026-12-14 — Claude Code (Sonnet 5.5) — Relanzamiento, T10 (reglas fijas frente a solo FV)
- Rama: `fix/ems-aux-note`, apilada sobre `fix/pre-launch`.
- Hecho: comprobado en los tres días grabados que, con la batería parada, la diferencia con solo FV
  es consumo en reposo × precio de cada cuarto (margen de 1 €; `test_real_day.py`). Nota bajo la
  tabla EMS y «Ciclos (óptimo)» en el registro diario. Sin cambios de modelo.
- Decisiones: la nota empieza por el nombre de la estrategia parada (el backlog la daba sin sujeto y
  se habría leído sobre todas las filas); solo sale si no carga ni descarga. El consumo que cuadra es
  el de reposo, no la columna `p_aux_mw` del run (esa es la batería del óptimo, que sí se mueve).
- Salida de `pnpm check`: TS verde (web 163) y ruff verde; `pytest` del test nuevo, 3 pasan; la
  batería completa de Python queda para el CI.

### 2026-12-14 — Claude Code (Sonnet 5.5) — Relanzamiento, bloque `fix: pre-launch` (T01–T09)
- Rama / PR: `fix/pre-launch`, PR #83.
- Hecho: primer fotograma oscuro (T01), un solo signo en la columna «añadido frente a FV» (T02), tipo
  de día traducido y sin «minuto a minuto» (T03, T04), «El día en cifras» sobre las lecturas y
  unifilar sin franja vacía (T07, T09), potencia previa al evento (T08), póster del vídeo sin texto
  (T06), pruebas en `e2e/prelaunch.spec.ts` y capturas Linux regeneradas.
- No hecho o a medias: T05 ya se cumplía en `main` (`.cr-footer` es `sticky`, no fijo): solo queda la
  prueba; no se añadió `padding-bottom`, que habría dejado una franja vacía. T17 quita la barra.
- Decisiones: la regresión visual de CI ejecuta ahora `visual.spec.ts` y `prelaunch.spec.ts`.
- Preguntas abiertas: el backlog cita las secciones 7, 9 y 10 de un documento de «revisión» (textos,
  pruebas, analítica) que no está en el repo; hacen falta antes de T11, T12, T16 y T22. La ADR del
  recorrido será la 0032 (0031 ya está usada y 0027 la reserva la PR #71). PR #82 sigue abierta.
- Salida de `pnpm check`: verde (TS: web 159, unidades 7, tokens 10, assets-src 33; literales OK) y
  `pytest` 278 pasan, 2 `xfail` sobre la base sin cambios de motor.

### 2026-12-14 — Claude Code (Sonnet 5.5) — Motor v1.3, entrega 2: hueco de tensión (ADR 0030)
- Ramas: `model/voltage-dip` (código), sobre `model/erni-curtailment`; artefactos en
  `artifacts/voltage-dip`.
- Hecho: VALIDATION §2.9, `test_dip_validation.py`, `vega.dynamics.dip`, `vega dip`,
  `data/dynamics/dip_ted749.yaml`. `run_single_case` comparte ahora `build_system`; los eventos
  publicados se regeneran byte a byte iguales y `registry_hash` no cambia.
- Publicado solo el GFL: `REGF2` no limita corriente.
- No hecho: nada en la web (entrega 5). Tras fusionar el extra `dynamics` (PR #75), rebasar: la CLI
  ya importa ANDES dentro del comando.
- Fusionado en este orden: #76 (capturas), #73, #75, #74, #77, #78, #79. Las ramas de #73 a #75
  se rebasaron, como pidió el autor, y se subieron con `--force-with-lease`.

### 2026-12-14 — Claude Code (Sonnet 5.5) — Motor v1.3, entrega 1: artefactos parciales
- Rama: `artifacts/erni-partial`, sobre `model/erni-curtailment`.
- Hecho: CSV con los valores del autor (dic-25 y ene-26 `not_published`, jun-26 y nov-26 con cifra,
  ocho `pending`), `year_erni.json`, `docs/devlog/erni-merida220/` (figura y `post-data.json`), todo
  rotulado «Datos parciales». Límites: jun `54,4 MW`, nov `74,6 MW`.
- Para completar: poner en el CSV los ocho meses con URL y `document_date` de los doce (el cargador
  los exige sin `pending`), anotar SHA-256 y periodo impreso en `data/market/SOURCE.md` y ejecutar
  `uv run --directory engine python -m vega erni --post-dir ../docs/devlog/erni-merida220`.

### 2026-12-14 — Claude Code (Sonnet 5.5) — Motor v1.3, entrega 1: validación y modelo
- Rama: `model/erni-curtailment`. ADR 0029 aceptada con las decisiones del autor.
- Hecho: VALIDATION §2.8 y `test_erni_validation.py` (con CSV de prueba), `vega.sim.erni`,
  `vega erni`, límite opcional en `optimize_arbitrage` y `simulate_year_detailed`. `registry_hash`
  sin cambios y `year.json` intacto.
- No hecho: el CSV real, `year_erni.json`, la figura PNG y `post-data.json` (con ellos se declara
  `matplotlib`). Faltan los 12 PDF; por cada uno, anotar en `data/market/SOURCE.md` URL, fecha de
  descarga, SHA-256 y periodo impreso, y verificar los valores preliminares del autor.
- Ojo: en el CSV, `erni_pct` es el impreso; el cargador admite 0,05 pp frente a `ERNI / PDBF` porque
  los GWh vienen redondeados.

### 2026-12-14 — Claude Code (Sonnet 5.5) — Motor v1.3, entrega 1: propuesta (ADR 0029)
- Rama: `model/erni-curtailment`, apilada sobre `docs/data-licenses`.
- Hecho: ADR 0029 en estado propuesta. Sin código ni datos.
- No hecho: los boletines ERNI. ESIOS responde 403 a descargas automáticas y no se ha forzado; las
  cifras de junio de 2026 citadas vienen del encargo y no se han reabierto.
- Pendiente del autor: aprobar el ADR (cinco decisiones al final) y bajar los 12 boletines.

### 2026-12-14 — Claude Code (Sonnet 5.5) — Motor v1.3, entrega 0: licencias y procedencia
- Rama / PR / commit: `docs/data-licenses`.
- Encargo del autor: seis entregas en orden (0 licencias; 1 recorte ERNI MERIDA 220 kV; 2 huecos
  de tensión en ANDES; 3 control de tensión P.O. 7.4; 4 matriz de dimensionado; 5 interfaz, tras el
  rediseño). Cada entrega con su rama y ADR; las `[modelo]` paran para aprobación antes de
  programar. No tocar `apps/web` salvo lectura en tests. No reutilizar el número 0027.
- Hecho: ADR 0028 (propuesta), `docs/DATA_LICENSES.md`, `THIRD_PARTY_NOTICES.md`,
  `LICENSING.md` corregido, crédito dentro de las descargas CSV/JSON
  (`apps/web/src/data/attribution.ts`) y en el README de `live-runs`.
- Desviaciones: el encargo pide crédito en las descargas y a la vez no tocar `apps/web`; se cambió
  solo `data/` y una llamada en `YearView.tsx`. Sin cambio visual.
- No hecho: enlace a Open-Meteo en pantalla; separación de ANDES (decisión del autor).
- Preguntas abiertas para el autor: las cuatro últimas líneas de `OPEN_QUESTIONS.md`.
- Salida de `pnpm check`: verde — web `152/152`, `199 passed, 1 xfailed` (PVGIS), presupuesto OK.

### 2026-12-14 — Claude Code (Sonnet 5.5) — Dos ingresos «sin batería» distintos (`fix/ledger-pv-only-boundary`)
- Rama / PR / commit: `fix/ledger-pv-only-boundary`.
- Causa: hay dos contornos. El relato mide en el punto de conexión, tras el flujo de cargas
  (`11.918 €` el 26-05); el EMS en sombra, a la salida de inversores (`12.373 €`). Ambas cifras son
  correctas. El fallo estaba en el ledger diario, que tomaba «solo FV» del primero y las
  estrategias del segundo.
- Hecho: `vega.sim.ledger` toma «solo FV» del EMS (test antes que el cambio), textos ES/EN de la
  tabla del EMS y del histórico, enmienda de ADR 0025. Filas ya guardadas en `live-runs`: se
  recalculan desde sus Parquet después del merge.
- No hecho: el signo doble «+−» de `EmsPanel` sigue para la Fase 3 del rediseño. Las filas sembradas
  a mano en Supabase no se han tocado (el workflow no sincroniza: falta la clave de servicio).
- Decisiones: no se mete el flujo de cargas en el EMS (sería cambiar el modelo).

### 2026-12-13 — Antigravity — Rediseño integral UX/estética de instrumento y refactor de `global.css` (`refactor/ux-instrument-clarity`)
- Rama / PR / commit: `refactor/ux-instrument-clarity`
- Hecho:
  - **Tokens y tipografía (`packages/ui-tokens`):** `fontStretch.data` calibrado a `112.5` en toda la app, `--topbar-h` a `44px`, escala `--fs-display: 32px`, `color.trendGrid` delicado (`rgba(236,238,240,0.06)`), `color.trendFill` (`rgba(236,238,240,0.055)`) y tonos de grava/encinas/cielo afinados (WCAG AAA y OKLab CVD intactos en `index.test.ts`).
  - **Navegación y copy (`TopBar`, `es.json`, `en.json`, `chapters.*.json`, `PRODUCT.md`):** `Relato` → `Recorrido` (`Tour`), `Live` → `Operation`, wordmark con retorno a `/`, separador hairline `1px × 12px` junto a `planta ficticia`, pestañas a altura completa en `44px`, portada sin separadores `·` ni redundancias y botón `▶ Reproducir ×600`.
  - **Portada editorial (`/`) y escena 3D (`IntroOverlay`, `cameras.ts`, `SkyDome.tsx`, `atmosphere.ts`, `scenery.ts`, `textures.ts`, `SiteAndEquipment.tsx`):** velo direccional oscuro de altura completa (5 paradas, sin bordes ni `backdrop-filter`), titular `32px` (`24px` móvil), CTA `44px` con micro-desplazamiento en flecha y colofón discreto al pie; cámara `overview` heroica a `76 m` mostrando subestación + BESS + seguidores en los dos tercios derechos; cielo pizarra profundo con niebla afinada (`0.00012`/`0.000155`), encinas suaves y plataformas de grava con máscara orgánica difuminada (`padAlphaMap`).
  - **Refactor estructural y pulido quirúrgico de `global.css` + `/planta` (`StoryPanel`, `Timeline`, `EquipmentSheet`):** jerarquía estricta de `z-index` (`0/10/20/30/40`), 3 tokens `--hairline-subtle`/`--hairline`/`--hairline-strong`, patrón unificado de los 8 selectores segmentados, `--event-tabs-h`, `:focus-visible` completo, `overscroll-behavior: contain`, `@media (prefers-reduced-motion: reduce)` universal y media queries consolidadas. `.story` flex con `.story__scroll` interno y `.story__nav` siempre visible (verificado con glosario abierto en `1280×720` y `390×844`); `.sheet`/`.directory`/`.event-panel` acoplados de bisel a bisel en escritorio y drawer inferior con safe-area en móvil; `.values` distribuido a ancho completo con divisores verticales, cierre horario `24` en la regla, zonas táctiles `>= 32px` en `.ruler__mark` y sparkline viva con cero discontinuo, área suave y punto circular en el instante actual.
  - **`/operacion` y `/historico` (`ControlRoomView`, `SingleLineDiagram`, `TrendCharts`, `EmsPanel`, `EventList`, `EventChartPanel`, `YearView`, `HowItWorksView`):** cortes X exactos cada 6 h (`00:00`, `06:00`, `12:00`, `18:00`, `23:45`), punto activo `3 px` y relleno vertical sutil en uPlot, círculos `FV1–FV4` ampliados (`r=16`) con realce `:hover` en el unifilar, banda inferior `EmsPanel`/`EventList` a igual altura, contador `22/22` desacoplado de las píldoras de prioridad con espaciado `◆ P3`, 5.º KPI a fila completa en `<= 1024px`, columnas numéricas/monetarias alineadas a la derecha, `.hiw-table` con `border-collapse: separate`, y pestaña por defecto inteligente en `/historico` (`Año completo` si el registro diario tiene 0 filas, `Registro diario` cuando hay datos reales).
  - Verificación real en Chromium en `1440×900`, `1280×720`, `1100×720`, `1024×768`, `900×720`, `768×1024` (ES/EN) y `390×844` con 0 errores y 9 capturas revisadas visualmente.
- No hecho o a medias (y por qué): las referencias PNG de CI Linux en `apps/web/e2e/__snapshots__/` se regeneran en Linux vía `update-visual-snapshots.yml` (nunca desde Windows, por `e2e/README.md`).
- Decisiones tomadas (y si necesitan ADR): ninguna nueva ADR requerida; alinea la interfaz con ADR 0021, ADR 0026 y `DESIGN.md` (enmienda de nomenclatura y pestaña por defecto de `/historico` ya reflejada en `docs/PRODUCT.md`).
- Desviaciones de CLAUDE.md o del plan: ninguna.
- Salida de `pnpm check`: verde — `typecheck` 4/4, `eslint` 0 errores, `vitest` 199/199, `check:literals` OK (116 ficheros), `build` + `check:budget` (`445.6/475 kB` entrada, `498.4/540 kB` total, `88.0/120 kB` woff2), motor Python `ruff check`/`format`/`mypy` OK y `pytest` `198 passed, 1 xfailed` (PVGIS declarado).

### 2026-12-13 — Antigravity — Supabase (`central-fv-bess`) + Rediseño visual UX (`feat/ux-clarity-v1.2`)
- Rama / PR / commit: `feat/ux-clarity-v1.2`
- Hecho:
  - Aprovisionado proyecto Supabase `central-fv-bess` (`cssuiuqnlhmlcxkduimx`, `eu-west-1`, `$0`), aplicada migración `0001_daily_ledger.sql` con permisos explícitos Data API (`GRANT USAGE/SELECT` a `anon`, `authenticated` + `ALL` a `service_role`), sembradas 2 filas reales (`2026-12-12` y `2026-12-13`) verificadas por SQL y `get_advisors` (`0` alertas), y guardado `SUPABASE_URL` en GitHub Secrets.
  - Rediseñada `/operacion` en 2 bandas holgadas (SLD legible `min-height: 360px`, cabecera de 5 tarjetas KPI y selector de días segmentado, tabla EMS completa sin recorte ni scroll horizontal y lista de eventos cómoda) con pie de línea temporal `sticky` y subtítulos explicativos en cada panel.
  - Organizada `/historico` en 3 pestañas de horizonte (`Registro diario real`, `Año completo (365 días)` y `Degradación LFP (10 años)`) con tarjetas KPI de 2 columnas.
  - Espaciada la insignia `planta ficticia` en `TopBar`.
- No hecho o a medias: `SUPABASE_SERVICE_ROLE_KEY` en GitHub Secrets y `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` en Vercel quedan listos para pegar por el autor (MCP no expone `service_role` y no hay CLI de Vercel autenticado).
- Decisiones tomadas: ninguna nueva ADR requerida (implementa ADR 0024–0026 con mayor claridad visual).
- Salida de `pnpm check`: verde (por confirmar en CI de PR).

### 2026-12-13 — Antigravity — Implementación completa v1.2 (PR #67 motor + PR B web/UX)
- Rama / PR / commit:
  - PR #66 (`docs/proposals-and-handoff`, merge commit `039dd69`)
  - PR #67 (`feat/model-v1.2`, merge commit `f17dfcc`): modelo físico, esquema, Supabase y regeneración de artefactos (`registry_hash = 62670819...`).
  - Rama actual `feat/web-v1.2-ux` (PR B): web, compartimentación en 4 áreas, 3D puestas a tierra, móvil y E2E.
- Hecho:
  - Todas las mejoras aprobadas (#1–#10 de `docs/PROPOSALS.md`) implantadas: coste de ciclado del BESS (ADR 0022), horizonte de 48 h + auxiliares/térmica en el año (ADR 0020 enmendada), degradación LFP a 10 años NREL BLAST-Lite (ADR 0023), motor EMS en modo sombra (ADR 0024), ledger diario + migración Supabase SQL + respaldo JSON (ADR 0025), compartimentación web en 4 áreas (ADR 0026 + `PRODUCT.md`), fecha+hora en REData (ADR 0016), arquetas y puestas a tierra de cobre instanciadas, ergonomía móvil `390×844` y exportación CSV/JSON.
  - Tests del motor verificados en PR #67: `198 passed, 1 xfailed` (PVGIS), `ruff`, `mypy`, CI verde.
- No hecho o a medias (y por qué):
  - Revisión formal de `independent-reviewer` y creación de tags `v1.1`/`v1.2` aplazados hasta confirmación expresa del autor.
  - Secreto Supabase en GitHub Actions y Vercel: la tubería y la web funcionan de forma autónoma con `live-runs/history/daily-ledger.json` y quedan listos para activar Supabase cuando el autor añada las claves.
- Decisiones tomadas (y si necesitan ADR):
  - ADRs 0022–0026 publicadas y `PRODUCT.md` enmendado tras aprobación explícita del autor («Ve con todas a la vez...»).
- Desviaciones de CLAUDE.md o del plan: ninguna.
- Preguntas abiertas para el autor: confirmar si desea etiquetar `v1.2` y si añadirá las claves de Supabase / ESIOS.

### 2026-12-12 — Antigravity (Gemini 4) — Integración `release/v1.1` (PR #65) y propuestas de mejora (`docs/PROPOSALS.md`)
- Rama / PR / commit:
  - PR #65 (`release/v1.1`, merge commit `6299cc9`): integra en orden `docs/handoff-2026-12-12` (#64), `feat/annual` (#61), `feat/site-details` (#62), `feat/pv-low-irradiance` (**[modelo]**, ADR 0018) y `feat/ui-instrument` (#63, ADR 0021). GitHub marcó #61, #62, #63 y #64 como `MERGED` automáticamente.
  - PR de `docs/proposals-and-handoff`: `docs/PROPOSALS.md` y actualización de `docs/HANDOFF.md`.
- Hecho:
  - Adaptación de `/un-ano` (`YearView.tsx`, `global.css`, `es.json`/`en.json`) a Archivo y `--font-data` (ADR 0021), eliminando `fontFamily.mono`, `yearEyebrow` y actualizando `hiwLicensesText` a Archivo.
  - Limpieza de `apps/web/public/live-test` (carpeta local no versionada con el `registry_hash` antiguo).
  - Regeneración completa con `registry_hash = dbfe5d89c136f820fa96ffa27103451692e72f9eda7db36bf0e244edef35204f` (`243` parámetros, `46` verificados, `80` ilustrativos): `registry.json`, `layout.json`, `equipment.json`, `topology.json`, los 11 `.glb`, `2026-05-26` (`56.706,53 €` frente a `11.918,12 €`, `+44.788,41 €`), `pvgis.json` (`+3,57 %`; planta completa en TMY `1.983 kWh/kWp·año`), `event-gfm-vs-gfl`, `event-weak-grid` y `year.json` (`324,4 GWh` FV, `254,4 GWh` POI, `111,3 GWh` descargados / `322,1` ciclos AC, `26,09 M€` frente a `13,24 M€`, `62 de 365` días sin recarga FV completa entre octubre y marzo).
  - Test de `low_irradiance_scaled` en `test_pv_validation.py` contrastado de forma independiente contra la ecuación cerrada de Huld a 25 °C con los coeficientes publicados `k1, k2` de PVGIS 5.
  - Textos `hiwLimitPvgisGap` (ES/EN), `hiwPvgisRowNoThermal`, `hiwValBessStatus`, `codeLabels`, `ADR 0020`, `MODEL_CARD.md`, `VALIDATION.md`, `OPEN_QUESTIONS.md`, `README.md` y `CHANGELOG.md` actualizados; cierres documentales en ADR 0012 (`540 kB`: `437,6` entrada + `46,2` perezosos = `483,9 kB`) y ADR 0017 (factor 80 % como elección de render).
  - 20 capturas de referencia Linux regeneradas mediante `update-visual-snapshots.yml` (run `49032923707`) y subidas en commit `270361a`.
  - Auditoría de producto/web y redacción de `docs/PROPOSALS.md` con 10 propuestas ordenadas por impacto/coste (7 técnicas + compartimentación en 4 áreas, motor EMS reglas fijas vs predictivo D−1 vs óptimo teórico, e histórico acumulativo en Supabase + CSV/Parquet), con sus puertas del autor y tests de validación.
- No hecho o a medias (y por qué):
  - Tag `v1.1`: no creado; requiere confirmación expresa del autor (y revisión `independent-reviewer` / `/devlog` si el autor la solicita).
  - Ninguna propuesta de `docs/PROPOSALS.md` ha sido implementada; esperan aprobación del autor.
- Decisiones tomadas (y si necesitan ADR): sin ADR nuevas; documentados los umbrales numéricos medidos en ADR 0012 y el etiquetado de render en ADR 0017. Cada propuesta de modelo, esquema o alcance en `docs/PROPOSALS.md` indica la ADR o enmienda de `PRODUCT.md` requerida.
- Desviaciones de CLAUDE.md o del plan:
  - En Windows local con wrapper MSIX de `pnpm`, `pnpm assets:build` / `pnpm check` se sustituyeron por llamadas directas a `pnpm.mjs` por workspace y `engine\.venv\Scripts\python.exe -m …` (sin usar `uv run` ni tocar `uv.lock`). Para ANDES en sandbox se fijó `USERPROFILE=$env:TEMP; HOME=$env:TEMP` para que `pycode` se escriba en un directorio con permiso.
  - Faltará la pasada de `independent-reviewer` de Claude Code sobre el lote integrado antes de etiquetar `v1.1` si el autor la requiere (equivalencia §4).
- Preguntas abiertas para el autor:
  - Confirmar si se crea el tag `v1.1` tras revisar `main`.
  - Elegir qué propuestas de `docs/PROPOSALS.md` aprobar para el siguiente ciclo (en especial las puertas de modelo, esquema y alcance #3–#9).
- Salida de checks (sobre `release/v1.1`):
  - Local web/TS: `typecheck` OK · `eslint` OK · `vitest` (`144` web + `33` assets-src + `10` ui-tokens + `6` units) OK · `check:literals` (`114` ficheros, 0 hits) OK · `schema:gen` sin diff · `build` + `check:budget` (`437,6 / 475 kB` entrada, `483,9 / 540 kB` todas las rutas, `88,0 / 120 kB` woff2) OK.
  - Local motor: `ruff check` + `ruff format --check` OK · `mypy vega` (`43` ficheros) OK · `vega registry check` (`243` parámetros, `46` verificados, `80` ilustrativos), `topology check`, `assets check` OK · `pytest -q`: `189 passed, 1 xfailed` (PVGIS estricto).
  - CI GitHub en PR #65 (`49033934686`): `data` pass (6s) · `web` pass (44s) · `engine` pass (11m18s) · `visual` pass (11m56s) · `engine-windows` pass (13m11s) · `Vercel` pass.

### 2026-12-12 — Claude Code (Opus 5.5) — fases 2 y 3, bloque 3 y resto de 2.1
- Contexto: el autor pidió «procede con todas estas mejoras… no me preguntes por el camino». Esa
  autorización cubre las puertas habituales (modelo físico y esquema), y cada decisión queda en su
  ADR.
- PRs de la sesión:
  - #58: demanda peninsular de REData en la sala de control (ADR 0016).
  - #59: nubosidad real en la escena, vuelo de apertura y `og` a la v1 (ADR 0017), más una
    enmienda de ADR 0012 sobre el presupuesto de bundle.
  - #60: red débil en el capítulo 6 (ADR 0019).
  - #61: un año real a nivel de energía y página `/un-ano` (ADR 0020).
  - #62: bordillos, báculos y arquetas en la escena (auditoría 2.1).
  - PR de `feat/pv-low-irradiance`: término de baja irradiancia de Huld en el modelo FV
    (ADR 0018) **[modelo]**.
- Hecho:
  - REData: el navegador pide la demanda a `apidatos.ree.es` (CORS `*`); el repo no guarda series
    de REE porque su aviso legal prohíbe redistribuir sin permiso escrito. OPEN_QUESTIONS recoge
    que falta pedirlo.
  - Nubes: el run publica `ghi_clear_w_per_m2` (Ineichen) y la web calcula la cobertura con
    `1 − smoothstep(0,3; 0,92; kc)`. El día extremo es despejado y su escena no cambia.
  - Red débil: `vega run event --grid weak` → `event-weak-grid`. La frecuencia casi no cambia; la
    tensión mínima en el POI baja de 0,974 a 0,949 pu con GFM y de 0,967 a 0,914 pu con GFL.
  - Año real: `vega annual` tarda 11 s.
    - Resultado: 327,9 GWh de FV, 112,2 GWh desplazados (325 ciclos) y 26,5 frente a 13,6 M€.
    - 56 de 365 días sin recarga FV completa, todos entre noviembre y marzo.
    - Los datos de entrada están en `data/weather` y `data/market`, con su SOURCE.
  - Baja irradiancia: el contraste con PVGIS pasa de +4,33 % a +3,57 %. Sigue con `xfail` estricto.
  - Presupuesto de bundle: ahora se mide la descarga de entrada (≤ 475 kB, 433,8 kB) aparte de
    todas las rutas (≤ 540 kB). Antes sumaba también las rutas perezosas.
- No hecho y por qué:
  - Puestas a tierra visibles (2.1): quedan para otra pasada de escena.
  - Degradación BESS a 10 años (VALIDATION §2.2): falta una referencia publicada.
  - Rampa de bajada del PPC y coeficientes térmicos BESS: sin fuente verificada.
  - Coste de ciclado del BESS: sigue en `0` (ADR 0005). En los días reales provoca alternancias
    de carga y descarga al atardecer cuando los precios de 15 min van en zigzag; candidata para
    una ADR propia.
  - Tag `v1.1`: no se crea sin confirmación expresa del autor.
- Entorno: kvxopt 1.3.3.4 está bloqueado por Smart App Control.
  - Arreglo local: `uv pip install --python engine/.venv/Scripts/python.exe "kvxopt==1.3.2.1"`,
    sin tocar `uv.lock`.
  - Después, llama a `engine/.venv/Scripts/python.exe -m …` directamente, porque `uv run`
    re-sincroniza a 1.3.3.4.
- Correcciones de la revisión independiente ya aplicadas:
  - ADR 0017: el día extremo no es despejado del todo. `kc` baja a 0,60 al atardecer; se
    comprobó que no es un desfase horario.
  - ADR 0019: los huecos se miden desde la tensión previa (GFL 0,030 → 0,078 pu) y se declara que
    con red débil no se exigen estabilidad a 30 s ni estatismo.
  - ADR 0020: el MILP diario acaba cada día en el SoC mínimo, así que el arrastre entre días no
    aporta nada; se declara. El año no incluye auxiliares ni modelo térmico y salen de su lista de
    ilustrativos. El test de recarga recalcula con pvlib. La meteorología es «best match ERA5 /
    IFS».
- Desviaciones de CLAUDE.md: el autor autorizó saltar las puertas de modelo y esquema
  (`ghi_clear_w_per_m2`, ADR 0018); la revisión recomienda que confirme ambas decisiones.
  El commit `c137900` de #59 mezcla motor y escena.
- Entorno: cuidado al lanzar la suite del motor mientras se cambia de rama en la misma carpeta.
  Para trabajar ramas en paralelo se usaron worktrees hermanos (`../cfb-*`) con
  `PYTHONPATH=engine`, porque el paquete `vega` del venv es editable y apunta al checkout principal.
- Salida de checks: CI verde en #58, #59 y #60 antes de fusionar. #61 recibió las correcciones con
  sus 4 tests de validación del año en verde en local. #63 en local: typecheck, lint,
  `check:literals`, 134 tests web, 10 de tokens y presupuesto (fuentes 88 de 120 kB).

### 2026-12-11 — Claude Code (Opus 5.5) — Fase 1: la planta, ahora (ADR 0015)
- Rama / PR / commit: `feat/live-today` (PR #56) y `fix/live-runs-network`. La primera ejecución
  en `main` falló por un tiempo de espera de Open-Meteo, que tumbaba la ejecución entera. Ahora se
  reintenta 3 veces, y un día que no se puede descargar queda como no disponible.
- Hecho:
  - Motor: tercer día real `today`. La irradiancia viene del satélite en el tramo inicial continuo
    de horas ya publicadas (≈1 h de retraso, medido el 2026-12-10) y de la previsión en el resto;
    `observed_until_utc` en el manifest marca el cambio.
  - Tests con respuestas reales grabadas el 2026-12-10. Un solo fixture de satélite sirve a ayer
    y a hoy, porque el proveedor responde a ambos con la misma ventana.
  - `daily-run.yml` se ejecuta cada hora (`25 * * * *`).
  - Web: `/` carga el run de hoy si es válido y lo coloca a la hora real de Madrid (cabezal
    fraccional, se actualiza cada 30 s); muestra «En directo», los 5 valores, la procedencia y
    dos salidas. Si no hay run válido, vuelve a la intro del día extremo.
  - Sala de control: «hoy, en curso», que se abre en el cuarto de hora actual.
  - Prueba visual nueva con reloj fijado y el run publicado servido como «hoy».
- No hecho o a medias: fases 2 y 3 de la propuesta (visores REData, estética y movimiento).
  `og:url` y `og:image` siguen apuntando a `central-fv-bess.vercel.app` (la v0); el autor aparcó
  el tema del dominio.
- Decisiones tomadas (y si necesitan ADR): ADR 0015. `PRODUCT.md` §4 y §7 enmendados con la
  aprobación del autor.
- Desviaciones de CLAUDE.md o del plan: ninguna. Sin cambios de modelo físico ni de registro.
- Preguntas abiertas para el autor: ninguna nueva.
- Salida de `pnpm check`: ver el PR.

### 2026-12-10 — Claude Code (Opus 5.5) — Portada sin salto automático, flujos en todos los capítulos, URL canónica
- El autor lanzó `daily-run.yml` a mano: `live-runs` publica ayer y mañana, y producción
  (`web-ekwi.vercel.app`) los ofrece en la sala de control.
- Fallos de la portada, según el autor: tras «Entrar en la planta» no se veía la corriente,
  porque el capítulo 1 no tenía la capa de flujos; y la página saltaba sola a la planta a los
  20 s. Ahora `flowsVisible` es verdadero en todos los capítulos y la portada se pausa en vez de
  navegar. `PRODUCT.md` §4 se ha enmendado a petición del autor.
- El trazo de un circuito en reposo ya no se atenúa de noche.
- URL canónica: el autor eligió mover `central-fv-bess.vercel.app` (hoy en el proyecto Vercel
  `central-fv-bess`, la v0) al proyecto `web-ekwi`, la v1. El conector de Vercel no puede quitar
  un dominio de un proyecto, así que el autor lo quita en el panel y después se añade a
  `web-ekwi`. Los metadatos `og:*` ya apuntan a ese dominio.

### 2026-12-10 — Claude Code (Opus 5.5) — Realismo de los flujos de potencia 3D
- Petición del autor: mejorar la estética y el realismo de las corrientes de la escena. PR
  visual, sin cambios de modelo ni de datos.
- `scene/flowRoutes.ts` (con test): rutas enterradas por carril. Hay 8 circuitos FV (rama oeste
  y este de cada alimentador) y 4 de batería, además del enlace GIS→TR y las 3 fases de 220 kV.
  El test comprueba que ningún carril toca a otro.
- `evacuationConductors` y `sampleSpan` en `substationLayout.ts` los comparten la catenaria y el
  flujo.
- Shader nuevo: chevrones medidos en metros de recorrido, con velocidad ∝ P/nominal y sentido
  según el signo de P. Lleva un ancho mínimo en píxeles para que la ruta se lea desde lejos.
  Cuidado: `active` es palabra reservada en GLSL ES.
- Verificado en los capítulos 3, 4 y 6 a 1280×720; fps de escritorio ≥ 58,5; presupuesto de
  469,6 kB de 475 kB.

### 2026-12-10 — Claude Code (Opus 5.5) — Auditoría 3.1, días reales diarios
- Pedido por el autor: que el proyecto cambie con datos reales («comienza directamente con la
  implementación de este nuevo enfoque y deja como pendiente lo que estábamos desarrollando»),
  incluida la enmienda de `PRODUCT.md` y el índice nuevo de runs.
- Motor: `simulate_day` separado de `run_launch_day` sin cambiar su salida (manifest y Parquet
  del 26 de mayo idénticos); `vega.data.live_weather` (satélite + previsión, rechazo de días
  incompletos y valores no plausibles); `vega.sim.real_day` y `vega run real-days --out-dir`.
  Tests con respuestas grabadas de Open-Meteo y OMIE (`engine/tests/fixtures/live/`), sin red.
- Primera ejecución real (2026-12-10): ayer 09/12 con 579,9 MWh FV y precios 172,71–250,00 €/MWh;
  mañana 11/12 con 187,2 MWh FV previstos. Balance, límite POI y convergencia en verde.
- Workflow `daily-run.yml`: único `git push --force` del repositorio, solo a la rama de datos
  `live-runs` (sin historia). No toca `main`.
- Web: selector «Día» en `/sala-de-control` (`?day=observed|scheduled`), nota de procedencia,
  vuelta al día extremo si el índice falta o no coincide con el registro; el store descarta
  respuestas obsoletas. `/planta` sigue en el día extremo y con 5 controles.
- Verificación de licencias (subagente web-fetch): Open-Meteo CC BY 4.0, API gratuito no
  comercial; `past_days` son previsiones archivadas, no análisis (el texto lo dice así).
- Pendiente (puerta del autor): tag `v1.1`; 3.3, 3.2, 3.4 y el resto de 2.1.

### 2026-12-10 — Claude Code (Opus 5.5) — Auditoría 2.4 (ADR de tolerancias) y revisión del candidato v1.1
- Pedido por el autor («ADR tolerancias y revisión»).
- Revisión independiente (`independent-reviewer`) y de diseño (`design-critic`) sobre `main` + PR #51.
  Sin bloqueantes. Corregido:
  - Contrafactual: definición única en motor, manifiesto, UI y MODEL_CARD (BESS parado, sin
    auxiliares, transformadores energizados); «Parada» y «pérdidas internas» en la UI; cada valor
    contrafactual etiquetado; las barras de SoC de la escena se ocultan; con una ficha abierta el
    comparador se pausa, para no mezclar escenarios; capítulo 5 dice «ingresos brutos, sin coste de
    ciclado ni degradación».
  - Textos: «does not pay» (EN cap. 3), «red equivalente» (ES cap. 6), nota contrafactual de
    `/como-esta-hecho` igual en ES y EN, causa de la brecha PVGIS sin simplificar.
  - Sala de control: leyenda P POI sin truncar («Límite», «Sin BESS · contrafactual») y serie
    contrafactual punteada, distinta del límite discontinuo. Ficha: «total de la planta» antes del
    número.
  - ADR 0013 y VALIDATION: «exacto», «relativo», tolerancias de día claro, descarga, IEEE, ANDES,
    30 s y estatismo, coherencia de artefactos; test PVGIS completo `xfail(strict=True)`; política
    de fuentes secundarias para normas de pago (`c_max` pasa a `normative` con `section`).
- No hecho (y por qué): captura visual del estado `cf=1` (el autor pidió no invertir en capturas);
  esquema JSON del manifiesto del run, resumen del capítulo 5 más corto y otras sugerencias de
  diseño de contenido (anotadas en OPEN_QUESTIONS o descartadas: el SCR ya usa coma decimal; el
  presupuesto de controles se cuenta por `[data-control]`).
- Pendiente (puerta del autor): tag `v1.1`; Bloque 3.

### 2026-12-10 — Claude Code (Opus 5.5) — Auditoría 2.3, comparador contrafactual
- Autorizado por el autor («2.3 counterfactual»): cambio de esquema del Parquet y de `PRODUCT.md`.
- Motor: el run publica por paso el escenario sin batería que antes solo daba KPIs
  (`pv_only_p_pv_mw`, `pv_only_p_pv_curtailed_mw`, `pv_only_p_poi_mw`, `pv_only_revenue_cum_eur`),
  la KPI `pv_only_poi_net_export_mwh` y una comprobación del límite de acceso en el contrafactual.
  Las KPIs del run híbrido no cambian. Test de consistencia en `test_launch_day_run.py` (series que
  suman sus KPIs, recorte total con precio ≤ 0, cero recorte con precio > 0, POI ≤ acceso).
- Registro: `grid.sc_voltage_factor_cmax_ratio` pasa a `verified: true` (fuentes secundarias de IEC
  60909-0), aprovechando que este PR regenera los 18 artefactos atados a `registry_hash`.
- Web: conmutador contextual «Con batería / Sin batería (contrafactual)» solo en los capítulos 3 y 5.
  Cambia texto, número protagonista, los 5 valores (BESS «Fuera de servicio · contrafactual») y los
  flujos 3D; se apaga al cambiar de capítulo o reproducir; `?cf=1` en la URL. La sala de control
  añade la serie contrafactual discontinua y etiquetada a la tendencia P POI. El test visual exime
  el conmutador del recuento de controles persistentes (PRODUCT §3.2 enmendado).
- Pendiente (puerta del autor): ADR de tolerancias de 2.4, 3.1 y tag `v1.1`.

### 2026-12-10 — Claude Code (Opus 5.5) — Auditoría 2.4, parte sin puerta (fuentes y atribuciones)
- Hecho: verificados con el subagente `source-verifier` el texto de atribución de ERA5/Copernicus
  (guía de ECMWF, licencia CC BY 4.0 del CDS) y `c_max = 1,10` de IEC 60909-0 Tabla 1 (dos fuentes
  secundarias: Kruse et al. arXiv:1802.01502 y la documentación de pandapower v3.3.0). Detectado y
  corregido que `/como-esta-hecho` mostraba datos de PVGIS sin su atribución obligatoria: ahora la
  lleva bajo la tabla del contraste, y la de Copernicus bajo las series de terceros.
- Decisión: no cambiar `verified` en `grid.yaml` todavía. El registro entra entero en
  `registry_hash`, y cambiar un solo campo obliga a regenerar 18 artefactos publicados (GLB, runs,
  layout, `pvgis.json`). Se agrupa con el próximo PR que regenere runs (p. ej. 2.3).
- Pendiente (puerta del autor): 2.3, ADR de tolerancias de 2.4, 3.1 y tag `v1.1`.

### 2026-12-10 — Claude Code (Opus 5.5) — Auditoría prelanzamiento, Bloque 2 (2.1 y 2.2)
- Rama / PR / commit: `feat/block2-credibility` (un solo PR, a petición del autor de agrupar).
- Hecho:
  - 2.2 Sala de control: banda neutra (token `color.trendShade`) entre «AC disponible» y «FV real» = energía recortada; filtro P1–P4 con forma + código + recuento; el unifilar cede altura para que la lista muestre 6 filas a 1280×720; la rejilla de las tendencias pasa a token (`color.trendGrid`, antes literal `rgba`).
  - 2.2 `/como-esta-hecho`: enlaces a `MODEL_CARD.md` y `VALIDATION.md` en la cabecera y tabla del contraste anual con PVGIS en tres pasos. Nuevo `vega validation export` (`engine/vega/pv/benchmark.py`) escribe `apps/web/public/validation/pvgis.json` con el mismo código que usa `test_annual_specific_yield_vs_pvgis`; test de frescura `test_published_pvgis_benchmark_matches_a_fresh_run`. La web solo lo muestra si su `registry_hash` coincide.
  - 2.1 Encinas de dehesa (420, deterministas, fuera del vallado, la subestación y el pasillo de la línea; `scene/scenery.ts` con test), 2 draw calls instanciados. Conductores y cable de tierra de la línea, y raíles del vallado, fusionados (`mergeGeometries`): de ~30 mallas a 3.
- Métricas: `test:fps` reproducción 59,9–60 fps, vuelos 60 fps, 0 frames > 33 ms; presupuesto 466,6 / 475 kB JS+CSS gzip, 98,2 / 120 kB woff2; vitest web 110, pytest 165.
- No hecho o a medias (y por qué): de 2.1 quedan bordillos, báculos de alumbrado/CCTV, arquetas MT y puestas a tierra. Son equipo de planta: exigirían claves `asset.*` nuevas (enmienda de ADR 0012) y regenerar runs por el cambio de `registry_hash`, para detalles que apenas se ven a la distancia de cámara. Las encinas son paisaje (como la silueta de sierras de `HorizonRing`), no planta, y por eso no van al registro.
- Decisiones tomadas (y si necesitan ADR): ninguna con ADR. Unidades nuevas en `@vega/units`: `kWh/m²` y `kWh/kWp`. Tokens nuevos: `color.trendGrid`, `color.trendShade`, `sceneMaterial.oakCanopy`, `sceneMaterial.oakTrunk`.
- Desviaciones de CLAUDE.md o del plan: ninguna (sin cambios de modelo físico, esquema ni `PRODUCT.md`; 2.3 y 2.4 esperan al autor).
- Preguntas abiertas para el autor: ¿2.3, 2.4, 3.1? ¿Tag `v1.1`?
- Salida de `pnpm check`: verde (pytest 165; vitest web 110; literales OK en web y motor; ruff y mypy OK).

### 2026-12-10 — Claude Code (Opus 5.5) — Auditoría prelanzamiento, Bloque 1 completo (1.1–1.6)
- Rama / PR / commit: PRs #43 (`feat/timeline-ruler`), #44 (`perf/demand-frameloop-flows`), #45 (`feat/first-impression-hud`), #46 (`fix/equipment-sheet-a11y`), #47 (`feat/terrain-anti-tiling`) fusionados en `main`; 1.6 y este cierre en `feat/launch-media`.
- Hecho:
  - 1.1 Regla cronológica SVG (perfil FV, precio OMIE, banda de precio ≤ 0, hitos 1–5 clicables y corte de eje `6 · RMS`); los controles del cap. 6 se unifican en la línea de tiempo. Siguen 5 grupos `[data-control]` en `/planta?cap=3`.
  - 1.2 `EnergyFlows` sin invalidación continua: **348 → 0** draw calls en 2 s de reposo (test e2e `idle rendering`); flujos solo en cap. 3, 4 y 6 o reproduciendo; pulso atenuado de noche.
  - 1.3 Valores con contexto (recorte FV, carga/descarga/reposo, ventana de SoC del registro, auxiliares y pérdidas), metadatos en la intro, enlaces a la fuente en cap. 5 y 6, nota ilustrativa única en el cap. 6, puntuación pegada a términos del glosario. En pantallas ≤ 900 px el panel del evento ya no tapa el HUD (regresión de #43 en móvil, corregida en #45).
  - 1.4 `spec_refs` reordenados (máx. 5 datos; BESS empieza por `bess.control_mode_code`), `MET-STATION` con latitud, longitud y albedo; vuelo de cámara al equipo elegido en la lista; diálogo modal con foco atrapado.
  - 1.5 Suelo con muestreo biescala anti-repetición (`antiTiling.ts`), horizonte del cielo y niebla con un solo color (`atmosphere.ts`, tokens `sceneSky.horizon*`), `SkyDome` sin literales ni `new Color()` en el bucle, paleta del suelo en `sceneSoil`.
  - 1.6 Vídeo 4:5 capturado fotograma a fotograma a 30 fps con un reloj virtual en la página (vuelos y reproducción reales, 41 s); `og.png` con la cámara del cap. 2 a las 08:00; `og:image`/`twitter:image` absolutos y `og:url` en `https://central-fv-bess.vercel.app`; favicon SVG con colores comprobados contra los tokens; `README.md` con demo, insignias, diagrama de datos, resumen de validación de `MODEL_CARD` y reproducción en 3 comandos.
- Métricas: `test:fps` (Intel D3D11, 1280×720) reproducción **60 fps** (0 frames > 33 ms), peor vuelo **59,2 fps** (1 frame de 33,4 ms); reposo **0** draw calls; presupuesto **462,4 / 475 kB** JS+CSS gzip y **98,2 / 120 kB** woff2; pytest 164, vitest web 107 (rama final).
- No hecho o a medias (y por qué): Bloques 2 y 3 pendientes de la decisión del autor. El vídeo 4:5 (`dist/media/post-vega-4x5.mp4`, ~22 MB) no se versiona: se regenera con `pnpm render:video -- --only=post --gpu`.
- Decisiones tomadas (y si necesitan ADR): ninguna que necesite ADR. Tokens nuevos en `@vega/ui-tokens` (`sceneSky.dayHemisphere`, `horizonNight/Twilight/Day`, `sceneSoil`). `render-video.mjs --gpu` usa ANGLE sobre Direct3D 11 (sin la opción, SwiftShader como en CI).
- Desviaciones de CLAUDE.md o del plan: ninguna en modelo, esquema ni `PRODUCT.md`. Las ramas posteriores se actualizaron fusionando `main` (sin rebase ni `--force`). A petición del autor, el final del bloque se agrupó en menos ramas.
- Entorno: la shell Bash de esta máquina usa Node 20.18 (el repo pide 22; funciona con avisos). El e2e local «preserves interactive 3D WebGL canvas from intro…» agota el tiempo en Windows también en `main`; pasa en CI Linux. Playwright `page.clock` congela los frames que esperan sus capturas: el vídeo usa su propio reloj en el mundo principal de la página.
- Preguntas abiertas para el autor: ¿Bloque 2 (2.1–2.4) o 3.1 antes del lanzamiento? ¿Tag `v1.1`?
- Salida de `pnpm check`: verde en cada rama antes de fusionar (pytest 164 passed; vitest web 87–107; literales OK; ruff y mypy OK).

### 2026-12-09 — Antigravity (Gemini 4) — Bloques 0, 1 y 2: estabilidad 3D/60 fps, escena fotorrealista, flujos ADR 0009, corte 3D BESS y sync RMS (ADR 0012)
- Rama / PR / commit:
  - PR #40 (`fix/3d-playback-and-context-loss`, fusionado en `main`): fix de `webglcontextlost` en la transición `/` → `/planta` + playhead continuo a 60 fps + vuelos de cámara en curva Bézier cuadrática + test E2E de regresión.
  - PR #41 (`feat/3d-photorealism-and-substation`): ADR 0012, 23 nuevas dimensiones visuales `asset.*` en `data/registry/asset.yaml`, 11 activos `.glb` paramétricos, cielo físico Rayleigh/Mie + PMREM + sombras dinámicas, subestación 30/220 kV + catenaria 220 kV, flujos 3D por nivel de tensión (ADR 0009), corte 3D animado del contenedor BESS y sincronización 3D del transitorio RMS en Capítulo 6.
- Hecho:
  - **Bloque 0 (PR #40)**: eliminada la pérdida irreversible del contexto WebGL al pasar de `/` a `/planta` (`sceneMountedRef` en `PlantView.tsx` + guarda de desmontaje en `PlantScene.tsx` + retraso de la sonda móvil hasta `frameReady`); añadida interpolación fraccional del `playhead` a 60 fps (`store.ts`, `storyStore.ts`, `playback.ts`), rotación de seguidores sin asignaciones en `Field` y vuelos de cámara en curva Bézier cuadrática (`cameras.ts`).
  - **Bloque 1 — Fotorrealismo y planta completa (PR #41)**:
    - `ADR-0012` + 23 claves solo-escena en `data/registry/asset.yaml` (`242` parámetros en total, `80` ilustrativos, `34` solo-escena; sin cambios en el modelo físico ni en resultados numéricos; re-exportados `registry.json`, `layout.json`, `equipment.json`, `topology.json` y runs con el nuevo `registry_hash`).
    - 11 activos `.glb` paramétricos generados en `assets-src/generators/build.ts`: `tracker-1p` (losa optimizada con UVs métricos para 60 fps), `tracker-pile`, `bess-container`, `bess-cutaway`, `bess-skid`, `mv-station`, `tr-30-220`, `substation-ais`, `substation-gis`, `ohl-tower-220kv` y `meteo-station`.
    - Cielo GLSL Rayleigh/Mie + IBL `PMREMGenerator` con caché de 3 tramos (`night`/`twilight`/`day`), sombras direccionales dinámicas `1536×1536`, proyectores nocturnos sobre BESS/subestación, texturas PBR deterministas (`textures.ts`: suelo extremeño, grava, módulos TOPCon con marco y celdas en UVs métricos), viales internos de `6 m`, vallado perimetral 3D, horizonte de sierras extremeñas y subestación 30/220 kV + línea aérea con catenarias y 5 apoyos seleccionables.
    - Regenerados `apps/web/public/og.png` y `apps/web/public/media/day-fallback.mp4` sobre la nueva escena 3D.
  - **Bloque 2 — Flujos 3D, corte BESS y sincronización RMS (PR #41)**:
    - `EnergyFlows.tsx`: colectores FV 30 kV (azul ADR 0009, pulso ámbar con recorte por mercado), colectores BESS 30 kV bidireccionales, catenaria 220 kV (rojo ADR 0009) y barras luminosas de SoC en los 64 contenedores.
    - `BessCutaway.tsx` + `EquipmentSheet.tsx`: botón contextual `Ver interior 3D` en cualquier bloque BESS que eleva/desvanece la envolvente exterior y muestra 8 racks LFP con barras de SoC vivas, colector de refrigeración líquida, embarrado de cobre PCS y botellas contra incendios (`Esc` cierra).
    - `EventChartPanel.tsx` + `data/event.ts` + `EnergyFlows.tsx`: selector `Grid-forming (REGF2)` frente a `Grid-following (REGCP1)` y reproducción `×0,5` sincronizados en tiempo real con el pulso BESS 3D, frente de perturbación en la línea de 220 kV desde `t = 1,0 s` y halo inercial GFM alrededor de `TR-30-220`.
  - **Rendimiento y presupuesto**: **60,0 fps** en reproducción ×600 (`max 17,1 ms`, `0` frames `> 33 ms`) y **59,6 fps** en vuelos `1→5` (`worstP95 16,8 ms`, `0` frames `> 33 ms`) en Intel Graphics D3D11 `1280×720`; **`456,6 kB / 475 kB`** JS+CSS gzip (`budget.json` ampliado documentado en ADR 0012) y **`98,2 kB / 120 kB`** fuentes woff2.
- No hecho o a medias (y por qué):
  - **Bloque 3** (comparador contrafactual en 3D/HUD, selector multi-día y vídeo 4:5 animado a 30 fps) no pedido todavía; alcance explícito del autor limitado a Bloques 0, 1 y 2.
- Decisiones tomadas (y si necesitan ADR):
  - Formalizada `docs/adr/0012-escena-3d-fotorrealista-activos-y-flujos.md` (23 parámetros visuales `asset.*`, 11 `.glb`, techo JS+CSS gzip `450 → 475 kB`, cielo GLSL sin HDR externo).
- Desviaciones de CLAUDE.md o del plan: ninguna (presupuesto de `5/5` grupos `[data-control]` en `/planta`, `0` literales de dominio, `0` marcas comerciales, aviso RMS ≠ EMT explícito).
- Preguntas abiertas para el autor: decidir si avanzar al Bloque 3 o etiquetar `v1.1`.
- Salida de `pnpm check`: verde (`164` pytest + `129` vitest + `ruff` + `mypy vega` + `tsc` + `eslint` + `check:literals` 0 hits en 83 ficheros + `check:budget` `456,6 / 475 kB` y `98,2 / 120 kB` + `test:fps` `60,0 / 59,6 fps` + Playwright E2E).

### 2026-12-09 — Antigravity (Gemini 4) — Semana 3 completa (`W3-1`..`W3-6`, cierre `v1.0`)
- Rama / PR / commit:
  - PR #34 (`94da35e`): W3-1 sala de control ISA-101 (`/sala-de-control`, `topology.json`, SLD IEC 60617, 4 tendencias `uPlot`, eventos ISA-18.2).
  - PR #35 (`513f461`): W3-2 página metodología `/como-esta-hecho` (registro buscable, contrafactual, fuentes BOE, licencias).
  - PR #36 (`2258890`): W3-3 glosario contextual ES/EN, etiquetas legibles para códigos del registro y directorio accesible de 52 equipos (`DESIGN §8`).
  - PR #37 (`0629817`): W3-4 dinámica RMS con `andes>=2.0` (`ADR-0011`, aprobado Plan A por el autor), `REGF2` vs `REGCP1`, Capítulo 6 «El evento» y tests `VALIDATION §2.4`.
  - PR #38 (`b2a5ca4`): W3-5 adaptación móvil, sonda WebGL2 + caída a vídeo (`day-fallback.mp4`), `og.png`, `render:video` y vídeo 4:5 subtítulado (`dist/media/post-vega-4x5.mp4`).
  - PR #39 (`chore/week3-review-close-w3-6`): W3-6 correcciones completas tras auditorías independientes (`independent-reviewer` + `design-critic`), verificación de 2.ª pasada, capturas Linux, `MODEL_CARD.md`, `OPEN_QUESTIONS.md`, devlog semana 3 y `CHANGELOG.md` (`[1.0.0]`).
- Hecho:
  - **Física RMS (`ANDES 2.0.0`, `event.py` + `dynamics.yaml`)**: añadidos AVR `SEXS` en `G_SYS`, controlador eléctrico `REECA1` en `REGCP1`, `PLL2` explícito a `50 Hz` en `REGF2`, conversión de base `S_bess / S_sys`, ajuste `dd = 0,11` / `Tpm = 0,01` / `KIplim = 2,0`, e impedancia serie interna de planta desde el registro (`r_plant = 0,0110 pu`, `x_plant = 0,1396 pu`; `x_Eff` total en POI `0,397 pu ≤ 0,50 pu` ET-GFM). Eliminados los 17 literales físicos del código; 6 pruebas en `test_dynamics_validation.py` cubriendo los 5 contrastes de `VALIDATION §2.4` + estabilidad a `30 s` (`V_POI ∈ [0,967, 1,002] pu`, estatismo estacionario `0,44 %` sobre `P_total` / `2,37 %` sobre `ΔP`, amortiguamiento en producción `ζ = 13,8 % ≥ 10 %`) y paso a la mitad `5 ms → 2,5 ms` sobre `Δf_nadir` en GFM y GFL (`0,00017 %`).
  - **Pulido UI, ISA-101 y accesibilidad**: paleta estrictamente neutra ISA-101 en `/sala-de-control` (sin colores de tensión ni alarma en curvas normales o referencias estáticas), `TR-30-220` conectado a `BUS-GIS-30-A`, SLD con fuente renderizada `≥ 12,27 px`, eventos futuros atenuados, `IBM Plex Mono 500`, espacio fino `\u202F` en `@vega/units`, `textSecondary` `#BCC3CA` (`WCAG AAA ≥ 7:1`), Capítulo 6 compacto (`26,14 %` cobertura flotante, sin botón `Reproducir` duplicado, `frente a` en ES), `.sheet` con `32 px` libres sobre `.hud`, `<Highlight>` a cota de suelo (`0,15 m`), escena nocturna legible en Capítulo 5, `og.png` limpio sin cromo web, y **Lighthouse Accesibilidad 100/100** en las 4 vistas.
  - **Rendimiento y presupuesto**: **59,9 fps** en reproducción ×600 y **59,9 fps** en vuelos `1→5` (`0` frames `> 33 ms`, Intel Graphics D3D11 `1280×720`); **`444,0 kB / 450 kB`** JS+CSS gzip y **`98,2 kB / 120 kB`** fuentes woff2.
  - **Documentación**: `docs/MODEL_CARD.md`, `docs/OPEN_QUESTIONS.md`, `docs/adr/0011-dinamica-rms-andes-regf2.md`, `docs/devlog/2026-12-09-semana-3-sala-dinamica-y-lanzamiento.md`, `CHANGELOG.md` (`[1.0.0]`) y `docs/HANDOFF.md`.
- No hecho o a medias (y por qué):
  - **Tag `v1.0`**: todavía NO creado ni subido; pendiente de confirmación explícita del autor.
  - Pruebas presenciales con 3–5 personas reales (`ROADMAP.md` W3-6): requieren URL pública desplegada y coordinación humana fuera del agente.
- Decisiones tomadas (y si necesitan ADR):
  - Enmendada `ADR-0011` con la red de 3 barras (`GENROU + TGOV1 + SEXS`, `REGF2 + PLL2 50 Hz`, `REGCP1 + REECA1 + PLL1`) y los parámetros de `data/registry/dynamics.yaml`. Sin dependencias nuevas respecto a PR #37.
- Desviaciones de CLAUDE.md o del plan: ninguna.
- Preguntas abiertas para el autor: confirmación para etiquetar y subir `v1.0`; ver `docs/OPEN_QUESTIONS.md` para futuras actualizaciones (capa 2 3D, año 8760 h y degradación, revisión de ADR 0007).
- Salida de `pnpm check`: verde (`164` pytest + `103` vitest + `ruff` + `mypy --strict vega` + `tsc` + `eslint` + `check:literals` 0 hits en 77 ficheros + `check:budget` `444,0 / 450 kB` y `98,2 / 120 kB` + CI Linux `visual` 17/17, 18 capturas).

### 2026-12-08 — Antigravity (Gemini 4) — W2-9 (cierre de semana 2: Playwright, FPS, `design-critic`, `independent-reviewer`, devlog)
- Rama / PR / commit:
  - PR #30 (`test/playwright-visual-w2-9`, merge `070274a`): suite Playwright (`pnpm test:visual`), `data-control`, `data-frame-ready`, `frameloop="demand"`, caché de navegadores en CI, workflow `update-visual-snapshots.yml` y 14 capturas de referencia Linux.
  - PR #31 (`fix/design-critic-w2-9`, merge `38b2fcc`): correcciones tras 2 pasadas de `design-critic` (0 hallazgos bloqueantes `DESIGN §1`).
  - PR #32 (`fix/independent-review-w2-9`, merge `7ed4c69`): correcciones tras 2 pasadas de `independent-reviewer` (0 hallazgos bloqueantes, 0 importantes).
  - PR #33 (`docs/week2-close-w2-9`): devlog semana 2, capturas en `docs/devlog/img/`, §5 del devlog v0.1 corregido, `CHANGELOG.md` (`[0.2.0]`) y `docs/HANDOFF.md`.
- Hecho:
  - **Playwright (`pnpm test:visual`)**: 10 tests en CI Linux (con caché de Chromium) cubriendo 0 errores de consola/`pageerror`/HTTP `≥ 400`, `≤ 5` grupos persistentes `[data-control]` (hoy 3: `language`, `chapters`, `timeline`), `≤ 5` valores (5), apertura/cierre de `?eq=PV-B03` con `Esc`, y 14 capturas de referencia (`*-hud.png` exactas con `<canvas>` oculto vía `stylePath`, `*-scene.png` con tolerancia WebGL `≤ 2 %`). Documentada la regeneración en `apps/web/e2e/README.md`.
  - **FPS en escritorio (`pnpm --filter @vega/web test:fps`, GPU Intel Direct3D11, `1280×720`, fuera de CI)**: **60,0 fps** en reproducción ×600 (p50 `16,7 ms`, p95 `16,8 ms`, max `16,9 ms`, 0 frames `> 33 ms`) y **59,8 fps** en vuelos `1→5` (p95 `16,8 ms`, 1 frame `36,1 ms` en `4→5`). Activado `frameloop="demand"` en `PlantScene` (evita saturar SwiftShader en CI y baja a 0 % el consumo en reposo) y añadido `<link rel="icon" href="data:," />` (corrige 404 de `/favicon.ico`).
  - **`design-critic` (2 pasadas con subagentes limpios)**: **0 hallazgos bloqueantes de `DESIGN §1`**. Corregidos contraste de velo (`0,84`, `13,4:1` sobre suelo diurno), colapso de capítulo atenuado (`21,45 % ≤ 35 %` de cobertura), amanecer real en `/`, iluminación diferenciada (día / crepúsculo civil en `cap-4` / noche en `cap-1` y `cap-5`), solera BESS/subestación con `polygonOffset`, `IBM Plex Mono`, 1 decimal en `MW`, `.story` a `33ch` (`≤ 46` chars), sparkline con rango y horas, `.sheet__code` en 1 línea, alineación de marcas y botón `Reproducir`, y titular del capítulo 4 (`bess_captured_spread_eur_per_mwh`).
  - **`independent-reviewer` (2 pasadas con subagentes limpios)**: **0 hallazgos bloqueantes y 0 importantes** tras corregir B1 (Capítulo 3 confusión clipping vs límite POI vs recorte por precio negativo `−0,39 €/MWh`: `120 MW` AC → `96 MW` BESS + `24 MW` mercado), I1 (Capítulo 5 «de horas baratas a caras» + «día extremo»), I2 (sin literales `220 kV`/`30 kV` en `equipment.yaml` + check + `equipment.json`), I3 (`check-no-domain-literals.mjs` ampliado a 49 ficheros y `.json`), I4 (`vega/assets/generated.py` en CI), I5 (solera BESS exacta a `layout.bessBlocks` sin `bessApron`), y M1/M2/M5/M6/M7/M9.
  - **Devlog y capturas**: `docs/devlog/2026-12-08-semana-2-escena-y-relato.md`, 4 capturas en `docs/devlog/img/`, completado §5 del devlog de semana 1 corrigiendo la frase de las 14:00 (carga mediodía) vs 22:00 (descarga a precio máximo), `CHANGELOG.md` y `HANDOFF.md`.
- No hecho o a medias (y por qué):
  - **Tag `v0.2`**: todavía NO creado ni subido; pendiente de confirmación explícita del autor (instrucción #7 del plan).
- Decisiones tomadas (y si necesitan ADR):
  - Ninguna dependencia fuera de ADR 0008 (`@playwright/test` ya aprobado allí). `stylePath` (`mask-canvas.css`) en lugar de `mask` de capa superior en Playwright para no tapar el HUD al enmascarar el `<canvas>` de pantalla completa. Sin ADR nuevo.
- Desviaciones de CLAUDE.md o del plan: ninguna.
- Preguntas abiertas para el autor (sin resolver aquí, ver `docs/OPEN_QUESTIONS.md`):
  1. Ficha con máximo 5 datos (`PRODUCT §5`) frente a 6 `spec_refs` en bloques FV/BESS (`bess.control_mode_code` grid-forming queda fuera).
  2. Códigos del registro en crudo en la ficha (`1p_single_axis_ns_backtracking`, `gfm_vsm`…): falta tabla legible ES/EN.
  3. El run solo guarda series de planta (no hay valores por bloque/circuito).
  4. Falta el directorio de equipos navegable por teclado (`DESIGN §8`).
  5. Pendiente revisar los tres valores de diseño de ADR 0007.
  6. Falta el paso entre capítulos por desplazamiento vertical en móvil (`PRODUCT §5`).
- Salida de `pnpm check` y CI: verde (`tsc`, `eslint .`, `vitest` 80 passed [56 web, 9 `assets-src`, 9 `ui-tokens`, 6 `units`], `check:literals` 0 hits en 49 ficheros, `check:budget` `384,4 / 450 kB` y `83,7 / 120 kB`, `ruff`, `mypy --strict`, `pytest` 156 passed, `vega registry/topology/assets check`, CI `visual` 10/10 passed).

### 2026-12-08 — Claude Code — W2-8 (ficha de equipo)
- Rama / PR / commit: `feat/equipment-sheet-w2-8`.
- Hecho:
  - `vega assets export` escribe `apps/web/public/equipment/equipment.json` con el `registry_hash`.
    Un test de frescura en `engine/tests/test_assets.py` lo cubre en CI.
  - La web carga el catálogo junto con el layout y el registro y exige el mismo `registry_hash`.
  - La ficha (`src/equipment/`) muestra:
    - nombre, IDs y función;
    - hasta 5 datos del registro, con etiqueta ES/EN (`specLabels.*.json`), marca de
      ilustrativo y enlace "fuente" a `source_url` o al YAML del registro en el repo;
    - el valor ahora y la evolución del día del run, con cursor en la hora actual.
  - Selección: un clic en un seguidor o contenedor, o en el suelo de un bloque (las filas
    cubren el 38 %), recuadra el bloque y abre la ficha. Un circuito recuadra todos sus bloques.
  - Cierre: Esc, × o un clic en el suelo fuera de un bloque. El capítulo se atenúa mientras
    está abierta.
  - `?eq=` en la URL; si el ID no existe, se ignora.
- Decisiones tomadas:
  - El run no separa por bloque. Los bloques y circuitos FV o BESS muestran el total de la
    planta, con un aviso. El TR y la línea no muestran valor: `max_*_loading_pct` es el máximo
    de varios equipos.
  - Las etiquetas de las claves del registro viven en la web, no en el registro: añadirlas al
    registro cambiaría su esquema (puerta).
- Preguntas para el autor (OPEN_QUESTIONS):
  - bloques con 6 `spec_refs` frente al máximo de 5 de PRODUCT: el modo grid-forming del BESS
    queda fuera;
  - códigos sin texto legible;
  - falta el directorio accesible de equipos.
- Salida de `pnpm check`: ver el PR.

### 2026-12-08 — Claude Code — W2-7 (relato)
- Rama / PR / commit: `feat/story-w2-7`.
- Hecho:
  - `src/story/`: capítulos 0–5 con textos en `chapters.{es,en}.json` sin cifras; cada `{hueco}` se
    llena del run (en el paso del capítulo), del registro o de los KPI del manifiesto (`story.ts`).
  - Número protagonista por capítulo (PRODUCT §6): SoC, MW FV, MW que absorbe el BESS, precio medio
    de descarga y MWh desplazados.
  - Los 5 valores: FV, BESS · SoC, POI / acceso, precio y hora local.
  - Línea de tiempo con marcas de capítulo, arrastre, reproducir a ×600 (declarado en pantalla),
    ◀ ▶ y teclas ← →.
  - Entrar en un capítulo anima tiempo y cámara en 1,2 s (corte con `prefers-reduced-motion`);
    encuadres en `scene/cameras.ts` calculados desde `layout.json`.
  - URL `?cap=&t=&eq=` en los dos sentidos; los valores mal formados se ignoran.
  - Intro en `/` y `/en`: capítulo 0 al amanecer, 20 s con órbita lenta, enlace "Entrar en la planta".
  - Enlace ES/EN en la barra superior, conservando la consulta.
  - `packages/units`: `formatNumber` y ningún "−0".
- Decisiones tomadas:
  - Arrastrar o reproducir cambia el capítulo al último cuya hora ha empezado, pero la cámara solo
    se mueve al entrar con ◀ ▶, teclas o URL: volar mientras se arrastra desorienta.
  - El capítulo 0 se cuenta a la salida del sol (primer cuarto con elevación > 0).
  - El capítulo 5 dice que el despacho supone previsión perfecta y marca el recorte evitado como
    contrafactual.
- No hecho:
  - Reproducción y vuelo de cámara verificados en tests y a mano con teclado, pero no a 60 fps: el
    panel del navegador no da frames sin interacción. Va con Playwright en W2-9.
  - Desplazamiento vertical entre capítulos en móvil (PRODUCT §5): pendiente de la prueba en móvil.
- Salida de `pnpm check`: ver el PR.

### 2026-12-08 — Claude Code — W2-6 (escena)
- Rama / PR / commit: `feat/scene-w2-6`.
- Hecho:
  - `PlantScene`: suelo, campo FV instanciado (seguidores y hincados), contenedores BESS,
    explanada de la subestación, vallado y línea al POI.
  - Sol (luz direccional y hemisférica) y ángulo de los seguidores del run en el paso actual.
  - Cámara orbital desde el sureste.
  - Datos: `src/data/layout.ts`, `src/data/registry.ts` y `src/data/sceneData.ts`, que exige el
    mismo `registry_hash` en layout y registro.
  - Hasta que exista la línea de tiempo, la vista abre en el capítulo con el sol más alto.
- Decisiones tomadas:
  - +X oeste, por mano derecha con +Z norte; queda anotado en `.claude/rules/web.md`.
  - Sin sombras: un mapa de sombras para 2,3 km pierde resolución. Se revisará con el modo cine.
- No hecho:
  - La estación MT, el skid y la subestación no tienen activo; solo explanada.
  - El rendimiento (FPS) no se ha medido: el panel del navegador integrado no produce frames sin
    interacción (`requestAnimationFrame` = 0 en 1 s). Se mide en W2-9 con Playwright.
  - `frameloop="demand"` se probó y se retiró hasta poder verificarlo.
- Salida de `pnpm check`: lint, typecheck, tests (web 21), literales y presupuesto (372,1 / 450 kB)
  en verde en local; el motor no cambia.

### 2026-12-08 — Claude Code — W2-5 (generadores de activos 3D)
- Rama / PR / commit: `feat/asset-generators-w2-5`.
- Hecho:
  - Paquete `assets-src` (`@vega/assets-src`): generadores TypeScript con `@gltf-transform/core`,
    ejecutados con Node 22 (strip de tipos, sin dependencias de ejecución nuevas).
  - Activos: `tracker-1p`, que pivota en el eje y que la escena gira con `tracker_angle_deg`;
    `tracker-pile`; y `bess-container`.
  - Las dimensiones salen de `apps/web/public/registry/registry.json` (`vega registry export`, con
    test de frescura) y de `layout.json`.
- No hecho: la estación MT, el skid, la subestación y el transformador. No hay dimensiones en el
  registro; queda en OPEN_QUESTIONS.
- Decisiones tomadas:
  - 4 valores `illustrative` `asset.*`, fuera del manifiesto del run, como `layout.*`.
  - Colores de material en `ui-tokens` (`sceneMaterial`).
  - El autor mantiene 0,6 km para los circuitos BESS.
- Desviaciones: el run publicado y `layout.json` se regeneraron solo por el nuevo `registry_hash`.
- Salida de `pnpm check`: `pnpm lint`, `pnpm typecheck` y `pnpm test` en verde en local; el motor,
  en el CI.

### 2026-12-08 — Claude Code — ADR 0009, W2-3, ADR 0010 y W2-4
- Rama / PR / commit:
  - PR #22 (ADR 0009), PR #23 (W2-3) y PR #24 (ADR 0010): el autor aprobó los tres («Approve all
    three») y están fusionados;
  - W2-4 en `feat/field-layout-w2-4`.
- Hecho:
  - Colores `voltageLevel` en `ui-tokens`, con test de contraste y de daltonismo simulado.
  - `equipment.yaml` con 52 equipos, su esquema y `vega assets check`.
  - `data/registry/layout.yaml`, `vega.layout`, `vega layout export` y
    `apps/web/public/layout/layout.json`, con 7 tests de geometría (VALIDATION §2.6).
- No hecho o a medias: no hay test de longitud para los circuitos del BESS. El patio está a
  0,15–0,19 km y el registro dice 0,6 km; queda en OPEN_QUESTIONS y es decisión del autor.
- Decisiones tomadas:
  - Dos valores `illustrative` más para la huella de la subestación (enmienda en ADR 0010).
  - `layout.*` queda fuera de `illustrative_parameters` del manifiesto del run, porque no interviene.
- Desviaciones: el run publicado se regeneró solo por el cambio de `registry_hash`; el Parquet es
  idéntico.
- Preguntas abiertas para el autor:
  - la longitud de los circuitos del BESS;
  - los valores de diseño de ADR 0007, que siguen pendientes.
- Salida de `pnpm check`: ver el CI del PR de W2-4.

### 2026-12-08 — Claude Code — W2-2 (capa de datos de la web)
- Rama / PR / commit: `feat/web-run-data-w2-2`.
- Hecho:
  - `apps/web/src/data/run.ts`: `parseRun`, `parseManifest`, `loadRun` y `stepFromLocalTime`.
  - `apps/web/src/data/store.ts`: store de Zustand con `step`, `clampStep` y `valueAt`.
  - 11 tests contra el Parquet y el manifiesto reales (ver CHANGELOG); `load` no repite la descarga de un día ya cargado.
  - `/planta` carga el run al entrar: comprobado en el navegador integrado (200 en los dos ficheros y
    estado `ready`).
- No hecho o a medias: todavía no se muestra ningún valor (la barra de 5 valores llega en W2-7).
- Decisiones tomadas:
  - El run del lanzamiento se fija en `PUBLISHED_RUN_DATE`.
  - La web valida en tiempo de ejecución solo los campos del manifiesto que lee; no hay JSON Schema
    del manifiesto, porque añadirlo sería un cambio de esquema de datos.
- Desviaciones de CLAUDE.md o del plan: ninguna.
- Preguntas abiertas para el autor: ninguna nueva.
- Salida de `pnpm check`: TS (21 tests), lint, literales y presupuesto (337,5 kB) en verde en local; el motor no cambia y lo cubre el CI.

### 2026-12-08 — Claude Code — W2-1 (esqueleto de `apps/web` y `packages/ui-tokens`)
- Rama / PR / commit: `feat/web-scaffold-w2-1` / PR #20.
- Hecho:
  - Vite 7 + React 19 + R3F con los overrides WASM de ADR 0008 (el lockfile solo trae
    `@rollup/wasm-node` y `esbuild-wasm`).
  - Rutas `/planta` y `/en/planta`; el idioma actualiza `lang` y el título.
  - Barra superior con el disclaimer y escena vacía.
  - `ui-tokens` con tests de escala, rejilla y contraste.
  - `check:budget` con presupuesto en `budget.json`.
  - Comprobado en el navegador integrado: sin errores de consola y Plex cargada en local.
- No hecho o a medias: colores por nivel de tensión (ADR 0009); controles, capítulos y escena (W2-6 y W2-7).
- Decisiones tomadas:
  - Fuentes solo en subconjunto latino (cubre ES/EN, €, U+2212 y espacios finos).
  - Presupuesto inicial de 450 kB de JS + CSS gzip y 120 kB de fuentes.
  - Chunk propio para three.
- Desviaciones de CLAUDE.md o del plan: ninguna.
- Preguntas abiertas para el autor: ninguna nueva.
- Salida de `pnpm check`: ver PR.

### 2026-12-08 — Claude Code — Plan de la semana 2 y ADR 0008 (dependencias de la web)
- Rama / PR / commit: `docs/adr-0008-web-deps` / PR #19 (ADR 0008 aprobada por el autor).
- Hecho: plan de la semana 2 (ver «Siguiente paso»). Pruebas de Smart App Control en carpeta temporal:
  Vite 8 bloqueado (binding nativo de Rolldown; el WASM no resuelve rutas `C:\`); Vite 7.3.8 con
  `@rollup/wasm-node` y `esbuild-wasm` construye y sirve una escena R3F; Playwright 1.65.2 + Chromium
  159 con WebGL2; hyparquet lee el Parquet zstd del run; gltf-validator carga.
- No hecho o a medias: nada de `apps/web` todavía; espera a ADR 0008.
- Decisiones tomadas: Vite + R3F en lugar de Next.js (autor). Dependencias propuestas en ADR 0008.
- Desviaciones de CLAUDE.md o del plan: Vite 7 en lugar de la última versión, por Smart App Control.
- Preguntas abiertas para el autor: aprobar ADR 0008; valores de diseño de ADR 0007.
- Salida de `pnpm check`: no aplica (solo documentación).

### 2026-12-08 — Claude Code — Revisión independiente de la semana 1, bloque B (modelo; ADR 0007)
- Rama / PR / commit: `feat/grid-thevenin-qv-pvgis` / PR #15 (merge `3b52926`, CI verde).
- Hecho: I5/M5 equivalente de Thévenin tras el POI (`Z_th = c_max·U_n²/S''_k`, pandapower
  `impedance`); M6 control Q/V por estatismo en el PPC (Brent sobre flujo de cargas exacto) y mismo
  control en el contrafactual; M7 el PPC lanza error si P_POI queda sobre el techo; I6 benchmark
  anual PVGIS 5.3 (datos y `SOURCE.md` en `data/weather/pvgis/`, licencia verificada); IAM de
  Martin y Ruiz añadido a la FV (omisión detectada al contrastar con PVGIS). Run regenerado.
- No hecho o a medias: el rendimiento FV anual completo queda `+4,3 %` sobre PVGIS (modelo de
  módulo); efecto de filas (−12,9 %) sin contrastar; c_max y texto de atribución de ERA5 sin
  verificar; rampa de bajada. Todo en OPEN_QUESTIONS.
- Decisiones tomadas: ADR 0007 (estatismo 4 %, c_max 1,10, a_r 0,16 como `design`).
- Desviaciones de CLAUDE.md o del plan: la red débil (SCR 1,6) no tiene régimen permanente a
  120 MW con FP unidad; los tests usan puntos factibles y el PPC aporta Q.
- Preguntas abiertas para el autor: revisar los tres valores de diseño de ADR 0007.
- Salida de `pnpm check`: verde (137 passed Python en 3 min 54 s, 4 TS, ruff, mypy, eslint, tsc, literales).

### 2026-12-08 — Claude Code — Revisión independiente de la semana 1, bloque A (honestidad y trazabilidad)
- Rama / PR / commit: `fix/week1-review-honesty` / PR #14 (merge `875895c`, CI verde).
- Hecho: pasado `independent-reviewer` sobre PRs #7–#13 (1 bloqueante, 7 importantes, 10 menores).
  Corregidos B1 (térmica BESS al registro, 4 `illustrative`), I1 (§1 ≤ 1e-9 relativo), I2 (recálculo
  independiente real del ingreso publicado), I3/I4 (hipótesis y contrafactual etiquetados en el
  manifiesto y MODEL_CARD), I7 (capacidades previstas ≠ implementadas), M4 (test AST de literales
  en el motor), M9 (licencia Open-Meteo) y M10 (`engine_version` 0.1.0). Parquet sin cambios.
- No hecho o a medias: bloque B (equivalente de Thévenin tras el POI, control Q/V del PPC,
  benchmark anual PVGIS) va en PR aparte por ser cambio de modelo físico. M1, M2, M3 y M8 quedan
  en OPEN_QUESTIONS.
- Decisiones tomadas: «relativo» de §1 se mide por columna contra su magnitud máxima.
- Desviaciones de CLAUDE.md o del plan: ninguna.
- Preguntas abiertas para el autor: ADR de tolerancias (M2/M3).
- Salida de `pnpm check`: verde (118 passed Python, 4 TS, ruff, mypy, eslint, tsc, literales).

### 2026-12-07 — Antigravity — T11 y T12 (arbitraje MILP, validación §2.5 y run publicado `2026-05-26`; cierre semana 1)
- Rama / PR / commit: `feat/milp-launch-run-t11-t12` / PR #13.
- Hecho:
  - Añadido `pyarrow>=18.0` (`26.0.1`) en `engine/pyproject.toml` y `engine/uv.lock` (comprobado bajo
    Smart App Control, ADR 0006).
  - Escrita primero la validación `engine/tests/validation/test_market_validation.py` (VALIDATION §2.5):
    coincidencia exacta frente a enumeración exhaustiva `3^6` (6 h), prohibición de carga y descarga
    simultáneas a precios negativos y recálculo independiente del beneficio diario real del `2026-05-26`
    (`< 1e-6 %`).
  - Implementado `engine/vega/market/arbitrage.py`: MILP diario 15 min con HiGHS vía `scipy.optimize.milp`
    (`mip_rel_gap = 0.0`, variable binaria de exclusividad carga/descarga, condición cíclica
    `SoC_fin ≥ SoC_inicio = 20 %`, prioridad de carga desde FV, límite POI `≤ 120 MW` y desempate
    lexicográfico infinitesimal `<< 0,01 €/MWh` para garantizar una única solución óptima determinista y
    contigua entre plataformas en los cuartos con precio `≤ 0 €/MWh`).
  - Implementado `engine/vega/sim/launch_day.py` y CLI `vega run launch-day`: ejecuta la cadena completa
    (FV `pvlib` → MILP HiGHS → BESS + PPC + flujo AC pandapower en los 96 cuartos) y publica
    `apps/web/public/runs/2026-05-26.parquet` (zstd, 33,6 KB, 96 × 32 señales) y
    `apps/web/public/runs/2026-05-26.manifest.json` (trazabilidad completa `registry_hash`,
    `topology_hash`, 3 parámetros `illustrative`, capítulos `04:00 / 09:00 / 14:00 / 22:00 / 23:45` y KPIs:
    `57.951,34 €` híbrida vs `13.161,62 €` solo FV → `+44.789,72 €` / `+340,31 %`, `336,08 MWh` desplazados
    a `137,21 €/MWh` de spread, `368,41 MWh` de recorte evitado, `P_POI máx = 118,14 MW`, balance AC
    `≤ 4,74e-17 pu`), cubierto por `engine/tests/validation/test_launch_day_run.py`.
  - Actualizados `docs/MODEL_CARD.md`, `CHANGELOG.md` y `docs/HANDOFF.md`.
- No hecho o a medias (y por qué): falta ejecutar **`independent-reviewer`** (subagente exclusivo de
  Claude Code, §4) al cierre del hito de la semana 1 antes de crear el tag de cierre de semana 1.
- Decisiones tomadas (y si necesitan ADR):
  - Desempate lexicográfico infinitesimal (`1e-4` a `1e-5 €/MWh`, `100×` menor que el tick de `0,01 €/MWh`
    de OMIE) con `mip_rel_gap = 0.0` para romper la degeneración matemática de los cuartos `precio ≤ 0 €/MWh`
    (donde `P_FV = P_carga` aporta `0 €` exactos en cualquier subconjunto), evitando huecos arbitrarios y
    asegurando reproducibilidad exacta Windows/Linux. El beneficio informado se calcula siempre con precios
    sin perturbar. No requiere ADR (detalle numérico de implementación del MILP).
  - Contrafactual solo-FV aplica la misma regla de recorte `precio ≤ 0 €/MWh` que el MILP y `DAY_SELECTION.md`
    para contabilizar exactamente el recorte evitado por el BESS (`368,41 MWh`).
- Desviaciones de CLAUDE.md o del plan: ninguna; `independent-reviewer` queda anotado para Claude Code (§4).
- Preguntas abiertas para el autor: ninguna bloqueante para cerrar semana 1; listo para revisión independiente
  y arranque de Semana 2 (Escena y relato).
- Salida de `pnpm check`: verde (`tsc`, `eslint .`, `vitest run` 4/4, `check-no-domain-literals` OK,
  `ruff check` OK, `ruff format --check` OK 39 ficheros, `mypy --strict` OK 27 ficheros,
  `vega registry check` 151 parámetros / 45 verificados / 3 ilustrativos, `vega topology check` OK,
  `pytest` 116 passed).

### 2026-12-07 — Antigravity — T9 y T10 (modelo BESS electro-térmico y PPC híbrido)
- Rama / PR / commit: `feat/bess-ppc-t9-t10` / PR #12.
- Hecho:
  - Escritas primero las validaciones `engine/tests/validation/test_bess_validation.py` y
    `engine/tests/validation/test_ppc_validation.py` (VALIDATION §1 y §2.2).
  - Implementado `engine/vega/bess/model.py`: SoC acotado estrictamente a `[5 %, 95 %]` sobre `384 MWh`
    nominales BOL, eficiencia simétrica AC-AC en PCS (`√0,88`), servicios auxiliares en el lado AC
    (`0,35 % P_nom + 0,50 % |P|`) y bloque térmico RC refrigerado por líquido (`28 °C` nominal, alarma
    `45 °C`). Validado ciclo completo `RTE = 88,00 %` (±0,5 pp), descarga `95→5 %` en `3,377 h` a `96 MW`
    y conservación `ΔE ≤ 1e-6 MWh` con `hypothesis`.
  - Implementado `engine/vega/ppc/controller.py`: coordinación FV + BESS + flujo AC en pandapower con
    auxiliares aplicados en la barra BT del BESS para garantizar exactamente
    `P_FV + P_BESS − pérdidas − aux = P_POI` (`≤ 1e-6 pu`), límite estricto `P_POI ≤ 120 MW`, prioridad
    de carga desde FV (`charge_from_grid_default_flag = false`), rampa operativa (`10 %/min`) y límite
    aparente `|S| ≤ S_nom` de ambos convertidores.
  - Actualizados `docs/MODEL_CARD.md` y `CHANGELOG.md`.
- No hecho o a medias (y por qué): degradación LFP y recarga anual pasan a actualización 2 (ROADMAP).
- Decisiones tomadas (y si necesitan ADR): los auxiliares del BESS se modelan como carga AC en la barra
  BT del BESS para cerrar el balance de red pandapower con `P_FV + P_BESS − pérdidas − aux = P_POI`
  sin distorsionar el RTE en bornes del PCS (`88,0 %`); no requiere ADR aparte.
- Desviaciones de CLAUDE.md o del plan: T9 y T10 agrupados en un único PR por acoplamiento directo entre
  el PPC y el BESS, manteniendo dos suites de validación independientes.
- Preguntas abiertas para el autor: ninguna; se encadena con T11–T12 para cerrar la semana 1.
- Salida de `pnpm check`: verde (`112 passed` Python, `4 passed` TS, ruff check/format, mypy --strict
  en 23 módulos, tsc, eslint, check:literals, `vega registry check` y `vega topology check`).

### 2026-12-07 — Antigravity — T8 (modelo FV con pvlib + layout + validación §2.1)
- Rama / PR / commit: `feat/pv-model-t8` / PR #11.
- Hecho:
  - Escrita primero la validación `engine/tests/validation/test_pv_validation.py` (VALIDATION §1 y §2.1):
    seguidor 1P vs fórmula analítica en los 4 solsticios/equinoccios (`≤ 1e-12°` frente a `≤ 0,1°`),
    conservación exacta de irradiancia horaria al desagregar a 15 min, día claro `2026-05-26` vs
    Ineichen (`0,57 %` en núcleo despejado 07–17 h CEST; `1264,7 MWh` AC, `126,6 MWh` de clipping,
    ganancia bifacial `7,1 %`, pico disponible `145,2 MW`, `T_celda = 64,8 °C`) y determinismo bit a bit.
  - Implementado `engine/vega/pv/layout.py` (`245.280` módulos `660 Wp`, `8.760` strings = `161,88 MWp`,
    `4.380` seguidores 1P, `400` inversores `300 kW / 350 kVA`, `20` estaciones MT `7,0 MVA` = `140 MVA`)
    y `engine/vega/pv/model.py` (desagregación horaria → 15 min con forma Ineichen, seguidor 1P
    backtracking, `Perez` + `infinite_sheds`, Faiman, PVWatts + pérdidas DC + clipping en inversor).
  - Promocionado `pv.mv_stations_per_feeder_count` (`5`) de `illustrative` a `design` en `pv.yaml`
    (quedan solo los 3 `illustrative` de red externa). Actualizados `MODEL_CARD.md`, `CHANGELOG.md` y
    `test_registry_data.py`.
- No hecho o a medias (y por qué): simulación anual completa contra PVGIS queda para actualización 2
  (ROADMAP); comprobación exploratoria en TMY PVGIS Mérida arrojó `2018,0 kWh/kWp` (`326,7 GWh/año`,
  `5,14 %` clipping, `6,96 %` ganancia bifacial).
- Decisiones tomadas (y si necesitan ADR): `shade_factor=0.0` en `infinite_sheds` porque
  `pv.bifaciality_effective_ratio = 0,68` ya incorpora el descuento de campo (−15 % de ADR 0001/0005);
  no requiere ADR aparte.
- Desviaciones de CLAUDE.md o del plan: ninguna.
- Preguntas abiertas para el autor: ninguna; se encadena con T9 (BESS).
- Salida de `pnpm check`: verde (`105 passed` Python, `4 passed` TS, ruff check/format, mypy --strict,
  tsc, eslint, check:literals, `vega registry check` [151 parámetros, 45 verificados, 3 illustrative] y
  `vega topology check`).

### 2026-12-07 — Antigravity — T7 (selección del día `2026-05-26` + datos con licencia)
- Rama / PR / commit: `feat/day-selection-t7` / PR #10.
- Hecho:
  - Aprobación del autor obtenida tras mostrar los 5 días candidatos y las condiciones de uso verificadas de OMIE y Open-Meteo.
  - Añadidas dependencias aprobadas en ADR 0006 (`pvlib>=0.13`, `pandas>=2.2`, `requests>=2.32`, `tzdata>=2025.1`, `types-requests`) en `engine/pyproject.toml` y `engine/uv.lock`; verificado que `pvlib 0.16.1` y `get_clearsky(..., model="ineichen")` corren bajo Smart App Control.
  - Añadido `data/cache/` a `.gitignore` para aislar las descargas crudas del trimestre.
  - Implementado `engine/vega/data/` (`omie.py`, `weather.py`, `day_selection.py`) + subcomando CLI `vega select-day`:
    - Parser OMIE `marginalpdbc_YYYYMMDD.1` con gestión exacta de cambio de hora DST (`2026-03-29` = 92 cuartos) y **columna España verificada** (índice 5 = España, índice 4 = Portugal, comprobado contra `INT_PBC_EV_H_1` en `2026-04-12` y `2026-05-26`).
    - Cliente Open-Meteo Archive en `timezone=UTC` con alineación exacta de `shortwave_radiation` (`[t−1h, t]`) frente a la media horaria de Ineichen a 1 min.
  - Ejecutado `vega select-day` sobre los 93 días de `2026-03-21` a `2026-06-21`: **47 días** cumplen la regla **estricta** (`16/16` cuartos ≤ 0); elegido **`2026-05-26`** (#1: diferencial `167,27 €/MWh`, pico `167,20 €/MWh` a las 22:00, media 12–16 `−0,07 €/MWh`, CSI diario `0,973`, mín horario 10–17 `1,000`).
  - Publicados los ficheros del día elegido con atribución: `data/market/omie_2026-05-26.csv` + `SOURCE.md`, `data/weather/open_meteo_merida_2026-05-26.csv` + `SOURCE.md`, `docs/DAY_SELECTION.md`, `docs/LICENSING.md`, `docs/OPEN_QUESTIONS.md` y `CHANGELOG.md`.
  - Tests offline en `engine/tests/test_day_selection.py` (incluyendo comprobación de los CSV publicados y sus `SOURCE.md`).
- No hecho o a medias (y por qué): ninguno dentro de T7.
- Decisiones tomadas (y si necesitan ADR): fecha del lanzamiento `2026-05-26` confirmada por el autor; no requiere ADR aparte (criterio publicado en `docs/DAY_SELECTION.md`).
- Desviaciones de CLAUDE.md o del plan: ninguna.
- Preguntas abiertas para el autor: ninguna para T7; se encadena con T8–T12.
- Salida de `pnpm check`: verde (`98 passed` Python, `4 passed` TS, ruff check/format, mypy --strict en 16 módulos, tsc, eslint, check:literals, `vega registry check` [151 parámetros, 45 verificados, 4 illustrative] y `vega topology check`).

### 2026-12-07 — Antigravity — ADR 0005 (parámetros de diseño de la semana 1)
- Rama / PR / commit: `docs/adr-0005-design-params` / PR #9.
- Hecho:
  - Aprobación del autor obtenida tras T6.
  - Redactada `docs/adr/0005-parametros-diseno-semana-1.md`:
    - Campo FV (`data/registry/pv.yaml`): módulo bifacial TOPCon `660 Wp` (`2,38 × 1,30 m`, `28` módulos/string,
      `1500 Vdc`, `γ_pdc = -0,30 %/K`), bifacialidad nominal `0,80` / efectiva `0,68`, albedo `0,22`,
      seguidor 1P `±60°` GCR `0,38` eje `1,5 m`, Faiman (`u0 = 25,0`, `u1 = 6,84`), pérdidas DC/sistema
      `5,5 %` (sin doble conteo AC), inversores string `300 kW / 350 kVA` (`η = 98,6 %`, `S/P = 1,167 ≥ 1,15`)
      en estaciones MT de `7,0 MVA` (`20 × 7,0 = 140 MVA` provisional hasta `vega.pv.layout`) para cumplir
      `±36 Mvar` en el POI de forma autónoma (Opción A).
    - BESS (`data/registry/bess.yaml`): `6,0 MWh` / `384 MWh` fijados explícitamente como energía nominal
      instalada BOL (`bess.energy_basis_code = nominal_bol`), química `LFP`, SoC `5–95 %`, RTE AC-AC `88,0 %`,
      auxiliares `0,35 %` espera + `0,50 %` activo, térmica `28 °C / 45 °C`, recinto con huella de 20 ft
      `6,06 × 2,44 × 2,90 m` y masa `46 t` (`[42, 50] t`, `verified: false`).
    - PPC (`data/registry/ppc.yaml`) y mercado MILP (`data/registry/market.yaml`): rampa `10 %/min`,
      carga desde red desactivada por defecto, control Q/V combinado; paso `15 min`, `SoC_inicio = SoC_fin = 20 %`,
      coste de ciclado base `0 €/MWh`.
    - Reclasificados 35 parámetros eléctricos de T5 (`pv.yaml`, `bess.yaml`, `substation.yaml`, `grid.yaml`)
      a `kind: design` (`decided_in: ADR-0005`), dejando solo **4 `illustrative`**: `grid.scr_normal_ratio`,
      `grid.scr_weak_ratio`, `grid.x_over_r_ratio` y `pv.mv_stations_per_feeder_count` (provisional hasta T8).
  - Nuevos sufijos Pint en `engine/vega/registry/units.py` (`_kva`, `_pct_per_k`, `_w_per_m2_k`,
    `_w_per_m2_k_per_ms`).
  - Nuevo test de validación pandapower `test_pv_meets_poi_reactive_requirement_autonomously` en
    `engine/tests/validation/test_grid_validation.py` confirmando `120 MW ± 36 Mvar` en el POI solo con FV
    dentro de `140 MVA`. Ampliado `engine/tests/test_registry_data.py` y actualizados `docs/OPEN_QUESTIONS.md`,
    `docs/MODEL_CARD.md` y `CHANGELOG.md`.
- No hecho o a medias (y por qué): ninguno dentro de ADR 0005. Masa de contenedor queda `verified: false`
  hasta abrir ≥ 2 fichas PDF directas de fabricante; `pv.mv_stations_per_feeder_count` lo calculará
  `vega.pv.layout` en T8.
- Decisiones tomadas (y si necesitan ADR): todas recogidas en `docs/adr/0005-parametros-diseno-semana-1.md`.
- Desviaciones de CLAUDE.md o del plan: ninguna.
- Preguntas abiertas para el autor: ninguna para ADR 0005; siguiente puerta será elegir el día en T7 tras
  enseñar los 5 candidatos y condiciones de uso de OMIE/Open-Meteo.
- Salida de `pnpm check`: verde (`91 passed` Python, `4 passed` TS, ruff check/format, mypy --strict,
  tsc, eslint, check:literals, `vega registry check` [151 parámetros, 45 verificados, 4 illustrative] y
  `vega topology check`).

### 2026-12-07 — Antigravity — T6 (verificación de fuentes primarias y normativa)
- Rama / PR / commit: `data/verify-sources-t6` / PR #8.
- Hecho:
  - Verificados contra fuentes primarias abiertas y leídas (siguiendo `.claude/agents/source-verifier.md`)
    los **12 parámetros de `data/registry/references.yaml`** (`verified: true`, `verified_on: 2026-12-07`,
    `verified_by: antigravity`, `section` exacta): Endesa Ardila (nota 04-11-2026), ALM HIB San Serván 2020
    (`BOE-B-2026-34144`), BESS Gaetana (`BOE-B-2026-23608`, anotando el desglose técnico 108 MW celdas /
    117,6 MW inversores / 432 MWh frente a 120 MW solicitados), Zelestra–EDP Trujillo (Energy Global
    05-10-2026, sustituyendo URL con HTTP 403), y clases de contenedor 20 ft `6,25 MWh` y `6,9 MWh`
    (comunicados oficiales de fabricante, manteniendo el texto del registro libre de marcas).
  - `data/registry/grid.yaml`: `grid.nominal_frequency_hz` (`50 Hz`) pasa de `illustrative` a `normative`
    verificada contra `Orden TED/749/2020` (`BOE-A-2020-8965`, Anexo I apdos. 1.3 y 1.7).
  - `data/registry/poi.yaml`: añadidos `poi.reactive_q_over_p_min_ratio` (`0,3`, `Orden TED/749/2020`
    Anexo I §2.3.2.1 Fig. 10–11; mantenido por `RD 1064/2026` Anexos II y VI) y
    `poi.hybrid_limit_timer_s` (`30 s`, `RD 1064/2026` Anexo V, vigor 01-01-2027).
  - `data/registry/regulation.yaml`: creadas y verificadas en `boe.es` las **9 referencias normativas
    españolas** (las 8 de `LEGACY_AUDIT §2` más `Orden TED/82/2026`), **corrigiendo la errata heredada de
    la v0 en RD 1183/2020 (`BOE-A-2020-17287` → `BOE-A-2020-17278`)**.
  - `data/registry/gfm.yaml`: verificados página a página contra el PDF oficial de 33 páginas de REE los
    **21 parámetros de la propuesta técnica REE ET-GFM (nov-2025)**, documentando que aún **no es
    vinculante** (`RD 1064/2026` Anexo VI remite su aprobación a resolución DGPEM tras consulta pública).
  - Comprobación en pandapower del requisito de reactiva en el POI (`±36 Mvar` a `120 MW`): FV sola
    requiere `134,3 MVA` (`S/P ≥ 1,12`, > `132 MVA` provisionales) por `~19,8 Mvar` de pérdidas internas;
    con apoyo de Q del BESS (`38 MVA` de `105,6 MVA`) cumple con `123,3 MVA` en FV.
  - Tests de coherencia ampliados en `engine/tests/test_registry_data.py` (incluyendo guarda contra
    `BOE-A-2020-17287`, coherencia interna GFM y ausencia de marcas comerciales de equipos en el texto del
    registro). Actualizados `docs/OPEN_QUESTIONS.md`, `docs/LEGACY_AUDIT.md`, `docs/MODEL_CARD.md` y
    `CHANGELOG.md`.
- No hecho o a medias (y por qué):
  - Masa exacta del contenedor 20 ft (`OPEN_QUESTIONS` línea 7): las fichas halladas estaban en sitios
    terceros no primarios (apuntan a `≤ 48 t`, por encima de ISO 668 `~30,5–36 t`); no se marca `verified`
    sin abrir ≥ 2 fichas directas de fabricante.
  - `Portaria n.º 464-A/2026/1` (Portugal, confirmada en Diário da República 22-10-2026, web JS-only) y
    bloque `market_context` quedan fuera del alcance de semana 1.
  - Pendiente revisión independiente (`independent-reviewer` en Claude Code) al cerrar el hito de semana 1.
- Decisiones tomadas (y si necesitan ADR): ninguna decisión de diseño nueva; solo verificación factual.
- Desviaciones de CLAUDE.md o del plan: ninguna.
- Preguntas abiertas para el autor: aprobación de **ADR 0005** (parámetros de diseño de semana 1,
  resolución de S/P en inversores FV vs apoyo BESS y reclasificación de los 39 `illustrative` de T5)
  antes de T8.
- Salida de `pnpm check`: verde (85 tests de Python, 4 de TS, ruff check/format, mypy --strict, tsc,
  eslint, check:literals, `vega registry check` [110 parámetros, 45 verificados, 39 illustrative] y
  `vega topology check`).

### 2026-12-07 — Antigravity — T5 (topología y red pandapower)
- Rama / PR / commit: `feat/topology-pandapower` / PR #7.
- Hecho:
  - Aprobación del autor obtenida antes de editar.
  - `packages/schema/topology.schema.json` + generación de tipos TS (`packages/schema/generated/topology.ts`,
    export `@vega/schema/topology`) y modelos Pydantic (`engine/vega/topology/generated.py`) vía
    `scripts/generate-pydantic.py` y `pnpm schema:gen` (comprobado en CI).
  - `data/topology/plant.yaml`: 20 barras, 9 líneas (línea 220 kV + 4 circuitos MT FV + 4 circuitos MT BESS),
    9 bloques de transformadores (`TR-30-220` 150 MVA + 4 bloques FV de `5 × 6,6 MVA` provisionales +
    4 bloques BESS de `4 × 6,6 MVA`), 12 interruptores 52 (incluyendo acoplamiento GIS 30 kV `CB-30-COUP`)
    y 8 inyecciones agregadas, todo referenciado al registro.
  - Nuevos sufijos de unidad (`_km`, `_ohm_per_km`, `_nf_per_km`) y 40 parámetros eléctricos
    `illustrative` en `data/registry/` (`grid.yaml`, `substation.yaml`, `pv.yaml`, `bess.yaml`).
  - `numpy`, `scipy>=1.16,<1.17` y `pandapower` en `engine/pyproject.toml` (verificados bajo Smart App Control).
  - `engine/vega/topology/` (`vega topology check`) y `engine/vega/grid/` (`build_plant_network`,
    `run_power_flow`, `run_short_circuit_poi`).
  - Validación `engine/tests/validation/test_grid_validation.py` (escrita antes que el modelo):
    IEEE 9 barras + KCL sobre `Ybus` (`< 1e-8 pu`), caída de tensión y pérdidas en `TR-30-220` contra
    circuito equivalente T analítico en 3 puntos de operación (`< 0,001 %` en tensión y pérdidas),
    cortocircuito IEC 60909 en POI coherente con SCR normal (`4,5` → `540 MVA`) y débil (`1,6` → `192 MVA`),
    e invariantes `hypothesis` (balance `≤ 1e-6 pu`, convenio de signos y determinismo).
  - Actualizados `.github/workflows/ci.yml`, `docs/MODEL_CARD.md` y `CHANGELOG.md`.
- No hecho o a medias (y por qué): ninguno dentro de T5. El reparto provisional de 5 estaciones MT
  por circuito FV (`pv.mv_stations_per_feeder_count`) y los 40 parámetros eléctricos quedan como
  `illustrative` hasta aprobar la ADR 0005 y calcular el layout en T8.
- Decisiones tomadas (y si necesitan ADR):
  - Agregación de `plant.yaml` en 4 circuitos FV + 4 circuitos BESS con dos semibarras GIS 30 kV
    (`BUS-GIS-30-A` / `BUS-GIS-30-B`) y acoplamiento 52, alineada con PRODUCT §7.
  - $S''_{k,\text{POI}} = \text{SCR} \cdot P_{\text{acceso}}$ ($120\text{ MW}$) para el equivalente Thevenin.
  - Todos los valores eléctricos nuevos quedan `illustrative` hasta ADR 0005 (no requiere ADR aparte).
- Desviaciones de CLAUDE.md o del plan: ninguna (se incluyó además el test IEC 60909 de VALIDATION §2.3).
- Preguntas abiertas para el autor: ninguna para T5; siguiente puerta será la aprobación de ADR 0005.
- Salida de `pnpm check`: verde (82 tests de Python, 4 de TS, ruff check/format, mypy --strict,
  tsc, eslint, check:literals, `vega registry check` [78 parámetros, 40 illustrative] y `vega topology check`).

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
