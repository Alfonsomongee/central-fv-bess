# Tests de navegador (Playwright)

Prueban la web compilada (`dist`) servida por `vite preview` en `127.0.0.1:4173`. Todas las suites comparten ese puerto:
se lanza un solo proceso de Playwright a la vez.

```bash
pnpm build
pnpm --filter @vega/web test:resilience
pnpm --filter @vega/web exec playwright test e2e/tour.spec.ts   # una sola suite
```

## Qué cubre cada suite

| Comando | Archivos | Qué protege |
|---|---|---|
| `test:visual` | `visual` | Presupuesto de controles y valores (`docs/PRODUCT.md` §3), ficha, directorio, glosario, vistas en español e inglés y capturas de referencia |
| | `prelaunch` | Medidas de la página: primera pintura, alturas en móvil y portátil, barra superior, notas dentro de su bloque |
| `test:resilience` | `resilience` | Errores, reintentos, parámetros imposibles, 404 y política de seguridad (CSP) |
| | `sources` | Cada fuente caída por separado: índice, run, aire y subastas, REData, año por cuartos de hora, histórico |
| | `live-days`, `history`, `grid-services` | Días reales y su archivo, registro diario y comparación de la previsión, servicios de red |
| | `scene` | La escena sin WebGPU, sin WebGL 2, con la tarjeta perdida una y dos veces; reposo, pestaña oculta, cámara y cambios de página |
| | `film` | Película: espera, pausa, salida, subtítulos y movimiento reducido |
| `test:seo` | `seo` | Metadatos, mapa del sitio y estructura de cada ruta |
| `test:perf` | `perf` | Qué se descarga en cada página, fuente, modelos, sombreadores, CLS y LCP |
| `test:ui` | `cover` | El gesto de la portada: apretar, soltar, toque corto, teclado, interrupciones, enlaces compartidos, fotogramas y sus fallos |
| | `ui-responsive` | Desbordes, 44 px táctiles, colores forzados y estados de los controles |
| | `audit` | Cada página a cuatro tamaños y en dos idiomas: consola limpia, nada pedido dos veces, títulos en orden, nada cortado |
| `test:a11y` | `a11y-keyboard`, `tables`, `vocabulary` | Teclado y foco, tablas con nombre, siglas explicadas |
| | `tour` | Portada, planos del recorrido, cierre y anexo |
| `test:fps` | `fps` | Fotogramas por segundo en un escritorio con tarjeta gráfica; no corre en CI |

## Con escena y sin escena
CI no tiene tarjeta gráfica y dibuja por procesador. La web lo detecta y enseña el vídeo, salvo que la dirección pida un
nivel. Para que un test vea lo mismo en cualquier máquina, `e2e/device.ts` ofrece:

- `withoutScene(page)`: el navegador dice que dibuja por procesador. Es lo normal en los tests de textos, datos, teclado
  y maquetación. Un `?quality=` en la dirección sigue mandando.
- `smallPhone(page)`: un móvil con poca memoria, que empieza en el nivel `low` y puede caer al vídeo.
- `withoutWebGPU(page)` y `withoutAnyGraphics(page)`: navegadores sin esas interfaces.
- `countDraws(page)` y `loseDevice(page)`: cuentan los dibujos y quitan la tarjeta. Necesitan WebGL 2.

Los tests que dibujan la escena usan `?quality=low&gpu=webgl`. Por procesador, el primer fotograma a 1280 × 720 tarda unos
11 s: son pocos y tienen su propio tiempo máximo. Para lanzarlos como en CI:

```bash
CI=1 pnpm --filter @vega/web exec playwright test e2e/scene.spec.ts
```

`data-frame-ready="true"` en `.scene` dice que hay una imagen completa, y `data-furnished` en su `canvas`, que ya han llegado
las estrellas, el suelo y los árboles. Antes de contar dibujos o de hacer una captura hay que esperar a lo segundo.

## Datos en vivo de prueba
Ninguna suite sale a la red: `e2e/liveRuns.ts` responde por `live-runs`, Supabase y REData. Lo que
sirve en `history/` está en `e2e/fixtures/live-archive/` y lo escribe el propio motor:
```bash
uv run --directory engine python ../apps/web/e2e/fixtures/make_live_archive.py
```
La web compilada pide los días reales a `VITE_LIVE_RUNS_URL` y, si no está, a la rama pública `live-runs`. Los tests
responden a las direcciones que contienen `/live-runs/`: si esa variable apunta en tu entorno a otro sitio, vacíala al
compilar, o los días de prueba no llegarán.
```bash
VITE_LIVE_RUNS_URL= pnpm build
```

## Capturas de referencia
Están en `e2e/__snapshots__/` y se generan en **CI Linux**, porque la tipografía y el dibujo cambian entre sistemas.

- `*-hud.png`: la página sin lo que hay detrás, sea escena o vídeo (`e2e/mask-canvas.css`). En Linux se comparan exactas.
- `*-phone-hud.png`: lo mismo a 390 × 844.
- `*-scene.png`: la escena con la página encima, en el nivel `low` y con una tolerancia del 2 %.

Para regenerarlas:
1. Lanza el workflow sobre tu rama: `gh workflow run update-visual-snapshots.yml --ref <rama>`.
2. Cuando termine, descarga el artefacto:
   `gh run download <run-id> -n visual-snapshots-linux -D apps/web/e2e/__snapshots__`.
3. Mira las imágenes una a una contra `docs/DESIGN.md` antes de hacer commit.

No subas capturas hechas en Windows. Para ver las de tu máquina, escríbelas fuera del repositorio con una configuración
propia que cambie `snapshotPathTemplate`.

## Fotogramas por segundo
`e2e/fps.spec.ts` mide con `requestAnimationFrame` la reproducción del día y los vuelos entre capítulos, contra los 60 fps de
`docs/PRODUCT.md` §12. Abre una ventana de Chromium y necesita una tarjeta gráfica. El resumen queda en
`apps/web/test-results/fps-report.json`.
