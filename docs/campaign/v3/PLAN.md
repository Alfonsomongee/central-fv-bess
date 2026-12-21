# Campaña de lanzamiento v3 — plan cerrado

> Licencia: CC BY 4.0 · Fecha: 2026-12-21 · Rama: `feat/campaign-launch` · Sustituye a la escaleta v2
> (`docs/campaign/GUION.md`, `PLANOS.md`, `LOCUCION_ELEVENLABS.md`), que se conserva como histórico.

Tres piezas con papeles distintos y un solo sistema visual:

| Pieza | Papel | Qué no hace |
|---|---|---|
| Vídeo (sin subtítulos) | Enseña el producto vivo: escena 3D, interruptor con/sin batería, sala de control, fichas, fuentes, anexo RMS. | No explica arquitectura ni tablas. |
| PDF de presentación | Síntesis escaneable: planta, resultados, arquitectura, datos, trazabilidad, validación y límites. | No repite el recorrido animado. |
| Serie de LinkedIn | Un bloque técnico por entrega, con capturas reales y fichas que lo respaldan. | No repite cifras sin contexto ni métricas de construcción. |

## 1. Decisiones clave

1. **Enfoque.** La pregunta de la web, «¿qué gana una planta solar por tener una batería?», es el hilo
   de las tres piezas. Primero el resultado (día extremo y año), después cómo se opera cada día y,
   al final, por qué cada cifra es auditable y dónde están los límites.
2. **Término.** «Simulador híbrido auditable» en todas las piezas. Aviso fijo: «Planta ficticia.
   Datos y cálculos reales.»
3. **Fuera de todas las piezas:** días de construcción, número de PR, commits, líneas de código,
   ejecuciones del flujo, «834 pruebas» (cifra caducada: ver §7) y cualquier comparación con
   proyectos reales del BOE como si fueran competidores.
4. **Vídeo:** ~2 min 30 s (437 palabras de locución; la duración final la fija el audio), 12 bloques, producto real en movimiento salvo
   un único cierre tipográfico. Formato principal **4:5 `1080×1350`** (feed móvil de LinkedIn) y
   versión **16:9 `1920×1080`** (web, escritorio, YouTube) desde el mismo guion. Sin música;
   solo voz y clics de interfaz muy bajos. Cero subtítulos y sin `.srt`.
5. **PDF:** 12 páginas verticales `1080×1350` (4:5), legibles en el visor de documentos de
   LinkedIn y en pantalla. Gráficas generadas desde los artefactos publicados, no a mano.
6. **LinkedIn:** 7 entregas en tres semanas (§5). Vídeo nativo en el Post 1; el PDF va como
   documento nativo en el Post 2 y como enlace en el primer comentario del Post 1.
