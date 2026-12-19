# Entrega de campaña — Vega del Guadiana

> Licencia: CC BY 4.0 · Fecha: `2026-12-19` · Rama: `feat/campaign-launch` · **No publicado en LinkedIn y PR sin fusionar.**

## 1. Inventario de entregables

### A. Vídeos, portadas y subtítulos (`dist/campaign/`, ignorado por git)

| Archivo | Formato / Contenido | Tamaño |
|---|---|---:|
| `dist/campaign/vega_lanzamiento_4x5.mp4` | `1080×1350`, `67,07 s`, H.264 High `yuv420p tv`, voz ES + subtítulos ES quemados | `8,13 MB` |
| `dist/campaign/vega_lanzamiento_4x5_en.mp4` | `1080×1350`, `67,07 s`, H.264 High `yuv420p tv`, voz ES + subtítulos EN quemados | `7,96 MB` |
| `dist/campaign/vega_lanzamiento_16x9.mp4` | `1920×1080`, `67,07 s`, H.264 High `yuv420p tv`, voz ES + subtítulos ES quemados | `10,46 MB` |
| `dist/campaign/vega_lanzamiento_16x9_en.mp4` | `1920×1080`, `67,07 s`, H.264 High `yuv420p tv`, voz ES + subtítulos EN quemados | `10,46 MB` |
| `dist/campaign/vega_15s_4x5.mp4` | `1080×1350`, `15,00 s`, corte reutilizable con plano real `P9` y aviso de planta ficticia | `2,98 MB` |
| `dist/campaign/portada_4x5.png` | Portada `1080×1350` sobre escena 3D al amanecer | `0,82 MB` |
| `dist/campaign/portada_16x9.png` | Portada `1920×1080` sobre escena 3D al amanecer | `1,19 MB` |
| `dist/campaign/vega_lanzamiento_es.srt` / `_en.srt` | Subtítulos aparte ES y EN (`18` entradas, `≤ 2` líneas, `≤ 42` caracteres) | `1,5 kB` c/u |
| `dist/campaign/vega_15s_es.srt` / `_en.srt` | Subtítulos aparte del corte 15 s (ES y EN) | `0,3 kB` c/u |

### B. Textos, guion, respaldo y auditoría (`docs/campaign/`)

- [`POST_LANZAMIENTO.md`](POST_LANZAMIENTO.md): post principal (`1.242` car., recomendado), versión corta (`634` car.) y texto alternativo de accesibilidad del vídeo.
- [`HILO.md`](HILO.md): opción (c) — presentación del carrusel (`612` car.) + `7` posts secuenciales (`1.162–1.290` car. c/u, `5/7 = 71 %` sobre datos y verificación) con **3 imágenes asignadas por post**.
- [`PRODUCTO.md`](PRODUCTO.md), [`RESPALDO.md`](RESPALDO.md), [`CRONOLOGIA.md`](CRONOLOGIA.md), [`FUENTES_CIFRAS.md`](FUENTES_CIFRAS.md).
- [`GUION.md`](GUION.md), [`LOCUCION_ELEVENLABS.md`](LOCUCION_ELEVENLABS.md), [`PLANOS.md`](PLANOS.md).
- [`PRODUCCION.md`](PRODUCCION.md), [`LICENCIAS_MEDIA.md`](LICENCIAS_MEDIA.md), [`DECISIONES.md`](DECISIONES.md) (`D01–D17`).
- Snapshots reproducibles sin secretos en `docs/campaign/data/`: `campaign_series.json`, `daily_runs.json`, `vo_es_alignment.json`, `loudness_report.json`.

### C. Imágenes y carrusel del hilo (`docs/campaign/hilo/` — `21` PNGs + `1` PDF)

- **Carrusel PDF (10 páginas, `1080×1350`):** `docs/campaign/hilo/carrusel_vega_construccion.pdf` (`903,7 kB`).
- **7 fichas editoriales (`1080×1350`):** `01-auditoria-v0.png`, `02-primera-fuente-omie.png`, `03-reloj-horario-365d.png`, `04-registro-boe-licencias.png`, `05-traza-dos-clics.png`, `06-validacion-834-pruebas.png`, `07-agentes-y-relevo.png`.
- **14 capturas reales del proyecto (`1440×900`, 2 por post, sin secretos ni datos personales):**
  - Post 1: `01-captura-portada.png`, `01-captura-diseno.png`
  - Post 2: `02-captura-mediodia-omie.png`, `02-captura-sala-control.png` (unifilar ISA-101)
  - Post 3: `03-captura-operacion.png`, `03-captura-historico-anual.png`
  - Post 4: `04-captura-registro-boe.png`, `04-captura-ilustrativos.png`
  - Post 5: `05-captura-traza-sourcepanel.png`, `05-captura-bibliografia.png`
  - Post 6: `06-captura-validacion-pvgis.png`, `06-captura-anexo-rms.png`
  - Post 7: `07-captura-ficha-equipo-3d.png`, `07-captura-fuentes-adrs.png`

### D. Audio fuente y scripts reproducibles

