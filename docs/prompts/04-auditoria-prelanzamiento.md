# Encargo: auditoría integral, corrección de fallos y pulido antes de publicar Vega del Guadiana

Trabajas sobre el repositorio `Alfonsomongee/central-fv-bess`, el gemelo digital público de una planta ficticia FV + BESS: 162 MWp de fotovoltaica, una batería de 96 MW / 384 MWh y 120 MW de acceso, en Mérida.

La web se ordena alrededor de una pregunta: **«¿Qué gana una planta solar por tener una batería?»**. Tiene cuatro áreas:

- `/` y `/planta`, «El día»: portada y recorrido de un día, que se lee bajando, con un capítulo por pantalla (ADR 0041), más el anexo de red (`/planta?anexo=red`);
- `/operacion`, «Hoy»: sala de control con el run del día, el registro diario, REData y el EMS;
- `/historico`, «El año»: simulación anual, degradación, precio capturado y matriz de dimensionado;
- `/como-esta-hecho`: registro, bibliografía, validación y fuentes.

Cada ruta tiene su versión inglesa en `/en/...`. Hay además alias heredados: `/sala-de-control` y `/un-ano`.

Ya se han hecho tres encargos grandes:

1. **El relanzamiento** (ADR 0032, `docs/PRE_LAUNCH_AUDIT.md`): recorrido de una pregunta, tareas T11–T23.
2. **Trazabilidad y estética** (`docs/AUDIT_TRAZABILIDAD_Y_ESTILO.md`, ADR 0033–0035): bibliografía, `trace.json`, `vigencia.yml`, `link-check.yml` y dirección visual sobria.
3. **Exploración de datos** (`docs/research/`, ADR 0036–0040): proyectos del BOE, almacenamiento histórico, precio capturado, matriz de sensibilidad del BESS, variabilidad interanual de PVGIS, dataset citable y clientes de contraste AEMET, CAMS y ENTSO-E.

Después se aplicaron el tono A de la escena (`DESIGN.md` §6) y el relato en scroll (ADR 0041).

Este cuarto encargo **no añade funciones ni rediseña nada**. Es una auditoría pre-producción. Busca y corrige fallos y casos borde, y pule la interfaz, el rendimiento, el SEO, la seguridad, la accesibilidad y los textos, hasta que la web esté a nivel profesional antes de publicarla. Todo cambio sale de un hallazgo medido y termina en una prueba que lo fija.

---

## 0. Reglas de trabajo

### 0.1 Antes de empezar

1. Lee estos documentos:
   - `CLAUDE.md`, `AGENTS.md` y `docs/HANDOFF.md`, empezando por su bitácora;
   - `docs/PRODUCT.md`, sobre todo §3 (presupuesto de controles), §4 (rutas), §5, §9 (móvil) y §12 (rendimiento);
   - `docs/DESIGN.md`, sobre todo §0, §1, §5 (movimiento), §6 (tono A) y §8 (accesibilidad);
   - `docs/ARCHITECTURE.md`, `docs/DATA_LICENSES.md` y `docs/OPEN_QUESTIONS.md`;
   - las ADR 0012 (presupuesto de descarga), 0016 (REData desde el navegador), 0021, 0025 (Supabase y registro diario), 0026, 0028, 0032, 0034 y 0041.
2. Lee lo que ya auditaron los encargos anteriores: `docs/PRE_LAUNCH_AUDIT.md` (sobre todo «Invariantes» y «Protocolo de verificación») y `docs/AUDIT_TRAZABILIDAD_Y_ESTILO.md` §2 y §4.
   - **No repitas sus hallazgos** ni reabras decisiones tomadas: dirección visual (ADR 0034), tono A, relato en scroll, compartimentación en cuatro áreas y textos de capítulo.
   - Si un hallazgo tuyo choca con una decisión vigente, anótalo con la ADR que lo decide y pásalo a «Preguntas para el autor». No lo cambies.
