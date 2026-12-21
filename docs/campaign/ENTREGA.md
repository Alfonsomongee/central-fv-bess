# Entrega de campaña — Vega del Guadiana

> Licencia: CC BY 4.0 · Fecha: `2026-12-20` · Rama: `feat/campaign-launch` · **No publicado en LinkedIn y PR `#145` sin fusionar.**

## 1. Inventario de entregables

### A. Vídeos, portadas y subtítulos opcionales (`dist/campaign/`, ignorado por git)

| Archivo | Formato / Contenido | Tamaño |
|---|---|---:|
| `dist/campaign/vega_lanzamiento_4x5.mp4` | `1080×1350`, `66,47 s`, H.264 High `yuv420p tv bt709`, voz ES, **sin subtítulos quemados** (`D19`) | `28,73 MB` |
| `dist/campaign/vega_lanzamiento_16x9.mp4` | `1920×1080`, `66,47 s`, H.264 High `yuv420p tv bt709`, voz ES, **sin subtítulos quemados** (`D19`) | `32,99 MB` |
| `dist/campaign/vega_15s_4x5.mp4` | `1080×1350`, `14,97 s`, corte reutilizable (`B1` + `B6b` + `B8`), **sin subtítulos quemados** | `8,17 MB` |
| `dist/campaign/portada_4x5.png` | Portada `1080×1350` sobre escena 3D limpia (sin pines flotantes) | `1008,6 KB` |
| `dist/campaign/portada_16x9.png` | Portada `1920×1080` sobre escena 3D limpia (sin pines flotantes) | `1405,0 KB` |
| `dist/campaign/vega_lanzamiento_es.srt` / `_en.srt` | Subtítulos aparte opcionales para CC nativo en LinkedIn (ES y EN) | `1,5 kB` c/u |
| `dist/campaign/vega_15s_es.srt` / `_en.srt` | Subtítulos aparte opcionales del corte de 15 s (ES y EN) | `0,3 kB` c/u |

### B. Textos, guion, respaldo y auditoría (`docs/campaign/`)

- [`POST_LANZAMIENTO.md`](POST_LANZAMIENTO.md): post principal (`1.242` car., recomendado), versión corta (`634` car.) y texto alternativo de accesibilidad del vídeo.
- [`HILO.md`](HILO.md): opción (c) — presentación del carrusel (`612` car.) + `7` posts secuenciales (`1.162–1.290` car. c/u, `5/7 = 71 %` sobre datos y verificación) con **3 imágenes asignadas por post**.
- [`PRODUCTO.md`](PRODUCTO.md), [`RESPALDO.md`](RESPALDO.md), [`CRONOLOGIA.md`](CRONOLOGIA.md), [`FUENTES_CIFRAS.md`](FUENTES_CIFRAS.md).
- [`GUION.md`](GUION.md), [`LOCUCION_ELEVENLABS.md`](LOCUCION_ELEVENLABS.md), [`PLANOS.md`](PLANOS.md).
- [`PRODUCCION.md`](PRODUCCION.md), [`LICENCIAS_MEDIA.md`](LICENCIAS_MEDIA.md), [`DECISIONES.md`](DECISIONES.md) (`D01–D19`).
- Snapshots reproducibles sin secretos en `docs/campaign/data/`: `campaign_series.json`, `daily_runs.json`, `vo_es_alignment.json`, `loudness_report.json`.

### C. Imágenes y carrusel del hilo (`docs/campaign/hilo/` — `21` PNGs + `1` PDF)

- **Carrusel PDF v1.2 (10 páginas, `1080×1350`):** `docs/campaign/hilo/carrusel_vega_construccion.pdf` (`903,7 kB`).
- **7 fichas editoriales (`1080×1350`):** `01-auditoria-v0.png` a `07-agentes-y-relevo.png`.
- **14 capturas reales del proyecto (`1440×900`, 2 por post, sin secretos ni datos personales).**

### D. Audio fuente y scripts reproducibles

- `media/campaign/vo_es.mp3` (`1,06 MB`, locución ES v2 de `64,91 s`).
- `scripts/campaign/`: `export-series.py`, `align-vo.py`, `audio-mix.py`, `easing.mjs`, `plates-v2.mjs`, `compose-v2.py`, `plates.mjs`, `carousel.mjs`, `fonts/` (`Inter` y `JetBrains Mono`, SIL OFL 1.1), `render-campaign.mjs`, `render-hilo.mjs`.

## 2. Cómo regenerar todo desde cero

Requisitos: `apps/web/dist` compilado con `VITE_LIVE_RUNS_URL="https://raw.githubusercontent.com/Alfonsomongee/central-fv-bess/live-runs/"` (si existe `.env.local` de tests), Playwright Chromium instalado, Python `engine/.venv` y FFmpeg en `PATH` (o `FFMPEG_BIN`).

```bash
pnpm campaign:render   # Exporta series, alinea voz, mezcla a −14 LUFS y genera 3 MP4 sin subtítulos + 2 portadas en dist/campaign/
pnpm campaign:hilo     # Genera las 7 fichas, las 14 capturas reales y el carrusel PDF en docs/campaign/hilo/
```

Comprobación rápida de prerrequisitos: `pnpm campaign:render -- --check`.

## 3. Criterios de aceptación (§6 y v2.1)

| Criterio | Estado | Evidencia medida |
|---|---|---|
| **Cifras respaldadas** | **OK** | Cifras en [`FUENTES_CIFRAS.md`](FUENTES_CIFRAS.md) y vistas en vivo (`Hoy 20/12/2026`, `REData`, `EMS`, `PVGIS +3,57 %`). |
| **Aviso de planta ficticia** | **OK** | Visible **`11,90 s`** en `B1` + `B8` (`≥ 3 s`), en el corte `15 s`, en ambas portadas y en `POST_LANZAMIENTO.md`. |
| **Subtítulos** | **OK** | Eliminados del vídeo por petición explícita del autor (`D19`); `.srt` aparte disponibles si se quieren subir como CC nativo. |
| **Audio normalizado** | **OK** | Principal: **`−14,15 LUFS` / `−1,50 dBTP`**; corte 15 s: **`−14,25 LUFS` / `−1,50 dBTP`**. |
| **Calidad técnica** | **OK** | `H.264 High`, `yuv420p`, `color_range=tv`, `bt709`, `30 fps`, `AAC 48 kHz`, `faststart=True`, todos `< 35 MB`. |
| **Calidad visual** | **OK** | `33` fotogramas + `2` portadas revisados: `0` pines flotantes, `0` recortes, `0` solapes, `0` pantallas de carga. |
| **Seguridad y licencias** | **OK** | Cero tokens, correos o rutas personales; licencias completas en [`LICENCIAS_MEDIA.md`](LICENCIAS_MEDIA.md). |

## 4. Orden de publicación sugerido

1. **Día 1:** `POST_LANZAMIENTO.md` (`1.242` car.) + `vega_lanzamiento_4x5.mp4` + `portada_4x5.png` (opcional: subir `vega_lanzamiento_es.srt` / `_en.srt` como CC nativo de LinkedIn).
2. **Día 3:** Post de presentación + `carrusel_vega_construccion.pdf`.
3. **Días 5, 8, 10, 12, 15, 17 y 19:** Posts `1` a `7` de `HILO.md` con sus adjuntos en `docs/campaign/hilo/`.