- `media/campaign/vo_es.mp3` (`1,01 MB`, locución ES entregada por el autor).
- `scripts/campaign/`: `export-series.py`, `align-vo.py`, `audio-mix.py`, `easing.mjs`, `plates.mjs`, `carousel.mjs`, `fonts/` (`Inter` y `JetBrains Mono`, SIL OFL 1.1), `render-campaign.mjs`, `render-hilo.mjs` (`--only-pdf` regenera solo el carrusel).

## 2. Cómo regenerar todo desde cero

Requisitos: `apps/web/dist` compilado (`pnpm build`), Playwright Chromium instalado, Python `engine/.venv` y FFmpeg en `PATH` (o `FFMPEG_BIN`).

```bash
pnpm campaign:render   # Exporta series, alinea voz, mezcla a −14 LUFS y genera los 5 MP4, 2 portadas y 4 SRT en dist/campaign/
pnpm campaign:hilo     # Genera las 7 fichas, las 14 capturas reales y el carrusel PDF en docs/campaign/hilo/
```

Comprobación rápida de prerrequisitos sin renderizar fotogramas: `pnpm campaign:render -- --check`.

## 3. Criterios de aceptación globales (§6)

| Criterio | Estado | Evidencia medida |
|---|---|---|
| **Cifras respaldadas** | **OK** | Todas las cifras (`C01–C26`) figuran en [`FUENTES_CIFRAS.md`](FUENTES_CIFRAS.md) y coinciden con los artefactos de `apps/web/public/` y las capturas de `web-ekwi.vercel.app`. |
| **Aviso de planta ficticia** | **OK** | Visible **`13,07 s`** en el vídeo principal (`P1` + `P11`, exigido `≥ 3 s`), en el corte de `15 s`, en ambas portadas y en `POST_LANZAMIENTO.md`. |
| **Peso del respaldo** | **OK** | `P5–P10` = **`35,47 s / 67,07 s` (`52,9 % ≥ 50 %`)**, todos de ficheros/artefactos reales; el corte de `15 s` incluye el plano continuo `P9` completo. |
| **Comprensión sin sonido** | **OK** | Subtítulos quemados ES/EN (`≤ 2` líneas, `≤ 42` car.) en zona segura + rótulos y gráficas autosuficientes (verificado en [`GUION.md §3`](GUION.md) y QA visual). |
| **Audio normalizado** | **OK** | Principal: **`−14,11 LUFS` / `−1,49 dBTP`**; corte 15 s: **`−14,23 LUFS` / `−1,50 dBTP`** (`docs/campaign/data/loudness_report.json`). |
| **Hilo verificado** | **OK** | Cada uno de los 7 posts enlaza PR/ADR/commit/documento real y adjunta 1 ficha + 2 capturas reales (`21` PNGs + `1` PDF). |
| **Reproducible** | **OK** | `pnpm campaign:render` y `pnpm campaign:hilo` regeneran todo localmente; `dist/campaign/` está en `.gitignore` y ningún archivo commiteado supera `20 MB`. |
| **Seguridad y licencias** | **OK** | Cero tokens, correos o rutas personales en las 25 muestras QA ni en las 14 capturas; licencias completas en [`LICENCIAS_MEDIA.md`](LICENCIAS_MEDIA.md). |

## 4. Orden de publicación sugerido

1. **Día 1:** `POST_LANZAMIENTO.md` (versión `1.242` car.) + `vega_lanzamiento_4x5.mp4` + `portada_4x5.png` (y `.srt` ES si LinkedIn los pide; para público anglófono usar `vega_lanzamiento_4x5_en.mp4`).
2. **Día 3:** Post de presentación + `carrusel_vega_construccion.pdf` (sustituir `[URL post lanzamiento]`).
3. **Días 5, 8, 10, 12, 15, 17 y 19:** Posts `1` a `7` de `HILO.md`, adjuntando en cada uno su ficha editorial `1080×1350` y sus 2 capturas reales `1440×900`.

## 5. Resumen de decisiones (`DECISIONES.md`)

- **Duración y formatos (`D01–D03`):** `67,07 s` principal (`P5–P10 = 52,9 %`) + corte `15,00 s`, composición nativa `4:5` y `16:9`.
- **Voz y subtítulos (`D04–D06`, `D14–D16`):** ElevenLabs Multilingual v2 (`vo_es.mp3`), alineador determinista `scipy-acoustic-vad-dp-forced-aligner`, subtítulos quemados ES/EN con tarjetas PNG `2×` en `Archivo Variable` + `.srt` ES/EN.
- **Sonido y motor (`D07–D10`):** sin música externa, transiciones NumPy sobrias a `−26/−29 dBFS`, Playwright + `@vega/ui-tokens` + FFmpeg `9.1` (sin Remotion).
- **Hilo y Git (`D11–D13`, `D17`):** Opción (c) carrusel PDF 10 págs. + 7 posts (`1` ficha + `2` capturas reales por post), rama `feat/campaign-launch` con PR abierto sin fusionar y vídeos fuera de git.
