# Informe de producción — Vídeo de lanzamiento Vega del Guadiana (v2.1)

> Licencia: CC BY 4.0 · Fecha: `2026-12-20` · Pipeline reproducible: `pnpm campaign:render` (`scripts/campaign/render-campaign.mjs`).

## 1. Arquitectura de producción v2.1 (sin subtítulos quemados)

**Opción elegida:** **Playwright con reloj virtual (`__vegaClock`) + capturas reales nativas por formato (`4:5` y `16:9` a `2×`) + compositor `PIL`/FFmpeg con escenario Apple minimalista (`scripts/campaign/compose-v2.py`) + láminas mínimas `B7`/`B8` (`scripts/campaign/plates-v2.mjs`)**, sin Remotion (`D08`, `D18`, `D19`).

- **Sin subtítulos quemados (`D19`):** a petición explícita del autor se eliminaron las tarjetas de subtítulos incrustadas y los MP4 `_en.mp4` con subtítulos quemados. Los `.srt` (`vega_lanzamiento_{es,en}.srt`, `vega_15s_{es,en}.srt`) se conservan aparte en `dist/campaign/` como subtítulos opcionales nativos de LinkedIn.
- **Escenario editorial Apple minimalista:**
  - Lienzo `#0A0A0C`, tipografía local `Inter` + `JetBrains Mono` (SIL OFL 1.1), acento único `#88C888` y punto `#FF9F0A` para límites `xfail`.
  - Las vistas interactivas (`B2a`, `B3`, `B4a`, `B4b`, `B5a1`, `B5a2`, `B5b`, `B6a`, `B6b`, `B6c`) se enmarcan en un escenario con esquinas redondeadas (máscara `4×` supersampleada anti-aliased) y borde fino `1 px` `rgba(255, 255, 255, 0.10)`:
    - **`4:5` (`1080×1350`):** escenario `1000×1060` (`y = 188..1248`, cabecera propia en `y = 0..184`, margen inferior limpio `102 px`).
    - **`16:9` (`1920×1080`):** escenario `1616×909` (`y = 116..1025`, cabecera propia en `y = 0..112`, margen inferior limpio `55 px`).
  - `B1` (portada `/`), `B2b` (subestación nocturna `22:00` en 3D puro), `B7` (única lámina gráfica) y `B8` (cierre) van a pantalla completa.
- **Capturas nativas por formato (`dpr = 2`):** cada bloque se captura en un viewport adaptado a su relación de aspecto para evitar recortes horizontales en `4:5` (`540×675` a `920×975`, y `800×1000` en `B2b` para evitar la media query móvil `< 768 px`).
- **Transiciones:** fundidos cruzados `xfade=transition=fade` de `0,18 s` entre sub-planos (`B2`, `B4`, `B5`, `B6`) y `0,22 s` entre bloques (`B1–B8`).
- **Nota sobre `live-runs` en compilaciones locales:** si existe `apps/web/.env.local` con `VITE_LIVE_RUNS_URL=/live-test/`, debe recompilarse `apps/web/dist` exportando `VITE_LIVE_RUNS_URL="https://raw.githubusercontent.com/Alfonsomongee/central-fv-bess/live-runs/"` para que `/operacion?day=today` cargue datos reales en vivo (`Hoy 20/12/2026`, `EMS` y demanda peninsular de `REData`). No se modificó `apps/web/.env.local`.

## 2. Alineación de la locución v2 (`media/campaign/vo_es.mp3`)

- **Audio entregado por el autor:** `media/campaign/vo_es.mp3` (`64,914 s`, `1.055.565` bytes).
- **Alineador:** `scripts/campaign/align-vo.py` (`scipy-acoustic-vad-dp-forced-aligner`, 17 frases `B1–B8`, `LEAD_IN_S = 0,30 s`, `TAIL_HOLD_S = 1,30 s`).
- **Duración total:** **`66,51 s`** nominales (`66,47 s` tras redondeo de fotogramas a `30 fps`); corte reutilizable `15 s` (`14,97 s`).
- **Bloques:** `B1` `0,00→6,86` (`6,86 s`) · `B2` `6,86→18,67` (`11,81 s`) · `B3` `18,67→29,09` (`10,42 s`) · `B4` `29,09→37,75` (`8,66 s`) · `B5` `37,75→45,52` (`7,76 s`) · `B6` `45,52→54,10` (`8,59 s`) · `B7` `54,10→61,47` (`7,37 s`) · `B8` `61,47→66,51` (`5,04 s`).
- **Peso del respaldo (`B4–B7`):** `32,38 s` (`48,7 %` del total / `49,9 %` de la voz; con `B3` de datos anuales reales: `64,4 %`).
- **Aviso de planta ficticia (`B1` + `B8`):** `11,90 s` (`≥ 3 s`).