3. Mira el estado de `main` y de los PR abiertos (`gh pr list`). No toques ramas ajenas ni el PR #71.
4. Reglas del repositorio que se mantienen:
   - ninguna cifra de dominio en `apps/web/src`, comprobado con `node scripts/check-no-domain-literals.mjs`, que también lee los comentarios JSX;
   - ningún número de coma flotante en `engine/vega/` sin `# literal-ok:`;
   - ES y EN a la vez; el test `src/i18n/index.test.ts` exige las mismas claves en los dos idiomas;
   - el aviso de planta ficticia siempre visible, y nada de marcas reales de equipos;
   - **≤ 5 controles persistentes** en la vista principal. Hoy son 4: `view-switch`, `how-it-works`, `language` y `timeline`. También **≤ 5 valores**;
   - **ninguna dependencia nueva sin ADR** (`CLAUDE.md`, «Stack»);
   - un PR por bloque; nunca `push` a `main` ni `--force`; `git add` siempre con rutas explícitas;
   - no toques, añadas ni borres `docs/ux-brief/`, `tmp-design-audit/` ni `.claude/launch.json` si existen sin seguimiento;
   - Windows con Smart App Control: Python siempre como módulo (`engine\.venv\Scripts\python.exe -m pytest|ruff|mypy|vega`), Vite y Playwright con `node ./node_modules/...`.
5. **Fusión.** Según `CLAUDE.md` §6, puedes fusionar con `gh pr merge <n> --merge`:
   - con el CI en verde (un job que falla igual en `main` no bloquea, pero se anota en el PR);
   - sin conflictos, y volviendo a fusionar `main` y esperando el CI si otro PR tocó los mismos archivos;
   - sin puerta del autor;
   - nunca si el PR cambia el modelo físico, el esquema de datos o el convenio de signos.

   **No crees tags**: el `v1.x` lo confirma el autor.

### 0.2 Reparto de modelos

- **Opus (sesión principal):** la auditoría, la priorización, el diagnóstico de cada fallo, el diseño de la corrección, la redacción de textos visibles y la revisión de todo lo que entreguen los subagentes.
- **Sonnet (subagentes, con `model: "sonnet"`):** solo tareas mecánicas con instrucciones cerradas. Por ejemplo:
  - recorrer las 14 rutas en tres tamaños de pantalla y guardar capturas y medidas en `tmp/audit/`, que no se sube;
  - pasar un `grep` de patrones (`console.`, `TODO`, `FIXME`, textos sin traducir) y devolver una tabla;
  - escribir pruebas e2e a partir de un caso ya especificado;
  - comparar `es.json` con `en.json` en busca de textos idénticos o vacíos.
- **No se delega en Sonnet:**
  - decidir si algo es un fallo o una decisión de diseño;
  - cambiar textos visibles;
  - tocar CSP o cabeceras de seguridad;
  - cerrar un hallazgo como «no reproducible».
- **Formato de cada encargo a un subagente:** archivos, entrada, salida esperada y criterio de aceptación. Si encuentra una ambigüedad, te la devuelve.
- **Revisión independiente:** al terminar, el subagente `independent-reviewer` revisa los PR; tras los cambios visuales, `design-critic` revisa las capturas.

### 0.3 Verificación

- **Ningún hallazgo sin reproducción.** Cada fallo lleva:
  - la ruta y el tamaño de pantalla;
  - los pasos;
  - lo esperado frente a lo obtenido;
  - la evidencia (captura, salida de consola, medida o línea de código con `archivo:línea`).
- **Ninguna corrección sin prueba que la fije.** Unitaria (vitest) si es lógica, e2e (Playwright) si es comportamiento o maquetación. La prueba debe fallar antes del arreglo y pasar después; dilo en el PR.
- **Ninguna afirmación sobre una API o una cabecera sin comprobarla.** Abre la documentación oficial con URL y fecha, o haz la petición real. No inventes límites de cuota, códigos de error ni directivas de CSP.
- **Medidas, no impresiones.** «Va lento», «se ve raro» o «mejor contraste» no son hallazgos. Lo son, por ejemplo, «CLS 0,18 en `/historico` a 390 px», «contraste 3,9:1 en `.story__step`» o «`/operacion` hace 3 peticiones idénticas a `index.json`».
- **Capturas de referencia.** Las de `apps/web/e2e/__snapshots__/` son de Linux. Un cambio visual no se fusiona sin regenerarlas con el workflow `update-visual-snapshots.yml` (`gh workflow run update-visual-snapshots.yml --ref <rama>`, descargar el artefacto `visual-snapshots-linux` y subirlo en un commit aparte). Nunca las regeneres en Windows.
- **Secretos.** No leas `.env` ni lo cargues. Las claves (`ESIOS_API_KEY`, `AEMET_API_KEY`, `CAMS_ADS_KEY`, `ENTSOE_API_KEY`) viven ahí y en GitHub Secrets. En Vercel solo van `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`. Ningún token aparece nunca en código, logs, URL publicadas ni mensajes de error.

### 0.4 Límites de coste y arquitectura (no se negocian sin ADR)

