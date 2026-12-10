# Auditoría pre-lanzamiento y hoja de ruta — Vega del Guadiana

> **Licencia:** CC BY 4.0 · **Fecha de auditoría:** 2026-12-09 · **Commit base auditado:** `main` (`d4e0688`)  
> **Alcance:** Auditoría técnica, visual, funcional y documental del repositorio completo (`apps/web/`, `engine/vega/`, `assets-src/`, `data/`, `scripts/`, `.github/workflows/` y capturas de referencia Linux en `apps/web/e2e/__snapshots__/`) previa al lanzamiento público en LinkedIn.

---

## 0. Estado real de partida en `main` (`d4e0688`)

Antes de ejecutar cualquier tarea, el agente debe tener claro qué está **ya construido y verificado en CI (`7/7`)** y qué **brechas reales siguen abiertas**:

| Área | Estado real en `main` (`d4e0688`) | Brechas reales abiertas |
|---|---|---|
| Activos 3D de Capa 2 (`assets-src/`) | **Construidos (11 `.glb`)**: `tracker-1p`, `tracker-pile`, `bess-container`, `bess-cutaway`, `bess-skid`, `mv-station`, `tr-30-220`, `substation-ais`, `substation-gis`, `ohl-tower-220kv`, `meteo-station`. Todos pasan `gltf-validator` con 0 errores. | Moteado repetitivo en el suelo de dehesa, niebla de horizonte insuficiente, detalles de obra civil (`DESIGN §6`), `frameloop="demand"` roto en reposo por `EnergyFlows` y capas eléctricas siempre encendidas. |
| `/sala-de-control` (ISA-101) | **Construida**: unifilar IEC 60617 generado desde `data/topology/plant.yaml`, 4 tendencias `uPlot`, lista ISA-18.2 (31 eventos) y sincronización horaria. | Deslizante genérico HTML, solo 2 filas visibles en eventos sin scroll (`1400 px`), sin sombreado neutro del recorte FV en la tendencia 2. |
| `/como-esta-hecho` | **Construida**: metadatos en vivo, 12 ADRs, tabla contrafactual, resumen de validación y registro buscable (`242` claves: `45` verificadas, `80` ilustrativas). | Enlace a `MODEL_CARD.md` al final de la página (requiere scroll), falta tabla numérica de validación con descomposición exacta del `+4,3 %` frente a PVGIS y acceso directo desde Cap. 5/6. |
| Capítulo 6 · Dinámica RMS (ANDES) | **Plan A operativo y validado** en Windows y Linux CI (`andes 2.0.0`, `REGF2` vs `REGCP1 + REECA1`, 6 pruebas `VALIDATION §2.4`, paso a la mitad `0,00017 %`). **No hace falta activar el Plan B.** | Saturación visual de subrayados punteados (>15 cifras), doble deslizador y doble botón `Reproducir` respecto al pie de `/planta`, sin hito visual del Cap. 6 en la línea de tiempo. |
| Ficha de equipo y accesibilidad | **Parcialmente cerrada**: `codeLabels.{es,en}.json` traduce los códigos del registro (`gfm_vsm`, `1p_single_axis_ns_backtracking`…); `EquipmentDirectory.tsx` ofrece directorio de 52 equipos por teclado; aviso `sheetScopePlant` presente. | `MAX_SHEET_FACTS = 5` corta la 6.ª clave en bloques BESS (`bess.control_mode_code` = grid-forming) y FV (`pv.mv_station_trafo_vector_group_code`); `MET-STATION` tiene `spec_refs: []`; baja descubribilidad del directorio; sin `aria-modal` ni retorno de foco; `camera_preset: null` en los 52 equipos. |
| Vídeo 4:5 y Open Graph | **Pipeline base existente** en `scripts/render-video.mjs`. | El vídeo 4:5 son **8 capturas estáticas** en bucle (`ffmpeg -loop 1`), `og.png` tiene encuadre lejano grisáceo (no amanecer en backtracking, `DESIGN §9`) y `og:image` usa ruta relativa (`/og.png`). |
| Actualización automática `D-1` | **No implementada.** | `engine/vega/data/weather.py` usa `archive-api.open-meteo.com` (ERA5, ~5 días de retraso), incompatible con `D-1` directo. |

### Invariantes y restricciones del repositorio que NO se pueden romper

