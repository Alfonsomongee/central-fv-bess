# Informe de producción — Vídeo de lanzamiento Vega del Guadiana

> Licencia: CC BY 4.0 · Fecha: `2026-12-19` · Pipeline reproducible: `pnpm campaign:render` (`scripts/campaign/render-campaign.mjs`).

## 1. Elección de herramienta de producción (§3.1)

**Opción elegida:** **Playwright con reloj virtual (`__vegaClock`) + láminas HTML/SVG deterministas con `@vega/ui-tokens` y `Archivo Variable` + FFmpeg `9.1`** (decisión `D08`).

- **Descarte de Remotion:** según su licencia oficial (`https://www.remotion.dev/docs/license`), la licencia gratuita solo aplica a particulares o empresas de hasta **3 personas** (licencia de pago a partir de 4). Además, añadir Remotion exigiría nuevas dependencias React fuera del stack de `apps/web` y duplicar el motor de render WebGL.
- **Ventaja del pipeline elegido:** reutiliza `scripts/render-video.mjs` ya probado en el repositorio, captura la escena 3D fotograma a fotograma (nunca en tiempo real) a doble resolución interna (`2160×2700` en 4:5 y `3840×2160` en 16:9) con reducción Lanczos a `30 fps`, y reutiliza exactamente los tokens de color y la tipografía auto-alojada `Archivo Variable` sin dependencias de pago ni llamadas a terceros.

## 2. Alineación de la locución y sincronía por plano (§5.1)

- **Audio entregado por el autor:** `media/campaign/vo_es.mp3` (`44,1 kHz`, `128 kbps`, `65,071 s`, `1.058.073` bytes).
- **Herramienta de alineación:** `scripts/campaign/align-vo.py` con **`scipy-acoustic-vad-dp-forced-aligner`** (decisión `D14`: alineador acústico determinista en Python puro + NumPy + FFmpeg que detecta islas de voz por envolvente RMS de 10 ms y alinea las 18 frases exactas mediante programación dinámica sobre duración silábica y pausas SSML; no se usó `faster-whisper` porque `uv` no estaba en el `PATH` del entorno y Windows Smart App Control bloquea DLLs nativas compiladas).
- **Comprobación visual de la envolvente:** `vo_alignment_check.png` confirmó que cada uno de los 10 cortes entre planos (`P1`→`P11`) cae en el centro exacto de un silencio acústico.
- **Duración total:** `0,40 s` de silencio inicial + `65,071 s` de locución + `1,60 s` de reposo final = **`67,071 s`** (dentro de `60–75 s`).
- **Peso del respaldo real (`P5`–`P10`):** **`35,465 s` / `67,071 s` = `52,9 %`** (`≥ 50 %` exigidos).
- **Aviso de planta ficticia (`P1` + `P11`):** **`13,066 s`** (`≥ 3 s` exigidos).

| Plano | Entrada (s) | Salida (s) | Duración (s) | Bloque |
|---|---:|---:|---:|---|
| **P1** · Gancho 3D amanecer + aviso | `0,000` | `5,635` | `5,635` | Narrativo |
| **P2** · Mediodía (`−0,39 €/MWh`, `96 MW`) | `5,635` | `11,990` | `6,355` | Narrativo |
| **P3** · Noche (`167,20 €/MWh`, `96 MW`) | `11,990` | `14,205` | `2,215` | Narrativo |
| **P4** · Balance (`56.653 €` vs `11.918 €`) | `14,205` | `24,175` | `9,970` | Narrativo |
| **P5** · 5 fuentes + CSV reales | `24,175` | `32,580` | `8,405` | **Respaldo** |
| **P6** · Flujo horario (`daily-run.yml`) | `32,580` | `37,180` | `4,600` | **Respaldo** |
| **P7** · Librerías abiertas + RMS (`48` refs) | `37,180` | `43,540` | `6,360` | **Respaldo** |
| **P8** · Registro `259` + `BOE-A-2020-8965` | `43,540` | `49,190` | `5,650` | **Respaldo** |
| **P9** · Traza continua 4 estaciones | `49,190` | `53,620` | `4,430` | **Respaldo** |
| **P10** · `834` pruebas + contrastes + `xfail` | `53,620` | `59,640` | `6,020` | **Respaldo** |
| **P11** · Cierre + aviso + DOI | `59,640` | `67,071` | `7,431` | Narrativo |

### Verificación de antelación de cifras en pantalla

Ninguna cifra entra después de que la voz la pronuncie (`entry_s = word_start_s − 0,15 s`):

| Cifra | Plano | Palabra ancla | Inicio voz (s) | Entrada cifra (s) | Antelación |
|---|---|---|---:|---:|---:|
| `96 MW` | `P2` | «noventa» | `10,352` | `10,202` | **`−0,15 s`** |
| `56.653 €` | `P4` | «cincuenta» | `17,620` | `17,470` | **`−0,15 s`** |
| `11.918 €` | `P4` | «once» | `22,004` | `21,854` | **`−0,15 s`** |
| `5 fuentes` | `P5` | «cinco» | `25,435` | `25,285` | **`−0,15 s`** |
| `48 referencias` | `P7` | «cuarenta» | `39,328` | `39,178` | **`−0,15 s`** |
| `259 parámetros` | `P8` | «Doscientos» | `43,830` | `43,680` | **`−0,15 s`** |
| `834 pruebas` | `P10` | «Ochocientas» | `53,930` | `53,780` | **`−0,15 s`** |

## 3. Mezcla de audio y medición EBU R128 (`ffmpeg -af loudnorm`)