| Pieza | Qué es hoy |
|---|---|
| Frontend | SPA estática en Vercel (plan gratuito). `vercel.json` solo reescribe todo a `/index.html`. |
| Cálculo | GitHub Actions. `daily-run.yml` corre cada hora y publica en la rama `live-runs`. `ci.yml` tiene los jobs `web`, `engine`, `engine-windows`, `data` y `visual`. |
| Datos del navegador | JSON estáticos en `apps/web/public/runs/`, `registry/`, `bibliography/`, `layout/`, etc. |
| Tiempo real | `live-runs` (`index.json` con `cache: "no-cache"`), REData llamada directamente desde el navegador (ADR 0016) y Supabase opcional para el registro diario (ADR 0025, solo con la clave anónima). |
| Presupuesto | `apps/web/budget.json`: ≤ 475 kB gzip de JS+CSS inicial, ≤ 540 kB en total y ≤ 120 kB de fuentes. Se comprueba con `pnpm check:budget`. Además, 60 fps en escritorio (`e2e/fps.spec.ts`) y escena interactiva en menos de 6 s con 4G en móvil (PRODUCT §12). |

Nada de servidores propios, funciones serverless de pago, analítica de terceros, CDN de fuentes externas ni servicios de monitorización nuevos. Si una corrección lo exigiera, va en «Requiere decisión del autor» con su coste.

### 0.5 Presupuesto de tiempo

- Fase 1: una sesión.
- Fase 2: una sesión por bloque. Los fallos críticos van antes que el pulido.
- Fase 3: media sesión.

Si te pasas, para, escribe en `docs/HANDOFF.md` dónde estás y sigue por orden.

---

## 1. Fase 1 · Auditoría (sin tocar código)

Entrega `docs/audit/PRELANZAMIENTO.md`, en tablas y sin prosa de relleno. Una fila por hallazgo, con estas columnas:

- `id` (`A-01`, `A-02`, …);
- área;
- ruta;
- tamaño de pantalla;
- severidad;
- evidencia;
- causa (`archivo:línea`);
- corrección propuesta;
- prueba que la fijará.

**Severidad:**

| Nivel | Significado |
|---|---|
| **S1 · Crítico** | Rompe un flujo, muestra un dato falso o un cero que parece un dato, expone un secreto, pantalla en blanco, error sin capturar, incumple una regla de `CLAUDE.md`. |
| **S2 · Alto** | Estado inconsistente, desbordamiento o texto cortado en un tamaño soportado, foco perdido, contraste por debajo de AA, error de red sin estado degradado. |
| **S3 · Medio** | Salto de maquetación medible, petición duplicada, metadato ausente, texto confuso o distinto entre ES y EN. |
| **S4 · Pulido** | Espaciado, alineación o coherencia de estados que no impide nada. |

### 1.1 Matriz de recorrido

Recorre las 14 rutas (`/`, `/planta`, `/planta?anexo=red`, `/operacion`, `/historico`, `/como-esta-hecho` y sus `/en/...`, más los alias `/sala-de-control` y `/un-ano`) en cuatro tamaños de pantalla:

- 1440 × 900;
- 1280 × 720;
- 768 × 1024;
- 390 × 844.

Usa también una ruta inexistente (`/no-existe`).

En cada combinación, apunta:

- errores y avisos de consola;
- peticiones fallidas o duplicadas (`page.on("requestfailed")` y el conteo por URL);
- desbordamiento horizontal (`scrollWidth > innerWidth`);
- CLS, medido con `PerformanceObserver` sobre `layout-shift` durante 5 s tras la carga;
- LCP;
- número de controles persistentes y de valores en `/planta`;
- que el aviso de planta ficticia esté visible.

Automatízalo con un script de Playwright en `apps/web/e2e/audit.spec.ts`, marcado `test.describe.configure({ mode: "serial" })` y excluido del CI hasta la fase 3.

### 1.2 Flujos de usuario de principio a fin

Recórrelos y documenta cada paso:

1. **Portada → recorrido → cierre → «Ver el año completo».**
   - Por scroll, por teclado (← →, Av Pág / Re Pág) y por las marcas de la gráfica.
   - Comprueba que `?paso=` y `t=` se actualizan sin llenar el historial y que «atrás» sale del recorrido.
2. **Recorrido → comparador «Sin batería» en el mediodía.** El texto, las lecturas y la escena cambian a la vez, y `cf=1` está en la URL.
3. **Recorrido → ficha de un equipo** (clic en la escena y desde «lista de equipos»).
   - Escape cierra y devuelve el foco.
   - Un enlace compartido `?eq=` con un equipo inexistente abre la planta sin él.
