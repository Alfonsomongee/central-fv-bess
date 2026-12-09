# 2026-12-09 — Semana 3 (`v1.0`): sala de control ISA-101, dinámica RMS con ANDES, metodología y lanzamiento

## 1. Qué se ha hecho
Se completa el lanzamiento `v1.0` de la planta híbrida **ficticia** Vega del Guadiana (162 MWp FV +
BESS 96 MW / 384 MWh grid-forming, acceso compartido de 120 MW en 220 kV en Mérida, Badajoz) sobre
el día real `2026-05-26` (precios OMIE y meteorología Open-Meteo/ERA5 reales) y la normativa
española verificada en BOE:

- **Sala de control ISA-101 (`/sala-de-control` y `/en/sala-de-control`, W3-1, PR #34)**:
  esquema unifilar IEC 60617 generado desde `data/topology/plant.yaml` (`topology.json`, con
  llegada del `TR-30-220` a `BUS-GIS-30-A` y acoplamiento de semibarras `52`), cuatro tendencias
  diarias sincronizadas en `uPlot` (POI, FV real/disponible, BESS potencia + SoC, precio OMIE),
  lista cronológica de eventos ISA-18.2 (`P1`–`P4` con símbolo redundante) y conmutador `Escena |
  Sala` sincronizado con el mismo reloj y URL `?t=`.
- **Metodología y registro navegable (`/como-esta-hecho` y `/en/como-esta-hecho`, W3-2, PR #35)**:
  página en columna única con resumen de diseño y ADR `0001`–`0011`, KPIs en vivo del día
  `2026-05-26` y del contrafactual solo FV, tabla de validación, inventario completo de parámetros
  `illustrative` separados por alcance (run diario, evento RMS, ambos o escena 3D), buscador y
  filtro sobre los 219 parámetros del registro (`≤ 2` clics hasta la fuente) y licencias.
- **Glosario contextual, etiquetas legibles y directorio por teclado (W3-3, PR #36)**:
  definiciones en una línea al pulsar la primera aparición de términos técnicos en ES/EN
  (`apps/web/src/glossary/`), etiquetas legibles ES/EN para todos los códigos del registro
  (`codeLabels.{es,en}.json`) y directorio accesible de los 52 equipos (`EquipmentDirectory.tsx` +
  enlace `.skip-directory` en foco de teclado, `DESIGN §8`).
- **Dinámica fasorial RMS con ANDES `2.0.0` y Capítulo 6 «El evento» (W3-4, ADR 0011, PR #37 +
  auditoría W3-6)**:
  `andes>=2.0` como dependencia directa en `engine/pyproject.toml` (Linux y Windows CI), red
  equivalente de 3 barras con impedancia Thévenin externa (`SCR 4,5`, `X/R 10`) e impedancia serie
  interna de planta desde el registro (`16` skids BESS, `4` circuitos MT 30 kV, `TR-30-220` y
  `OHL-220KV`; `x_Eff` total visto desde el POI `0,397 pu ≤ 0,50 pu` de REE ET-GFM), generador
  síncrono equivalente con `GENROU + TGOV1 + SEXS` (AVR), contraste entre **`REGF2 + PLL2` (50 Hz)**
  grid-forming y **`REGCP1 + REECA1 + PLL1`** grid-following ante pérdida brusca de `120 MW` con
  despacho inicial BESS de `48,0 MW`. Estrictamente **fasorial RMS** (`Δt = 5 ms`), nunca EMT.
- **Móvil, caída a vídeo, pipeline de vídeo y Open Graph (W3-5, PR #38)**:
  sonda de capacidad WebGL2 + 2 s de fotogramas (`capability.ts` → `high | low | video`),
  `VideoFallback.tsx` sincronizado con el reloj del día, cambio de capítulo por deslizamiento
  vertical en móvil, etiquetas Open Graph en `index.html` y script reproducible `pnpm render:video`
  (`apps/web/public/og.png`, `apps/web/public/media/day-fallback.mp4` y `dist/media/post-vega-4x5.mp4`).
- **Auditorías independientes de cierre (W3-6, PR #39)**:
  - `independent-reviewer`: detectó colapso de tensión post-12 s por ausencia de AVR (`SEXS`) y
    caída espuria de `REGCP1` sin `REECA1`, `PLL2` por defecto a `60 Hz`, `dd = 20` y deriva de
    `PIplim` en `REGF2`, conversión de base `S_bess / S_sys`, literales físicos en `event.py` y
    mejoras en el unifilar y `/como-esta-hecho`. Todos resueltos y verificados con estabilidad hasta
    `t = 30 s`, estatismo estacionario dentro del `0,4 %` y paso a la mitad `5 ms → 2,5 ms` sobre
    `Δf_nadir` en GFM y GFL (`0,00017 %`).
  - `design-critic`: detectó cobertura elevada y botón `Reproducir` duplicado en Capítulo 6,
    solape inferior de `.sheet` con `.hud`, colores de tensión/alarma usados en estado normal en
    `/sala-de-control`, cromo web en `og.png`, silueta nocturna oscura en Capítulo 5, `IBM Plex Mono`
    peso 500, contraste AAA en texto secundario y espacio fino `\u202F` en `@vega/units`. Todos
    resueltos y verificados en segunda pasada limpia.

## 2. Qué se ha validado
Baterías ejecutadas el 2026-12-09 sobre `chore/week3-review-close-w3-6` (PR #39):

| Prueba | Referencia | Resultado | Tolerancia |
|---|---|---|---|
| `engine/tests/validation/test_dynamics_validation.py` (6 tests) | `VALIDATION §2.4`, ADR 0011 | 6 passed: `ieee14_solar.xlsx` cuantitativo (`60,00 Hz`, `35,0 MW`); `GENCLS + TGOV1` vs ODE analítica (`RoCoF` `0,71 %`, `Δf_nadir` `0,007 %`); `REGF2` 2.º orden `≤ 5 %` y producción `ζ = 13,8 % ≥ 10 %`; rangos REE ET-GFM (`x_Eff` POI `0,397 ≤ 0,50 pu`); paso a la mitad `5 → 2,5 ms` **`0,00017 %`** en GFM/GFL; estabilidad a `30 s` (`V_POI ∈ [0,967, 1,002] pu`, estatismo `0,44 %` sobre `P_total` / `2,37 %` sobre `ΔP`) | `≤ 1 %` / `≤ 5 %` / `≤ 0,1 %` |
| `engine/tests/` (suite completa) | `VALIDATION §1–§2.6` | 164 passed en Linux y Windows (`ruff`, `mypy --strict vega`, `vega registry/topology/assets check`, 0 literales no anotados) | según `VALIDATION.md` |
| `apps/web` + `packages/` + `assets-src` (`vitest`) | tests unitarios y de datos | 103 passed (78 web, 10 `ui-tokens` WCAG AAA `≥ 7:1` y daltonismo OKLab, 9 `assets-src`, 6 `units` con `\u202F`) | exacto |
| `scripts/check-no-domain-literals.mjs` | `CLAUDE.md` #1 | 0 literales en 77 ficheros (`.ts/.tsx/.js/.json`) | 0 literales |
| `pnpm check:budget` | `apps/web/budget.json` | **`444,0 kB`** / `450 kB` JS+CSS gzip; **`98,2 kB`** / `120 kB` fuentes woff2 (con `IBM Plex Mono 500`) | `≤ 450 kB` / `≤ 120 kB` |
| `pnpm test:visual` (CI Linux, Playwright) | `PRODUCT §3, §5, §12` | 17 passed: 0 errores consola/`pageerror`/HTTP `≥ 400`, 5 grupos `[data-control]` (`≤ 5`), 5 valores (`≤ 5`), glosario, directorio 52 equipos, móvil `390×844` + vídeo fallback sin scroll horizontal, sala de control, `/como-esta-hecho` y 18 capturas de referencia Linux | exacto HUD / `≤ 2 %` escena |
| `pnpm --filter @vega/web test:fps` (local Windows GPU) | `PRODUCT §12` | Intel Graphics D3D11 (`1280×720`): **59,9 fps** en reproducción ×600 (p95 `16,8 ms`, max `17,3 ms`, 0 frames `> 33 ms`) y **59,9 fps** en vuelos `1→5` (peor p95 `16,8 ms`, 0 frames caídos) | 60 fps escritorio |
| Lighthouse Accesibilidad (Chrome headless) | `DESIGN §8`, `PRODUCT §12` | **100/100** en las 4 vistas (`/planta?cap=3`, `/planta?cap=6`, `/sala-de-control?t=14:00`, `/como-esta-hecho`) | `≥ 95` |
| `pnpm render:video` (Playwright + ffmpeg) | `PRODUCT §9–§10` | `og.png` (`302,1 kB`, `1200×627` sin cromo web), `day-fallback.mp4` (`1,06 MB`, `960×540`), `post-vega-4x5.mp4` (`2,16 MB`, `1080×1350`, 48 s con subtítulos ES) | reproducible |
| `design-critic` y `independent-reviewer` (2.ª pasada limpia) | `DESIGN §1`, `VALIDATION §3` | **0 hallazgos bloqueantes** en ambas revisiones (Capítulo 6 cobertura flotante `26,14 % ≤ 35 %`, `.sheet` `32 px` sobre `.hud`, SLD fuente renderizada `≥ 12,27 px`) | 0 bloqueantes |

## 3. Límites
- **Planta ficticia**: Vega del Guadiana no existe; el proyecto no sirve para estudios de conexión,
  dimensionado contractual ni decisiones de inversión.
- **Frontera física**: el despacho diario (`2026-05-26`) es flujo AC cuasiestático (`pandapower`) y
  el Capítulo 6 es dinámica **fasorial RMS** en secuencia positiva (`ANDES 2.0.0`, modelos genéricos
  WECC/EPRI `REGF2` y `REGCP1 + REECA1`). No modela transitorios electromagnéticos (**EMT**),
  armónicos, conmutación ni cajas negras de fabricante.
- **Sesgos declarados**: arbitraje MILP con previsión perfecta sobre un día extremo de primavera
  (`2026-05-26`, 16/16 cuartos centrales ≤ 0 €/MWh; `+351,7 %` frente al contrafactual solo FV no
  extrapolable a un año), coste de ciclado nulo, sin degradación y solo mercado diario OMIE.
- **Parámetros `illustrative` (57 de 219 en el registro)**: `2` compartidos en run diario y evento
  RMS (`grid.scr_normal_ratio`, `grid.x_over_r_ratio`), `5` solo en el run diario (`grid.scr_weak_ratio`,
  `bess.thermal_*`), `39` solo en el evento RMS (`data/registry/dynamics.yaml`) y `11` solo en la
  escena 3D (`layout.*`, `asset.*`). Todos llevan subrayado punteado en la interfaz y alcance
  desglosado en `/como-esta-hecho`.
- **Fuera de `v1.0` (actualizaciones posteriores en `docs/ROADMAP.md`)**:
  activos 3D de capa 2 pendientes de dimensiones en el registro (`OPEN_QUESTIONS.md`), simulación
  anual 8760 h con degradación BESS (actualización 2), eventos RMS adicionales (hueco de tensión,
  salto de fase, isla) y pruebas presenciales con usuarios externos (previstas con la URL pública).

## 4. Reproducir
- Tag previsto: `v1.0` (pendiente de confirmación explícita del autor tras fusionar PR #39).
- Runs publicados: `vega-launch-2026-05-26` (96 pasos, 15 min) y `event-gfm-vs-gfl` (1.201 pasos,
  `Δt = 5 ms` en ANDES `2.0.0`).
- Hashes: `registry_hash` `8a8db308a1fc…`, `topology_hash` `a0dc3de10286…`, `equipment_hash`
  `b95ca89572f4…`.

```bash
pnpm install && uv sync --directory engine
pnpm check
pnpm build && pnpm check:budget
pnpm test:visual
pnpm render:video
pnpm --filter @vega/web test:fps   # escritorio con GPU
```

## 5. Capturas
Renderizadas directamente desde la aplicación (CI Linux, `1280×720`, sin retoque):

- Sala de control ISA-101 a las 14:00 (`/sala-de-control?t=14:00`):
  `docs/devlog/img/2026-12-09-sala-de-control-1400.png`
- Capítulo 6 «El evento» (`REGF2` frente a `REGCP1` en ANDES `2.0.0`, `/planta?cap=6`):
  `docs/devlog/img/2026-12-09-cap-6-evento-rms.png`
- Página de metodología y registro navegable (`/como-esta-hecho`):
  `docs/devlog/img/2026-12-09-como-esta-hecho.png`

![Sala de control ISA-101 a las 14:00](img/2026-12-09-sala-de-control-1400.png)

![Capítulo 6 · Dinámica RMS GFM frente a GFL](img/2026-12-09-cap-6-evento-rms.png)

![Página Cómo está hecho](img/2026-12-09-como-esta-hecho.png)

## 6. Borrador de post
> Publico la v1.0 de Vega del Guadiana: gemelo digital abierto de una planta híbrida ficticia
> (162 MWp FV + BESS 96 MW / 384 MWh grid-forming, acceso compartido de 120 MW en 220 kV en Mérida).
> La planta es inventada; la meteorología (Open-Meteo/ERA5), los precios cuartohorarios de OMIE del
> 26-05-2026 y la normativa del BOE (RD 1183/2020, Orden TED/749/2020, RD 1064/2026 y la propuesta
> técnica REE ET-GFM) son reales.
>
> La semana 3 cierra tres piezas que faltaban para poder auditar cualquier cifra sin salir de la web:
> 1. Sala de control ISA-101 (`/sala-de-control`): unifilar IEC 60617 generado desde la topología
>    YAML, cuatro tendencias uPlot sincronizadas y eventos ISA-18.2.
> 2. Capítulo 6 dinámico en ANDES 2.0.0 (`REGF2` grid-forming frente a `REGCP1 + REECA1`
>    grid-following, estrictamente RMS fasorial, sin EMT): ante una pérdida ilustrativa de 120 MW,
>    el BESS grid-forming aporta +26,7 MW adicionales y frena la caída en 49,53 Hz frente a 49,42 Hz
>    (+111 mHz), con estabilidad verificada hasta 30 s y paso a la mitad (5 ms → 2,5 ms) en 0,00017 %.
> 3. `/como-esta-hecho`, glosario en contexto, directorio accesible de 52 equipos y móvil con caída
>    automática a vídeo pre-renderizado.
>
> Números de cierre: 164 tests Python + 103 tests TS + 17 pruebas Playwright (18 capturas), 444,0 kB JS+CSS gzip
> (límite 450 kB), 100/100 en accesibilidad Lighthouse en las 4 vistas y 59,9 fps en escritorio.
> Todo el código (Apache-2.0), registro, modelos 3D y validación abierta:
> https://github.com/Alfonsomongee/central-fv-bess