1. **Presupuesto de controles persistentes (`PRODUCT §3`, testado en `apps/web/e2e/visual.spec.ts:79-100`)**: en `/planta?cap=3` deben existir exactamente `5` grupos `[data-control]` visibles: `["view-switch", "how-it-works", "language", "chapters", "timeline"]`, y `≤ 5` valores en `.values__item`. Todo elemento interactivo visible fuera de `.sheet`, `.directory`, `.event-panel` o `.glossary-term` debe pertenecer a uno de esos 5 grupos.
2. **Cero literales de dominio (`scripts/check-no-domain-literals.mjs`)**: escanea `.ts`, `.tsx` y `.json` en `apps/web/src/`, **incluidos comentarios JSX `{/* ... */}`**. Nunca escribir magnitudes (`120 MW`, `220 kV`, `30 kV`, etc.) en código ni comentarios JSX.
3. **Presupuesto de descarga y rendimiento (`apps/web/budget.json`, ADR 0012)**: `≤ 475 kB` JS+CSS gzip (actual: `456,6 kB`), `≤ 120 kB` fuentes `woff2` (actual: `98,2 kB`), `60 fps` en escritorio (`pnpm --filter @vega/web test:fps`).
4. **Honestidad pública (`CLAUDE.md` regla 5)**: disclaimer «planta ficticia» siempre visible; contrafactuales etiquetados; alcance **RMS (nunca EMT)** explícito; cero marcas comerciales; todos los colores en `@vega/ui-tokens`.
5. **Entorno Windows sin admin + Smart App Control (`CLAUDE.md`, `docs/HANDOFF.md §3`)**: herramientas Python siempre como módulo (`python -m vega|pytest|mypy|ruff`), `mypy` fijado en `1.18` (ejecutar desde `engine/`), `scipy >=1.16,<1.17`, Vite 7 WASM, usar `pnpm.cmd` en PowerShell.
6. **Flujo Git (`docs/HANDOFF.md §2`)**: nunca push directo a `main` ni `--force`; un PR por bloque temático (nunca mezclar física y estética en el mismo commit); actualizar snapshots Linux vía `.github/workflows/update-visual-snapshots.yml` antes de fusionar cambios visuales.

---

## Fase 1 · Auditoría crítica de lo existente

### 1.1 Rastros de estética genérica (*AI slop*), desvíos de `DESIGN.md` y fallos verificados

1. **Deslizante HTML nativo sin diseño** (`apps/web/src/story/Timeline.tsx:63-75`, `apps/web/src/story/EventChartPanel.tsx:349-361`):
   - Tanto la línea temporal principal como el panel del Cap. 6 renderizan un `<input type="range">` estándar del navegador (`accent-color: var(--color-text)`) con bola blanca genérica sobre carril gris.
   - En `Timeline.tsx`, los marcadores `1 2 3 4 5` bajo la pista tienen `pointer-events: none` (`apps/web/src/global.css:305`), carecen de nombre y no muestran ningún contexto de generación ni precio.
2. **Bloque `.story` percibido como caja flotante opaca** (`apps/web/src/global.css:133-143`, capturas `cap-2-scene.png` y `cap-3-scene.png`):
   - `DESIGN §0` exige «un velo oscuro suave para legibilidad (no una tarjeta)». El rectángulo recortado con `rgba(16, 18, 20, 0,84)` sobre el cielo luminoso se lee como una tarjeta oscura convencional.
3. **Saturación de subrayados punteados en Capítulo 6** (`cap-6-scene.png`, `apps/web/src/story/EventChartPanel.tsx:184-190, 273-299`):
   - Más de 15 cifras seguidas llevan `.figure--illustrative` entre el relato y el panel derecho. Al subrayar cada lectura instantánea repetida, el recurso pierde valor semántico, parece ruido visual y compite con los subrayados sólidos del glosario y los enlaces `fuente`.
4. **Cifras del HUD sin contexto de rango ni estado** (`apps/web/src/story/StoryValues.tsx:17-23`, desvío respecto a `DESIGN §4`):
   - `FV 96,0 MW` (Cap. 3) no muestra referencia frente a `120,0 MW` AC disponibles ni los `24,0 MW` recortados por mercado.
   - `BESS −96,0 MW · 69 %` carece de barra de rango fina de SoC `[5–95 %]` y de etiqueta breve de sentido (`carga` / `descarga`) para lectores no ingenieros.
   - `POI −2,6 / 120 MW` en Cap. 3 (`cap-3-scene.png`) contradice a primera vista el relato («no conviene verter a la red»): es la importación de pérdidas y servicios auxiliares (`2,6 MW`, `docs/OPEN_QUESTIONS.md:23`), sin explicación visible en la UI.
5. **Ruptura tipográfica de paréntesis huérfano en Cap. 5** (`cap-5-scene.png`, `apps/web/src/glossary/GlossaryText.tsx:35`):
   - Se corta la línea en `sin batería (` / `contrafactual)` porque `\u2060` al final de un `<span>` no bloquea el salto de línea antes del `<button class="glossary-term">`. Debe envolverse la puntuación contigua + botón en un contenedor con `white-space: nowrap`.
