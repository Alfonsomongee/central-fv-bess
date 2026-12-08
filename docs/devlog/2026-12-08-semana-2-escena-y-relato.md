# 2026-12-08 — Semana 2: escena 3D a escala, relato del día y ficha de equipo

## 1. Qué se ha hecho
Se ha construido la aplicación web (`apps/web`, Vite 7 + React 19 + React Three Fiber sobre
TypeScript estricto) para recorrer la planta híbrida **ficticia** Vega del Guadiana (162 MWp FV +
BESS 96 MW / 384 MWh grid-forming, acceso de 120 MW en 220 kV en Mérida) durante el día real
`2026-05-26` (precios OMIE y meteorología ERA5/Open-Meteo reales; el modelo eléctrico actual es
cuasiestático y el dinámico previsto en semana 3 será **RMS**, no EMT).

El motor exporta los artefactos con el mismo `registry_hash`: `registry.json`, `layout.json`
(implantación a escala real de los 20 bloques FV, 16 bloques BESS, subestación y línea de 2 km) y
`equipment.json` (catálogo de 52 equipos). El paquete `assets-src` genera los activos `.glb`
paramétricos (`tracker-1p`, `tracker-pile`, `bess-container`) validados contra `gltf-validator` y el
registro (`VALIDATION §2.6`). Sobre esa escena instanciada (4.380 seguidores y 64 contenedores) viven
la intro al amanecer en `/`, los capítulos 1–5 en `/planta` (ES y EN), la línea de tiempo ×600 con
5 valores, la URL compartible (`?cap=&t=&eq=`), la ficha técnica con fuentes y mini-tendencia, y la
suite de regresión visual y presupuesto de controles en Playwright (`pnpm test:visual`).

Dos revisiones independientes (`design-critic` en dos pasadas e `independent-reviewer` en dos
pasadas) cerraron sin hallazgos bloqueantes tras los PRs #31 y #32. El hallazgo técnico principal de
`independent-reviewer` corrigió el Capítulo 3: a las 14:00 el recorte no viene del límite de acceso
ni del clipping DC/AC de inversores, sino del precio negativo OMIE (`−0,39 €/MWh`), con `120 MW` AC
disponibles repartidos en `96 MW` de carga del BESS y `24 MW` recortados por mercado.

