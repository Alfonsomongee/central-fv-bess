# Auditoría pre-lanzamiento — Vega del Guadiana (Fase 1)

- **Fecha:** 2026-12-17
- **Commit base:** `71b991c` (`docs/audit-prelaunch`)
- **Entorno medido:** build de producción (`vite preview`) con `VITE_LIVE_RUNS_URL=https://raw.githubusercontent.com/Alfonsomongee/central-fv-bess/live-runs/`, ejecutado mediante [`apps/web/e2e/audit.spec.ts`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/e2e/audit.spec.ts) (marcado `serial`, excluido de CI hasta la Fase 3).

---

## 1.1 Matriz de recorrido (15 rutas × 4 tamaños = 60 ejecuciones)

Tamaños evaluados: `1440×900`, `1280×720`, `768×1024`, `390×844` sobre las 14 rutas públicas más `/no-existe`.

| Ruta / Grupo | `overflowX` | Peticiones duplicadas | Errores consola | Avisos consola (WebGL upstream) | H1 / Main (`1440×900`) | Notas medidas |
|---|---|---|---|---|---|---|
| `/` y `/en` | `false` (8/8) | `{}` | 0 | `[30] THREE.Clock` + `[28] PCFSoftShadowMap` | `h1=1`, `main=0` | Falta `<main>`, 19–20 peticiones, aviso planta ficticia visible |
| `/planta` y `/en/planta` | `false` (8/8) | `{}` | 0 | `[30] THREE.Clock` + `[28] PCFSoftShadowMap` | `h1=0`, `main=0` | Sin `<h1>` ni `<main>`; `.skip-directory` 1×1 `sr-only`; cierre `scrollHeight 605 > 495` en `1280×720` |
| `/planta?anexo=red` y `/en/planta?anexo=red` | `false` (8/8) | `{}` | 0 | `[30] THREE.Clock` + `[28] PCFSoftShadowMap` | `h1=1` (0 en móvil tab RMS), `main=0` | Descarga `year.json` (`62,2 kB`) innecesariamente; `.ruler__event-caption` truncado a `390×844` |
| `/operacion`, `/en/operacion` y `/sala-de-control` | `false` (12/12) | Ver nota | 0 | 0 | `h1=1`, `main=1` | Descarga `layout.json` + `equipment.json` + doble run (`2026-05-26` y `today`) al iniciar sin `?day=` |
| `/historico`, `/en/historico` y `/un-ano` | `false` (12/12) | `{}` | 0 | 0 | `h1=1`, `main=1` | Descarga `layout.json` + `equipment.json` sin usarlos; `YearView` usa `loadYear()` local |
| `/como-esta-hecho` y `/en/como-esta-hecho` | `false` (8/8) | `{}` | 0 | 0 | `h1=1`, `main=1` | Descarga `layout.json`, `equipment.json` y `.parquet` de runs solo para leer manifiestos |
| `/no-existe` | `false` (4/4) | `{}` | 0 | `[30] THREE.Clock` + `[28] PCFSoftShadowMap` | Redirige a `/` | Redirige con `<Redirect to="/" />` devolviendo HTTP 200 y cargando 20 recursos |

- **Metadatos SEO observados en `1440×900`:** `hreflangCount = 0` en todas las rutas; `og:locale` permanece en `es_ES` en todas las rutas `/en/*`; `<title>` es idéntico en todo un idioma (`documentTitle`).
- **Avisos WebGL upstream:** los `[30] THREE.Clock` y `[28] PCFSoftShadowMap` provienen de `@react-three/fiber` / `drei` sobre `three ~0.187.0` (`package.json`); fijar versiones exigiría ADR.

---

## 1.2 Flujos de usuario (E2E)

| Flujo | Resultado | Evidencia observada |
|---|---|---|
| 1. Portada → recorrido → cierre → año (`flows.json` `flow1`) | Parcial | `PageDown` actualiza `?paso=` y `t=` sin llenar historial; «atrás» sale del recorrido. Scroll justo a los `400 ms` tras `PageDown` queda ignorado (`afterScrollImmediate: paso=3`) durante `SCROLL_SETTLE_MS = 1500 ms` (`StoryReel.tsx:18`); esperando `1600 ms` avanza (`afterScrollSettled: paso=4&t=23:45`). `idleWebGl` tras `data-frame-ready="true"` + `1,5 s`: `drawCallsIn3s: 0, clearsIn3s: 0`. |
| 2. Recorrido → comparador `cf=1` (`flows.json` `flow2`) | Pasa | Lecturas, texto y escena cambian a la vez y `?cf=1` aparece en la URL. |
| 3. Recorrido → ficha equipo y directorio (`flows.json` `flow3`) | Falla (S2) | Abrir por clic y listado funciona; `?eq=inexistente` abre sin bloquear. Al pulsar `Escape` en directorio o ficha, el foco cae en `BODY` (`focusAfterDirEsc.tag = "BODY"`, `focusAfterSheetEsc.tag = "BODY"`) porque `PlantView.tsx:337` desmonta `<StoryReel>` y `useDialogFocus.ts:47` comprueba `opener?.isConnected`. |
| 4. Cierre → anexo de red → vuelta (`flows.json` `flow4`) | Pasa (con hallazgo SEO móvil) | Conmutador red fuerte/débil, reproducción y aviso RMS/EMT funcionan. A `<= 768 px` en tab RMS se oculta el `<h1>`. |
| 5. «Hoy» (`live-runs` ok / caído / otro día) (`flows.json` `flow5` + `edges.json`) | Falla (S1) | Con `live-runs` ok y `?day=extreme` funciona; sin `?day=`, ante 404 o aborto (`7a`, `7b`) cae en silencio a `"extreme"` con `fellBack: false` (`ControlRoomView.tsx:250`) y descarga 2 runs en el arranque sano. |
| 6. «El año» (`flows.json` `flow6`) | Pasa | `?tab=anual`, matriz de dimensionado, precio capturado y variabilidad interanual operan sin errores; `YearView.tsx` descarga assets 3D innecesarios. |
| 7. «Cómo está hecho» (`flows.json` `flow7`) | Pasa | Buscador del registro con sin resultados, acentos, mayúsculas y `% < "` no rompe; anclas `#hiw-day`/`#hiw-validation` y bibliografía operan. |
| 8. Cambio de idioma (`flows.json` `flow8`) | Falla (S2) | Mantiene ruta y gran parte de query, pero `TopBar.tsx:38` pierde `#hash` (`/como-esta-hecho#hiw-validation` → `/en/como-esta-hecho`) y `ControlRoomView.tsx:112` omite `day=extreme` al normalizar `?t=00:00`. |
| 9. Enlaces heredados `?cap=0..6` (`flows.json` `flow9`) | Pasa | Reescribe correctamente según `tour.spec.ts`. |