6. **`frameloop="demand"` roto en reposo y capas eléctricas siempre visibles** (`apps/web/src/scene/EnergyFlows.tsx:476-478`):
   - `EnergyFlows` ejecuta `invalidate()` en cada `useFrame` mientras `pvFrac > 0,02 || bessFrac > 0,02 || poiFrac > 0,02` (`06:30–23:30` local), anulando `frameloop="demand"` incluso con la reproducción en pausa y sin interacción del usuario.
   - Las tuberías de `30 kV` y `220 kV` están siempre montadas y visibles (incluso en `/` y al atardecer en `cap-4-scene.png`, donde `col = mix(col, vec3(0.95, 0.97, 1.0), pulse * 0.38 * uActivity)` les da un aire ligeramente neón), contradiciendo `DESIGN §2.3` y `PRODUCT §3.3`.
7. **Defectos visuales y de higiene técnica en la escena 3D**:
   - **Moteado repetitivo en el terreno** (`apps/web/src/scene/textures.ts:80-98, 190`): repetir `90 × 90` un mosaico de 160 círculos radiales en `soilMap` genera un patrón punteado artificial evidente en `intro-scene.png` y `cap-4-scene.png`.
   - **Niebla demasiado débil y borde duro de soleras** (`apps/web/src/scene/SkyDome.tsx:233-236`, `apps/web/src/scene/SiteAndEquipment.tsx:165-200`): `fogObj.density = 0,00013` deja un borde duro en `HorizonRing` y las soleras de grava cortan el suelo en rectángulo sin bordillo ni drenaje.
   - **Literales de color y GC en `useFrame`** (`apps/web/src/scene/SkyDome.tsx:230-233, 276`): `#BFC8CF` y `#DCE6F2` están fuera de `@vega/ui-tokens`, y `new Color("#BFC8CF")` se asigna en cada frame con `el < 14°`.
   - **Draw calls innecesarios y limpieza de geometrías** (`apps/web/src/scene/SiteAndEquipment.tsx:254-263, 411-490`): cada vano de catenaria y cada raíl del vallado crea un `<mesh>` independiente (~33 draw calls evitables fusionando geometrías) sin `dispose()` al desmontar.
   - **Capítulo 5 casi a oscuras** (`cap-5-scene.png`): a las `23:45` la planta es casi invisible salvo un foco puntual en `TR-30-220`.
8. **Colisión en móvil y espacio insuficiente en eventos de `/sala-de-control`**:
   - En `@media (max-width: 767px)` (`apps/web/src/global.css:1777-1797`), `.topbar` pasa a `height: auto; flex-wrap: wrap` (~`64–72 px` en `375 px`), pero `.story` mantiene `top: calc(var(--topbar-h) + var(--space-3))` (`64 px`), causando solape vertical.
   - En `/sala-de-control` (`control-room-1400.png`), `.sld__svg` (`max-height: 396 px`) deja solo **2 filas visibles** de los 31 eventos ISA-18.2 sin hacer scroll.
9. **Escaparate de lanzamiento (LinkedIn y GitHub)**:
   - `apps/web/index.html:18, 27` usa ruta relativa `/og.png` en `og:image` y `twitter:image` (el rastreador de LinkedIn exige URL absoluta `https://...` y `og:url`) y `favicon` vacío (`data:,`).
   - `apps/web/public/og.png` se genera desde `cap=3&t=09:00` en plano lejano grisáceo, en lugar del encuadre al amanecer en backtracking especificado en `DESIGN §9`.
   - `README.md` tiene solo 32 líneas sin capturas, enlace en vivo, tabla de validación ni guía de reproducción.

---

### 1.2 Rediseño del deslizante temporal / selector de eventos del día

**Diagnóstico de `apps/web/src/story/Timeline.tsx`:**
- El usuario arrastra a ciegas: no se ven el arco solar, la ventana de precios negativos (`12:00–16:00`) ni el pico vespertino (`167,20 €/MWh`).
- Las marcas `1–5` no son clicables y carecen de etiqueta.
- El Capítulo 6 (`El evento`) queda fuera de la línea temporal (cursor congelado en `4` / `22:00`, marcas atenuadas y controles `Reproducir` duplicados entre pie y panel derecho).

**Tres alternativas de rediseño (todas respetando los `5` grupos `[data-control]` de `PRODUCT §3`):**