4. **Cierre → anexo de red → vuelta al cierre.** Comprueba el selector de red fuerte o débil, la reproducción y el aviso RMS/EMT.
5. **«Hoy»:** con datos de `live-runs`, sin ellos (404 o red caída) y con un run de otro día. Mira qué ve el visitante en cada caso.
6. **«El año»:** las pestañas y su URL (`?tab=anual`), la tabla de dimensionado, el precio capturado y la variabilidad interanual.
7. **«Cómo está hecho»:**
   - el buscador del registro: sin resultados, con acentos, mayúsculas y caracteres especiales (`%`, `<`, comillas);
   - las anclas (`#hiw-day`, `#hiw-validation`) al llegar desde un enlace;
   - la bibliografía.
8. **Cambio de idioma en cada ruta.** Debe mantener la ruta, los parámetros y el estado.
9. **Enlaces antiguos.** `?cap=1…6` y `?cap=0` deben reescribirse como dice `tour.spec.ts`.

### 1.3 Casos borde de datos y red

Fuerza cada caso con `page.route()` y anota qué se ve:

| Caso | Cómo forzarlo | Qué debe verse |
|---|---|---|
| JSON publicado ausente (`runs/year.json`, `capture_prices.json`, `bess_sensitivity.json`, `registry`) | `route.fulfill({ status: 404 })` | Mensaje de error de su vista, nunca pantalla en blanco ni ceros |
| JSON malformado o de otro esquema | Respuesta con `schema_version` distinto | Error explícito; el parser lo rechaza (los `parse*` de `src/data/`) |
| `registry_hash` del run distinto del registro | Manifiesto alterado | El aviso existente (`registryMismatch`), no cifras mezcladas |
| `live-runs` caído o lento | 404, `abort()` y respuesta retrasada 20 s | Estado degradado con la hora del último dato; sin spinner infinito |
| REData sin respuesta, con error CORS o con 429 | `abort()` o `status: 429` | La vista sigue con el dato propio y dice que REData no respondió |
| Supabase sin variables o con 401 | Sin `VITE_SUPABASE_*` o `status: 401` | Recurre a `live-runs` (ya lo hace `ledger.ts`); compruébalo |
| WebGL no disponible o contexto perdido | `?quality=video` y `WEBGL_lose_context` | Vídeo de respaldo sin pantalla en blanco (`VideoFallback`) |
| Día con 92 o 100 cuartos (cambio de hora) | Run de marzo u octubre si existe; si no, una prueba unitaria con datos sintéticos | La gráfica y el recorrido no se descuadran |
| Recarga a mitad de una animación de cámara | `page.reload()` durante el vuelo | Se abre en el capítulo de la URL, sin estado mezclado |

Para cada caso, mira si la petición tiene **tiempo de espera** (hoy ningún `fetch` de `src/data/` usa `AbortController`), **reintento** y **deduplicación**, es decir, si dos componentes piden lo mismo a la vez.

### 1.4 Interfaz, responsive y estados interactivos

- **Tipografía y espaciado:** tamaños, interlineado y márgenes fuera de los tokens de `packages/ui-tokens`. Busca `px` sueltos en `global.css` que no vengan de `var(--space-*)` o `var(--fs-*)`, y decide si son deuda real.
- **Estados interactivos.** Cada botón y enlace necesita `:hover`, `:focus-visible`, `:active` y `:disabled` coherentes. Haz una tabla por componente:
  - comparador;
  - marcas de la gráfica;
  - «Reproducir»;
  - pestañas de la barra superior;
  - botones de la ficha;
  - pestañas de «El año»;
  - buscador del registro;
  - enlaces de fuentes.
- **Desbordamientos y textos cortados**, en ES y en EN, que suele ser más largo o más corto. Mira:
  - las secciones del relato;
  - la ficha;
  - las tablas de «El año» y del registro;
  - las tendencias de «Hoy»;
  - la barra inferior a 390 px.
- **Saltos de maquetación (CLS):**
  - la carga de fuentes, que deben precargarse;
  - las imágenes y lienzos sin tamaño reservado;
  - los paneles que aparecen al llegar los datos;
  - la columna del relato al cambiar de capítulo.
- **Estados de carga y vacíos.** Mira qué se ve mientras llega cada JSON y cuando una lista está vacía (registro sin resultados, «Hoy» sin runs, bibliografía filtrada). Prefiere reservar el hueco con su tamaño final a un *skeleton* animado (DESIGN §5: sobriedad). Si propones un *skeleton*, justifícalo con el CLS medido.
- **Móvil (PRODUCT §9):** zonas táctiles ≥ 44 px en los controles que se pulsan con el pulgar, sin zoom forzado y sin texto por debajo del tamaño mínimo de los tokens.

