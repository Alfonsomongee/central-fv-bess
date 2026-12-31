# Relevo entre agentes

Documento vivo. Lo actualiza **cada agente** (Antigravity, Claude Code u otro) al acabar una tarea
o una sesión, para que el siguiente retome sin preguntar. Reglas del proyecto: `CLAUDE.md`.

## 1. Estado (sobrescribir al cambiar)

Última actualización: 2026-12-31, Claude Code.

**Publicado:** versión `v1.2` (2026-12-19, con DOI) en <https://web-ekwi.vercel.app>, y en `main` la
campaña de lanzamiento (PR #145), la mejora de la web (PR #155) y la portada nueva (PR #156 y #157). Todo lo hecho hasta entonces, tarea a tarea y con su PR, está en el
[archivo del relevo](handoff/2026-12-07-a-2026-12-21.md) §1.

**En curso:**

| Qué | Estado | Dónde |
|---|---|---|
| La portada: el visitante es la batería (incremento 1 de «Aguanta») | en `main` con el PR #157; espera la prueba con personas. Los incrementos 2 a 4 no están aprobados | ADR 0049; entrada del 2026-12-30 en §5 |
| Acabado visual, encargo del autor: nitidez, sistema y remate, un PR por capa | las tres capas hechas (PR #159, #160 y #161); quedan A1, A3 y A4, que piden tarjeta gráfica | entradas del 2026-12-30 en §5 |
| Rediseño «maqueta» (ADR 0027) | espera al autor; no fusionar | PR #71 |

**Espera al autor:**
1. Dar fuente a `vigencia.yml`: la web del radar no está desplegada, así que o se despliega y se define
   `VIGENCIA_URL`, o se crea el secreto `RADAR_READ_TOKEN`. El 2026-12-23 se comprobó a mano: sin cambios.
2. Probar la portada con al menos tres personas, en su teléfono y desde un enlace de LinkedIn: cómo, y qué resultado la retira, en
   `docs/OPEN_QUESTIONS.md`. Con eso, decidir si se sigue con los incrementos 2 a 4. LinkedIn guarda la tarjeta de un enlace: antes de
   publicarlo, hay que refrescarla con su inspector de publicaciones, o saldrá la anterior.
3. Respuestas de Open-Meteo y de Red Eléctrica sobre el uso no comercial (ADR 0028); 8 boletines ERNI y
   el contraste de los 12 con su PDF (ADR 0029).
4. Medición de visitas (T22): elegir herramienta y crear la cuenta.
5. Issue #147: el servidor de DOI de la OSTI rechaza al comprobador, no el enlace. Se cierra sola en la
   próxima ejecución de `link-check.yml` si la copia archivada responde.
6. Decidir si se regeneran la portada y el vídeo de repuesto a más resolución (A1, A3 y A4 del acabado visual). Pide una máquina con tarjeta
   gráfica y, para subir los presupuestos de la portada, un ADR nuevo (el 0050) y la aprobación del autor.

**Sin empezar y sin puerta:** lo que lista `docs/ROADMAP.md` y las líneas abiertas de
`docs/OPEN_QUESTIONS.md`.

## 2. Puertas: parar y preguntar al autor

- Cambios de modelo físico, esquema de datos o convenio de signos (`CLAUDE.md`, forma de trabajar 2).
- Publicar versiones o etiquetas `vX.Y`, y aplicar migraciones de Supabase.
- Fuentes nuevas de datos de terceros: antes, su fila en `docs/DATA_LICENSES.md`. Las series que no se
  pueden redistribuir viven en una caché local ignorada por git.
- Criterio del día de referencia: no se cambia. `docs/DAY_SELECTION.md` y el código deben decir
  exactamente lo mismo.
- Si un paso exige permisos de administrador: parar y proponer una alternativa a nivel de usuario.

Sin preguntar (autorizado por el autor): ramas de trabajo, push, abrir PR, **fusionar PR cuando lo
estimes oportuno** con las condiciones de `CLAUDE.md` («Forma de trabajar», punto 6) y encadenar
tareas. Nunca push directo a `main` ni `--force`. Un encargo concreto puede prohibir alguna de estas cosas,
y entonces manda el encargo.

## 3. Entorno de esta máquina (Windows, sin admin, Smart App Control activo)

- Repo: `%USERPROFILE%\dev\central-fv-bess`. Remoto público `Alfonsomongee/central-fv-bess`.
  La identidad de git está configurada a nivel de repo; no la cambies.
- Node 22 (fnm), pnpm 12.26.0 vía corepack, uv 0.13 (Python 3.12). Desde Git Bash, llama a
  `pnpm.cmd`, no a `pnpm`. Si `uv` no está en PATH, añade `%APPDATA%\Python\Python312\Scripts`.
  **Nota para agentes fuera de Claude Desktop (p. ej. Antigravity)**: `uv` y `fnm`/`node` se
  instalaron desde la app MSIX de Claude y residen en
  `%LOCALAPPDATA%\Packages\Claude_pzs8sxrjxfjjc\LocalCache\Roaming\` (`Python\Python312\Scripts\uv.exe`
  y `fnm\node-versions\v22.23.5\installation\node.exe`). El shim `pnpm.CMD` de esa carpeta usa
  una ruta relativa virtualizada; invoca `node.exe` sobre
  `%LOCALAPPDATA%\node\corepack\v1\pnpm\12.26.0\bin\pnpm.mjs` y usa
  `engine\.venv\Scripts\python.exe -m …` para herramientas Python.
- Smart App Control bloquea DLL y `.exe` sin reputación:
  - herramientas de Python siempre como módulo: `uv run --directory engine python -m vega|pytest|mypy|ruff`;
  - mypy fijado en 1.18, sin binarios;
  - HiGHS solo a través de `scipy.optimize.milp`;
  - scipy `>=1.16,<1.17` (1.18 está bloqueado y rompe pvlib y pandapower);
  - `andes>=2.0` (`2.0.0`, ADR 0011): instalado y en verde en Windows local y en CI Linux/Windows.
  Antes de añadir una dependencia compilada, comprueba que se importa.
- `gh` (GitHub CLI 2.106) instalado con `winget install --id GitHub.cli --scope user`, con sesión en
  el keyring. No queda en el `PATH` de shells abiertos antes de instalarlo: ruta completa
  `%LOCALAPPDATA%\Microsoft\WinGet\Packages\GitHub.cli_Microsoft.Winget.Source_8wekyb3d8bbwe\bin\gh.exe`.
  Desde agentes fuera de Claude Desktop, fija
  `GH_CONFIG_DIR=%LOCALAPPDATA%\Packages\Claude_pzs8sxrjxfjjc\LocalCache\Roaming\GitHub CLI`.
  - PR: `gh pr create --base main --head <rama> --title … --body-file …`.
  - CI: `gh pr checks <n> --watch`.
  - Merge: `gh pr merge <n> --merge`.
- `uv sync --directory engine --extra dynamics` quita del entorno lo que no pertenece a ese extra. Si
  usas los clientes de contraste (ADR 0040), sincroniza con `--extra dynamics --extra validation`.
- Un fichero de entorno local de `apps/web` puede apuntar los días reales a una dirección que no es la
  pública. Para probar o capturar la web como la ve un visitante, constrúyela con la dirección pública
  (`apps/web/e2e/README.md`).
- Los comandos están en `CLAUDE.md`. `pnpm check` completo ronda la media hora: mientras trabajas usa
  `pnpm check:fast`; en el CI, las simulaciones largas van en tres lotes en paralelo.

## 4. Equivalencias de lo que en Claude Code es automático

| En Claude Code | Si no eres Claude Code, hazlo así |
|---|---|
| Hook `protect-paths`: impide editar `data/legacy/`, `.env*`, `packages/schema/generated/` | No los edites a mano. `data/legacy/` se regenera con `node scripts/extract-legacy.mjs`; el código generado, con `pnpm schema:gen`. |
| Subagente `source-verifier` (`.claude/agents/source-verifier.md`) | Sigue ese fichero como procedimiento: abre la fuente primaria, comprueba valor, unidad, fecha y apartado. Solo entonces `verified: true`, con `source_url`, `verified_on` y `verified_by: <tu nombre de agente>`. Si no la encuentras: "no encontrado". Nunca inventes URL ni apartados. |
| Subagente `independent-reviewer` | Al cerrar un hito, deja anotado en la bitácora que falta la revisión independiente; la hará Claude Code. |
| `.claude/rules/engine.md`, `.claude/rules/web.md` | Léelos antes de tocar `engine/` o `apps/web/`. |
| Comandos `/devlog`, `/validate`, `/verify-source` (`.claude/commands/`) | Léelos y sigue sus pasos a mano. |

## 5. Bitácora (añadir arriba, nunca borrar)

Las entradas del 7 al 21 de diciembre de 2026 están íntegras en
[`handoff/2026-12-07-a-2026-12-21.md`](handoff/2026-12-07-a-2026-12-21.md) (sus enlaces relativos parten
de `docs/`). Cuando esta sección vuelva a crecer demasiado, muévela entera a otro fichero de `handoff/`.

Formato de cada entrada:

```
### AAAA-MM-DD — <agente> — <tarea>
- Rama / PR / commit:
- Hecho:
- No hecho o a medias (y por qué):
- Decisiones tomadas (y si necesitan ADR):
- Desviaciones de CLAUDE.md o del plan:
- Preguntas abiertas para el autor:
- Salida de `pnpm check`: verde / rojo (pega el resumen)
```

### 2026-12-30 — Claude Code — acabado visual, capa 3: remate (`claude/adoring-maxwell-hi8s4z`)
- Rama / PR / commit: `claude/adoring-maxwell-hi8s4z` desde `b67b681`, PR #161, que se fusiona con el CI en verde.
- Hecho: C1 a C12 del diagnóstico del encargo y los saltos al cargar; el detalle, en `CHANGELOG.md` («Remate») y las reglas, en `docs/DESIGN.md` §3, §4,
  §4.1 y §5. Las medidas antes y después, en la descripción del PR.
- Dos fallos vistos después y corregidos en el mismo PR: en el móvil, los enlaces del cierre tapaban el término del glosario que acaba el texto (lo vio el
  CI); y al dejar que el unifilar encogiera para C10, sus cifras se pisaban a 768 px de alto o menos (se vio al revisar las capturas de referencia; la
  prueba anterior usaba una hora con todo a 0,0 MW). `prelaunch.spec.ts` comprueba ahora los textos del unifilar a plena potencia.
- Capturas de referencia: de la ejecución 52880153663 de `update-visual-snapshots`. El artefacto cae cada vez en un almacén de GitHub Actions distinto y la
  red de la sesión solo permite cuatro, así que se regeneraron hasta que una cayó en uno de ellos.
- No hecho: A1, A3 y A4 (fotos y fotogramas de la portada y del vídeo de reserva). Piden `pnpm build && pnpm render:video --only=cover --gpu` y
  `--only=fallback --gpu` en una máquina con tarjeta gráfica. Subir los presupuestos de la portada pide un ADR nuevo (el 0050) y la aprobación del autor.
- Decisiones tomadas, sin ADR: la curva de precio reparte el último paso entre los dos últimos valores (el eje acaba a las 23:45); en el móvil la escena
  conserva el 40 % y son las separaciones del zócalo las que se ciñen; sin escena 3D, el unifilar toma el alto que deja la primera pantalla; cuando la
  columna de un ramal mide menos que su potencia, las potencias se alternan en dos renglones.
- Desviaciones de CLAUDE.md o del plan: ninguna.
- Visto y sin tocar, porque en `main` es igual: a 360 × 640 en inglés, «See the 52 pieces» del paso 1 pide desplazar; en la tableta, «toma 0,6 MW» de
  «Hoy» se parte en dos líneas; en «El año», pestaña diaria, la sección se mueve al llegar los datos con la red lenta (CLS 0,04).
- Preguntas abiertas para el autor: ninguna nueva (sigue la del ADR 0050).
- Salida de `pnpm check`: `check:static` en verde sobre el árbol final (`ui-tokens` 18, `units` 9, `assets-src` 50 y 1 omitida, `web` 558, contraste
  64/64); `check:engine` en verde en la misma sesión (pytest 830 y 2 `xfail`), y el motor no cambia.
- Además, en local: `check:budget` en verde (todas las páginas 307,6 de 310 kB), `test:a11y` 53, `test:resilience` 86, `test:perf` 21, `test:seo` 6 y
  `test:ui` 39 de 43 (el `favicon.svg` de la nota de la capa 1); `test:resilience`, `test:perf` y `test:seo` se pasaron antes de los dos arreglos
  finales, y el CI las repite.

### 2026-12-30 — Claude Code — acabado visual, capa 2: sistema y composición (`claude/adoring-maxwell-hi8s4z`)
- Rama / PR / commit: `claude/adoring-maxwell-hi8s4z` desde `420f102`, PR #160, que se fusiona con el CI en verde.
- Hecho: B1 a B12 del diagnóstico del encargo; el detalle, en `CHANGELOG.md` («Sistema y composición») y las reglas, en `docs/DESIGN.md` §3, §4 y §4.1.
  Las guardan tres pruebas nuevas en `apps/web/src/styles/`: `typeScale.test.ts`, `states.test.ts` y `layout.test.ts`.
- No hecho: C1 a C12, los estados de carga, vacío y error, las transiciones y la pasada final (capa 3). Siguen pendientes A1, A3 y A4.
- Decisiones tomadas, sin ADR: la anchura estrecha es el 90 % (a 84 %, las palabras de un rótulo de 13 px se juntan a 1×); la franja de precio de «El año»
  es gris; las páginas de lectura van en una columna hasta 1100 px; las secciones de «Hoy» en el móvil se separan 16 px.
- Desviaciones de CLAUDE.md o del plan: ninguna. `useLiveHeightVar.ts` redondea ahora hacia abajo: es presentación, sin estado ni datos.
- Para la capa 3, además de C1 a C12: en 360 × 640 en inglés, «See the 52 pieces» del paso 1 queda fuera de la vista, y en la ficha a 390 px
  «All equipment» asoma a medias; en el anexo a 390 px, con «Para ingenieros» abierto, el borde del panel corta una línea; el estado elegido del unifilar
  usa un trazo de 3 px que no es token. El presupuesto de JS de todas las páginas está en 306,6 de 310 kB.
- Preguntas abiertas para el autor: ninguna nueva (sigue la del ADR 0050).
- Salida de `pnpm check`: en verde sobre `dfed385` (`ui-tokens` 18, `units` 9, `assets-src` 50 y 1 omitida, `web` 558, contraste 64/64, ruff y mypy sin avisos,
  pytest 830 en verde y 2 `xfail`); los tres commits posteriores solo tocan la web, y `check:static` sobre el árbol final está en verde.
- Además, en local: `check:budget` en verde, `test:a11y` 53, `test:resilience` 86, `test:perf` 21, `test:seo` 6 y `test:ui` 39 de 43 (el `favicon.svg`
  de la nota de la capa 1).
- Referencias visuales: las 23 regeneradas en Linux (run 52760672132) y revisadas una a una.

### 2026-12-30 — Claude Code — acabado visual, capa 1: nitidez (`claude/adoring-maxwell-hi8s4z`)
- Rama / PR / commit: `claude/adoring-maxwell-hi8s4z` desde `61286c4`, PR #159, que se fusiona con el CI en verde. Encargo del autor en tres capas,
  un PR por capa: nitidez, sistema y remate.
- Hecho: A2 y A5 a A16 del diagnóstico del encargo; el detalle, en `CHANGELOG.md` («Nitidez»). Lo común está en `apps/web/src/draw/`: un solo
  detector de densidad, el tamaño de los lienzos y el redondeo de los trazos; y en `strokeWidth` de `packages/ui-tokens`.
- A6 en uPlot se descarta: la biblioteca ya rehace sus lienzos al cambiar de densidad.
- No hecho (piden material nuevo y una tarjeta gráfica): A1, A3 y A4. La portada se ve a ×1,5 en 1440 px y ×2 en 1920 px con pantalla 2× (`wide.webp`,
  1920 × 853), y el vídeo de repuesto a ×3 y ×4 (960 × 540). Se regeneran con `pnpm build && pnpm render:video --only=cover --gpu` y `--only=fallback --gpu`,
  tras subir sus tamaños. La portada gasta 1,0 de 1,1 MB al abrir y 3,0 de 3,2 en total: ampliarlo pide un ADR (el 0050) y tu aprobación.
- Decisiones tomadas: ninguna que pida ADR ni dependencias nuevas.
- Desviaciones de CLAUDE.md o del plan: ninguna. Presupuesto de JS de todas las páginas: 306,5 de 310 kB, quedan 3,5 para las dos capas siguientes.
- Preguntas abiertas para el autor: si se regeneran la portada y el vídeo a más resolución (ADR 0050).
- Salida de `pnpm check`: en verde. `units` 9, `ui-tokens` 17, `assets-src` 50 (1 omitida), `web` 547, ruff y mypy sin avisos, pytest 830 en verde y 2 `xfail`.
- Además, en local: `check:budget` en verde, `check:contrast` 61/61, `test:a11y` 53, `test:resilience` 86, `test:perf` 21, `test:seo` 6 y `test:ui` 39 de 43.
- Para quien pase las suites en una sesión en la nube: su Chrome no es el de CI. `visual.spec.ts` da 20 diferencias y `audit.spec.ts` cuenta dos veces
  `favicon.svg`, **igual sobre `main`** (comprobado el 2026-12-30). Manda CI. Para bajar el artefacto de `update-visual-snapshots` hay que permitir en el
  entorno el almacén de artefactos de GitHub (un host `*.blob.core.windows.net`, que sale en el error).
- Referencias visuales: 16 regeneradas en Linux y revisadas una a una (aguja del día de 1 px, sin el filo oscuro sobre el ocre, unifilar nítido,
  curva de la ficha a 2 px); las otras 7, idénticas.

### 2026-12-30 — Claude Code — «Seguir» en el móvil (`fix/phone-next-beat`)
- Rama / PR / commit: rama `fix/phone-next-beat` desde `8dea1bb`, que se fusiona con el CI en verde. Antes, el mismo día, se fusionó el PR #157
  (`8dea1bb`, la portada), también con el CI en verde, y se comprobó en producción.
- Hecho: el arreglo que resume `CHANGELOG.md` en «El recorrido en el móvil», pedido por el autor.
- La causa, para quien toque `src/story/StoryReel.tsx`: con `scroll-snap`, el navegador recoloca solo el plano anclado cuando cambia el alto de los
  planos. Sumarle además la diferencia la cuenta dos veces. Por eso la distancia entre el texto y su plano **se fija**, no se suma,
  y no se mide mientras los planos se hayan movido sin que `ResizeObserver` lo haya dicho aún.
- Comprobado con la escena, de 1.0 a 5.0 y a 0 px en cada plano: 390 × 844, 360 × 640 y 844 × 390. En 1280 × 720, sin escena.
- Desviaciones de CLAUDE.md o del plan: ninguna. Preguntas abiertas para el autor: ninguna.

### 2026-12-30 — Claude Code — la portada es la batería (`feat/aguanta`)
- Rama / PR / commit: rama `feat/aguanta` desde `a7c2951`, PR #157, que se fusiona con el CI en verde. Antes, el 2026-12-29, se fusionaron con el CI en verde el PR 155 (`c2ecf52`, mejora de la
  web) y el PR 156 (`a7c2951`, los 49 programas de la portada, con el cambio de esquema aprobado por el autor).
- Hecho: lo que resume `CHANGELOG.md` en «La portada: el visitante es la batería»; medidas y límites en
  [`devlog/2026-12-30-la-portada-es-la-bateria.md`](devlog/2026-12-30-la-portada-es-la-bateria.md).
- No hecho: la prueba con personas, y la medida en un teléfono de verdad y dentro de la aplicación de LinkedIn. Los incrementos 2 a 4 de la
  propuesta no están aprobados.
- Decisiones tomadas: ADR 0049 y dos presupuestos nuevos en `apps/web/budget.json`. `docs/PRODUCT.md` §6 y §12 cambian con él.
- Cómo está hecho, para quien siga:
  - `src/cover/gesture.ts` lleva el gesto y el reloj, sin React; `holdPlans.ts` lee el programa de la hora elegida; `frames.ts` dibuja los fotogramas.
    `HoldCover.tsx` los une y mueve la hora sin pasar por React.
  - Los fotogramas salen de la propia escena: `node scripts/render-video.mjs --only=cover --gpu`, unos 3 minutos y con la web ya compilada. Hay que repetirlo
    si cambian la escena, su luz, el encuadre de la portada o el día publicado. La tarjeta de los enlaces, con `--only=og --gpu`.
  - En la portada no hay escena hasta que se cierra un día. Una prueba que la necesite abre `/?suelta=20:45`.
  - Los dibujos de `media/campaign/v4` llamados `portada` y `cierre` son de la portada anterior.
- Pendiente, y ya estaba antes: en el móvil, con «Seguir», el plano 2.0 queda descuadrado 91 px y se salta el 3.0. Arreglado en la entrada de arriba.
- Desviaciones de CLAUDE.md o del plan: ninguna.
- Preguntas abiertas para el autor: ninguna. Las etiquetas de versión las pone el autor.
- Salida de `pnpm check`: la parte de TypeScript, en verde (534 pruebas en `apps/web`), y contraste, literales, citas, ruff y mypy también. Todas las
  suites de Playwright, en verde en local. En pytest («not heavy»), 750 en verde; tres módulos y dos pruebas de `test_cli.py` no pueden
  cargar ANDES en este PC porque Smart App Control bloquea la DLL de `kvxopt`; en el CI sí. El motor no cambia en esta rama.
- Para repetir en local lo que ve el CI, `CI=1 npx playwright test …` dibuja por software. Así salió que la prueba de la pestaña oculta dejaba
  escapar el fotograma ya pedido; ahora lo retiene.

### 2026-12-27 — Claude Code — mejora de la web (`feat/web-hardening`)
- Rama / PR / commit: rama `feat/web-hardening` desde `9289cfa`. Estuvo sin commit por encargo del autor hasta el 2026-12-29, cuando
  autorizó llevarla a `main` en un PR propio.
- Hecho: lo que resume `CHANGELOG.md` en «La web, para quien recibe el enlace».
- No hecho: la precarga de los datos, que con red lenta retrasaba la hoja de estilo y la primera pintura (T01 lo detecta), y la carga
  aparte del modo cine, que ahorra 1,5 kB.
- Decisiones tomadas: ninguna necesita ADR.
- Cómo está hecho, para quien siga:
  - `apps/web/src/build/routeHtml.tsx` escribe un HTML por ruta canónica. El armazón es el mismo componente que la espera de los datos
    (`src/WaitingPage.tsx`): si cambia el sitio de un título, cambia en los dos. Las variables CSS van ahora en ese HTML, no en `main.tsx`.
  - `vite preview` sirve `ruta.html`, pero los alias caen en `index.html`: su destino lo comprueba `src/vercelConfig.test.ts`.
  - Los textos de las páginas diferidas están en `src/i18n/pages.<lang>.json` y se leen con `usePageMessages`. Importarlo desde un módulo de la
    entrada los devuelve a la portada, y `check:budget` lo nota.
  - La ventana baja (560 px de alto o menos y 560 de ancho o más) comparte reglas con el móvil y va en dos columnas; en código, `useSmallStage()`.
  - En «Hoy», `PhoneFold` pliega el detalle solo en el móvil. La prueba de los 2.800 px mide un día con aire y subastas.
  - Pendiente: regenerar en CI la referencia `hoy-phone-hud` (el estado del día dice ahora que no hay escena 3D) y, tras publicar, comprobar en
    Vercel las reescrituras y la vista previa de un enlace.
- Medidas (2026-12-29, este portátil con batería, Chromium sin tarjeta gráfica, 390×844, CPU ×4, 4G lenta, mediana de 5, antes → después):
  primer texto en `/` 7,2 → 1,9 s, en `/planta?paso=1` 3,7 → 1,7 s, en `/operacion` 3,5 → 1,8 s y en `/historico` 5,3 → 2,5 s. Los datos
  llegan casi a la vez que antes. «Hoy» a 390 px con aire y subastas: 4.405 → 2.766 px.
- Desviaciones de CLAUDE.md o del plan: ninguna. La fusión la autorizó el autor el 2026-12-29.
- Preguntas abiertas para el autor: ninguna.
- Salida de `pnpm check`: la parte de TypeScript, en verde (505 pruebas en `apps/web`), y ruff, mypy y citas también. En pytest, 775 en verde;
  tres módulos y dos pruebas no cargan porque Smart App Control bloquea desde el 2026-12-27 la DLL de `kvxopt`, de la que depende `andes`.

### 2026-12-24 — Claude Code — web cinematográfica (`feat/cinematic`)
- Rama / PR / commit: `feat/cinematic`, PR 152, fusionada en `main` el 2026-12-25 por orden del autor.
- Hecho: lo que resume `CHANGELOG.md` en «La planta, a la vista».
- Decisiones tomadas: ADR 0046 (dirección y motor), 0047 (datos) y 0048 (dependencias). Guion en `docs/GUION_PLANOS.md`.
- Cómo está hecho, para quien siga:
  - La escena vive en `apps/web/src/stage/`; `Director.ts` es la entrada. Las constantes visuales están en `look.ts`.
  - En TSL, una variable `.toVar()` creada fuera de `Fn` y asignada dentro no se ve en otra ranura del material, y una textura
    leída dentro de un `If` necesita `.level()`.
  - Lo que se dibuja por partes (nubes, reflejos) guarda la luz con la que se hizo y se reescala por la **luz del cielo**, no por la
    exposición: al anochecer la exposición se multiplica por diez en un cuarto de hora.
  - `Stage.rehearse()` dibuja una vez todo lo que puede aparecer, a baja resolución, para que ningún sombreador se compile a mitad de un
    plano. Lo que se añada a la escena debe quedar visible en ese ensayo.
  - Medir fps sin nada más en marcha, y también **con batería**: ahí se ve lo que cuesta el procesador. Se creyó que el
    navegador bajaba a la mitad por ahorrar, y era la pradera, que rehacía cada mata en cada fotograma (`ground/cells.ts`).
  - Los modelos se rehacen con `BLENDER_BIN=… pnpm assets:build` (unos 5 min). El CI solo comprueba huellas.
  - Tras `vega annual` hay que ejecutar `vega raster`.
  - Un color que se lee contra una leyenda va después del revelado (`energy/YearSheet.ts`), no en el material: la luz y la curva
    de tono lo cambian. La curva no tiene inversa para el ocre, así que no se puede compensar antes.
  - `vega raster` se ejecuta en Windows, donde se publicó el año. Linux elige el otro programa en dos días de empate (ADR 0013 §2).
  - Vídeos e imagen para enlaces: `pnpm build && pnpm render:video --gpu [--only=og|fallback|film|post]`. Las películas van a
    `dist/media/`, fuera de git.
- Medidas (2026-12-25, este portátil enchufado, gráfica integrada, 1080p, Chromium, pantalla a 56–57 Hz):

  | | Web anterior | `feat/cinematic` |
  |---|---|---|
  | Cambios de capítulo y reproducción | 56–57 fps, p95 18,2–18,5 ms | 56–57 fps, p95 18,2–18,3 ms |
  | Vuelo de apertura | no existía | 54–55 fps, p95 18,3–18,4 ms |
  | Primeros 4,5 s de la apertura, mientras se cargan los equipos | no existía | 40–45 fps, p95 53 ms |
  | Con batería: cambios de capítulo y reproducción | 56–60 fps, p95 16,9–33,3 ms | 58–60 fps, p95 16,8–16,9 ms |
  | Escena lista, caché vacía, sin límite de red | 1,9 s | 2,0–2,8 s |
  | Escena lista, 4G simulada (9 Mb/s, 165 ms, respuestas comprimidas) | sin medir | 5,3–5,5 s; texto y cifra, 1,0 s |
  | Escena lista, 4G lenta (1,6 Mb/s, 150 ms) | sin medir | 17–18 s; texto y cifra, 3,1 s |
  | Dibujos por imagen | 87–103 | 137–234 |

  Sin medir en un teléfono real: la escena se ha probado con el tamaño y el tacto de un móvil, no con su gráfica.
- No hecho o a medias: sonido y balance diario por tecnología de REData, opcionales los dos. El despiece del contenedor sigue oculto
  (OPEN_QUESTIONS). Los letreros de los equipos no llevan texto legible.
- Desviaciones de CLAUDE.md o del plan: ninguna.

### 2026-12-23 — Claude Code — motor fiable, archivo de días y web más clara (`feat/max-level`)
- Rama / PR / commit: `feat/max-level`, PR #150.
- Hecho: lo que resume `CHANGELOG.md` en «Sin publicar». Ninguna cifra física publicada cambia. Migración
  `0002_daily_ledger_additive.sql` aplicada en Supabase. `year_erni.json` sale de la web (ADR 0029).
- No hecho o a medias: hallazgos menores de las revisiones. Una previsión archivada ilegible impide cerrar su
  día; `history_guard` no mira las columnas añadidas ni el número de cuartos; `/operacion` llama «del día
  anterior» también a una previsión del mismo día y no marca como previsión una hora futura; la lista de ADR
  de la página técnica acaba en la 0026.
- Decisiones tomadas: ADR 0042 a 0045 y enmiendas a la 0015, la 0025 y la 0029.
- Desviaciones de CLAUDE.md o del plan: ninguna.
- Preguntas abiertas para el autor: las de §1, «Espera al autor».
- Comprobaciones: CI del PR #150 en Linux y Windows; revisión independiente y de diseño sin hallazgos críticos;
  una ejecución real de `run real-days` pasó `vega verify --live-dir`, y su resultado se abre en la web nueva y
  en la anterior.