1. **Alternativa A · Regla cronológica con micro-perfil sincronizado *(Recomendada)***:
   - Pista SVG personalizada (`36–40 px` de alto) dentro de `data-control="timeline"` con el `<input type="range">` accesible superpuesto con `opacity: 0` (conserva navegación por teclado y lector de pantalla).
   - Fondo de pista: silueta de potencia FV disponible/generada (área neutra sutil), banda base con trama fina en cuartos con `precio ≤ 0 €/MWh` y curva escalonada de `1 px` del precio OMIE.
   - Aguja vertical de `1 px` con remate rectangular y hora local anclada al arrastrar; ticks horarios (`00 · 06 · 12 · 18 · 24`).
   - Hitos `1–5` clicables integrados en `data-control="chapters"`, más separador de eje temporal (`‖`) y botón `6 · RMS` que conmuta la propia pista al perfil de frecuencia `0–12 s` del evento (eliminando el slider/play duplicado de `EventChartPanel.tsx`).
2. **Alternativa B · Regla vernier de plano de ingeniería**:
   - Carril fino (`2 px`) con graduación mayor cada 2 h y menor cada 15 min, cursor rectangular (`3 × 14 px`) y pestañas compactas de capítulo encima (`1 Noche · 2 Amanecer · 3 Mediodía · 4 Tarde · 5 Balance · 6 RMS`). Máxima sobriedad, pero menos inmediata para localizar visualmente las horas negativas.
3. **Alternativa C · Banda de regímenes operativos (ISA-101)**:
   - Barra segmentada por régimen dominante (`Reposo · Rampa FV · Precio ≤ 0 / Carga BESS · Descarga punta · Balance`) con luminancia/trama diferenciada y marcas de consigna del PPC. Fuerte coherencia con `/sala-de-control`, aunque más comprometida en móvil estrecho.

---

### 1.3 Primera impresión (primeros 5 segundos) y acceso en `≤ 2` clics a fuentes

- **Problema en `/` (`apps/web/src/story/IntroOverlay.tsx`, `intro-scene.png`)**: los primeros 5 segundos muestran una planta lejana sobre terreno beige con 3 líneas de capacidad instalada, sin indicar que detrás hay un día real (`26/05/2026`), precios OMIE reales (`−0,39 → 167,20 €/MWh`), motores de ingeniería abiertos (`pvlib · pandapower · HiGHS · ANDES RMS`) ni normativa española verificada (`RD 1064/2026`).
- **Corrección**:
  - Añadir en `IntroOverlay` una banda de metadatos reales leída en vivo del manifiesto (fecha, rango OMIE, cadena de solvers) sin añadir ningún control extra.
  - En Cap. 5 y Cap. 6 de `/planta`, añadir un enlace contextual sobrio al pie del relato hacia `/como-esta-hecho#hiw-day` y `#hiw-validation`.
  - En `/como-esta-hecho` (`apps/web/src/how-it-works/HowItWorksView.tsx`), subir los accesos directos a `docs/MODEL_CARD.md` y `docs/VALIDATION.md` a la cabecera de metadatos (visibles sin scroll).

---

### 1.4 Deuda abierta de Semana 2 (`docs/OPEN_QUESTIONS.md`) y accesibilidad (`DESIGN §8`)

| Ítem | Estado real | Acción concreta necesaria |
|---|---|---|
| Códigos crudos (`gfm_vsm`, `1p_single_axis_ns_backtracking`…) | **Cerrado** (`codeLabels.{es,en}.json`, PR #36). | Mantener cobertura en tests si entran códigos nuevos. |
| Aviso de series agregadas de planta | **Cerrado** (`EquipmentSheet.tsx:125`, PR #29). | Añadir nota contextual sobre `−2,6 MW` de auxiliares y pérdidas en POI (`OPEN_QUESTIONS.md:23`). |
| **Truncado `5` vs `6` `spec_refs` en ficha** (`sheet.ts:18`, `equipment.yaml:765-771`) | **ABIERTO (crítico)**: oculta `bess.control_mode_code` («Formación de red (VSM)») en los 16 bloques BESS y `pv.mv_station_trafo_vector_group_code` en los 20 bloques FV; `MET-STATION` tiene `spec_refs: []`. | **Opción recomendada (sin puerta)**: reordenar `spec_refs` en `data/assets/equipment.yaml` a 5 claves priorizando `bess.control_mode_code` en BESS y poblando `MET-STATION` (`site.latitude_deg`, `site.longitude_deg`, `pv.albedo_ratio`). **Alternativa (requiere puerta)**: enmendar `PRODUCT §5` a 6 datos y subir `MAX_SHEET_FACTS`. |
| **Directorio de equipos y accesibilidad (`DESIGN §8`)** | **Implementado pero con 3 brechas** (`EquipmentDirectory.tsx`, `PlantView.tsx`). | 1) Hacerlo descubrible sin depender de `Tab` ni de abrir antes una ficha 3D (sin sumar un 6.º control persistente). 2) Añadir `aria-modal="true"`, trampa de foco y restauración de foco al disparador al cerrar con `Esc`. 3) Poblar `camera_preset` / vuelo automático al equipo elegido desde directorio o SLD. |