## 3. Mezcla de audio y medición EBU R128 (`ffmpeg -af loudnorm`)

Sin música externa (`D07`). Normalización en 2 pasadas (`scripts/campaign/audio-mix.py` → `docs/campaign/data/loudness_report.json`):

| Máster | Sonoridad integrada (LUFS) | Pico verdadero (dBTP) | LRA (LU) | Estado (`−14 ± 1` / `≤ −1,0`) |
|---|---:|---:|---:|---|
| Pieza principal (`master_es_48k.wav`) | **`−14,15 LUFS`** | **`−1,50 dBTP`** | `2,30 LU` | **OK** |
| Corte 15 s (`master_15s_48k.wav`) | **`−14,25 LUFS`** | **`−1,50 dBTP`** | `8,90 LU` | **OK** |

## 4. Especificaciones de exportación (`ffprobe`)

Codificación final: `H.264 High`, `yuv420p`, `color_range=tv`, `colorspace=bt709`, `30 fps`, `AAC 48 kHz`, `-movflags +faststart`.

| Archivo (`dist/campaign/`) | Resolución | Vídeo | Audio | Duración | Tamaño | `faststart` |
|---|---|---|---|---:|---:|---|
| `vega_lanzamiento_4x5.mp4` | `1080×1350` | `h264/High`, `yuv420p tv`, `bt709`, `30 fps` | `aac 48 kHz`, `187 kbps` | `66,47 s` | `28,73 MB` | `True` |
| `vega_lanzamiento_16x9.mp4` | `1920×1080` | `h264/High`, `yuv420p tv`, `bt709`, `30 fps` | `aac 48 kHz`, `187 kbps` | `66,47 s` | `32,99 MB` | `True` |
| `vega_15s_4x5.mp4` | `1080×1350` | `h264/High`, `yuv420p tv`, `bt709`, `30 fps` | `aac 48 kHz`, `161 kbps` | `14,97 s` | `8,17 MB` | `True` |
| `portada_4x5.png` | `1080×1350` | PNG | — | — | `1008,6 KB` | — |
| `portada_16x9.png` | `1920×1080` | PNG | — | — | `1405,0 KB` | — |

Todos los MP4 quedan muy por debajo del tope de `200 MB` y cumplen los límites vigentes de LinkedIn (`https://www.linkedin.com/help/lms/answer/a426207`).

## 5. Control de calidad visual (v2 → v2.1)

Se extrajeron `33` fotogramas clave (`15` en `4:5`, `15` en `16:9` y `3` del corte de `15 s`) más las `2` portadas y se revisaron visualmente:

- **Defectos detectados en v2 y corregidos en v2.1:**
  1. Portadas (`4:5` y `16:9`): aparecía el pin flotante 3D `.scene-label` (`Seguidores`) → ocultado con `.scene-label { display: none !important; }`.
  2. Recortes horizontales en `4:5` (`B1`, `B2a`, `B3`, `B5a2`, `B6a–c`) y solapes de rótulo superior / HUD inferior → escenario Apple redondeado con cabecera en banda propia + capturas nativas por formato + eliminación de subtítulos quemados (`D19`).
  3. `/operacion` mostraba el día extremo en lugar de `Hoy` + `REData` + `EMS` → recompilado `apps/web/dist` con `VITE_LIVE_RUNS_URL` de producción; confirmados `day=today ("Hoy20/12/2026")`, `ems=true` y `redata=true` en ambos formatos.
  4. `color_range` sin etiquetar → añadido `scale=in_range=full:out_range=limited` y `-color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709`.
- **Defectos residuales detectados solo en `4:5` y corregidos con `--only=4x5`:**
  5. `4x5_B2b`: viewport `600×750` disparó `@media (max-width: 767px)` (`.scene--tour { height: 42dvh }`), dejando el 58 % inferior gris plano → subido a `800×1000` y forzado `.scene, .scene--tour { top: 0 !important; bottom: 0 !important; height: 100% !important; }`.
  6. `4x5_B5b`: paneo a `cx_n=0,58, z=1,12` recortaba ~`120 px` izquierdos del panel RMS y dejaba visible la barra móvil `Relato | Gráficas RMS` → centrado (`0,50, 0,49, 1,00→1,03`), ocultado `.event-mobile-tabs` y fijado `.event-panel { top: 0 !important; }`.
  7. `4x5_B5a`: ocultado `.story--dimmed` para dejar el patio 3D del transformador totalmente despejado junto a la ficha `TR-30-220`.
- **Resultado final re-verificado:** `0` defectos visibles, `0` subtítulos quemados, `0` pines flotantes, `0` recortes o solapes, `0` pantallas de carga y `REData` + `EMS` reales en vivo.