### 1.5 Rendimiento

- **Presupuesto real:** `pnpm check:budget` tras `vite build`, con la tabla de trozos (*chunks*) y su peso. Busca rutas perezosas que entren en la carga inicial y dependencias duplicadas.
- **Peticiones de cada vista:**
  - cuántas hay, cuánto pesan y si se cachean (cabeceras de Vercel para `/runs/*`, `/assets/*` y `/registry/*`);
  - si hay JSON grandes descargados pero no usados en esa vista (por ejemplo, `year.json` en la portada).
- **Renderizado de la escena:**
  - `frameloop="demand"` en reposo: cero fotogramas por segundo sin interacción, medido con `requestAnimationFrame` y un contador del renderizador;
  - 60 fps en vuelos y reproducción (`e2e/fps.spec.ts`).
- **React:** re-renderizados innecesarios por suscripciones amplias a los stores de Zustand (selectores que devuelven objetos nuevos) y efectos que se disparan en cada paso de la reproducción. Mídelo con React Profiler en desarrollo o contando renders con un `useRef` temporal que no se sube.
- **Fuentes:**
  - `woff2` locales, con `font-display` y precarga solo de las que usa la primera pantalla;
  - `og.png` y los `.glb` con su peso;
  - si un `.glb` pasa de lo razonable, propón la compresión que ya soporte el cargador actual. Sin dependencias nuevas.

### 1.6 SEO, metadatos y compartición

Estado de partida comprobado en `main`:

- `apps/web/index.html` tiene `description`, Open Graph y Twitter Cards. `og:url` y `og:image` apuntan a `https://web-ekwi.vercel.app/`; **confirma con el autor cuál es el dominio canónico**.
- `document.title` es el mismo en todas las rutas de un idioma (`useDocumentLocale`, `src/i18n/index.ts`).
- No existen `public/robots.txt` ni `public/sitemap.xml`.
- Una ruta desconocida redirige a `/` con `<Redirect>`, sin 404 (`src/App.tsx`), y `vercel.json` reescribe todo a `index.html`.

Audita:

- **Título y descripción por ruta e idioma**, desde `es.json` / `en.json`;
- `<link rel="canonical">`;
- `<link rel="alternate" hreflang="es|en|x-default">`;
- `og:locale` según el idioma;
- **HTML semántico:**
  - un único `<h1>` por vista: hoy las secciones del relato usan `<h2>`; comprueba que `/planta` tiene un `<h1>`;
  - `<main>` y `<nav>`;
  - landmarks y orden de encabezados.
- `robots.txt` con la URL del sitemap, y `sitemap.xml` con las rutas canónicas en ES y EN (sin alias ni parámetros).
- `favicon.svg` más un PNG de 180 × 180 para iOS (`apple-touch-icon`) y `theme-color`.
- La vista previa en LinkedIn, X y WhatsApp: tamaño de `og.png` (1200 × 627 declarado; compruébalo), texto alternativo y ruta absoluta.

### 1.7 Seguridad, robustez y limpieza

- **Secretos:**
  - `git grep` de patrones de clave (`api_key`, `token`, `securityToken`, `Bearer`, `eyJ`) en el árbol y en el historial reciente (`git log -p -S`);
  - que el bundle de `dist/` solo contenga `VITE_SUPABASE_*`;
  - que los clientes del motor (`engine/vega/data/aemet.py`, `entsoe.py`, `cams_radiation.py`, `secrets.py`) no escriban la clave en errores ni logs (ya hay pruebas; compruébalas).
- **Cabeceras de seguridad** en `vercel.json` (hoy no hay ninguna):
  - `Content-Security-Policy` compatible con lo que la web usa de verdad: REData, Supabase, el origen de `live-runs`, WebGL, *workers* y `blob:` si Vite o three.js los usan; mídelo con la consola en modo `Content-Security-Policy-Report-Only` antes de activarla;
  - `X-Content-Type-Options: nosniff`;
  - `Referrer-Policy: strict-origin-when-cross-origin`;
  - `Permissions-Policy` restrictiva;
  - `frame-ancestors`.

  Documenta cada directiva con su motivo.
- **Sanitización:**
  - dónde se pinta texto que viene de datos (registro, bibliografía, BOE, `live-runs`) y que nunca pasa por `dangerouslySetInnerHTML`;
  - que los parámetros de URL (`eq`, `t`, `paso`, `tab`, el buscador) se validan antes de usarse.