---

## Fase 2 · Investigación externa: patrones aplicables

1. **Visualizadores de energía y periodismo de datos** (*Electricity Maps*, *OpenElectricity / OpenNEM*, *Fraunhofer ISE Energy-Charts*, *NYT Graphics*, *The Pudding*, *Stripe Press*):
   - **Micro-perfil integrado en el scrubber**: emparejar potencia y precio spot sobre el mismo carril horizontal elimina la exploración a ciegas sin añadir paneles.
   - **Conmutador de contrafactual directo**: permitir alternar escenario base vs almacenamiento sobre los mismos ejes y métricas, con atribución y supuestos explícitos.
   - **Tipografía editorial con filetes de `1 px`**: sustituir cajas pesadas por columnas limpias con velo integrado, hitos clicables y metadatos en monoespaciada.
2. **Escenas 3D web industriales sobrias a 60 fps** (*Three.js / R3F*):
   - **`frameloop="demand"` estricto**: `0 %` de carga GPU en reposo; solo `invalidate()` durante reproducción, arrastre, órbita o vuelo de cámara.
   - **Anti-tiling estocástico / biescala en shader**: mezclar dos muestreos rotados y escalados de la textura de suelo `512 px` mediante ruido de baja frecuencia elimina el patrón repetitivo a coste `0 kB` de descarga.
   - **Niebla horizontal ($XZ$) acoplada a dispersión atmosférica**: funde el horizonte sin lavar el primer plano en planos aéreos.
   - **Agrupación de geometrías estáticas + instanciación**: fusionar vanos de catenarias y raíles del vallado reduce ~30 draw calls; elementos de paisaje exteriores (encinas) en un único `InstancedMesh`.
3. **Repositorios de ingeniería open-source ejemplares** (*PyPSA-Eur*, *pvlib-python*, *pandapower*):
   - Portada `README.md` con captura real, enlace a demo, badges CI/licencias, diagrama de flujo de datos, tabla cuantitativa de benchmarks validados y reproducción verificable en 3 comandos.
   - `MODEL_CARD.md` y `/como-esta-hecho` desglosando abiertamente las diferencias metodológicas (p. ej., TOPCon PVWatts frente a Huld c-Si de PVGIS).

---

## Fase 3 · Plan de mejoras de alto impacto (5 ejes)

### Eje 1 · Acabados 3D y dirección de arte (`DESIGN.md §6`)
- Restaurar `frameloop="demand"` real en `EnergyFlows.tsx` (solo animar durante `playing`, `eventPlaying` o interacción) y activar la capa de flujos únicamente en los capítulos pertinentes (`cap=3, 4, 6`) o al reproducir; atenuar brillo blanco nocturno en `FLOW_FRAG`.
- Erradicar el moteado del terreno (`textures.ts` + `SiteAndEquipment.tsx`) con textura orgánica de secano extremeño y mezcla biescala anti-tiling en `onBeforeCompile`, reforzar niebla de horizonte sincronizada con `SkyDome`, eliminar hexadecimales literales y `new Color()` en `useFrame`.
- Añadir detalles de credibilidad de `DESIGN §6`: bordillos/drenaje perimetral en soleras BESS y subestación, báculos físicos de alumbrado/CCTV, arquetas de zanja MT, puestas a tierra visibles en AIS/`TR-30-220`, rotulación técnica sobria en UVs (sin marcas) y encinas dispersas instanciadas fuera del vallado.
- Fusionar geometrías de `EvacuationCatenaries` y raíles de `PerimeterFence` (~30 draw calls menos) y activar encuadre de cámara al seleccionar equipos desde el directorio o la SLD.

### Eje 2 · UX, Narrativa y Sala de Control
- Sustituir `Timeline.tsx` por la **Alternativa A** (micro-perfil FV + precio OMIE + hitos clicables `1–5` + corte de eje `6 · RMS` unificando controles en Cap. 6).
- Reforzar los primeros 5 s en `/` (`IntroOverlay`) con metadatos reales del run y accesos claros a `/como-esta-hecho` y `MODEL_CARD.md`.
- Enriquecer `StoryValues.tsx` con barra fina de rango SoC `[5–95 %]`, etiqueta de estado BESS (`carga`/`descarga`), referencia AC disponible en FV durante recorte y aclaración de `−2,6 MW` de auxiliares en POI.
- Corregir `(` huérfano en `GlossaryText.tsx`, solape móvil de `.topbar` en `global.css`, saturación de punteados en `EventChartPanel.tsx`, truncado de `spec_refs` en `equipment.yaml` y accesibilidad modal/foco de `EquipmentDirectory.tsx`.
- En `/sala-de-control`, ajustar altura del unifilar para mostrar 5–6 filas de eventos ISA-18.2 + filtro por prioridad y añadir sombreado neutro del recorte FV en la tendencia 2. En `/como-esta-hecho`, subir enlaces a `MODEL_CARD.md`/`VALIDATION.md` y añadir tabla cuantitativa de validación con descomposición PVGIS.