7. **Correcciones antes de grabar** (§6): precarga del año en el cierre del recorrido, lint de los
   scripts de campaña (rojo en el PR #145) e instantánea visual de `main` (rojo desde el PR #146).
   La escena 3D tarda 6–10 s en aparecer al entrar por enlace profundo: la captura espera a que
   esté lista; no se cambia el producto por eso.
8. **ERNI.** La serie mensual de REE (boletines ERNI publicados en ESIOS) es parcial: 2 meses
   facilitados por el autor, 2 sin publicar, 8 pendientes y **0 de 12 contrastados con su boletín**
   (`data/market/SOURCE.md`, ADR 0029). No aparece en el vídeo ni en los posts; el PDF la cita
   una vez, en la página de límites, con esa redacción. Nombre único en todas las piezas:
   «boletines ERNI de Red Eléctrica (ESIOS)».

## 2. Sistema visual común

- Fondo `#0A0A0C`; superficie `#141417` solo para separar, con borde `1 px solid
  rgba(255,255,255,0.08)` y radio `12 px`.
- Texto `#F5F5F7` (principal), `#A1A1A6` (secundario), `#6E6E73` (pies y fuentes).
- Acento único: verde de batería `#88C888` (el de la web). Ámbar `#FF9F0A` y rojo `#FF453A` solo
  como punto de `6 px` o en texto, para límites y fallos esperados.
- `Inter` (texto) y `JetBrains Mono` (rutas, ADR, ficheros, claves del registro), ya auto-alojadas
  en `scripts/campaign/fonts/` (SIL OFL 1.1). `tabular-nums` en toda cifra; `v0` y `0` con cero
  barrado solo en monoespaciada.
- Retícula de 12 columnas, márgenes de 96 px en 4:5 y de 120 px en 16:9; ≥ 35 % de espacio
  negativo en fichas y páginas.
- Prohibido: degradados, glassmorphism, sombras difusas, rejillas o ruido de fondo, iconos,
  emojis, píldoras decorativas, flechas de reclamo, marcos de navegador falsos y escritorios
  encogidos.
- Formato numérico español: `167,20`, `−0,39` (signo menos tipográfico U+2212), `60,84`,
  `+3,57 %`, `12.842.092 €`, espacio fino antes de `%` y unidades.

## 3. Vídeo

### 3.1 Técnica

- Captura: Playwright con reloj virtual, fotograma a fotograma, sobre `https://web-ekwi.vercel.app`
  (producción). 4:5 con viewport `800×1000` CSS a DPR `2,7`; 16:9 con `1280×720` a DPR `1,5`.
  Ambos por encima del corte de escritorio (`≥ 768 px`), así que se graba el diseño real, no el
  móvil.
- Antes de cada toma: caché caliente, escena 3D lista (sin fotogramas negros), datos cargados
  (sin «Cargando…»), cursor propio de 18 px sin halo, pausa de 0,5 s antes y después de cada clic.
- Micro-zooms de 1,15× a 1,5× sobre el dato que nombra la voz, con curva `easeInOutCubic` de
  0,6–0,8 s; nunca más de un movimiento a la vez.
- Rótulos editoriales mínimos: como mucho una línea de dato o fecha por bloque, `Inter 600`, en la
  esquina superior izquierda de la zona segura. Nunca la frase hablada.
- Montaje con el pipeline existente (`scripts/campaign/`: `render-campaign.mjs`,
  `compose-v2.py`, `audio-mix.py`), alineación de la voz por palabra (§3.4) y exportación H.264
  High, `yuv420p` BT.709, 30 fps, AAC 48 kHz, `+faststart`, `−14 LUFS` integrados y
  `≤ −1 dBTP`.

### 3.2 Escaleta (proporciones a ~2 min 20 s; se reescalan con las marcas reales de la locución)

| # | Tramo | Imagen real e interacción | Rótulo (si lo hay) |
|---:|---|---|---|
| V1 | 0:00–0:09 | Portada `/` ya hidratada; la cámara 3D se mueve sola. Micro-zoom a la pregunta y al aviso. | — (el aviso ya está en la web) |
| V2 | 0:09–0:20 | `/planta?paso=1`: vuelo lento sobre seguidores; corte a la subestación de 220 kV. | `162 MWp · 96 MW / 384 MWh · 120 MW en 220 kV` |
| V3 | 0:20–0:36 | `/planta?paso=2`, 14:00. Zoom al interruptor; clic en «Sin batería (contrafactual)»: `120 MW recortados`; clic en «Con batería»: `96 MW` guardados. | `26/05/2026 · 14:00 · −0,39 €/MWh` |
| V4 | 0:36–0:46 | Scroll real a `paso=3`, 22:00: la batería descarga hacia la subestación. | `22:00 · 167,20 €/MWh` |
| V5 | 0:46–0:58 | Scroll a `paso=4`: barras «Con batería 56.653 € / Sin batería 11.918 €». Zoom a la diferencia. | — |
| V6 | 0:58–1:12 | `/historico`: «12.842.092 €», barras mes a mes; scroll a «Cuánto cobra cada MWh» (`60,84 → 104,21 €/MWh`). | `1/12/2025 – 30/11/2026` |
| V7 | 1:12–1:28 | `/operacion`: clic en Ayer → Hoy → Mañana; zoom a «Motor EMS sombra» (4 estrategias) y a la demanda de REData. Sin leer en voz cifras del día (cambian a diario). | — |
| V8 | 1:28–1:35 | `/planta?paso=2`: clic en un bloque de batería; se abre la ficha (`BESS-B15`, cinco datos con «fuente»). | — |
| V9 | 1:35–1:48 | Clic en «Fuentes de estas cifras» (obras citadas en formato IEEE); corte a `/como-esta-hecho`, buscador del registro con una clave normativa (`poi.reactive_q_over_p_min_ratio`, `BOE-A-2020-8965`) y la lista de 80 ilustrativos. | `259 parámetros · 56 normativos y de mercado verificados · 80 ilustrativos` |
| V10 | 1:48–1:58 | Tabla PVGIS 5.3 en `/como-esta-hecho`: zoom a `+3,57 %` «Fuera de tolerancia». | `Tolerancia ±3 %` |
| V11 | 1:58–2:12 | Anexo `/planta?anexo=red`: reproducción del evento; cambio Red fuerte (SCR 4,5) → Red débil (SCR 1,6); zoom a la nota «sin EMT». | `Simulación fasorial (RMS), no EMT` |
| V12 | 2:12–2:20 | Cierre tipográfico sobre `#0A0A0C`: nombre, descriptor, aviso, `web-ekwi.vercel.app`, repositorio, DOI y licencias. Reposo final de 1,5 s. | — |

Respaldo técnico (V6–V11): ~74 s de ~140 s, algo más del 50 %. Aviso de planta ficticia: en la
web durante todo el vídeo y en voz en V1 y V12.

### 3.3 Qué queda fuera del vídeo y dónde va

| Demostración | Destino |
|---|---|
| Matriz de dimensionado 4×4 | PDF p. 6 y Post 4 |
| Degradación LFP a diez años (89,48 % SoH) | PDF p. 5 y Post 4 |
| Contrastes CAMS y AEMET | PDF p. 10 y Post 6 |
| Unifilar ISA-101 y tabla de eventos ISA-18.2 | Post 5 (captura) |
| Interior 3D del contenedor | Fuera (está oculto hasta tener fuentes, T23) |
| ERNI | PDF p. 12, como límite |

### 3.4 Alineación con la voz

Transcripción del audio con marcas por palabra (ElevenLabs Scribe vía el conector, o el alineador
determinista `scripts/campaign/align-vo.py` si se prefiere no gastar créditos), cortes en los
silencios ≥ 250 ms y cada clic 0,3 s antes de la palabra que lo nombra. Los tiempos de §3.2 se
recalculan con esas marcas y se guardan en `docs/campaign/data/vo_v3_alignment.json`.

## 4. PDF de presentación (12 páginas, `1080×1350`)

| p. | Título | Contenido | Fuente |
|---:|---|---|---|
| 1 | Vega del Guadiana | Simulador híbrido auditable. Planta ficticia; datos y cálculos reales. Mérida (Badajoz). URL, DOI. | — |
| 2 | La planta | 162 MWp FV, 96 MW / 384 MWh (4 h, formadora de red), 120 MW en 220 kV. Qué es real (precios, meteorología, normativa, física) y qué es inventado (la planta). | `data/registry/` |
| 3 | Un día extremo | Curva del 26/05/2026: precio y potencias. `−0,39` y `167,20 €/MWh`; 25 cuartos a precio ≤ 0. Con batería 56.653 €, sin ella 11.918 €. Previsión perfecta, ingresos brutos. | `runs/2026-05-26.*` |
| 4 | Un año real | 1/12/2025–30/11/2026: 26.084.997 € frente a 13.242.905 €; barras mensuales; 121 días con precios negativos. | `runs/year.json` |
| 5 | Lo que cobra cada MWh | Media del mercado 90,00; solo FV 60,84; con batería 104,21 €/MWh; 4.298 de 35.040 cuartos a precio ≤ 0. SoH al año 10: 89,48 %. | `capture_prices.json`, `year.json` |
| 6 | Por qué este tamaño | Matriz 4×4 de ingreso añadido; aviso de que no descuenta inversión ni ciclado. | `bess_sensitivity.json` |
| 7 | Cada día, automático | Ayer observado (satélite), hoy, mañana programado (previsión y OMIE). EMS: reglas, predictivo D−1, óptimo. Demanda de REData. | ADR 0014, 0015, 0016, 0024 |
| 8 | Arquitectura | Datos públicos → registro → motor (pvlib, pandapower, HiGHS vía `scipy.optimize.milp`, ANDES) → artefactos estáticos → web. Diagrama de cajas planas. | `docs/ARCHITECTURE.md` |
| 9 | Trazabilidad | 259 parámetros: 34 normativos, 22 de mercado, 123 de diseño, 80 ilustrativos; 56 verificados. 48 obras citadas. De la cifra a su fuente en dos clics. | `registry.json`, `trace.json` |
| 10 | Validación | PVGIS 5.3: `+0,48 %`, `+0,02 %`, `+3,57 %` (fuera de tolerancia). CAMS `r = 0,97`; AEMET `r = 0,99`. Pruebas del último CI de `main`. | `pvgis.json`, `input_crosscheck.json`, CI |
| 11 | Dinámica RMS | Pérdida de 120 MW: 49,53 Hz (formadora) frente a 49,42 Hz (seguidora); red débil: 49,53 frente a 49,43 Hz. Simulación fasorial, equivalente ilustrativo, sin EMT. | `event-*.manifest.json` |
| 12 | Límites y acceso | Previsión perfecta e ingresos brutos; 80 ilustrativos; ERNI parcial (0/12 contrastados); RMS sin EMT; la planta no sirve para estudios de conexión ni inversión. Web, repositorio, DOI, licencias. | `OPEN_QUESTIONS.md`, `MODEL_CARD.md` |

Salida: `dist/campaign/v3/vega_presentacion.pdf` y copia en `docs/campaign/v3/` para enlazar
desde el repositorio. Generador nuevo `scripts/campaign/presentation.mjs` (HTML → PDF con
Playwright, como `carousel.mjs`).

## 5. Serie de LinkedIn

| # | Día | Tema | Adjuntos |
|---:|---|---|---|
| 1 | Martes, semana 1 | Lanzamiento: la pregunta, el día extremo, el año y el aviso. | Vídeo 4:5 nativo. Primer comentario: web, PDF en el repositorio, DOI. |
| 2 | Jueves, semana 1 | La presentación completa. | PDF nativo (12 p.). |
| 3 | Martes, semana 2 | El día extremo: cómo se eligió (regla publicada en `DAY_SELECTION.md`), qué hace la batería y por qué es una cota superior. | Captura 14:00 con/sin batería · ficha de la curva del día. |
| 4 | Jueves, semana 2 | El año: precio capturado, días en que la FV no recarga la batería (62), degradación y matriz de tamaños. | Captura de `/historico` · ficha de precio capturado. |
| 5 | Martes, semana 3 | Operación diaria: ayer/hoy/mañana, EMS sombra y por qué en un día de invierno sin precios negativos la batería apenas añade (con fecha). | Captura de `/operacion` · captura del unifilar. |
| 6 | Jueves, semana 3 | Trazabilidad y validación: registro, BOE, ilustrativos, PVGIS fuera de tolerancia, CAMS y AEMET. | Captura del registro · ficha de validación. |
| 7 | Martes, semana 4 | Dinámica RMS y límites abiertos; datos y código abiertos, cómo reproducir un día. | Captura del anexo · ficha de límites. |

Fecha propuesta de inicio: martes 12 de enero de 2027, 08:30 (hora peninsular), fuera del periodo
festivo. Todas las imágenes en 4:5, `2160×2700` PNG; capturas recortadas del DPR 2 sin marco.
Textos de ≤ 1.300 caracteres, sin etiquetas promocionales; un enlace por post en el primer
comentario.

## 6. Correcciones previas a la captura

| ID | Qué | Dónde | Estado |
|---|---|---|---|
| F1 | El cierre del recorrido muestra «Cargando el año…» ~5 s porque `year.json` se pide al llegar. Precargarlo al entrar en `/planta`. | `apps/web` (PR propio `fix/web-prefetch-year`) | pendiente |
| F2 | ESLint falla en `scripts/campaign/*.mjs` (`document`, `window` sin declarar, variable sin usar): job `web` rojo en el PR #145. | `eslint.config.js` / scripts | pendiente |
| F3 | Job `visual` rojo en `main` desde el PR #146 (instantánea Linux `intro-hud.png`). Regenerar con `update-visual-snapshots.yml`. | CI | pendiente |
| C1 | Enlaces profundos a `/planta` muestran la escena negra 6–10 s. Se evita en captura esperando al primer fotograma de la escena. | captura | se gestiona en el script |
| C2 | En `/operacion`, «Mañana» no tiene datos antes de la publicación de OMIE (~13:00). Grabar después de las 14:00. | captura | se gestiona |

## 7. Cifras verificadas (2026-12-21)

Valores leídos hoy de los artefactos publicados; la tabla completa con línea y campo sigue en
`docs/campaign/FUENTES_CIFRAS.md` (C01–C25). Cambios respecto a esa tabla:

| Cifra | Valor | Origen | Nota |
|---|---|---|---|
| Pruebas | 373 del motor (+2 fallos esperados estrictos) y 362 de la web (Vitest) | CI de `main`, run `50609539154` | Sustituye a «834», que sumaba Playwright de otro run. Se recuenta en el CI verde más reciente antes de publicar. |
| Red débil | 49,53 Hz frente a 49,43 Hz | `event-weak-grid.manifest.json` (`49.5303` / `49.4256`) | Nueva. |
| Días con precios negativos | 121 | `year.json`, `days_with_negative_prices` | Nueva. |
| Días sin recarga completa desde FV | 62 | `year.json`, `days_pv_cannot_recharge` | Nueva. |
| Ciclos equivalentes en el año | 310 (309,6) | `year.json` | La web redondea a 310. |
| ERNI | 2 facilitados, 2 sin publicar, 8 pendientes, 0/12 contrastados | `data/market/SOURCE.md`, ADR 0029 | Solo en PDF p. 12. |
| Retirada | 25 ejecuciones, 88 %, 144 PR, 40 ADR, 555 commits, 13 días, 79.843 líneas | — | Métricas de construcción: fuera. |

## 8. QA obligatorio (Fase 3)

- Vídeo: fotograma clave por bloque (12 × 2 formatos) inspeccionado; cero subtítulos; sin
  fotogramas negros ni «Cargando»; voz e imagen a ±2 fotogramas en cada clic; `ffprobe` y
  `ebur128` dentro de objetivo.
- PDF: 12 páginas rasterizadas a PNG e inspeccionadas; sin desbordes; tildes y comas decimales;
  `check-no-domain-literals` no aplica al PDF, pero cada cifra figura en §7 o en `FUENTES_CIFRAS.md`.
- Posts: cada imagen inspeccionada a 390 px de ancho (legibilidad en móvil); texto revisado con el
  subagente `independent-reviewer` antes de entregar.