- **Errores:**
  - no hay ningún `ErrorBoundary` en `src/`: un error de render en la escena o en una vista perezosa deja la pantalla en blanco;
  - no hay página 404 ni página de error con diseño.
- **Limpieza:**
  - `console.*` fuera de los tests;
  - `TODO`, `FIXME` y `XXX`;
  - código muerto (exportaciones sin uso, claves de i18n sin uso, CSS de componentes eliminados);
  - datos de prueba o *mocks* fuera de `e2e/` y `*.test.ts`;
  - textos provisionales.

  Usa `tsc` con `noUnusedLocals` y `grep`. No añadas `knip` ni `ts-prune` sin ADR.

### 1.8 Accesibilidad y textos

- **Teclado:**
  - orden de tabulación en cada vista;
  - foco visible en todo lo que se puede enfocar;
  - trampas de foco (la ficha, el directorio);
  - Escape;
  - el salto de enlace «Saltar al directorio»;
  - que el foco pase al título de la sección al saltar desde una marca (ADR 0041 §6).
- **Lector de pantalla:**
  - nombres accesibles de botones con icono;
  - `aria-current` en las marcas;
  - `aria-live` donde cambian cifras (sin anunciar cada cuarto de hora durante la reproducción);
  - `role="img"` y texto alternativo en la escena y en las gráficas de uPlot y SVG.
- **Contraste AA** (4,5:1 en texto normal y 3:1 en grande) de cada par texto/fondo de los tokens, incluidos el texto sobre el velo del tono A y las secciones inactivas del relato, que están atenuadas. Calcúlalo con un script, no a ojo.
- **Movimiento reducido:** con `prefers-reduced-motion` no hay vuelos de cámara, desplazamiento suave ni pulsos de flujo (DESIGN §5).
- **Textos:**
  - términos coherentes en toda la web: «batería» y no «BESS» en la vista principal; «precio capturado»; «recorte»; «contrafactual» solo donde se explica;
  - textos idénticos en ES y EN (sin traducir) o vacíos;
  - mensajes de error que digan qué pasó y qué ve el visitante, sin jerga;
  - tono sin marketing (`CLAUDE.md` regla 6).

### 1.9 Resumen de la fase 1

Al final de `docs/audit/PRELANZAMIENTO.md`:

- el **recuento por severidad y área**;
- la lista de **bloques de corrección** de la fase 2 en orden;
- **Preguntas para el autor**: solo las que cambian una decisión (dominio canónico, CSP que bloquee algo usado, una dependencia que exigiría ADR).

---

## 2. Fase 2 · Correcciones por bloques

**Un PR por bloque**, en este orden: primero todos los S1, luego los S2, y el pulido al final. Cada PR lleva:

- los `id` de los hallazgos que cierra;
- la prueba que lo fija;
- capturas de antes y después si es visual.

Nunca mezcles en un PR cambios de comportamiento con cambios de estética.

### Bloque A · Robustez y errores (S1/S2)

1. **`ErrorBoundary` propio**, sin dependencias, con un componente de error sobrio en ES y EN:
   - uno en la raíz;
   - uno por vista perezosa, envolviendo cada `Suspense` de `App.tsx`;
   - uno alrededor de la escena: si falla, `VideoFallback` o un aviso, nunca la pantalla en blanco.

   El componente dice qué falló, ofrece «Volver a cargar» e «Ir al inicio», y mantiene visible el aviso de planta ficticia.
2. **Página 404 real** para rutas desconocidas, que sustituye al `<Redirect to="/">`: un texto, enlace a las cuatro áreas y `noindex`. Para que Vercel devuelva un código 404 de verdad, cambia `vercel.json`: reescrituras explícitas solo para las rutas conocidas y `public/404.html` estático para el resto. Compruébalo con `curl -I` sobre la vista previa de Vercel del PR.
3. **Capa de peticiones** en `src/data/`:
   - una función común con `AbortController` y tiempo de espera, reintento con espera creciente solo para errores de red y 5xx, y deduplicación de peticiones en curso por URL;
   - sin cambiar los parsers ni los esquemas;
   - cada store expone `status: "idle" | "loading" | "ready" | "error"` y la vista pinta un estado para cada uno.
4. **Estado degradado explícito** en «Hoy» y en REData: «dato de las 16:15, publicado a las 16:40» y «REData no ha respondido; se muestra el dato propio». Nunca un cero ni un guion que parezca un dato (ADR 0016 y la línea D de la exploración de datos).
5. **Validación de parámetros de URL**: valores fuera de rango o desconocidos se ignoran sin romper la vista, con una prueba por parámetro.