### Eje 3 · Actualización automática diaria (`D-1`) en arquitectura estática
- **Hallazgo clave**: `engine/vega/data/weather.py` consulta `archive-api.open-meteo.com` (ERA5, ~5 días de retraso y `pad_end = end_date + 1 day`). Para `D-1` fallaría o devolvería nulos.
- **Opción 3A *(Recomendada — verdadero `D-1` observado)***:
  - Precios: `engine/vega/data/omie.py` (`marginalpdbc_{D-1}.1`, 15 min reales, disponible cada día).
  - Irradiancia (`GHI`, `DNI`, `DHI`): nuevo cliente hacia **Open-Meteo Satellite Radiation API** (`https://satellite-api.open-meteo.com/v1/archive`, `models=satellite_radiation_seamless`, observaciones satelitales EUMETSAT MTG/MSG a 2,5–5 km, latencia 20 min–2 h).
  - Temperatura y viento (`T_2m`, `v_10m`): Open-Meteo Forecast API (`past_days=2`, ECMWF IFS), declarado explícitamente en `SOURCE.md` y `manifest.sources`.
- **Opción 3B *(homogeneidad ERA5 — `D-6`)***: mantiene 100 % el endpoint ERA5 actual en `weather.py` con 6 días de retardo.
- **Workflow `.github/workflows/daily-run.yml` (cron `06:30 UTC`)**: descarga datos, ejecuta `vega run day --date <fecha>`, valida invariantes `VALIDATION §1`, actualiza `apps/web/public/runs/latest.parquet`, `latest.manifest.json`, `runs.json` y `SOURCE_latest.md` (sin acumular Parquets en git) y dispara redespliegue estático en Vercel.
- **Cumplimiento `docs/LICENSING.md`**: Open-Meteo gratis es **estrictamente no comercial** con atribución CC BY 4.0 + EUMETSAT/Copernicus; OMIE es uso libre con atribución; 1 llamada/día está muy por debajo del límite.
- **Integración UI (`≤ 5` controles)**: conmutador compacto `26 may · extremo | Último día real` dentro de `data-control="timeline"` (reflejado en `?date=latest`), más variante de copy en `chapters.{es,en}.json` para días sin precios negativos (`price_min > 0`).

### Eje 4 · Validez científica/ingenieril
- **Comparador contrafactual interactivo (`Con BESS` vs `Sin BESS`)** en Cap. 3 / Cap. 5 y Sala de Control (visualizando recorte evitado y comparativa `57.526 €` frente a `12.735 €`, etiquetado como contrafactual con previsión perfecta).
- **Brecha PVGIS `+4,3 %` (`OPEN_QUESTIONS.md:24`)**:
  - *Vía rápida (editorial)*: tabla de descomposición en `/como-esta-hecho` (`+0,5 %` POA, `+0,02 %` sin término térmico, `+4,3 %` por `−0,30 %/K` TOPCon en PVWatts vs c-Si Huld en PVGIS).
  - *Vía física (puerta + ADR)*: incorporar pérdida por baja irradiancia (`pvlib.pvarray.huld` o 1-diodo CEC TOPCon con fuente) para bajar a `≤ 3 %`.
- **Dinámica RMS (Cap. 6)**: Plan A (`ANDES 2.0.0`) ya validado; como Actualización 1 (`ROADMAP.md`), añadir comparativa **red fuerte (`SCR 4,5`) vs red débil (`SCR 1,6`)**.
- **Cierre de verificaciones**: `c_max = 1,10` (IEC 60909-0), texto exacto ERA5/Copernicus en `LICENSING.md` y ADR de tolerancias (`OPEN_QUESTIONS.md:21`).

### Eje 5 · Preparación del lanzamiento en LinkedIn y portada del repo (`PRODUCT.md §10 y §12`)
- **Vídeo 4:5 animado a 30 fps (48–54 s)** en `scripts/render-video.mjs --only=post`: reemplazar las 8 PNG fijas por captura animada fotograma a fotograma (amanecer con seguidores girando → vuelo Bézier a mediodía cargando a `96 MW` → despiece 3D animado de `BESS-B01` → descarga punta al atardecer → transitorio RMS `GFM vs GFL` en cámara lenta con frente de perturbación → `/sala-de-control` en movimiento → cierre `/como-esta-hecho` + disclaimer).
- **`og.png` + cabeceras sociales**: re-encuadrar `og.png` al amanecer con seguidores en backtracking (`DESIGN §9`), usar URL absoluta `https://central-fv-bess.vercel.app/og.png` y `og:url` en `apps/web/index.html`, y añadir favicon SVG sobrio.
- **Portada `README.md` ejemplar**: enlace a demo, badges CI/licencias, captura hero, diagrama de arquitectura, tabla de benchmarks validados y reproducción en 3 comandos.
- **Validación humana (`PRODUCT §12`)**: 3 personas no ingenieras desde el navegador embebido de LinkedIn (prueba de 60 s + rendimiento móvil) + 2 ingenieros de red/BESS en escritorio (fuente de 3 cifras en `≤ 2` clics).

