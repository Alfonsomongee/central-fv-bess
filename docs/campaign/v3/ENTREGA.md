# Campaña v3: entrega

> Fecha: 2026-12-21 · Plan: [`PLAN.md`](PLAN.md) · Locución: [`LOCUCION.md`](LOCUCION.md) ·
> Decisiones: `D20` y `D21` en [`../DECISIONES.md`](../DECISIONES.md)

Simulador híbrido auditable de una planta ficticia; datos y cálculos reales. Todo lo de esta
carpeta se regenera desde el repositorio con los comandos del final.

## 1. Archivos

| Pieza | Ruta | Formato |
|---|---|---|
| Vídeo para LinkedIn (Post 1) | `dist/campaign/v3/vega_lanzamiento_4x5.mp4` | 1080×1350, H.264 + AAC, 30 fps, sin subtítulos |
| Vídeo para web y escritorio | `dist/campaign/v3/vega_lanzamiento_16x9.mp4` | 1920×1080, H.264 + AAC, 30 fps, sin subtítulos |
| Presentación (versionada) | `docs/campaign/v3/vega_presentacion.pdf` | 12 páginas 1080×1350 |
| Presentación (copia de trabajo) | `dist/campaign/v3/vega_presentacion.pdf` | idéntica |
| Serie de LinkedIn | `docs/campaign/v3/LINKEDIN.md` | 7 entregas, texto, adjuntos y primer comentario |
| Imágenes de los posts | `dist/campaign/v3/posts/final/P3_1 … P7_2.png` | 12 PNG |
| Locución | `media/campaign/v3/vo_es.mp3` | ElevenLabs, 2 min 45 s |
| Alineación palabra a palabra | `docs/campaign/data/vo_v3_alignment.json` | JSON |

Imágenes por entrega (el Post 1 lleva el vídeo 4:5; el Post 2, el PDF como documento):

| Post | Adjuntos |
|---|---|
| 3 | `P3_1_sin_bateria.png`, `P3_2_con_bateria.png`, `P3_3_dia.png` |
| 4 | `P4_1_precio_capturado.png`, `P4_2_matriz.png`, `P4_3_historico.png` |
| 5 | `P5_1_operacion.png`, `P5_2_ems.png` |
| 6 | `P6_1_registro.png`, `P6_2_validacion.png` |
| 7 | `P7_1_anexo.png`, `P7_2_limites.png` |

## 2. Antes de publicar

1. Fusionar `feat/campaign-launch` en `main` antes del Post 1: el primer comentario enlaza al PDF
   de `docs/campaign/v3/` en GitHub.
2. Las capturas de la sala de control son del 21/12/2026 y la web cambia cada día; el texto de
   los posts lo dice.
3. Los boletines ERNI solo aparecen como límite en la página 12 del PDF (2 cargados, 2 sin
   publicar, 8 pendientes; 0 de 12 contrastados).

## 3. Control de calidad

**Vídeo** (ambos formatos, 2 min 47 s; 4:5 de 45 MB y 16:9 de 55 MB):

- Solo dos pistas, H.264 High `yuv420p` BT.709 y AAC 48 kHz; ninguna pista de subtítulos ni
  subtítulos quemados. Los únicos textos añadidos son cinco rótulos editoriales y la tarjeta de cierre.
- Sonoridad integrada −14,1 LUFS, pico verdadero −1,3 dBTP, LRA 2,7 LU, sin música.
- Sincronía: la voz entra en el mismo instante en los dos formatos (0,56 s y 7,00 s), con el
  adelanto de 0,5 s del montaje; cada plano se corta según la alineación palabra a palabra.
- Fotogramas clave de cada bloque revisados en `dist/campaign/v3/qa/` (hojas `s45_*.jpg` y
  `s169_*.jpg`): sin destellos de carga (reloj virtual), sin desbordes y con tablas legibles en
  4:5 tras ajustar el zoom de PVGIS. El rótulo de los normativos termina antes del corte a
  «Parámetros ilustrativos».

**PDF:** 12 páginas rasterizadas en `dist/campaign/v3/pdf_pages/` y revisadas una a una; el script
comprueba que no hay desbordes. La página 7 muestra las cuatro filas del motor EMS.

**LinkedIn:** las 7 entregas tienen 1.291, 1.091, 1.222, 983, 1.096, 1.255 y 1.062 caracteres, todas
por debajo de 1.300. Las 12 imágenes son de 2160×2700 y se leen a 390 px de ancho.

**Cifras y textos:** cada cifra se contrastó con los artefactos publicados (`runs/`, `validation/`,
`registry/`). Una revisión independiente encontró 4 bloqueos y 16 matices, todos corregidos en
posts, PDF y fichas (detalle en `D21`). La locución grabada se matiza con rótulos (ver la nota
final de `LOCUCION.md`).

**Fuera de esta entrega:** la etiqueta de la interfaz «Óptimo teórico (OMIE ex post)» confunde,
porque lo que distingue a esa estrategia es la irradiancia observada. Va en un PR aparte.

## 4. Regenerar

```bash
node scripts/campaign/v3/capture.mjs --format=4x5      # y --format=16x9 (fotogramas de la web en producción)
node scripts/campaign/v3/overlays.mjs                  # cursor, rótulos y cierre
engine/.venv/Scripts/python.exe scripts/campaign/v3/compose.py --format 4x5   # y 16x9
engine/.venv/Scripts/python.exe scripts/campaign/v3/extract.py   # series para gráficos
node scripts/campaign/v3/stills.mjs                    # capturas fijas para el PDF
node scripts/campaign/presentation.mjs                 # PDF
node scripts/campaign/v3/post_captures.mjs             # capturas móviles de los posts
node scripts/campaign/v3/post_cards.mjs                # fichas de los posts
```

`engine/.venv/Scripts/python.exe scripts/campaign/v3/align.py` rehace la alineación si cambia el audio.
