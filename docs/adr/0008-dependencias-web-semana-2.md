# ADR 0008 — Dependencias de la web (semana 2) y restricciones de Smart App Control

- Estado: aceptada (el autor la aprueba en la conversación del 2026-12-08)
- Fecha: 2026-12-08

## Contexto
La semana 2 crea `apps/web`: escena 3D, línea de tiempo, capítulos, ficha de equipo y URL
compartible (PRODUCT §4–6), además de los generadores de activos 3D de ADR 0003. El stack de CLAUDE.md
nombra Vite, React 19, React Three Fiber, Zustand y uPlot. El resto necesita este ADR.

Antes de proponer se comprobó en la máquina del autor (Smart App Control activado) el 2026-12-08.
Las pruebas se hicieron en una carpeta temporal fuera del repo.

| Prueba | Resultado |
|---|---|
| Vite 8.4.2: build de React + R3F | **bloqueado**. Smart App Control impide cargar `rolldown-binding.win32-x64-msvc.node`. |
| Vite 8 con el binding WASM de Rolldown (`@rolldown/binding-wasm32-wasi`, `NAPI_RS_FORCE_WASI=1`) | carga, pero no resuelve rutas de Windows (`UNRESOLVED_ENTRY` en `C:\…`), tampoco con `--configLoader runner` |
| Vite 7.3.8 con Rollup y esbuild sustituidos por `@rollup/wasm-node` 4.70.0 y `esbuild-wasm` 0.27.7 | **funciona**: build en 2 s; el servidor de desarrollo sirve la escena R3F y Playwright la dibuja sin errores de consola |
| Playwright 1.65.2 con Chromium 159 | arranca; la página tiene WebGL2 |
| hyparquet 1.34.3 + hyparquet-compressors | lee `2026-05-26.parquet` (zstd, 96 filas) en Node |
| gltf-validator 2.0.0-dev.3.10 | carga en Node |

## Decisión

| Necesidad | Elección | Licencia | Alternativas descartadas | Motivo |
|---|---|---|---|---|
| Servidor de desarrollo y build | **Vite 7** + `@vitejs/plugin-react` 5 | MIT | Vite 8 (Rolldown bloqueado); Next.js (lo descartó el autor el 2026-12-08: SSR y enrutado propios que el producto no necesita) | Stack de CLAUDE.md, con la versión que funciona bajo Smart App Control |
| Rollup y esbuild | **`@rollup/wasm-node`** y **`esbuild-wasm`** mediante `pnpm.overrides` | MIT | binarios nativos | Los nativos son `.node` y `.exe` sin reputación. Los WASM son paquetes oficiales de los mismos proyectos y usan el `fs` de Node. Se aplican en todas las plataformas, CI incluido, para que local y CI construyan igual. |
| UI | **React 19** + `react-dom` | MIT | — | Stack de CLAUDE.md |
| 3D | **three** 0.187 + **@react-three/fiber** 9 | MIT | Babylon.js | Stack de CLAUDE.md |
| Utilidades 3D | **@react-three/drei**, importando solo lo que se use (instancias, controles de cámara, cielo) | MIT | escribirlas a mano | Evita reimplementar instancias, LOD y cámara; se importa por módulos y no infla el bundle |
| Estado | **zustand** 5 | MIT | — | Stack de CLAUDE.md |
| Gráficas | **uplot** | MIT | — | Stack de CLAUDE.md (mini-tendencia de la ficha) |
| Leer el Parquet en el navegador | **hyparquet** + **fzstd** (solo el códec zstd) | MIT | parquet-wasm, apache-arrow; hyparquet-compressors | JavaScript puro, sin WASM ni binarios y pequeño; lee por columnas. En W2-2 se cambió hyparquet-compressors por su decodificador zstd, `fzstd`, porque el paquete completo añadía unos 94 kB con gzip de códecs que el run no usa |
| Rutas y estado en la URL | **wouter** 3 | Unlicense | react-router | Unas 2 kB para tres rutas y `?cap=&t=&eq=` (PRODUCT §3.7, §4) |
| Tipografía | **@fontsource/ibm-plex-sans** y **@fontsource/ibm-plex-mono** | OFL-1.1 | Google Fonts | Autoalojadas, como pide DESIGN §3; sin peticiones a terceros |
| Generar `.glb` en Node | **@gltf-transform/core** + **@gltf-transform/functions** (solo desarrollo) | MIT | GLTFExporter de three (necesita APIs del navegador) | Herramienta de ADR 0003 |
| Validar `.glb` | **gltf-validator** (solo desarrollo) | Apache-2.0 | — | Lo exige VALIDATION §2.6 |
| Regresión visual y presupuesto de rendimiento | **@playwright/test** + Chromium (solo desarrollo) | Apache-2.0 | — | `pnpm test:visual` de CLAUDE.md |
| Tipos | `@types/three`, `@types/react`, `@types/react-dom` | MIT | — | TypeScript estricto |

No entran: librerías de componentes de UI (prohibidas por `.claude/rules/web.md`), CSS-in-JS,
i18next y librerías de animación. Los textos se leen de `src/story/chapters.<lang>.json` con un
hook propio, y el movimiento de cámara usa las utilidades de drei.

Reglas que se derivan:
- Vite se fija en `>=7.3,<8` hasta que Rolldown funcione bajo Smart App Control (con binding
  nativo o WASM con rutas de Windows). Para subir a Vite 8 hay que repetir la prueba y actualizar
  este ADR.
- `pnpm.overrides` del `package.json` raíz mantiene Rollup y esbuild en su variante WASM. No se
  quitan sin repetir la prueba.
- Toda dependencia de la web con binario nativo se prueba antes en esta máquina (igual que en ADR 0006).
- Las versiones exactas viven solo en `pnpm-lock.yaml`.

## Consecuencias
- Los builds con Rollup y esbuild en WASM son más lentos que con los nativos: el de prueba, una
  escena mínima con R3F, tardó 2 s. Se revisará si el build real supera el minuto.
- Playwright descarga su Chromium a la caché de usuario (`%LOCALAPPDATA%\ms-playwright`), sin
  permisos de administrador.
- CLAUDE.md se actualiza para decir «Vite 7 (ADR 0008)».