---

## 1.3 Casos borde de datos y red

| Caso (`edges.json`) | Resultado observado | Causa verificada |
|---|---|---|
| `1a_year_404_historico`, `2_capture_404_historico`, `3_sensitivity_404_historico`, `5a_bad_schema_year` | Error visible `.run-error`, pero `console.error(err)` + stack trace en consola y sin botón de recarga/inicio | [`YearView.tsx:456-470`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/year/YearView.tsx#L456-L470) |
| `7a_live_404`, `7b_live_abort` | Sin `?day=`, la vista pasa a `day="extreme"` con `fellBack=false` y no informa del fallo de `live-runs` | [`ControlRoomView.tsx:250`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/control-room/ControlRoomView.tsx#L250) |
| `7c_live_slow_20s` | Permanece en `data-cr-status="loading"` (sin cabecera ni aviso) al menos 6–20 s por falta de timeout | 0/18 `fetch(` en `src/data/*.ts` usan `AbortController`; [`live.ts:92-96`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/data/live.ts#L92-L96) |
| `8a_redata_abort`, `8b_redata_429` | Degrada bien: `activeDay="today"`, `crStatus="ready"`, `redataNote="Demanda de Red Eléctrica no disponible ahora"` | [`TrendCharts.tsx:487`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/control-room/TrendCharts.tsx#L487) |
| `11a` (`/planta?paso=99&t=99:99&eq=%3Cscript%3E&cf=2`), `11c` (`/historico?tab=invalido`) | La lógica ignora valores inválidos sin romper, pero la URL queda sin normalizar | [`urlState.ts`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/story/urlState.ts), [`YearView.tsx:404-437`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/year/YearView.tsx#L404-L437) |
| DST (`92` / `100` cuartos) | Parsers preparan `N` dinámico; falta prueba unitaria explícita de 92 y 100 pasos | [`timelineProfile.ts:114-127`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/story/timelineProfile.ts#L114-L127), [`run.ts:389-396`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/data/run.ts#L389-L396) |
| Calidad vídeo / contexto perdido WebGL | No se queda en blanco; `VideoFallback` previsto | Revisado en flujo de respaldo |

---

## 1.4 Interfaz, responsive, contraste y limpieza

- **Estados interactivos (`global.css`):** los 8 grupos (comparador, marcas de gráfica, «Reproducir», pestañas topbar, botones de ficha, pestañas «El año», buscador registro, enlaces de fuentes) tienen reglas `:hover`, `:focus-visible` y `:disabled`, pero **0 reglas `:active` en todo `global.css`** (`interactive_state_rules.active: []`).
- **Desbordamiento y truncado:**
  - `1280×720` en `/planta?paso=cierre`: `.story-section[data-chapter-id="5"]` mide `scrollHeight = 605 px` frente a `reelClientHeight = 495 px`, cortando el CTA «Ver el año completo» por la mitad (`768×1024`: `799 === 799`).
  - `390×844` en `/planta?anexo=red`: `.ruler__event-caption` truncado con `...` (`"Frecuencia del sistema: grid-forming (continua) y grid-following (d..."`).
- **Zonas táctiles `< 44 px` en `390×844`:** el tour cumple en zonas de pulgar (`timeline__play` `44 px`, `ruler__mark` `44 px`, `story__compare >= 44 px`), pero fuera de él miden `< 44 px`: `.event-mobile-tabs__btn` (`36 px`), `.event-mode-btn` (`36 px`), `.cr-prio-filter__btn` (`36 px`), `.cr-day-tab` (`38 px`), `.history-tab` (`40 px`), `.year-btn` (`36 px`), `.hiw-pill` (`32 px`), `.timeline__play` en `/operacion` y anexo (`36 px`), y `.topbar__tab`/`.topbar__lang` (`40 px` sujeto al techo T19 de barra).
- **Contraste AA (`css_contrast_audit.json`):**
  - `.story-section` inactiva (`opacity: 0.6`, `global.css:4317`): `textSecondary` cae a `4,37:1` sobre `bg` y `4,13:1` sobre `surface` (`< 4,5:1`).
  - Borde derecho del velo Tono A (`rgba(21,25,28,0.6)`, `global.css:522`): `textSecondary` baja a `3,53:1` sobre horizonte diurno (`#C2CDD7`) y `2,92:1` (`textPrimary` `4,47:1`) sobre contenedor claro `#ECEBE9` (*requiere pregunta al autor por `DESIGN.md §6`*).
  - `controlRoomNormal` (`#899096`) sobre `raised` da `4,12:1` (`< 4,5:1` si se usa en texto pequeño).
- **Tokens CSS:** ~290 valores `px` literales en `global.css` fuera de `--space-*`/`--fs-*` (p. ej. `4px`×69, `8px`×59, `12px`×14, `16px`×6, `24px`×4, `32px`×2).
- **Código muerto e i18n (`i18n_audit.json`, `code_perf_dst.txt`):** `useLiveToday.ts` sin importadores; `observedUntil` (`live.ts:139`) solo usado en tests; 11 claves de i18n sin referencia (`crDayExtreme`, `crDayObserved`, `crDayScheduled`, `crDayToday`, `crDayUnavailable`, `eventCursorLabel`, `eventModeHeading`, `eventModeSwitchLabel`, `hiwColCites`, `sldBessTotal`, `yearMonthsTitle`); 4 clases CSS huérfanas (`.cr-ems__rev-cell`, `.cr-strip__model`, `.cr-trend--empty`, `.story__number`); 1 clave sin traducir (`hiwColVerified: "Verif."` en ES y EN).

---

## 1.5 Rendimiento y presupuesto

| Métrica / Recurso | Medida actual | Límite / Referencia | Observación |
|---|---|---|---|
| Bundle inicial gzip (`budget.json`) | `462,9 kB` | `<= 475 kB` | Margen estrecho (`12,1 kB`); `index-*.js` pesa `831,26 kB` raw / `271,34 kB` gzip |
| Total JS+CSS gzip (`budget.json`) | `526,1 kB` | `<= 540 kB` | Margen `13,9 kB` |
| Fuentes `.woff2` (`budget.json`) | `88,0 kB` | `<= 120 kB` | Falta `<link rel="preload" as="font">` en `index.html` para `archivo-latin-wdth-normal-*.woff2` (`90,1 kB`) |
| `substation-ais.glb` | `849 452 B` | `53 %` de `1 597 592 B` (11 GLBs) | Frente a `31 776 B` de `substation-gis.glb` (malla de aisladores/cilindros) |
| Descargas innecesarias en vistas no-3D | `layout.json` (`13,8 kB`) + `equipment.json` (`39,8 kB`) | No usados en `/operacion`, `/historico`, `/como-esta-hecho` | Causado por `useSceneData.load()` (`sceneData.ts:28`); además `.parquet` en `/como-esta-hecho` (`44,8 kB` + `63,6 kB`) y `year.json` (`62,2 kB`) en anexo de red |
| `idleWebGl` (`frameloop="demand"`) | `drawCallsIn3s: 0`, `clearsIn3s: 0` | `0` en reposo | Verificado tras `data-frame-ready="true"` + `1,5 s`; queda pendiente perfilar CPU móvil 4× + Fast 4G (`< 6 s`) y tirón `383 ms` en paso `3→4` en Bloque D |

---

## Tabla maestra de hallazgos

| id | área | ruta | tamaño | severidad | evidencia | causa (`archivo:línea`) | corrección propuesta | prueba que la fijará |
|---|---|---|---|---|---|---|---|---|
| `A-01` | Robustez | Todas | Todos | **S1** | Sin ningún `ErrorBoundary`; fallo en `PlantScene` o ruta perezosa deja pantalla en blanco sin aviso ficticio | [`App.tsx:16-85`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/App.tsx#L16-L85), [`PlantView.tsx:272-304`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/PlantView.tsx#L272-L304) | Añadir `ErrorBoundary` propio en raíz, vistas perezosas y escena (`VideoFallback`/aviso + aviso ficticio) | `resilience.spec.ts` forzando error de render en escena/vista |
| `A-02` | Robustez/SEO | `/no-existe` | Todos | **S2** | Devuelve HTTP 200, redirige a `/` y carga 20 recursos en lugar de 404 real con `noindex` | [`App.tsx:81-83`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/App.tsx#L81-L83), [`vercel.json:3`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/vercel.json#L3) | Vista `NotFound` (`noindex`), `public/404.html` y reescrituras explícitas en `vercel.json` | `seo.spec.ts` + `curl -I /no-existe` (`404`) |
| `A-03` | Robustez | `/operacion` | Todos | **S1** | `edges.json` `7a`/`7b`: sin `?day=`, ante 404/aborto cae en silencio a `extreme` con `fellBack=false` | [`ControlRoomView.tsx:250`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/control-room/ControlRoomView.tsx#L250) | Mostrar aviso explícito de caída de `live-runs` y último dato disponible cuando falle sin `?day=` | `resilience.spec.ts` con `live-runs` 404 y `abort()` |
| `A-04` | Robustez | `/operacion` y `src/data/*` | Todos | **S1** | `edges.json` `7c_live_slow_20s`: bloqueado en `loading` ≥6–20 s; 0/18 `fetch(` usan timeout ni reintento | [`live.ts:92-96`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/data/live.ts#L92-L96), [`ControlRoomView.tsx:169-207`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/control-room/ControlRoomView.tsx#L169-L207) | Capa `fetchWithResilience` (`AbortController`, timeout, backoff en red/5xx, dedup por URL) + `status` por store | `resilience.spec.ts` simulando respuesta `20 s` y caída 5xx |
| `A-05` | Rendimiento/Datos | `/operacion` | Todos | **S3** | Arranca descargando `2026-05-26.manifest.json`/`.parquet` antes de cambiar a `today` | [`ControlRoomView.tsx:186-207`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/control-room/ControlRoomView.tsx#L186-L207) | Esperar resolución de `liveState` (si no hay `?day=` explícito) antes de disparar `loadRun` | `resilience.spec.ts` contando peticiones `.parquet` en `/operacion` |
| `A-06` | Robustez/UI | `/planta`, `/operacion`, `/historico`, `/como-esta-hecho` | Todos | **S2** | `.run-error` solo pinta texto; sin botones «Volver a cargar» / «Ir al inicio» ni estados `loading` | [`PlantView.tsx:438-445`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/PlantView.tsx#L438-L445), [`YearView.tsx:557-560`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/year/YearView.tsx#L557-L560) | Componente de estado error/carga compartido con acciones de recuperación | `resilience.spec.ts` verificando acciones en 404 |
| `A-07` | Seguridad/URL | `/planta`, `/historico`, `/como-esta-hecho` | Todos | **S2** | `edges.json` `11a`/`11c`: parámetros inválidos (`paso=99`, `eq=<script>`, `cf=2`, `tab=invalido`) siguen en URL | [`urlState.ts`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/story/urlState.ts), [`YearView.tsx:404-437`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/year/YearView.tsx#L404-L437) | Validar y limpiar/normalizar parámetros fuera de rango con `replaceState`; acotar longitud de `q` | Unit tests en `urlState.test.ts` + `resilience.spec.ts` |
| `A-08` | Robustez | `/historico`, `/planta` | Todos | **S2** | `YearView` llama `console.error(err)` en 404/esquema erróneo (`1a`,`2`,`3`,`5a`); faltan tests DST `92`/`100` | [`YearView.tsx:456-470`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/year/YearView.tsx#L456-L470), [`timelineProfile.ts:114-127`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/story/timelineProfile.ts#L114-L127) | Eliminar `console.error` capturando estado en store y añadir test DST de 92 y 100 cuartos | `resilience.spec.ts` (consola limpia) + vitest DST 92/100 |
| `A-09` | Seguridad/Caché | Global | Todos | **S2** | `vercel.json` sin cabeceras CSP, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `frame-ancestors` ni `Cache-Control` | [`apps/web/vercel.json:1-4`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/vercel.json#L1-L4) | Añadir cabeceras de seguridad (CSP probada antes en `Report-Only`) y políticas de caché `/assets/*` vs datos | `curl -I` sobre preview Vercel + recorrido sin violaciones CSP |
| `A-10` | Limpieza | Código / CSS / i18n | Todos | **S3** | `useLiveToday.ts` sin uso; `observedUntil` sin uso prod; 11 claves i18n muertas; 4 clases CSS huérfanas | [`useLiveToday.ts`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/data/useLiveToday.ts), [`global.css:593,2191,2652,2782`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/global.css#L593) | Eliminar archivos, exportaciones, claves ES/EN y selectores sin uso | `pnpm check` (`noUnusedLocals` + `i18n/index.test.ts`) |
| `A-11` | SEO/HTML | `/`, `/planta`, `/planta?anexo=red` | Todos / `<=768` | **S2** | `h1=0` en `/planta` y `/en/planta`; `main=0` en `/`, `/planta`, anexo; tab RMS móvil oculta único `<h1>` | [`PlantView.tsx:244,358`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/PlantView.tsx#L244), [`StoryPanel.tsx:218`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/story/StoryPanel.tsx#L218) | Envolver contenido principal con `<main>` y renderizar un único `<h1>` visible/sr-only siempre montado | `seo.spec.ts` comprobando `h1 === 1` y `main === 1` por ruta/tamaño |
| `A-12` | SEO | Todas | Todos | **S2** | `<title>` único global, falta `meta[description]`/`og:*` por ruta, `og:locale` fijo en `es_ES`, `hreflangCount=0` | [`i18n/index.ts:34-51`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/i18n/index.ts#L34-L51) | Ampliar `useDocumentLocale` con metadatos por ruta e idioma (`canonical`, `hreflang`, `og:*`, `description`) | `seo.spec.ts` en todas las rutas ES y EN |
| `A-13` | SEO | Global | Todos | **S3** | Faltan `public/robots.txt`, `public/sitemap.xml` y `apple-touch-icon` (`180×180`) + `theme-color` | [`apps/web/index.html`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/index.html) | Añadir generador `scripts/gen-sitemap.mjs` en `build`, `robots.txt` y `apple-touch-icon` | Validación XML de `sitemap.xml` + `curl -I` |
| `A-14` | Rendimiento | `/operacion`, `/historico`, `/como-esta-hecho`, `?anexo=red` | Todos | **S2** | Descargan `layout.json` (`13,8 kB`) + `equipment.json` (`39,8 kB`); `/como-esta-hecho` baja `.parquet`; anexo baja `year.json` (`62,2 kB`) | [`sceneData.ts:28`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/data/sceneData.ts#L28), [`PlantView.tsx:96`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/PlantView.tsx#L96), [`YearView.tsx:450-452`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/year/YearView.tsx#L450-L452) | Separar carga de datos sin escena 3D, leer solo manifiestos en bibliografía/registro y compartir `useYearStore` | `prelaunch` / `audit.spec.ts` comprobando peticiones de red por vista |
| `A-15` | Rendimiento | Global / `dist/` | Todos | **S3** | `index-*.js` `831,26 kB` raw / `271,34 kB` gzip; margen inicial `12,1 kB`; falta preload de fuente (`90,1 kB`) | [`index.html`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/index.html), [`vite.config.ts`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/vite.config.ts) | Carga perezosa donde proceda sin subir CLS y `<link rel="preload" as="font">` de primera pantalla | `pnpm check:budget` + LCP ≤ `2,5 s` en `vite preview` |
| `A-16` | Rendimiento | `/`, `/planta` | Todos | **S3** | `substation-ais.glb` pesa `849 452 B` (53 % del total de 11 GLBs = `1 597 592 B`) vs `31 776 B` GIS | [`assets-src/generators/build.ts`](file:///c:/Users/aphmo/dev/central-fv-bess/assets-src/generators/build.ts) | Simplificar segmentos/malla del generador AIS dentro de las capacidades actuales del cargador | Verificación visual + tamaño `.glb` reducido en `dist/` |
| `A-17` | UI/Responsive | `/planta?paso=cierre` | `1280×720` | **S2** | `scrollHeight = 605 px > reelClientHeight = 495 px`: corta CTA «Ver el año completo» y oculta enlaces inferiores | [`global.css`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/global.css), [`StoryPanel.tsx`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/story/StoryPanel.tsx) | Ajustar espaciado vertical en alturas bajas (`<= 760 px`) con tokens para que la sección quepa completa | `audit.spec.ts` comprobando `scrollHeight <= clientHeight` en `1280×720` |
| `A-18` | UI/Estado | `/como-esta-hecho#...`, `/operacion?day=extreme` | Todos | **S2** | Selector de idioma en `TopBar` pierde `#hash`; `ControlRoomView` omite `day=extreme` al normalizar `?t=` | [`TopBar.tsx:38`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/TopBar.tsx#L38), [`ControlRoomView.tsx:112`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/control-room/ControlRoomView.tsx#L112) | Preservar `location.hash` en cambio de idioma y conservar `day=` explícito al fijar `t=` | `tour.spec.ts` / `resilience.spec.ts` cambio de idioma con hash y `day` |
| `A-19` | UI/Responsive | `/planta?anexo=red` | `390×844` | **S3** | `.ruler__event-caption` truncado con `...` (`"Frecuencia del sistema: grid-forming (continua) y grid-following (d..."`) | [`Timeline.tsx`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/story/Timeline.tsx), [`global.css`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/global.css) | Permitir ajuste de línea (`line-clamp`/envoltura controlada) o texto móvil compacto sin corte brusco | `visual.spec.ts` + aserción e2e sin truncamiento |
| `A-20` | UI/Móvil | `/operacion`, `/historico`, `/como-esta-hecho`, `?anexo=red` | `390×844` | **S3** | Controles interactivos `< 44 px`: `.hiw-pill` (`32 px`), `.event-mode-btn`/`.cr-prio-filter__btn`/`.year-btn`/`.timeline__play` (`36 px`), `.cr-day-tab` (`38 px`), `.history-tab` (`40 px`) | [`global.css`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/global.css) | Subir área táctil `min-height: 44px` en `@media (max-width: 768px)` (respetando techo T19 de topbar) | `audit.spec.ts` midiendo bounding box ≥ `44 px` en controles móviles |
| `A-21` | UI | Global | Todos | **S3** | `0` reglas `:active` en `global.css` para los 8 componentes interactivos | [`global.css`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/global.css) | Añadir estados `:active` coherentes con los tokens | Inspección de reglas CSS + e2e estilos computados |
| `A-22` | UI/Tokens | Global | Todos | **S4** | ~290 valores `px` literales en `global.css` fuera de `--space-*`/`--fs-*` (p. ej. `4px`×69, `8px`×59, `12px`×14) | [`global.css`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/global.css) | Sustituir espaciados y tipografías estándar por tokens `--space-*`/`--fs-*` donde aplique | Revisión de diff sin regresiones visuales |
| `A-23` | Accesibilidad | `/planta` | Todos | **S2** | Al cerrar ficha o directorio con `Escape`, el foco cae en `BODY` porque `<StoryReel>` se desmonta | [`PlantView.tsx:337`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/PlantView.tsx#L337), [`useDialogFocus.ts:47`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/a11y/useDialogFocus.ts#L47) | Mantener `<StoryReel>` montado (oculto con CSS/inert) o resolver el control disparador por ID estable | E2E teclado verificando foco devuelto tras `Escape` |
| `A-24` | Accesibilidad | `/planta` y tokens | Todos | **S2** | `.story-section` inactiva (`opacity: 0.6`) deja `textSecondary` en `4,37:1`/`4,13:1`; borde derecho Tono A (`rgba(21,25,28,0.6)`) deja `3,53:1`/`2,92:1` | [`global.css:522,4317`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/global.css#L522), [`packages/ui-tokens/src/index.ts`](file:///c:/Users/aphmo/dev/central-fv-bess/packages/ui-tokens/src/index.ts) | Subir opacidad o usar color de texto tokenizado ≥ `4,5:1`; consultar Tono A al autor (`DESIGN §6`) | `scripts/check-contrast.mjs` ≥ `4,5:1` texto / `3:1` grande |
| `A-25` | Accesibilidad/UX | `/planta` | Todos | **S3** | Scroll inmediato (`400 ms`) tras `PageDown` queda ignorado durante `SCROLL_SETTLE_MS = 1500 ms` | [`StoryReel.tsx:18,66-69,92-96`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/story/StoryReel.tsx#L18) | Cancelar el bloqueo de asentamiento al detectar interacción real de rueda/táctil del usuario | E2E `PageDown` seguido de wheel/scroll inmediato |
| `A-26` | Textos/i18n | Global | Todos | **S3** | `hiwColVerified: "Verif."` sin traducir al EN; acrónimos `BESS`/`FV`/`POI` en vistas secundarias sin glosario en `DESIGN.md`; errores genéricos | [`es.json:243`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/i18n/es.json#L243), [`en.json:243`](file:///c:/Users/aphmo/dev/central-fv-bess/apps/web/src/i18n/en.json#L243) | Traducir `hiwColVerified` (`"Verified"`/`"Verif."`), fijar glosario ES/EN en `docs/DESIGN.md` y detallar errores | `i18n/index.test.ts` + script/check de claves idénticas |

---

## Verificados en verde (no son fallos)

- **`idleWebGl` (`frameloop="demand"`):** tras esperar `data-frame-ready="true"` y `1,5 s`, `drawCallsIn3s = 0` y `clearsIn3s = 0`.
- **Controles persistentes y valores (`/planta`):** 4 controles (`view-switch`, `how-it-works`, `language`, `timeline`), dentro del límite `<= 5`.
- **Aviso de planta ficticia:** visible en todas las rutas actuales.
- **Duración de reproducción `24 h en 2,4 min`:** coincide exactamente con `PLAYBACK_SPEED = 600` (`95 * 15 * 60 / 600 / 60 = 2,375 min` → `2,4 min`, `PRODUCT.md §5`).
- **REData en fallo (`8a_redata_abort`, `8b_redata_429`):** mantiene `activeDay="today"` y muestra nota degradada sin romper la vista.
- **Desbordamiento horizontal:** `overflowX = false` en las 60 ejecuciones de la matriz.

---

## 1.9 Resumen, bloques y preguntas para el autor

### Recuento por severidad y área

| Severidad | Cantidad | IDs |
|---|---|---|
| **S1 · Crítico** | 3 | `A-01`, `A-03`, `A-04` |
| **S2 · Alto** | 12 | `A-02`, `A-06`, `A-07`, `A-08`, `A-09`, `A-11`, `A-12`, `A-14`, `A-17`, `A-18`, `A-23`, `A-24` |
| **S3 · Medio** | 10 | `A-05`, `A-10`, `A-13`, `A-15`, `A-16`, `A-19`, `A-20`, `A-21`, `A-25`, `A-26` |
| **S4 · Pulido** | 1 | `A-22` |
| **Total** | **26** | |

| Área | Cantidad | IDs |
|---|---|---|
| Robustez y errores | 6 | `A-01`, `A-02`, `A-03`, `A-04`, `A-06`, `A-08` |
| Seguridad, caché y limpieza | 3 | `A-07`, `A-09`, `A-10` |
| SEO y HTML semántico | 3 | `A-11`, `A-12`, `A-13` |
| Rendimiento y recursos | 4 | `A-05`, `A-14`, `A-15`, `A-16` |
| UI, responsive y estados | 6 | `A-17`, `A-18`, `A-19`, `A-20`, `A-21`, `A-22` |
| Accesibilidad y textos | 4 | `A-23`, `A-24`, `A-25`, `A-26` |

### Orden de bloques en Fase 2

1. **Bloque A · Robustez y errores:** `A-01`, `A-02`, `A-03`, `A-04`, `A-06`, `A-07`, `A-08` (+ mejora explícita en aviso REData y test DST `92`/`100`).
2. **Bloque B · Seguridad y limpieza:** `A-09`, `A-10` (+ barrido de secretos en árbol/historial/dist y comprobación CSP en `Report-Only`).
3. **Bloque C · SEO y compartición:** `A-11`, `A-12`, `A-13`.
4. **Bloque D · Rendimiento:** `A-05`, `A-14`, `A-15`, `A-16` (+ perfil móvil CPU 4× Fast 4G `< 6 s` y perfil paso `3→4`).
5. **Bloque E · Interfaz y responsive:** `A-17`, `A-18`, `A-19`, `A-20`, `A-21`, `A-22` (+ regeneración Linux de snapshots).
6. **Bloque F · Accesibilidad y textos:** `A-23`, `A-24`, `A-25`, `A-26` (+ `scripts/check-contrast.mjs`, glosario ES/EN y pruebas de teclado E2E).

### Preguntas para el autor (estado a `2026-12-19`)

1. **Zenodo OAuth (Fase 0 · 0-2) — Resuelta (`2026-12-19`):** webhook de `zenodo.org` activo (`id: 727133100`, evento `release`).
2. **Confirmación de release/tag `v1.2` (Fase 0 · 0-2) — Resuelta (`2026-12-19`):** confirmada por el autor (`«si»`) y publicada en [`v1.2`](https://github.com/Alfonsomongee/central-fv-bess/releases/tag/v1.2) sobre `3e68873be8d2e58bb96dceeffb31118e6df10c5c`, con `vega-dataset-v1.2.zip` (`853 904 B`) adjunto por `dataset-release.yml` (run `50487304552`) y archivada en Zenodo (`Alfonsomongee/central-fv-bess-v1.2.zip`, `12 527 232 B`): DOI de concepto [`10.5281/zenodo.25417452`](https://doi.org/10.5281/zenodo.25417452) y DOI de la versión `v1.2` [`10.5281/zenodo.25417453`](https://doi.org/10.5281/zenodo.25417453) (ambos verificados con `HTTP 302` → `200 OK`). **`6/6` resueltas.**
3. **CAMS ADS (Fase 0 · 0-1) — Resuelta (`2026-12-19`):** licencias aceptadas por el autor en Copernicus ADS y descarga real completada (`4.733` horas con sol, sesgo `−10,616 W/m²`, RMSE `70,356 W/m²`, `r = 0,9745`, ratio anual `0,9731`, `1.814,8` vs `1.865,1 kWh/m²`, `cams-radiation: verified: true`).
4. **AEMET local y GitHub Secret `ENTSOE_API_KEY` (Fase 0 · 0-1) — Resuelta (`2026-12-19`):** descarga real de AEMET completada en local (`4410X` `MÉRIDA`, `364` días, sesgo `+0,081 °C`, RMSE `1,194 °C`, `r = 0,9911`, `aemet-opendata: verified: true`) y `ENTSOE_API_KEY` confirmado en GitHub Secrets (`gh secret list`, junto a `AEMET_API_KEY` y `CAMS_ADS_KEY`).
5. **Velo Tono A vs contraste AA (`A-24`, `DESIGN.md §6`) — Resuelta (`2026-12-19`):** decisión del autor mantener el velo actual sin cambios.
6. **CSP y dominios externos (`A-09`) — Resuelta (`2026-12-19`):** decisión del autor dejar `https://web-ekwi.vercel.app` y la CSP actual por ahora.

---

## Comparativa antes / después (Fase 3 · `main` `d7ac008`)

| Métrica | Antes (Fase 1 · `71b991c`) | Después (Fase 3 · `d7ac008`) |
|---|---|---|
| Errores de consola / página / red (`15×4`) | `0` base; `console.error` en 404/esquema de `/historico` | **`0 / 60`** (`consoleErrors = 0`, `pageErrors = 0`, `requestFailed = 0`, `httpErrors = 0`) |
| Desbordamiento horizontal (`15×4`) | `0 / 60` (`1280×720` cierre cortaba `605 > 495`) | **`0 / 60`**; cierre `1280×720` **`495 / 495`** y `768×1024` **`799 / 799`** (`ctaVisibleInsideReel: true`) |
| Máximo CLS en la matriz `15×4` | `> 0` sin acotar | **`0,018`** (`<= 0,1` en `60/60`; `0,0` en `/`, `/planta`, `/en`, `/en/planta`) |
| Semántica HTML y aviso ficticio (`15×4`) | `h1=0` en `/planta`, `main=0` en `/` y `/planta`, `hreflang=0` | **`h1 = 1` (`60/60`), `main = 1` (`60/60`), aviso ficticio `60/60`**, `hreflang` bidireccional + `sitemap.xml` (`10` URL) |
| Presupuesto gzip inicial / total / fuentes | `462,9 / 526,1 / 88,0 kB` | **`172,1 / 475 kB`** inicial, **`527,9 / 540 kB`** todas las rutas, **`88,0 / 120 kB`** `.woff2` precargada en `<head>` (`substation-ais.glb` `−48,5 %`, 11 GLB `−36,1 %`) |
| Petición `404` real y cabeceras en `/no-existe` | HTTP `200` + redirect `/` sin cabeceras de seguridad | **`HTTP/1.1 404 Not Found`** (`public/404.html`, `noindex`, enlaces `46 px` en móvil) + CSP, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options: DENY` |
| Contraste WCAG AA (`check-contrast.mjs`) | `.story-section` inactiva `< 4,5:1` | **`57 / 57`** pares en verde (`.story-section` inactiva a `opacity: 0.78`; Tono A en pregunta #5) |
| Foco devuelto tras `Escape` en ficha/directorio | `BODY` (perdido) | **Devuelve al disparador exacto** o `.story__title` activo (`a11y-keyboard.spec.ts` `9/9`) |
| Regla móvil y zonas táctiles en `390×844` | 9 selectores `< 44 px`; `Mediodía` invadía 3D; `23:45` y `12`/`14:00` colisionaban | **`>= 44 px` en todos los controles fuera de topbar** (incluida `404.html`), `Mediodía` dentro de `.hud--tour`, `23:45` acotado (`data-edge="end"`) y sin colisión `12`/`14:00` (`ui-responsive.spec.ts` `11/11`) |

---

## Estado de cierre por hallazgo y verificaciones finales (Fase 3)

- **Bloque A (PR `#135`, `472d0de`):** cierra `A-01`, `A-02`, `A-03`, `A-04`, `A-06`, `A-08` (`ErrorBoundary`, `404.html` + `NotFoundView`, `http.ts` con timeout/backoff/dedup, estados degradados explícitos en `/operacion` y REData, pruebas DST `92`/`100`, `e2e/resilience.spec.ts`).
- **Bloque B (PR `#136`, `24915ca`):** cierra `A-07`, `A-09`, `A-10` (CSP + cabeceras de seguridad + caché en `apps/web/vercel.json`, `docs/ARCHITECTURE.md` §8.1, normalización estricta de URL, barrido limpio de secretos, limpieza de código muerto/CSS/i18n).
- **Bloque C (PR `#137`, `1a4a250`):** cierra `A-11`, `A-12`, `A-13` (metadatos SEO por ruta/idioma, `canonical`/`hreflang`/`og:*`, `gen-sitemap.mjs`, `robots.txt`, `sitemap.xml`, `apple-touch-icon.png`, `<main>` y único `<h1>` por vista, `e2e/seo.spec.ts`).
- **Bloque D (PR `#138`, `3eb909d`):** cierra `A-05`, `A-14`, `A-15`, `A-16` (`loadRegistryOnly`, manifiestos sin `.parquet`, `year.json` solo en balance/cierre, carga perezosa + precarga `.woff2`, selectores estrechos, `SkyDome` sin recompilar sombra al anochecer `60 fps`, optimización GLB `−36,1 %`, `e2e/perf.spec.ts`, móvil 4× CPU + Fast 4G `< 6 s`: `/` `3,27 s`, `/planta` `2,83 s`).
- **Bloque E (PR `#139`, `cad6606`):** cierra `A-17`, `A-19`, `A-20`, `A-21`, `A-22` (cierre `1280×720` completo, envoltura móvil en anexo, mínimos táctiles `44 px`, estados `:active`, 138 tokens de espaciado, reserva de huecos, `e2e/ui-responsive.spec.ts`, capturas Linux regeneradas).
- **Bloque F (PR `#140`, `5515eef`):** cierra `A-18`, `A-23`, `A-24`, `A-25`, `A-26` (continuidad de `#hash` y `day=` entre ES↔EN, restauración de foco tras `Escape`, `check-contrast.mjs` `57/57`, cancelación inmediata de bloqueo por `wheel`, ARIA en uPlot, glosario ES/EN en `DESIGN.md` §7.1, `Verified` en EN, `e2e/a11y-keyboard.spec.ts`).
- **Correcciones de revisión Fase 3 (PR `#141`, `d7ac008`):**
  - `independent-reviewer` (sin contexto del autor, `71b991c..main`): **`0` S1, `0` S2**; corrigió los `2` S3 menores (`otherLocalePath` frente a barras iniciales repetidas en `i18n/index.ts` y foco `.skip-directory` en `PlantView.tsx`).
  - `design-critic` (sobre capturas de producción `5515eef`):
    - el supuesto `S1` de franja negra sobre la escena 3D en escritorio y portada quedó **descartado en producción** mediante comprobación directa con Chromium Windows `headless: false` sobre `https://web-ekwi.vercel.app/` (`/` y `/planta?paso=2` rinden sin franja alguna, igual que los snapshots Linux de CI; la franja es exclusiva del compositor software `chromium-headless-shell` en Windows);
    - los `2` `S2` reales en móvil (`Mediodía` sobresaliendo sobre el 3D en `.hud--tour .ruler__marks` y recorte/colisión de `23:45` y `12`/`14:00` en la regla móvil) y el `S3` de botones `< 44 px` en móvil de `public/404.html` quedaron **corregidos y verificados en vivo** en `https://web-ekwi.vercel.app/` con snapshots Linux (`cierre-*` y `paso-4-*`) regenerados y `7/7` checks CI en verde;
    - observaciones menores `S3`/`S4` anotadas para futura iteración sin bloquear ni reabrir ADRs vigentes: altura total de `.hud` frente al límite de `120 px` para la barra `.timeline` (`tour.spec.ts`), ausencia de escala Y en las barras SVG mensuales de `/historico`, uso de `·` y siglas `PV` heredadas en prosa EN, etiqueta `24 h en 2,4 min` coherente con `PLAYBACK_SPEED = 600`, y separador `‖` / frecuencia a 2 decimales en el anexo móvil.

### Evidencia de producción (`https://web-ekwi.vercel.app/`, commit `d7ac008`)

- `curl -sI /` → `HTTP/1.1 200 OK` (CSP, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options: DENY`).
- `curl -sI /planta` → `HTTP/1.1 200 OK`.
- `curl -sI /no-existe` → `HTTP/1.1 404 Not Found` (`public/404.html`, regla `@media (max-width: 768px) { nav a { min-height: 44px; } }` verificada en vivo con altura `46 px`).
- `curl -sI /robots.txt` → `HTTP/1.1 200 OK` (`Sitemap: https://web-ekwi.vercel.app/sitemap.xml`).
- `curl -sI /sitemap.xml` → `HTTP/1.1 200 OK` (`application/xml`, `10` URL canónicas ES/EN).
- `curl -sI /og.png` → `HTTP/1.1 200 OK` (`image/png`, `497 151 B`, dimensiones PNG reales `1200×627`).
- Capturas en vivo (`desktop-03-planta-cierre` con `headless: false`, `mobile-02-planta-paso2`, `mobile-03-planta-cierre`, `mobile-08-404`): cero franja negra, cero recortes ni desbordamientos y aviso de planta ficticia visible en todas.