**Aceptación del bloque A:**

- cada caso de la tabla 1.3 tiene una prueba e2e en `e2e/resilience.spec.ts` que pasa;
- cero pantallas en blanco;
- cero errores sin capturar en consola en las 14 rutas.

### Bloque B · Seguridad y limpieza de producción

1. **Cabeceras en `vercel.json`**, primero en modo `Report-Only` en la vista previa y después aplicadas, con su motivo en `docs/ARCHITECTURE.md`. Caché larga e inmutable para los recursos con hash (`/assets/*`) y revalidación para `/runs/*`, `/registry/*` y `/bibliography/*`.
2. **Barrido de secretos** en el árbol, el historial y el bundle. Si aparece algo, **para y avisa al autor** antes de tocar el historial.
3. **Limpieza:**
   - elimina `console.*`, código muerto, claves de i18n sin uso y CSS huérfano;
   - cada eliminación se justifica en el PR con «no se usa en…» (resultado de `grep`).

**Aceptación del bloque B:**

- `curl -I` sobre la vista previa muestra las cabeceras;
- la CSP no bloquea nada (consola limpia en las 14 rutas);
- `git grep` de patrones de clave vacío;
- `pnpm check` en verde.

### Bloque C · SEO y compartición

1. **Título, descripción, `canonical`, `hreflang` y `og:*` por ruta e idioma**, con textos en `es.json` / `en.json`. Se fijan con un hook que amplía `useDocumentLocale`, sin dependencias.
2. **`public/robots.txt` y `public/sitemap.xml`** con el dominio que confirme el autor. Mientras no lo confirme, toma el de `og:url` y anótalo en «Preguntas para el autor». Un script `scripts/gen-sitemap.mjs` genera el sitemap desde la lista de rutas de `App.tsx`, para que no se desincronice; añádelo a `pnpm build`.
3. **HTML semántico:**
   - un `<h1>` por vista: en `/planta` es la pregunta del recorrido, visible u oculto con la clase `sr-only` que ya exista;
   - `<main>` en todas las vistas;
   - landmarks con nombre.
4. **`apple-touch-icon` y `theme-color`** desde los tokens.

**Aceptación del bloque C:**

- una prueba e2e comprueba, para cada ruta, un `<title>` único, `meta[name=description]`, `canonical`, `hreflang` en los dos sentidos y un solo `<h1>`;
- `sitemap.xml` válido (XML bien formado y solo URL canónicas).

### Bloque D · Rendimiento

1. **Peticiones duplicadas o innecesarias**: quítalas, usando la deduplicación del bloque A.
2. **Carga perezosa** de lo que no está en la primera pantalla, comprobando que no aumenta el CLS.
3. **Re-renderizados:** selectores estrechos en Zustand y memoización solo donde el Profiler lo justifique.
4. **Fuentes:** precarga de las de la primera pantalla y `font-display` adecuado.
5. **Recursos:** comprime los que pesen de más sin dependencias nuevas.

**Aceptación del bloque D:**

- `pnpm check:budget` en verde con margen igual o mayor que el de partida; anota las cifras de antes y después;
- `fps.spec.ts` ≥ 60 fps de media en vuelos en escritorio;
- cero fotogramas en reposo;
- CLS ≤ 0,1 y LCP ≤ 2,5 s en escritorio en las 14 rutas (medido con el script de 1.1 sobre `vite preview`);
- en móvil con limitación de CPU 4× y red «Fast 4G» de Playwright, escena interactiva en menos de 6 s (PRODUCT §12).

### Bloque E · Acabado de interfaz y responsive

1. **Estados interactivos** coherentes en todos los componentes de la tabla de 1.4, con tokens y sin colores nuevos.
2. **Desbordamientos, textos cortados y espaciados** fuera de los tokens, en ES y EN y en los cuatro tamaños.
3. **Estados de carga y vacíos** con el tamaño final reservado.
4. **Revisión del relato en scroll** (ADR 0041) en tablet (768 × 1024) y en pantallas bajas (1280 × 720): una sección nunca debe quedar más alta que la columna en escritorio.

**Aceptación del bloque E:**

- cero desbordamientos horizontales en las 14 rutas y los cuatro tamaños (prueba e2e);
- capturas de referencia regeneradas con el workflow;
- `design-critic` sin hallazgos S1/S2.

### Bloque F · Accesibilidad y textos

