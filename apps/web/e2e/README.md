# Tests visuales y de rendimiento (Playwright)

## Qué cubre `pnpm test:visual` (`e2e/visual.spec.ts`)
- Presupuesto de la vista principal (`docs/PRODUCT.md` §3 y §12):
  - `≤ 5` grupos de control persistentes marcados con `data-control="…"` (`language`, `chapters`,
    `timeline`; en semana 3 se sumarán `Escena|Sala` y `Cómo está hecho`) y ningún control
    interactivo persistente fuera de ellos;
  - `≤ 5` valores numéricos en `.values`;
  - aviso de planta ficticia siempre visible;
  - apertura de la ficha de equipo con `?eq=PV-B03` y cierre con `Esc`.
- Cero errores de consola (`console.error`), excepciones no capturadas (`pageerror`) ni respuestas
  HTTP `≥ 400`.
- Capturas de referencia (`1280×720`, `prefers-reduced-motion: reduce`, tras `data-frame-ready="true"`
  y carga de fuentes) de `/` (intro), `/planta?cap=1..5` y `/planta?cap=3&eq=PV-B03`:
  - `*-hud.png`: capa `<canvas>` oculta mediante `e2e/mask-canvas.css` (`stylePath`), de modo que el
    HUD, los textos y la ficha se comparan **exactos** (`maxDiffPixels: 0`) en CI Linux;
  - `*-scene.png`: escena 3D completa + HUD con tolerancia de rasterización WebGL (`maxDiffPixelRatio: 0.02`
    en Linux).

## Datos en vivo de prueba
Ninguna suite sale a la red: `e2e/liveRuns.ts` responde por `live-runs`, Supabase y REData. Lo que
sirve en `history/` está en `e2e/fixtures/live-archive/` y lo escribe el propio motor:
```bash
uv run --directory engine python ../apps/web/e2e/fixtures/make_live_archive.py
```
La web compilada solo pide datos en vivo si se construyó con `VITE_LIVE_RUNS_URL`. Si esa variable
apunta en tu entorno a otra dirección, compila con la pública antes de lanzar las suites:
```bash
VITE_LIVE_RUNS_URL=https://raw.githubusercontent.com/Alfonsomongee/central-fv-bess/live-runs/ pnpm build
```

## Cómo regenerar las capturas de referencia
Las capturas de referencia (`e2e/__snapshots__/*.png`) se generan en **CI Linux** para evitar
diferencias de rasterización tipográfica (DirectWrite vs FreeType) y de WebGL entre sistemas.

### Opción recomendada (CI Linux vía GitHub Actions)
1. Lanza el workflow manual sobre tu rama:
   ```bash
   gh workflow run update-visual-snapshots.yml --ref <rama>
   ```
2. Espera a que termine y descarga el artefacto `visual-snapshots-linux`:
   ```bash
   gh run download <run-id> -n visual-snapshots-linux -D apps/web/e2e/__snapshots__
   ```
3. Revisa visualmente las imágenes nuevas antes de hacer commit (incluyendo revisión contra
   `docs/DESIGN.md`).

### Regeneración local (solo diagnóstico en tu máquina)
```bash
pnpm build
pnpm --filter @vega/web exec playwright test e2e/visual.spec.ts --update-snapshots=all
```
En Windows las fuentes y la GPU difieren ligeramente de Linux: no subas capturas generadas en
Windows como referencia definitiva de CI.

## Medición de FPS en escritorio (`test:fps`)
`e2e/fps.spec.ts` mide los FPS reales (`requestAnimationFrame`) en Chromium con GPU de escritorio
durante reproducción `×600` y vuelos de cámara entre capítulos (`1 → 5`), contra el objetivo de
**60 fps** de `docs/PRODUCT.md` §12. No se ejecuta en CI porque SwiftShader (renderizado por CPU)
no refleja el rendimiento en escritorio.

```bash
pnpm build
pnpm --filter @vega/web test:fps
```
El resumen queda en `apps/web/test-results/fps-report.json`.