## 2. Qué se ha validado
Baterías ejecutadas el 2026-12-08 sobre `main` (`7ed4c69`, PRs #30–#32):

| Prueba | Referencia | Resultado | Tolerancia |
|---|---|---|---|
| `engine/tests/test_layout_geometry.py` (7 tests) | `VALIDATION §2.6`, ADR 0010 | 7 passed: 4.380 seguidores, 20 bloques FV, 64 contenedores BESS, 0 solapes, línea `2,0 km`, frescura `layout.json` | exacto |
| `assets-src/generators/assets.test.ts` (9 tests) | `VALIDATION §2.6`, ADR 0003 | 9 passed: `gltf-validator` 0 errores, bounding box `≤ 4,8e-8` rel., determinismo byte a byte | 0 errores / `≤ 1 %` / exacto |
| `engine/tests/test_assets.py` (11 tests) | `equipment.schema.json`, `CLAUDE.md` #1 | 11 passed: 52 equipos, sin magnitudes literales en nombres ni dígitos en roles, frescura `equipment.json` | exacto |
| `engine/tests/` (suite completa) | `VALIDATION §1–§2.6` | 156 passed (`ruff`, `mypy --strict`, `registry/topology/assets check` en verde en Ubuntu y Windows) | según `VALIDATION.md` |
| `apps/web` + `packages/` (`vitest`) | `run.test`, `layout.test`, `frame.test`, `cameras.test`, `story.test`, `sheet.test`, `i18n`, `ui-tokens`, `units` | 80 passed (56 web, 9 `assets-src`, 9 `ui-tokens`, 6 `units`), contraste WCAG AAA/AA sobre velo diurno y daltonismo OKLab `≥ 0,10` | exacto |
| `scripts/check-no-domain-literals.mjs` | `CLAUDE.md` #1 | 0 literales en 49 ficheros (`.ts/.tsx/.js/.json` en `apps/web/src`, `e2e`, `assets-src`, `packages`) | 0 literales |
| `pnpm check:budget` | `apps/web/budget.json` | `384,4 kB` / `450 kB` JS+CSS gzip; `83,7 kB` / `120 kB` fuentes woff2 | `≤ 450 kB` / `≤ 120 kB` |
| `pnpm test:visual` (CI Linux, Playwright 1.65.2) | `PRODUCT §3, §5, §12`, `DESIGN §0` | 10 passed: 0 errores consola/`pageerror`/HTTP `≥ 400`, 3 grupos `[data-control]` (`≤ 5`), 5 valores (`≤ 5`), 7 capturas HUD exactas (`0` px diff) y 7 escenas (`≤ 2 %`) | exacto HUD / `≤ 2 %` escena |
| `pnpm --filter @vega/web test:fps` (local Windows GPU) | `PRODUCT §12` (objetivo 60 fps escritorio) | Intel Graphics Direct3D11 (`1280×720`): **60,0 fps** en reproducción ×600 (p95 `16,8 ms`, max `16,9 ms`, 0 frames `> 33 ms`); **59,8 fps** en vuelos `1→5` (p95 `16,8 ms`, 1 frame de `36,1 ms` en `4→5`) | 60 fps escritorio |
| `design-critic` (2 pasadas) | `DESIGN.md`, `PRODUCT.md` | **0 hallazgos bloqueantes (`DESIGN §1`)**; contraste `13,4:1` primario / `7,45:1` secundario sobre suelo diurno; cobertura ficha+miga `21,45 %` (`≤ 35 %`) | 0 hallazgos §1 |
| `independent-reviewer` (2 pasadas) | `VALIDATION.md`, `CLAUDE.md` | **0 hallazgos bloqueantes, 0 importantes** tras PR #32 (B1, I1–I5 y M1/M2/M5/M6/M7/M9 resueltos) | 0 bloqueantes |

## 3. Límites
- **Fuera de esta entrega (semana 3 o actualizaciones)**:
  - sala de control ISA-101 (`/sala-de-control`), página `/como-esta-hecho`, capítulo 6 (dinámica **RMS** con ANDES; sin EMT), adaptación completa a móvil con caída a vídeo y desplazamiento vertical entre capítulos;
  - activos 3D de capa 2 pendientes de dimensiones en el registro (`OPEN_QUESTIONS.md`): estación MT FV, skid MT del BESS, edificios de subestación, aparamenta AIS y transformador principal; tampoco hay sombras proyectadas ni viales/apoyos 220 kV detallados;
  - run diario con series agregadas de planta (no desglosa producción por bloque ni circuito) y mismo sesgo de día extremo y previsión perfecta documentado en `docs/MODEL_CARD.md`.
- **Parámetros `illustrative` del registro (18 en total)**:
  - `7` intervienen en el run (`grid.scr_*`, `grid.x_over_r_ratio`, `bess.thermal_*`);
  - `11` solo afectan a la escena 3D (`7` `layout.*` en `data/registry/layout.yaml` y `4` `asset.*` en `data/registry/asset.yaml`).
- **Decisiones pendientes del autor (sin resolver aquí; recogidas en `docs/OPEN_QUESTIONS.md`)**:
  1. La ficha muestra como máximo 5 datos (`PRODUCT §5`), pero los bloques FV y BESS tienen 6 `spec_refs` (en los BESS queda fuera `bess.control_mode_code`, grid-forming): decidir si recortar/reordenar `equipment.yaml` o admitir 6 en `PRODUCT.md`.
  2. Los códigos del registro (`1p_single_axis_ns_backtracking`, `gfm_vsm`, `voltage_q_combined`…) se muestran en crudo en la ficha: falta decidir su tabla de textos legibles ES/EN.
  3. El run solo guarda series de planta: obtener valores por bloque/circuito requiere cambiar el modelo (puerta).
  4. Falta el directorio de equipos navegable por teclado como alternativa accesible a la escena 3D (`DESIGN §8`).
  5. Sigue pendiente revisar los tres valores de diseño de ADR 0007 (`ppc.voltage_droop_pct`, `grid.sc_voltage_factor_cmax_ratio`, `pv.iam_ar_ratio`).
  6. Falta el paso entre capítulos mediante desplazamiento vertical en móvil (`PRODUCT §5`).

## 4. Reproducir
- Tag de git: `v0.2` (sobre `main` tras fusionar este cierre y confirmación del autor).
- `sim_run`: `vega-launch-2026-05-26` (motor `0.1.0`).
- Hashes: `registry_hash` `78e9cbfe…397`, `topology_hash` `a0dc3de1…bd5c`, `equipment_hash` `b95ca895…ac00`.

```bash
git checkout v0.2
pnpm install && uv sync --directory engine
pnpm check
pnpm build && pnpm check:budget
pnpm test:visual
pnpm --filter @vega/web test:fps   # solo en escritorio con GPU
```

## 5. Capturas
Renderizadas directamente desde la app (CI Linux, `1280×720`, sin retoque):

- Capítulo 3 con ficha de equipo abierta (`?cap=3&eq=PV-B03`):
  `docs/devlog/img/2026-12-08-cap-3-ficha-pv-b03.png`
- Capítulo 2 al amanecer (seguidores en backtracking):
  `docs/devlog/img/2026-12-08-cap-2-amanecer.png`

![Ficha de equipo PV-B03 en el capítulo 3](img/2026-12-08-cap-3-ficha-pv-b03.png)

![Seguidores en backtracking en el capítulo 2](img/2026-12-08-cap-2-amanecer.png)

## 6. Borrador de post
> Al revisar la escena 3D de la planta híbrida, el auditor independiente cazó un error de ingeniería
> en el texto del capítulo de mediodía: hablábamos de 144 MW frente a los 120 MW de acceso,
> confundiendo el clipping DC/AC de inversores con el límite en el POI. A las 14:00 el precio OMIE es
> −0,39 €/MWh y no se vierte a red: de los 120 MW en alterna disponibles, la batería absorbe 96 MW y
> 24 MW se recortan por precio negativo.
>
> La planta es ficticia (162 MWp FV + BESS 96 MW / 384 MWh en Mérida, acceso de 120 MW en 220 kV);
> los precios de OMIE y la meteorología del 26-05-2026 son reales. Esta semana 2 cierra la escena a
> escala en React Three Fiber: 4.380 seguidores instanciados (~3,5 M triángulos), 64 contenedores
> BESS, relato en 5 capítulos, ficha técnica con fuentes del registro y URL compartible.
>
> Medido con Playwright en una Intel integrada de escritorio: 60,0 fps en reproducción ×600 y
> 59,8 fps en vuelos entre capítulos, 384,4 kB comprimidos, 3 grupos de control persistentes (≤ 5) y
> cero errores de consola.
>
> Queda abierta la semana 3: sala de control ISA-101, «Cómo está hecho», móvil y dinámica RMS (no
> EMT) con ANDES.
>
> Repo abierto (Apache-2.0 / CC BY 4.0): https://github.com/Alfonsomongee/central-fv-bess