1. **Correcciones de teclado, foco, nombres accesibles y `aria-live`**, con una prueba e2e de teclado por flujo de 1.2 (sin ratón).
2. **Contraste:** un script `scripts/check-contrast.mjs` calcula la relación de cada par texto/fondo de los tokens y falla por debajo de AA. Corrige en `packages/ui-tokens`, nunca con colores sueltos.
3. **Textos:**
   - glosario de términos de la interfaz en `docs/DESIGN.md` (una tabla ES/EN);
   - corrección de inconsistencias;
   - mensajes de error y estados vacíos reescritos.

   Ningún cambio en los textos de capítulo (`chapters.<lang>.json`) sin decirlo en el PR.

**Aceptación del bloque F:**

- todos los flujos de 1.2 se completan solo con teclado;
- `check-contrast.mjs` en verde;
- el test de paridad ES/EN en verde;
- cero textos idénticos entre ES y EN, salvo nombres propios y unidades.

---

## 3. Fase 3 · Verificación final obligatoria

Antes de declarar nada terminado, ejecuta y pega la salida en el PR de cierre:

1. **Build y comprobaciones:**
   - `pnpm install --frozen-lockfile`;
   - `pnpm check` (typecheck, lint, tests de TS y Python, literales, citas y motor);
   - `vite build` sin avisos nuevos;
   - `pnpm check:budget`.
2. **Pruebas e2e** sobre la build de producción (`vite preview`): `tour.spec.ts`, `visual.spec.ts`, `prelaunch.spec.ts`, `resilience.spec.ts` y la nueva prueba de SEO. En local pueden fallar las que dependen de WebGL rápido (por ejemplo, «dragging the scene»). Compara con `main` en la misma máquina y deja la decisión al CI de Linux.
3. **Recorrido de las 14 rutas** con el script de 1.1 en los cuatro tamaños. La tabla de antes y después va en `docs/audit/PRELANZAMIENTO.md` y debe dar:
   - cero errores de consola;
   - cero peticiones fallidas no esperadas;
   - cero desbordamientos;
   - CLS ≤ 0,1.
4. **Vista previa de Vercel del último PR:**
   - `curl -I` de `/`, `/planta`, `/no-existe` (debe dar 404), `/robots.txt` y `/sitemap.xml`;
   - las cabeceras de seguridad;
   - la vista previa de Open Graph con un validador público, sin enviar datos privados.
5. **Flujos principales a mano** en el visor, en escritorio y en móvil: portada → recorrido → cierre → «El año» → «Cómo está hecho» → «Hoy», y el cambio de idioma. Adjunta capturas.
6. **Revisión independiente:**
   - `independent-reviewer` sobre el conjunto de PR, sin el contexto de quien los escribió;
   - `design-critic` sobre las capturas nuevas.

   Corrige lo que señalen como bloqueante antes de cerrar.

**Hecho =**

- [ ] Todos los hallazgos S1 y S2 están cerrados, o en «Preguntas para el autor» con motivo.
- [ ] `pnpm check`, `check:budget` y el CI en verde (con `visual` en verde: capturas regeneradas).
- [ ] Cero literales de dominio nuevos, cero dependencias nuevas sin ADR y cero secretos.
- [ ] ES y EN completos y coherentes; aviso de planta ficticia visible en todas las rutas, incluidas la 404 y la de error.
- [ ] `CHANGELOG.md`, `docs/ARCHITECTURE.md` (cabeceras y caché), `docs/DESIGN.md` (glosario y estados) y `docs/HANDOFF.md` actualizados.

---

## 4. Entregables y cierre

1. `docs/audit/PRELANZAMIENTO.md`: matriz de recorrido, hallazgos con severidad y evidencia, recuento, bloques, tabla de antes y después, y preguntas para el autor.
2. Un PR por bloque (A–F), con sus pruebas y, si son visuales, capturas regeneradas.
3. Pruebas nuevas: `e2e/resilience.spec.ts`, la prueba de SEO, las de teclado y `scripts/check-contrast.mjs`. Las que sean rápidas y deterministas entran en `ci.yml`.
4. En `docs/HANDOFF.md`:
   - qué se hizo;
   - qué quedó sin verificar y por qué;
   - los PR abiertos y fusionados;
   - las preguntas pendientes para el autor (dominio canónico, CSP, tag `v1.x`);
   - el orden recomendado para seguir.

No escribas «corregido» sobre nada que no hayas reproducido antes y comprobado después. Si un hallazgo no se puede reproducir, dilo con la fecha, la ruta y el tamaño en que lo intentaste.