---

## Fase 4 · Hoja de ruta priorizada y puertas de decisión

### Bloque 1 · Imprescindible antes de publicar en LinkedIn (cierre de publicación / `v1.1`)

| # | Tarea | Archivos principales | Impacto | Esfuerzo | Puerta de aprobación |
|---|---|---|---|---|---|
| 1.1 | Rediseño del Timeline (Alternativa A: micro-perfil FV/OMIE, hitos clicables `1–5` + `6 · RMS`, sin controles duplicados en Cap. 6) | `apps/web/src/story/Timeline.tsx`, `EventChartPanel.tsx`, `global.css`, `e2e/visual.spec.ts` | Muy alto | M (1–1,5 d) | No (confirmar Alternativa A/B/C; mantiene `5/5` `[data-control]`) |
| 1.2 | Restaurar `frameloop="demand"` en reposo + visibilidad contextual de `EnergyFlows` + atenuar brillo nocturno | `apps/web/src/scene/EnergyFlows.tsx`, `PlantScene.tsx`, `PlantView.tsx` | Alto | S (0,5 d) | No |
| 1.3 | Primera impresión en `/` (metadatos reales) + contexto en `StoryValues` (barra SoC, `−2,6 MW` aux.) + fixes UI (`(` huérfano Cap. 5, punteados Cap. 6, `.topbar` móvil) | `IntroOverlay.tsx`, `StoryValues.tsx`, `GlossaryText.tsx`, `EventChartPanel.tsx`, `global.css`, `i18n/*.json` | Muy alto | M (1 d) | No |
| 1.4 | Deuda de ficha y accesibilidad: mostrar `bess.control_mode_code` en bloques BESS, poblar `MET-STATION`, `aria-modal` y foco en directorio/ficha, vuelo de cámara al equipo elegido | `data/assets/equipment.yaml`, `EquipmentDirectory.tsx`, `PlantView.tsx`, `cameras.ts` | Alto | S (0,5 d) | **Solo si** se amplía `PRODUCT §5` a 6 datos en lugar de reordenar a 5 |
| 1.5 | Terreno sin moteado (shader biescala anti-tiling) + niebla de horizonte sincronizada + limpieza de literales/GC en `SkyDome` | `apps/web/src/scene/textures.ts`, `SiteAndEquipment.tsx`, `SkyDome.tsx`, `packages/ui-tokens/src/index.ts` | Muy alto | S–M (0,5–1 d) | No |
| 1.6 | Vídeo 4:5 animado real (30 fps) + `og.png` al amanecer + `og:image` absoluto + favicon SVG + `README.md` ejemplar | `scripts/render-video.mjs`, `apps/web/index.html`, `apps/web/public/og.png`, `README.md` | Crítico | M (1 d) | No (confirmar URL canónica y antes de crear tag `v1.1`) |

### Bloque 2 · Mejoras rápidas de alto impacto visual y técnico

| # | Tarea | Archivos principales | Impacto | Esfuerzo | Puerta de aprobación |
|---|---|---|---|---|---|
| 2.1 | Detalles de credibilidad 3D (`DESIGN §6`): bordillos/drenaje, báculos alumbrado/CCTV, arquetas MT, puestas a tierra, encinas instanciadas y fusión de draw calls | `SiteAndEquipment.tsx`, `assets-src/generators/build.ts`, `data/registry/asset.yaml` | Alto | M (1–1,5 d) | Enmienda breve a `ADR-0012` solo si se añaden claves solo-escena |
| 2.2 | Sala de Control (5–6 filas de eventos visibles + filtro prioridad + sombreado recorte FV) y `/como-esta-hecho` (enlaces `MODEL_CARD` arriba + tabla cuantitativa de validación y desglose PVGIS) | `ControlRoomView.tsx`, `TrendCharts.tsx`, `EventList.tsx`, `HowItWorksView.tsx`, `global.css` | Alto | S–M (0,5–1 d) | No |
| 2.3 | Comparador contrafactual interactivo (`Con BESS` vs `Sin BESS`) en Cap. 3 / Cap. 5 y Sala de Control | `engine/vega/sim/launch_day.py`, `apps/web/src/data/run.ts`, `StoryPanel.tsx`, `EnergyFlows.tsx` | Muy alto | M (1 d) | **SÍ**: cambio de esquema Parquet + control contextual en `PRODUCT.md` |
| 2.4 | Cierre de verificaciones `OPEN_QUESTIONS.md`: `c_max = 1,10` (IEC 60909-0), texto ERA5/Copernicus y ADR de tolerancias | `data/registry/grid.yaml`, `docs/LICENSING.md`, `docs/OPEN_QUESTIONS.md`, `docs/adr/0013-*.md` | Medio-alto | S (0,5 d) | **SÍ**: nuevo ADR de tolerancias (`VALIDATION.md`) |