Sin música externa (`D07`). Transiciones deterministas sintetizadas en NumPy (`108→72 Hz` a `−26 dBFS`, `0,16 s` en `P2`, `P5`, `P11`; pulso `880 Hz` a `−29/−30 dBFS`, `0,035 s` en `P6` y estaciones de `P9`). Normalización en 2 pasadas con `loudnorm=I=-14.0:TP=-1.5:LRA=9:linear=true` (`scripts/campaign/audio-mix.py` → `docs/campaign/data/loudness_report.json`):

| Máster | Duración (s) | Frecuencia | Sonoridad integrada (LUFS) | Pico verdadero (dBTP) | LRA (LU) | Estado (`−14 ± 1` / `≤ −1,0`) |
|---|---:|---:|---:|---:|---:|---|
| Pieza principal (`master_es_48k.wav`) | `67,071` | `48.000 Hz` | **`−14,11 LUFS`** | **`−1,49 dBTP`** | `2,70 LU` | **OK** |
| Corte 15 s (`master_15s_48k.wav`) | `15,000` | `48.000 Hz` | **`−14,23 LUFS`** | **`−1,50 dBTP`** | `4,60 LU` | **OK** |

## 4. Especificaciones de exportación y límites de LinkedIn

- **FFmpeg:** `Gyan.FFmpeg 9.1` full static build (instalado a nivel de usuario).
- **Codificación final:** `H.264 High`, `yuv420p` (rango TV limitado), `30 fps`, `AAC 48 kHz` (`185 kbps` principal / `167 kbps` corte 15 s, target `192 kbps`), `+faststart` (`moov` antes de `mdat`).
- **Límites verificados en LinkedIn:** ayuda oficial (`https://www.linkedin.com/help/lms/answer/a426207`, HTTP 200 el `2026-12-19`). Las publicaciones orgánicas admiten MP4 hasta `5 GB` (Campaign Manager hasta `500 MB`) y `10–60 fps`; todas nuestras exportaciones quedan **por debajo de `11 MB`** (margen amplio frente al tope de `200 MB` del encargo).

| Archivo (`dist/campaign/`) | Resolución | Vídeo | Audio | Duración | Tamaño | `faststart` |
|---|---|---|---|---:|---:|---|
| `vega_lanzamiento_4x5.mp4` | `1080×1350` | `h264/High`, `yuv420p tv`, `30 fps` | `aac 48 kHz`, `185 kbps` | `67,07 s` | `8,13 MB` | `True` |
| `vega_lanzamiento_4x5_en.mp4` | `1080×1350` | `h264/High`, `yuv420p tv`, `30 fps` | `aac 48 kHz`, `185 kbps` | `67,07 s` | `7,96 MB` | `True` |
| `vega_lanzamiento_16x9.mp4` | `1920×1080` | `h264/High`, `yuv420p tv`, `30 fps` | `aac 48 kHz`, `185 kbps` | `67,07 s` | `10,46 MB` | `True` |
| `vega_lanzamiento_16x9_en.mp4` | `1920×1080` | `h264/High`, `yuv420p tv`, `30 fps` | `aac 48 kHz`, `185 kbps` | `67,07 s` | `10,46 MB` | `True` |
| `vega_15s_4x5.mp4` | `1080×1350` | `h264/High`, `yuv420p tv`, `30 fps` | `aac 48 kHz`, `167 kbps` | `15,00 s` | `2,98 MB` | `True` |

## 5. Control de calidad visual (25 fotogramas + 2 portadas)

Se extrajo con `ffmpeg -ss` un fotograma representativo de cada uno de los 11 planos en **4:5** y **16:9** (`22` fotogramas) más `3` fotogramas de `vega_15s_4x5.mp4` y las `2` portadas estáticas, y se revisaron visualmente uno a uno.

- **Defectos detectados en la primera pasada:**
  1. `P2` y `P3` (`4:5` y `16:9`): la etiqueta `€/MWh` solapaba ligeramente el valor `180` en el eje Y; en `16:9`, `22:00` tocaba `24:00` en el eje X.
  2. `P5` (`4:5`): la parte inferior del panel `mini-curve` (`14:00 · −0,39`) quedaba recortada detrás de la caja de subtítulos.
  3. `P8` (`4:5` y `16:9`): el parámetro adimensional `poi.reactive_q_over_p_min_ratio` se mostraba como `0.3 1` y la etiqueta `design` salía en inglés (`DESIGN`).
  4. Formato de píxel: las capturas `.jpg` intermedias propagaban `yuvj420p` (rango completo) en lugar de `yuv420p` (rango TV).
- **Correcciones aplicadas y re-verificadas:**
  - `scripts/campaign/plates.mjs`: ampliado `padL` a `82 px`, desplazadas las etiquetas `€/MWh` y `MW` encima del eje, ticks uniformes `00:00 / 06:00 / 12:00 / 18:00 / 24:00`, compactado vertical de `P5` en `4:5` para librar `y = 1090`, formateo adimensional `0,3 pu` y traducción `DISEÑO` / `ILUSTRATIVO` en `P8`.
  - `scripts/campaign/render-campaign.mjs`: añadido `scale=in_range=full:out_range=limited` y `-color_range tv` en todas las salidas.
  - Se reaplicó el parche sobre los 5 vídeos y se inspeccionaron 7 nuevos fotogramas (`4x5_P2`, `4x5_P3`, `4x5_P5`, `4x5_P8`, `16x9_P2`, `16x9_P3`, `16x9_P8`) más un repaso específico sobre `4:5 P5` (`vega_lanzamiento_4x5.mp4` y `_en.mp4`) para eliminar un resto residual de borde de `25 px` sobre la franja de subtítulos.
  - **Resultado final:** `0` defectos visibles, `0` secretos o rutas personales, `0` solapamientos y `0` fotogramas negros o vacíos.