### Bloque 3 · Actualizaciones post-lanzamiento (`v1.2+`)

| # | Tarea | Archivos principales | Impacto | Esfuerzo | Puerta de aprobación |
|---|---|---|---|---|---|
| 3.1 | Pipeline automático diario (`D-1` satelital 3A o `D-6` ERA5 3B) en GitHub Actions + selector `Extremo / Último día` en `timeline` + copy condicional sin precios negativos | `engine/vega/data/weather.py`, `launch_day.py`, `cli.py`, `.github/workflows/daily-run.yml`, `run.ts`, `Timeline.tsx`, `chapters.*.json` | Muy alto | M–L (1,5–2 d) | **SÍ**: índice de runs, proveedor satelital/forecast en `LICENSING.md` y `PRODUCT.md` |
| 3.2 | Modelo de baja irradiancia FV (`pvlib.pvarray.huld` o 1-diodo TOPCon) para cerrar `+4,3 %` PVGIS (`≤ 3 %`) | `engine/vega/pv/model.py`, `data/registry/pv.yaml`, `test_pv_validation.py`, `docs/MODEL_CARD.md` | Alto | M (1 d) | **SÍ**: cambio de modelo físico + ADR + regeneración de runs |
| 3.3 | Actualización 1 (`ROADMAP.md`): «La red débil» (`SCR 1,6` vs `4,5` en ANDES RMS) | `engine/vega/dynamics/event.py`, `EventChartPanel.tsx`, `docs/PRODUCT.md` | Alto | M (1,5 d) | **SÍ**: nuevo escenario dinámico + `PRODUCT.md` |
| 3.4 | Actualización 2 (`ROADMAP.md`): Año completo 8.760 h TMY + degradación LFP (`VALIDATION §2.2`) | `engine/vega/sim/annual.py`, `engine/vega/bess/degradation.py`, UI | Alto | L (3–4 d) | **SÍ**: modelo físico nuevo + ADR + `PRODUCT.md` |

---

## Decisiones del autor (puertas a confirmar antes de implementar)

- [ ] **Alcance:** Bloque 1 completo (`1.1–1.6`) y qué ítems de Bloque 2 / `3.1` entran antes del lanzamiento.
- [ ] **Timeline (`1.1`):** Alternativa A *(recomendada)*, B o C.
- [ ] **Ficha BESS (`1.4`):** Reordenar `equipment.yaml` manteniendo máximo 5 datos *(recomendada)* o enmendar `PRODUCT §5` a 6.
- [ ] **URL canónica (`1.6`):** Confirmar `https://central-fv-bess.vercel.app` para `og:image` y `og:url`.
- [x] **`3.1` (`D-1`):** Opción 3A, ampliada con el día siguiente programado (ADR 0014, 2026-12-10). La selección vive en la sala de control, no en la línea de tiempo de `/planta`.

---

## Protocolo de verificación para el agente ejecutor

Antes de abrir o fusionar cada PR:
1. Ejecutar `pnpm check` completo (typecheck, lint, vitest, `check:literals`, `check:budget`, ruff, mypy desde `engine/`, pytest, `vega registry/topology/assets check`).
2. Si se toca la escena 3D, medir rendimiento en escritorio con `pnpm --filter @vega/web test:fps` (objetivo: `≥ 59 fps`, `0` frames `> 33 ms`) y comprobar `0 %` de frames innecesarios en pausa (`frameloop="demand"`).
3. Si cambia el HUD o la escena 3D, regenerar las 18 capturas de referencia Linux lanzando `gh workflow run update-visual-snapshots.yml --ref <rama>`, descargar el artefacto `visual-snapshots-linux`, inspeccionar visualmente los PNG y comitearlos en `apps/web/e2e/__snapshots__/`.
4. Verificar que todos los checks de CI están en verde (`web`, `visual`, `engine`, `engine-windows`, `data`, `Vercel`).
5. Actualizar `docs/HANDOFF.md` y `CHANGELOG.md` al cerrar el hito; nunca crear ni subir tags `vX.Y` sin confirmación explícita del autor.
