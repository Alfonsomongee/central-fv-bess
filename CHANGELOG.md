# Changelog

Formato: [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Versionado: SemVer para la web
y el motor; los cambios de modelo físico se marcan con **[modelo]**.

## [Sin publicar]
- **Etiqueta del óptimo teórico en el bloque EMS de `/operacion`:** «Óptimo teórico (OMIE ex post)» pasa a «Óptimo teórico (irradiancia observada)» / «Theoretical optimum (observed irradiance)». Las cuatro estrategias usan los mismos precios OMIE; lo que distingue al óptimo es que conoce la irradiancia observada del día (ADR 0024). Solo texto.

### Remate
Ninguna cifra, serie ni texto cambia.

- **Unifilar en ventanas bajas**: las potencias bajo los ramales ya no se pisan; cuando no caben en su columna se
  alternan en dos renglones (en la vista con escena ocurría ya antes).
- **Regla del día**: las horas no se mueven cuando la aguja tapa una; la etiqueta de la aguja se escribe sobre su pared, a
  la altura de las horas; la curva de precio termina en un tramo horizontal (los dos últimos valores comparten el último
  paso) en lugar de un trazo vertical suelto. En el anexo, el rótulo de la frecuencia ya no toca la curva.
- **Portada**: la tarjeta del precio deja a su izquierda el aire que la del reloj deja a su derecha, y las dos se apoyan en la
  misma línea.
- **Móvil**: a 390 × 844 ningún plano corta sus enlaces ni «Volver al recorrido», y la escena conserva sus dos quintos de
  pantalla: el cierre y el anexo ciñen sus separaciones. La primera fila «Para ingenieros» del anexo se ve entera y la carga
  de la batería va pegada a su nombre.
- **Tableta**: la hora bajo la aguja ya no se junta con la vecina, y «consumo propio» o «precio negativo» pasan enteros a
  la línea siguiente cuando no caben.
- **Leyenda de la gráfica**: cada entrada en una línea, también en inglés.
- **Barra**: la página en curso ya no empuja a sus vecinas.
- **El año**: la descarga se lee como una orden (subrayada, alineada a la izquierda en el eje de su título y, si no cabe,
  en dos líneas parejas), desaparece el hueco vacío bajo la tabla de energía y los meses no se parten.
- **Hoy**: a 1366 × 768 el ingreso del día entra entero en la primera pantalla, con y sin 3D; las etiquetas del unifilar no
  se pisan en los tamaños pequeños y los círculos FV contienen su nombre; en el móvil, las cuatro fechas del selector quedan
  en una línea y en el eje de la página.
- **Franjas de ingreso**: las dos cifras quedan a la misma altura aunque un rótulo ocupe dos líneas.
- **Glosario**: el subrayado toma la tinta de su frase y se ve también sobre los zócalos pintados.
- **Sin saltos al cargar**: el cierre del recorrido, el anexo y el pie del tapiz tienen su sitio antes de que lleguen los
  datos. Con «reducir movimiento» no hay ninguna transición.
- **Pulsación**: los enlaces de documentos de «Cómo está hecho» responden en 24 px; la fuente de una cifra de la ficha, en
  44 px en el móvil; y en el cierre los enlaces ya no tapan el término del glosario que acaba el texto.

### Sistema y composición
Ninguna cifra, serie ni texto cambia.

- **Tipografía**: tres pesos y tres anchuras en lugar de ocho y siete, un interlineado por papel y los cinco tamaños de siempre; la rotulación
  pintada (reloj, zócalo) tiene sus propios pasos con nombre. La anchura estrecha es el 90 %: los rótulos de 13 px se ven como antes (por debajo se
  juntan las palabras a 1×) y los títulos y la frase de la portada quedan algo más anchos.
- **Estados**: el mismo anillo de foco en todos los controles, la misma marca para lo elegido y, en lo desactivado, una tinta que se lee («Sin
  datos» casi no se veía). El paso del puntero solo pinta donde hay puntero.
- **Márgenes**: la barra, los títulos y el contenido comparten un eje izquierdo (16 px en el móvil, 24 px desde tableta).
- En «El año», la franja entre el precio mínimo y máximo de cada día pasa de almagra (el color de lo que se pierde) a gris.
- En el móvil, las secciones de «Hoy» se separan 16 px en lugar de 24.
- Las leyendas de los dibujos tienen la misma forma; las separaciones sueltas pasan a la rejilla de 8 y 4; las páginas de lectura pasan a una columna
  a 1100 px (antes, a 1000), como la sala de control. Los puntos de corte que quedan están en `docs/DESIGN.md` §4.

### Nitidez
Ninguna cifra, serie ni texto cambia.

- Los lienzos (portada, tapiz del año, curvas y escena) usan los píxeles de la pantalla y se rehacen al cambiar de densidad. La portada ya no
  se remuestrea dos veces en pantallas de 3×. La escena sigue su tope de calidad.
- Rejillas, ejes, líneas de cero, cursores y la aguja del día caen en píxeles enteros. Los ejes miden 13 px y se vuelven a dibujar cuando
  llega la fuente.
- **Unifilar**: el texto mide 13 y 16 px en cualquier pantalla, las líneas miden lo mismo a cualquier escala y las bandas de potencia muy
  finas ya no asoman medio píxel bajo las barras.
- **Proyectos del BOE**: las dos franjas se dibujan a su ancho (en el móvil el texto medía 6 px) y los puntos que se pisarían se apilan.
- La curva de potencia del día pierde el filo oscuro que aparecía sobre el ocre, y las barras por meses, los bordes pálidos.

### El recorrido en el móvil
- **«Seguir» ya no se salta planos ni deja el texto a medias.** Cuando las lecturas del zócalo pasaban de una a dos líneas, el texto se recolocaba
  dos veces: una el navegador y otra la web. El plano 2.0 quedaba 91 px fuera de sitio y el 3.0 se saltaba. Tampoco se descuadra ya al girar el móvil
  ni al esconderse la barra del navegador.

### La portada: el visitante es la batería (ADR 0049)
- **La portada se toca.** Son las 12:00 del 26 de mayo de 2026 y nadie paga por el sol del campo en rojo. Mientras se aprieta el botón, la batería
  guarda; al soltar, vende. A las 24:00 se ve lo ingresado frente a la misma planta sin batería (contrafactual), y se puede probar otra hora.
- Funciona con el dedo, el ratón, la barra espaciadora e Intro. Un toque corto no vende: el día sigue hasta el siguiente.
- `/?suelta=20:45` abre la portada con ese día cerrado, en los dos idiomas.
- **No espera al 3D**: la primera imagen llega en el HTML y el gesto corre sobre fotogramas de la propia escena. La escena se carga al cerrar un
  día o al pedir la película. Sin tarjeta gráfica la portada es la misma.
- Salen de la portada la apertura de 19 s y los 56.653 € y 11.918 € del balance, que siguen en el recorrido y en «Hoy». Los importes de la
  portada se cuentan desde las 12:00 y sin las pérdidas de la red, así que no se comparan con aquellos.
- La película enseña una espera propia mientras llega la escena, en vez del primer subtítulo sobre otra imagen.
- La imagen de los enlaces compartidos es la portada nueva, sin cifras.
- El rojo del sol que se pierde se ve también por el dorso de los módulos. Antes desaparecía a media tarde, con el recorte aún en marcha.

### Los programas de la portada (ADR 0049)
- `runs/2026-05-26.hold-plans.json`, un fichero nuevo: lo que hace la planta si su batería guarda desde las 12:00 y vende desde cada cuarto de
  hora, 49 programas del motor. Lo escribe `vega run launch-day` y lo comprueba `vega verify`. Ni el Parquet, ni el manifiesto, ni el modelo físico cambian.

### La web, para quien recibe el enlace
Ninguna cifra cambia.

- **Un HTML por página e idioma**: el título, la descripción, la imagen y la dirección de cada página llegan sin ejecutar JavaScript,
  y con ellos el nombre de la planta y el aviso de planta ficticia. Antes, cualquier enlace se presentaba como la portada en español.
- La primera carga pesa menos: los textos de «Hoy», «El año», la ficha y la página técnica se descargan con ellas.
- **Anexo de red**: «Fuentes de estas cifras» y los términos del glosario se abren.
- **Teclado**: el tabulador va del plano a la vista a «Seguir» y vuelve, sin pasar la página ni mover la hora.
- **«Hoy» en el móvil** cabe en 2.800 px también los días con aire y subastas: el detalle espera plegado.
- **Móvil en horizontal**: la planta a un lado y la gráfica con el texto al otro. «Seguir» ya no queda fuera de la pantalla.
- En escritorio, todos los enlaces y botones responden en 24 px como mínimo, sin cambiar el dibujo.
- «Hoy» vuelve a pedir lo que falló sin recargar la página, y dice por qué no hay escena en un dispositivo que no la dibuja.

### La planta, a la vista (ADR 0046, 0047 y 0048)
Lo espectacular representa un dato, y se dice qué es representación. Ninguna cifra publicada cambia.

- **Escena nueva.** Cielo por dispersión física con la luna y las estrellas de esa fecha, nubes volumétricas, sombras exactas
  entre filas, relieve real alrededor de un centro nivelado, encinas, pasto movido por el viento y equipos rehechos en
  Blender con las medidas del registro. La noche es azul.
- **El recorte se ve.** Los seguidores que sobran se pintan de almagra: sin batería, el campo entero.
- **La energía es luz guardada**: pulsos en los cables con la cadencia de su potencia y una línea en cada contenedor con su carga.
- **Película.** Apertura desde el polvo de un módulo hasta los 162 MWp, tres planos por la mañana, al mediodía y por la noche, y un modo cine de minuto y
  medio (`/?cine=1`). Con movimiento reducido, planos fijos.
- **«Hoy» es la planta ahora**: la escena de esta hora, un unifilar con líneas tan gruesas como sus megavatios que lleva la
  cámara a cada equipo, las subastas intradiarias y el aire del día.
- **«El año» es una imagen**: 35.040 cuartos de hora pintados sobre el campo y en un tapiz, con un cursor común y descarga en CSV.
- **Dirección «Cal y zócalo»** en todas las páginas: paredes de cal, un zócalo pintado y un pigmento por entidad.
- La escena funciona con WebGPU y con WebGL2, en cuatro niveles de calidad, y se recupera una vez si el navegador pierde la
  tarjeta gráfica. Sin 3D, el vídeo del día. Todo lo que la escena compila se compila al cargar: cambiar de hora o de plano no la para.
- **Datos nuevos de los días reales**: irradiancia de 10 minutos, aire del día y subastas intradiarias (ADR 0047). Los días
  ya cerrados conservan su resultado. Un día nublado, 2026-12-22, da un 1,5 % menos de energía disponible con el paso de
  10 minutos que con el horario.
- «Hoy» dice qué datos del aire o de las subastas faltan, y la portada y «Hoy» rotulan como contrafactual el ingreso sin batería.
- La página técnica cita el relieve, las estrellas y las texturas, y enlaza todas las decisiones de diseño, no solo hasta la 0026.

### El resto
Ninguna cifra física publicada cambia: el día de referencia, el año y los eventos RMS son los mismos. Lo
nuevo se añade en campos opcionales, y la web sigue leyendo los datos que ya estaban publicados.

### Correcciones de los días reales
- La previsión de mañana se calculaba a nivel del mar: perdía la altitud del emplazamiento y el plan
  tenía un error de previsión contra sí mismo.
- Los ciclos de la batería tenían dos definiciones (sobre energía nominal y sobre útil). Queda una, sobre la
  útil; la cifra nominal ya publicada se conserva con su nombre.
- El coste del error de previsión se da también tras el ciclado (`forecast_error_net_eur`).
- Un día que falla no detiene a los demás ni borra lo que ya se sabía: lo observado manda sobre lo previsto y un
  dato vacío nunca sustituye a uno bueno. Un histórico ilegible para la ejecución en vez de empezar otro.
- `live-runs` solo se publica si el histórico no encoge, y Supabase se sincroniza después, sin poder tumbar
  la ejecución. Migración `0002_daily_ledger_additive.sql`, pendiente de aplicar.
- Un clon de `live-runs` en Windows conserva las huellas publicadas: la rama impide a git cambiar los finales de
  línea.

### Datos y motor
- **De dónde sale lo que añade la batería** (ADR 0042): venta desplazada, carga a su precio de oportunidad,
  recorte evitado y auxiliares, que suman al céntimo.
- **Acierto de la previsión del día anterior** (ADR 0043): sesgo, error medio, RMSE y mejora frente a repetir el
  día anterior, con el número de días que lo sostienen.
- **Archivo de días cerrados** (ADR 0044): cada día guarda su fila, sus cuartos de hora y su manifiesto. Los
  huecos recientes se rellenan solos; los demás, con `vega run backfill`.
- Contratos JSON Schema de los ficheros publicados, comprobados al escribirlos y al leerlos.
- `vega verify` comprueba lo publicado y `vega doctor` dice qué puede ejecutar la máquina, sin mostrar claves.
- Guía de `live-runs` (`docs/LIVE_DATA.md`), con las columnas generadas desde el contrato y ejemplos que se
  ejecutan en los tests.
- Una sola forma de leer el registro, de escribir ficheros, de pedir por HTTP y de seguir un plan con la
  batería, en lugar de copias. La línea de órdenes arranca en 1,8 s en vez de 6,7 s.

### Web
- «Hoy» abre cualquier día cerrado del archivo (`/operacion?day=AAAA-MM-DD`), se actualiza sola cuando hay
  una publicación nueva y una
  fecha que no se puede abrir da un aviso, nunca otro día en su lugar.
- «El año»: cada pestaña carga y falla por su cuenta, el registro diario se lee entero y las pestañas se manejan
  con el teclado.
- «Servicios de red» en la página técnica (ADR 0045): respuesta a un hueco de tensión y control de tensión.
- Autoría y motivo del proyecto en la página técnica, y siglas explicadas donde se leen por primera vez.
- La escena aparece antes (de 3,2 s a 1,8 s en el portátil de referencia, con los programas gráficos sin
  guardar) y dice que está cargando.
- Todo lo que falla al cargar se puede volver a pedir en su sitio.
- El día deja de correr al salir del recorrido con la reproducción en marcha.
- El estado de la planta en `/operacion` se nombra con las mismas cifras que se leen al lado: ya no
  dice que solo exporta o que espera cuando la batería carga o descarga con poca potencia.
- Accesibilidad: 44 px para el dedo en móvil, colores forzados del sistema, foco siempre a la vista, tablas con
  cabecera de fila y desplazamiento por teclado, valores hora a hora de las curvas del día y alarmas escritas además de
  coloreadas.
- La tabla de proyectos del BOE dice de qué fechas es su muestra y que son proyectos en tramitación.
- El conjunto de rutas pesa menos aunque hay más contenido: la escena solo registra los elementos que dibuja.

### Proyecto
- El estudio de restricciones de red (`year_erni.json`, ADR 0029) deja de servirse con la web: sale de boletines de
  ESIOS sin permiso de redistribución. Sigue en el repositorio, junto a su figura.
- Una sola versión, la del motor, atada por un test a `CITATION.cff` y a este fichero.
- CI: acciones fijadas a su commit, simulaciones largas en lotes paralelos en Linux y Windows, vigilancia de la
  publicación cada seis horas y avisos en una sola incidencia que se cierra al recuperarse.
- El control de literales de dominio ve también ejes, argumentos de formato y valores con nombre.
- `pnpm dev` funciona desde la raíz. README, arquitectura, hoja de ruta y relevo dicen lo que hay hoy, y un test
  comprueba que los comandos documentados existen.

### Antes, en `main`
- **Corrección de estado activo en portada y conciliación del ledger diario:**
  - En `TopBar.tsx`, el enlace «El día» / «The day» deja de marcarse activo (`topbar__tab--active` / `aria-current="page"`) en `/` y `/en` manteniendo la barra transparente de portada (`topbar--tour`).
  - Conciliada la fila `2026-12-13` en Supabase (`public.daily_ledger`) a `observed` (`109.914,3 €`, `updated_utc = 2026-12-14T17:42:33Z`), blindada la interfaz en `dayKindLabel` (filas pasadas aún en `today` se muestran como «parcial (sin cerrar)» / «partial (unclosed)») y ampliada la sincronización `sync_supabase` de `real_day.py` para enviar el histórico completo de `daily-ledger.json` y autorreparar fallos puntuales de upsert.

## [1.2] - 2026-12-19
- **Release pública y archivo citable en Zenodo:** etiqueta `v1.2` publicada en [`3e68873`](https://github.com/Alfonsomongee/central-fv-bess/releases/tag/v1.2) con el paquete `vega-dataset-v1.2.zip` (`853.904 B`, `datapackage.json` y `SHA256SUMS`, `sha256:a4d2c1ccf609a7c354ddedd1f08db2e5df15eb4880414ea6ccf03b8eddbfc66d`) adjunto por `dataset-release.yml`. DOI de concepto: [`10.5281/zenodo.25417452`](https://doi.org/10.5281/zenodo.25417452); DOI de la versión `v1.2`: [`10.5281/zenodo.25417453`](https://doi.org/10.5281/zenodo.25417453) (`Alfonsomongee/central-fv-bess-v1.2.zip`, `12.527.232 B`).

### Auditoría y pulido pre-lanzamiento (Encargo 4)
- **Fase 0:** dominio canónico único `https://web-ekwi.vercel.app` (`src/siteConfig.ts`, PR #132); descarga real de contraste completa ADR 0040 (`ENTSO-E 17.1.G`, `AEMET OpenData` y `CAMS ADS`, PR #133 y #143); paquete de datos Zenodo publicado con la release `v1.2` (`CITATION.cff`, `.zenodo.json`, `vega-dataset-v1.2.zip`, DOI de concepto `10.5281/zenodo.25417452`).
- **Bloques A–F (PRs #135–#140) y revisión final (PR #141):**
  - Robustez: `ErrorBoundary` en raíz/rutas/escena, `404.html` estática con `HTTP 404` real en Vercel y `NotFoundView`, capa `http.ts` con timeout/backoff/deduplicación, avisos degradados explícitos en «Hoy» y REData, normalización de parámetros URL y pruebas DST `92`/`100`.
  - Seguridad y caché: cabeceras CSP, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options` y políticas `Cache-Control` en `apps/web/vercel.json`, documentadas en `docs/ARCHITECTURE.md` §8.1; limpieza de código muerto, `console.*` y claves i18n sin uso.
  - SEO y HTML semántico: títulos, descripciones, `canonical`, `hreflang` y `og:*` por ruta/idioma, `scripts/gen-sitemap.mjs`, `robots.txt`, `sitemap.xml` (10 URL), `apple-touch-icon.png` (`180×180`), `<main>` y único `<h1>` en todas las vistas.
  - Rendimiento: carga bajo demanda sin bajar `layout`/`equipment`/`.parquet`/`year.json` fuera de sus vistas, carga perezosa 3D con precarga `.woff2`, selectores estrechos, `SkyDome` sin recompilar sombra al anochecer y optimización de 11 `.glb` (`−36,1 %`; paquete inicial `172,1 / 475 kB` gzip).
  - Interfaz y responsive: cierre íntegro a `1280×720`, estados `:active`, sustitución de 138 literales de espaciado por tokens `--space-*`, áreas táctiles móviles `>= 44 px` (incluida `404.html`), ajuste de marcas y extremos de aguja (`23:45` y despeje `12`/`14:00`) en la regla móvil y regeneración Linux de capturas de referencia.
  - Accesibilidad y textos: continuidad de `#hash` y `day=` al cambiar ES↔EN, foco devuelto tras `Escape` (incluida `.skip-directory`), `scripts/check-contrast.mjs` (`57/57` WCAG AA), cancelación de bloqueo scroll por `wheel`, ARIA en gráficas uPlot y glosario ES/EN en `docs/DESIGN.md` §7.1.
- Sin cambios de modelo físico ni de esquema de datos; sin etiquetas git creadas.

### Primera descarga real de contraste de entradas (ADR 0040)
- `data/validation/input_crosscheck.json` completo con las tres fuentes independientes (`2025-12-01` a `2026-11-30`):
  - **CAMS solar radiation time-series** (`4.733` horas con sol, sesgo `−10,616 W/m²`, RMSE `70,356 W/m²`, `r = 0,9745`, integral anual `1.814,8` frente a `1.865,1 kWh/m²`, ratio `0,9731`), `cams-radiation` marcada como `verified: true` (`2026-12-19`);
  - **AEMET OpenData** (estación `4410X` `MÉRIDA`, `364` días, sesgo `+0,081 °C`, RMSE `1,194 °C`, `r = 0,9911`, sin campos ausentes en `metadatos`), `aemet-opendata` marcada como `verified: true` (`2026-12-19`);
  - **ENTSO-E 17.1.G** (`69.935` filas a `15 min`, categorías `A04` y `A05`), `entsoe-tp` marcada como `verified: true` (`2026-12-17`).

### Devlog del hito «mejoras de la exploración de datos»
- `docs/devlog/2026-12-17-mejoras-exploracion-datos.md`: dimensionado de la batería, precio
  capturado y variabilidad interanual, con su validación, límites y borrador de post.

### El recorrido se lee bajando (ADR 0041)
- Cada capítulo del día ocupa una pantalla de la columna del relato. Al bajar, la sección que cruza
  la mitad pasa a ser el capítulo activo y la cámara y la hora se animan una vez, como antes.
- Desaparecen «Anterior / Siguiente» y «Paso n de 4»: la vista principal tiene cuatro controles
  persistentes. Las marcas de la gráfica, las flechas y Av Pág / Re Pág siguen llevando a cada paso.
- En móvil, la escena queda fija arriba y las lecturas pasan bajo la gráfica.

### Contraste independiente de la meteorología de entrada (ADR 0040)
- Clientes de AEMET OpenData (valores diarios de la estación más cercana), CAMS solar radiation
  time-series (irradiancia por satélite) y ENTSO-E (precios de desbalance de España, 17.1.G).
- `scripts/research/validate_weather_inputs.py` compara la GHI y la temperatura del año de
  entrada con esas fuentes y guarda solo las métricas en `data/validation/input_crosscheck.json`.
- Extra opcional `validation` con `cdsapi`. Claves en el entorno, nunca en logs.

### Correcciones de la revisión independiente del hito de datos
- El P90 de PVGIS se rotula «P90 interanual»: solo variabilidad entre años, sin incertidumbre de
  modelo. La columna «Por MWh instalado» pasa a «por MWh instalado y año».
- «Cuánto cobra cada MWh»: la batería guarda energía barata, solar o de la red.
- Nueva prueba de coherencia: precio capturado y matriz de batería frente a `year.json`
  (VALIDATION §2.7, ≤ 0,05 €).
- ADR 0038 y 0039 alineadas con lo publicado; el CV de PVGIS dice que usa ddof=0.

### Escena con colores reales apagados (tono A)
- Materiales de la escena con menos saturación, tierra seca más clara y módulos que reflejan el
  cielo. La columna del recorrido en escritorio pasa de bloque opaco a velo, y la cifra principal
  ya no va en una caja. Elegido por el autor tras comparar en el visor real colores reales apagados
  y el tono claro de arcilla de la ADR 0027. Sin cambios de modelo ni de datos.

### Paquete de datos citable (propuesta A7)
- `vega dataset export --out-dir <dir>` copia los 17 ficheros publicados que se pueden redistribuir
  (runs, eventos RMS, OMIE y Open-Meteo) y escribe `datapackage.json` (Frictionless), con la licencia
  y la atribución de cada fichero, y `SHA256SUMS`. Una lista explícita de ficheros permitidos deja
  fuera REData y lo derivado de ESIOS ERNI, incluido `year_erni.json`.
- La acción `dataset-release` adjunta el paquete en zip a cada release publicada. `CITATION.cff`
  amplía sus metadatos y `.zenodo.json` describe el depósito para cuando el repositorio se enlace
  con Zenodo.

### Histórico de `live-runs` compactado por meses (ADR 0037)
- Al cerrarse un mes en hora peninsular, `vega run real-days` junta sus Parquets diarios observados
  en `history/months/YYYY-MM.parquet` (zstd) y borra los ficheros diarios. Un día que se vuelve a
  simular después se funde con el fichero del mes y sustituye sus filas. El ledger y las previsiones
  D−1 no cambian, y la web no lee estos ficheros.

### ¿Fue un año normal? PVGIS 2005–2023 (propuesta B3)
- Nuevo comando `vega validation interannual` que lee la serie horaria `seriescalc` de PVGIS 5.3
  (2005–2023) y escribe `validation/pvgis_interannual.json`. El artefacto da la producción
  específica de cada año, P50 y P90, el coeficiente de variación, la pérdida por horizonte y en qué
  lugar queda la irradiación del año simulado.
- «Cómo está hecho» lo muestra junto al contraste con PVGIS, avisando de que el año simulado y PVGIS
  usan fuentes distintas (ERA5 y SARAH3).

### Previsión D−1 que no se pierde al editar el registro
- `live-runs` descartaba la previsión archivada de un día si `registry_hash` había cambiado, aunque el
  cambio no tocara el modelo FV (así se perdió la de 2026-12-15 tras la ADR 0033). Las instantáneas
  guardan ahora `pv_model_hash`, que solo cubre los parámetros `pv.`, `site.` y `layout.`, y se comparan
  por él. Las instantáneas antiguas siguen comparándose por `registry_hash`.

### «¿Por qué esta batería y no otra?» y coste de ciclado frente a desgaste (ADR 0039)
- `vega sensitivity` escribe `runs/bess_sensitivity.json` junto a `year.json`: 16 combinaciones de
  potencia y horas de batería, cada una un año completo simulado, más la batería de la planta con
  siete costes de ciclado (0 a 5 veces el del registro) y su SoH proyectado al año diez.
- «El año» muestra la matriz como tabla con la planta marcada y la nota de que es ingreso bruto sin
  inversión; la pestaña de degradación muestra el barrido. Solo aparecen si el artefacto se calculó
  con el mismo registro y año que la página. ADR 0039 aceptada.

### Precio capturado en «El año» (ADR 0038)
- Nueva sección «Cuánto cobra cada MWh» en la pestaña del año: la media del mercado
  (90,00 €/MWh), lo que cobraría de media el MWh solo FV (60,84 €/MWh, 67,6 % de la media) y el de la
  planta con batería (104,21 €/MWh). Debajo, la tabla mes a mes plegada. Las cifras salen de
  `runs/capture_prices.json`, que escribe `vega capture` junto a `year.json`.
- La web solo muestra la sección si el artefacto tiene el mismo `registry_hash` y el mismo periodo que
  `year.json`. Un test comprueba que sus ingresos coinciden con los de `year.json` con ±1 €.

### Gráficas de «El año» que se pueden leer
- Las cuatro gráficas diarias tienen un cursor que da la fecha y el valor de cada serie. Los cursores
  van juntos en las cuatro, con el ratón y con las flechas del teclado (también Re Pág, Av Pág, Inicio
  y Fin). Al arrastrar sobre una gráfica se amplía ese tramo en las cuatro, y «Ver el año entero»
  vuelve al año completo.
- Barras mensuales: al pasar el cursor o el foco por un mes, ese mes se resalta y aparecen sus
  ingresos con y sin batería y lo que aporta la batería.
- Degradación: el cursor da el año, el estado de salud y la energía útil.

### Cámara del recorrido y del unifilar
- La cámara de cada paso del recorrido miraba al lado de lo que nombra el paso. El límite de
  desplazamiento centraba su caja en el origen de la escena, que es el POI y queda fuera del vallado.
  Al llegar al paso, recortaba el punto al que mira la cámara y lo dejaba en el borde de la caja. La
  caja abarca ahora el vallado y el POI. Un test comprueba que no mueve el encuadre de ningún paso,
  equipo o vista interior de un contenedor de baterías.
- Al pinchar un equipo en el unifilar de la sala de control, la cámara se queda ahora en ese equipo.
  Antes lo seleccionaba pero dejaba el encuadre del paso.

### Proyectos reales de hibridación del BOE (ADR 0036, fase 4.2)
- `data/references/boe_projects.yaml`: 13 proyectos FV + BESS de 9 anuncios BOE-B (oct–nov 2026).
  Cada cifra lleva página del BOE y cita literal. Esquema `boe-projects.schema.json`, comprobaciones
  en `vega.references.boe` y `vega references export`, que publica solo las filas verificadas.
- «Cómo está hecho», dentro de «Diseño de la planta»: dos gráficas de tiras (MW de baterías / MW de
  acceso y horas a potencia nominal) con la planta ficticia como referencia, sacada del registro, y
  la tabla con el PDF y las páginas. Mientras ninguna fila esté revisada, solo se ve una línea que
  lo dice. Todas las filas tienen hoy `verified: false`.

### Vigencia de las normas citadas (ADR 0035, fase 4.1)
- `scripts/check_vigencia.py` lee el contrato `radar-normativo/vigencia` v1 (esquema copiado en
  `packages/schema/vigencia.v1.schema.json`). Avisa si una norma citada tiene un texto consolidado
  posterior a `consolidated_on`, se ha derogado o no está vigilada. Sin LLM.
- Flujo semanal `vigencia.yml`: abre o comenta el issue «Normas citadas con cambios». Necesita una
  fuente: la variable `VIGENCIA_URL` o el secret `RADAR_READ_TOKEN`.

### Dirección visual sobria (ADR 0034, fase 3)
- Paleta de cinco neutros y un acento («batería»). Los grises de trazo se obtienen mezclando neutros.
  Se retiran los tokens `frame`, `slab`, `controlRoomBg`, `controlRoomSurface`, `sceneBg`,
  `fontSize.sm`, `fontWeight` y tres tonos de cielo que nada usaba.
- Tipografía: cinco tamaños (12/15/18/24/32), dos pesos (400/500). La cifra del paso es la protagonista,
  a 32 px. El unifilar deja sus tamaños literales.
- Composición: los espaciados pasan a la rejilla de 4/8 px; fuera de «Hoy», el espacio sustituye a los
  filetes y las tablas pierden la rejilla. Los párrafos de las páginas de lectura miden unos 66 caracteres.
- Tests de tokens: escalones visibles entre superficies, contraste AA/AAA en las tres superficies y
  ningún color puro en la escena.
- Antes/después con el mismo script: bordes en «Cómo está hecho» de 1779 a 10; pesos de 3–4 a 2; línea
  mediana de 92 a 60 caracteres; 0 fallos de contraste antes y después.

### Fuentes en la web (ADR 0033, fase 2.4)
- Panel «Fuentes de estas cifras» en cada paso con cifras: obras, código fijado a commit y parámetros del
  registro; la fuente primaria queda a dos clics de la cifra.
- «Cómo está hecho»: bibliografía con buscador, línea de cobertura y enlaces de cada clave a sus obras.
- `vega bibliography export` y `vega trace export` (`runs/trace.json`, permalinks a commit). Las obras de
  fabricantes se muestran sin marca.

### Citas en el motor (ADR 0033, fase 2.3)
- Bloques `References:` en 16 módulos de `engine/vega/`. `scripts/check_citations.py` exige la cita junto a cada
  llamada a un modelo externo y forma parte de `pnpm check` y del CI.
- Comprobación semanal de enlaces de fuentes (`.github/workflows/link-check.yml`): respeta robots.txt y abre una
  incidencia si hay enlaces rotos.

### Bibliografía y citas del registro (ADR 0033, propuesta)
- `data/bibliography/references.yaml`: 45 obras (normas, artículos de los modelos, datos y fuentes de mercado) con
  esquema propio. Autores, páginas, DOI y fechas se cotejaron con Crossref, la API del BOE, arXiv o la propia
  página; las dos que no se pudieron completar llevan `status: missing` o `secondary`.
- Formateador IEEE propio (`vega.bibliography.ieee`), en ES y EN, con tests; sin dependencias nuevas.
- Registro: `section` pasa a `locator` y se añade `cites`. `vega registry check` exige cita y localizador en las
  cifras normativas y de mercado, razón en las ilustrativas y texto consolidado del BOE (con ancla de bloque)
  para las normas que lo tienen. Las 77 cifras ilustrativas sin razón la tienen ahora.
- `registry_hash` cubre solo clave, valor y unidad: corregir una fuente ya no invalida corridas ni activos 3D.
  La migración de metadatos deja la huella igual, prueba de que ningún valor cambió.
### Cámara como Google Earth
- Arrastrar con el botón izquierdo agarra el suelo y lo mueve; botón derecho (o Ctrl/Mayús + arrastrar) inclina y gira; la
  rueda acerca hacia el cursor; doble clic vuela hasta ese punto del suelo; las flechas del teclado desplazan. En táctil,
  un dedo mueve y dos dedos acercan y giran.

### Mover la cámara por el mapa
- En la escena 3D, arrastrar con el botón izquierdo desplaza la vista sobre el suelo; el botón derecho orbita y la
  rueda acerca. En pantalla táctil, un dedo desplaza y dos dedos acercan y giran. El punto de mira queda limitado
  al recinto con un margen y nunca baja del suelo.

### «El año» abre en el año (backlog T18)
- `/historico` abre en «Año completo» con la pregunta, una cifra protagonista (lo que añade la batería en el
  año, con su base rotulada), barras por mes y tres cifras de apoyo; el resto queda en «Más cifras». El ingreso
  ya no se llama «neto» porque no descuenta el coste de ciclado, y el cierre del recorrido declara su base con
  las mismas palabras que el paso 4.
### Ficha de equipo: de quién es la potencia (backlog T25)
- La minigráfica de la ficha de un bloque de batería (o de FV) dice en su primera línea que muestra la
  potencia de toda la batería, no solo de ese bloque.
### Recorrido en el móvil (backlog T21)
- En pantallas de móvil el recorrido pone la escena arriba, la gráfica de un carril debajo y el texto con
  las tres lecturas y los botones de paso al alcance del pulgar. Deslizar en horizontal cambia de paso y
  los botones miden al menos 44 px.

### El evento de red como anexo (backlog T16)
- El anexo tiene un solo selector (red fuerte o débil) y dos indicadores; el resto va plegado en «Para
  ingenieros». Las cifras ya no se subrayan una a una: una sola nota avisa de que son ilustrativas.
- La escena queda atenuada y se retira el halo circular de la batería. Se llega al anexo desde el cierre,
  «Hoy» y «Cómo está hecho».

### Barra superior renombrada y de una fila en móvil (backlog T19)
- Las vistas pasan a llamarse «El día», «Hoy» y «El año».
- En el móvil la barra mide una fila de 40 px; en el recorrido solo muestra el nombre, el aviso de planta
  ficticia y el idioma.

### Columna de texto fija, encuadre y etiqueta del sujeto (backlog T15)
- El texto del recorrido ocupa una columna de 400 px (360 px en pantallas de menos de 1366 px) de la barra
  superior a la inferior: los botones Anterior y Siguiente no cambian de sitio entre pasos.
- La cámara centra el sujeto de cada paso (seguidores, batería, subestación) en el área que deja libre el
  texto y lo nombra con una sola etiqueta, sin cifras. Balance y cierre muestran la planta entera.
- Los términos del glosario se subrayan con una línea fina de 1 px al 60 %.
### Imagen para redes sin monoespaciada ni versales (backlog T24)
- `og.png` se genera con la pregunta del sitio y una línea en Archivo en caja normal, sobre el amanecer del
  recorrido con los seguidores en backtracking.

### Interior 3D de la batería oculto hasta tener fuentes (backlog T23)
- La ficha de un bloque de batería ya no ofrece «Ver interior 3D»: una de sus cuatro partes (protección contra
  incendios) no tiene parámetro con fuente en el registro. Vuelve cuando lo tenga.

### Lecturas llanas y gráfica de dos carriles (backlog T13 y T14)
- La barra del recorrido lee Sol, Batería, Red y Precio con verbos («guarda», «entrega», «en
  espera», «toma … consumo propio») en vez de signos y siglas. La hora pasa a la aguja.
- La gráfica del recorrido tiene dos carriles rotulados (precio y potencia), con la batería en un
  acento verde nuevo (`color.battery`): arriba guarda, abajo entrega. Marcas con nombre en lugar de
  los números 1–5, sin leyenda de esquina ni botón «Evento». «Reproducir» dice cuánto dura el día.
- Accesibilidad: cada carril es una imagen con un resumen generado del día y el control de arrastre
  anuncia hora, precio y estado de la batería.
### «Hoy» reordenado alrededor de la comparativa EMS (backlog T17)
- La página de operación empieza por la pregunta y la comparativa de estrategias (cifra protagonista y barras),
  sigue con el resumen del día, las curvas con su línea de tiempo, el unifilar con las lecturas del instante y
  cinco eventos. En móvil el unifilar es una lista de equipos y la página mide menos de 2.200 px.
### Un solo flujo de energía en el recorrido (backlog T20)
- Cada paso dibuja una sola ruta con el color de acento de la batería: sol → red, sol → batería y batería → red.
  Las capas por tensión quedan para el anexo y «Hoy».

### Portada nueva (backlog T12)
- La portada plantea la pregunta, da los ingresos del día de referencia con y sin batería y tiene un
  solo botón, «Ver el día en 4 pasos». Se quitan el enlace a la operación en directo y el rango de
  precios; «Mérida» deja de ir en versales. Las cifras salen del manifiesto del run y del registro.
### Recorrido de cuatro pasos, cierre y anexo (backlog T11, ADR 0032)
- `/planta` cuenta una pregunta en cuatro pasos del día (mañana, mediodía, noche, el día), un cierre
  con el año entero y un anexo con el evento de red. «Paso n de 4» sustituye a los seis capítulos.
- Enlaces `?paso=1..4`, `?paso=cierre` y `?anexo=red`; los `?cap=` antiguos llevan al paso
  equivalente y se reescriben. El comparador «Sin batería» queda solo en el mediodía.
- El balance del día se dibuja como dos barras desde cero. El cierre da las cifras del año de
  `year.json` (ingresos con y sin batería) y lleva a `/historico?tab=anual`.
- Textos ES y EN sin cifras escritas; las cifras salen del run, del año y del registro.

### Pie del gráfico de demanda en Hoy
- La nota de fuente de REData ya no queda tapada por los bloques de abajo: la fila del gráfico ancho
  se dimensiona por su contenido. Prueba nueva a 1440×900 y 1280×720 con REData simulada.

### Recorrido de una pregunta (ADR 0032)
- PRODUCT y DESIGN describen el recorrido de cuatro pasos, cierre y anexo, las pestañas «El día, Hoy,
  El año», la barra de dos carriles y el acento «batería». Solo documentos; nada visible cambia aún.
### Reglas fijas frente a solo FV (backlog T10)
- Operación: cuando una estrategia no mueve la batería, bajo la tabla EMS se dice que su diferencia
  con solo FV es el consumo de los auxiliares. Comprobado con los tres días grabados (consumo en
  reposo × precio de cada cuarto, margen de 1 €).
- Histórico: la columna «Ciclos» del registro diario pasa a «Ciclos (óptimo)». Sin cambios de modelo.
### Correcciones previas al relanzamiento (backlog T01–T09)
- La primera imagen ya es oscura: `index.html` lleva en la build el fondo y el `color-scheme` de
  `ui-tokens`.
- Operación: «El día en cifras» encima de las lecturas del instante, la comparativa EMS con un solo
  signo y el unifilar sin la franja vacía sobre el dibujo.
- Histórico: la columna «Tipo» del registro diario traducida. Operación ya no promete «minuto a
  minuto».
- Paso 6: en lugar de las lecturas del día, la potencia de la batería antes del evento.
- El póster del modo vídeo es un fotograma de la escena sin texto, no `og.png`.
- Tras la revisión independiente: la cifra del día es «Solar producida» (incluye lo que va a la
  batería), la descarga se rotula como del despacho óptimo, el paso de tiempo del subtítulo sale del
  run, la línea previa al evento dice «guarda» si la batería carga, y los totales del día quedan
  fuera de la región «en este instante».
### Correcciones de la revisión independiente de las entregas 0 a 2 **[modelo]**
- Hueco: la reactiva total satura en `0,9 pu` (§2.3.1 a) y el resto es activa; la ventana de
  establecimiento usa toda la falta, el tiempo de respuesta se interpola, la sobretensión se integra
  en el tiempo y el manifiesto lista todos los supuestos.
- ERNI: los supuestos dicen que el límite frena la descarga nocturna y que hay meses sin contrastar.
- Licencias: ESIOS pasa a «En uso»; la fila del BOE cubre los parámetros fuera del registro.

### Servicio de control de tensión, P.O. 7.4 y 14.4 (ADR 0031) **[modelo]**
- Motor: `vega volt` calcula la curva P-Q en el POI y la liquidación horaria del año real con las
  reglas de `BOE-A-2026-15127`, bajo una tensión de red ilustrativa. Resultado aparte de los ingresos
  de mercado; parámetros con cita en `data/regulation/po74.yaml`. El año base y el registro no cambian.

### Devlog del motor v1.3 (entregas 0 a 2)
- Entrada de devlog con la tabla de validación, los límites y dos borradores de post.
### Hueco de tensión en el punto de conexión, RMS (ADR 0030) **[modelo]**
- Motor: `vega dip` simula una falta trifásica de `150 ms` en el POI con el inversor seguidor de red,
  con red normal y débil, y escribe `event-dip*.parquet` y sus manifiestos, la figura y
  `post-data.json`. Parámetros con cita en `data/dynamics/dip_ted749.yaml`; el registro no cambia.
- El GFM genérico de ANDES no limita corriente y queda fuera (test `xfail`). Simulación fasorial RMS:
  no es un estudio EMT ni un ensayo de conformidad.
- Oscilaciones forzadas: fuera, sin referencia con la que validarlas.
### Escenario de recorte por restricciones técnicas (ADR 0029) **[modelo]**
- Motor: `vega erni` compara el año real con y sin un límite de exportación mensual calibrado con el
  `%ERNI` de MERIDA 220 kV, y escribe `runs/year_erni.json` aparte de `year.json`. El año base no
  cambia.
- Estado `pending` y etiqueta «Datos parciales» mientras falten boletines; `vega erni --post-dir`
  escribe la figura mensual (1080×1350) y `post-data.json`. `matplotlib` pasa a dependencia de
  desarrollo.
- `optimize_arbitrage` acepta un límite de exportación por cuarto de hora, opcional.
### ANDES como extra opcional (ADR 0028)
- ANDES (GPL-3.0-or-later) pasa al extra `vega[dynamics]` y solo se importa al pedir un evento.
  Instalación completa: `uv sync --directory engine --extra dynamics`.
### Licencias de datos y procedencia (ADR 0028, propuesta)
- Las descargas CSV y JSON de `/historico` llevan el aviso de planta ficticia y el crédito y la
  licencia de cada fuente. En CSV son líneas `#` antes de la cabecera.
- Nuevos `docs/DATA_LICENSES.md` (una fila por fuente) y `THIRD_PARTY_NOTICES.md` (ANDES y kvxopt,
  GPL-3.0-or-later; NREL BLAST-Lite, BSD-3-Clause, cuyo aviso de copyright faltaba).
- `docs/LICENSING.md` corregido: el aviso legal de Red Eléctrica permite publicar con fines
  informativos y no comerciales citando la fuente y la fecha.
### Histórico diario: las cuatro cifras de ingreso se miden igual (ADR 0025, enmienda)
- La columna «solo FV» del ledger pasa a salir del mismo cálculo que las reglas fijas y los óptimos
  (EMS, sin pérdidas de la red de la planta). Mezclando contornos, las reglas fijas aparecían
  `700 €` por encima de «solo FV» en los días 12 a 14 de diciembre cuando quedaban `4.986 €` por
  debajo. El relato no cambia.
- La tabla del EMS y el histórico dicen en ES y EN que no incluyen esas pérdidas.
### Mejoras v1.2: operación real, EMS sombra, 4 áreas e histórico (ADRs 0022–0026) **[modelo]**
- **Coste de ciclado del BESS (ADR 0022, [modelo]):** `market.bess_cycle_cost_eur_per_mwh = 10,0 €/MWh` descargado para evitar arbitrajes marginales sin valor al atardecer; trazado en el manifiesto del día (`hybrid_net_after_cycle_cost_eur`) y en el resumen anual.
- **Horizonte deslizante de 48 h, auxiliares y térmica anual (ADR 0020 enmendada, [modelo]):** cada día del año se despacha sobre la ventana `[d, d+1]` con arrastre continuo de SoC (`259` días con arrastre nocturno) e integración horaria de auxiliares (`4,086 GWh`) y temperatura máxima de celda (`32,47 °C`, `0` alarmas).
- **Degradación LFP a 10 años (ADR 0023, [modelo]):** proyección NREL BLAST-Lite (`Lfp_Gr_250AhPrismatic`, `SoH` año 10 `89,48 %`, `2780,2 EFC`) incorporada en `runs/year.json` y graficada en `/historico`.
- **Motor EMS sombra (ADR 0024):** comparativa en `/operacion` y en `runs/` entre *Solo FV*, *Reglas fijas*, *Predictivo D-1 (MPC)* (cuando hay previsión) y *Óptimo teórico (OMIE ex post)*, más el coste económico del error de previsión meteorológica.
- **Histórico diario acumulado y Supabase (ADR 0025):** esquema `supabase/migrations/0001_daily_ledger.sql`, ledger diario incremental en `live-runs/history/daily-ledger.json` y vista `/historico` con descarga directa en CSV y JSON.
- **Compartimentación en cuatro áreas (ADR 0026):** barra superior con `Relato | Operación | Histórico` + `ⓘ Cómo está hecho`; `/` y `/planta` permanecen anclados en el día extremo `2026-05-26` (con enlace secundario a `/operacion?day=today` cuando existe run de hoy); fecha y hora locales completas en el pie de Red Eléctrica (ADR 0016); arquetas y puestas a tierra de cobre instanciadas en 3D; correcciones móviles `390×844`.

### Lenguaje visual de instrumento (ADR 0021)
- Una sola familia, Archivo variable, en lugar de IBM Plex Sans y Mono. La anchura marca la
  jerarquía: lecturas expandidas, texto normal, rótulos condensados. Sin monoespaciada ni rótulos
  en mayúsculas. Las fuentes pasan de 98 a 88 kB.
- Bisel en vez de tarjetas: la barra superior, el capítulo, la barra inferior y los paneles
  laterales son superficies opacas de grafito pegadas al borde, sin contorno. Los selectores marcan
  la opción activa con una regla inferior de 2 px.
- Sin «·» en la cabecera ni en el título del capítulo; desaparece el rótulo sobre el título de
  «Cómo está hecho».

### Baja irradiancia FV (ADR 0018) **[modelo]**
- El modelo FV añade el término de baja irradiancia de Huld para silicio cristalino (coeficientes
  de PVGIS 5, evaluado a 25 °C): la eficiencia baja con poca luz y sube un poco cerca de
  800 W/m². La temperatura sigue en PVWatts con el coeficiente TOPCon del registro. Clave nueva
  `pv.low_irradiance_model_code` (`huld_csi` o `none`).
- Contraste anual con PVGIS: el rendimiento completo pasa de `+4,33 %` a `+3,57 %`. Sigue fuera de
  ±3 %, y el test sigue como `xfail` estricto.
- Se regeneran el día publicado, los eventos y el año con el nuevo `registry_hash`.

### Detalles de obra civil en la escena (auditoría 2.1)
- Bordillos prefabricados alrededor de las soleras de la subestación y del parque BESS, báculos de
  alumbrado y CCTV en sus esquinas y una arqueta de MT junto a cada estación MT y cada skid BESS.
  Son tres llamadas de dibujo; se colocan a partir de `layout.json` y, como las encinas, no son
  equipos seleccionables ni dan cifras. Quedan pendientes las puestas a tierra visibles.

### Un año real (ADR 0020)
- Página nueva `/un-ano`: la misma planta del 1 de diciembre de 2025 al 30 de noviembre de 2026,
  con la meteorología (Open-Meteo, ERA5 / IFS) y los precios OMIE de cada día. Muestra siete cifras del
  año, cuatro gráficas diarias (energía, recarga posible desde la FV, ingreso con y sin batería,
  precio) y una tabla mes a mes. Se llega desde el balance del capítulo 5 y desde
  `/como-esta-hecho`.
- `vega annual` simula el año a nivel de energía (pvlib y el MILP de cada día; sin valor para la energía a medianoche, cada día acaba en el SoC mínimo) en
  unos 11 s; `--prepare` descarga los datos. Publica `runs/year.json` y sus datos de entrada con
  `SOURCE.md`.
- VALIDATION §2.2: se publica el número de días en que la FV no puede recargar la batería
  (62 de 365).

### La red débil (ADR 0019)
- En el capítulo 6, un control «Red fuerte / Red débil» repite la misma contingencia con el SCR
  débil del registro (1,6). La frecuencia apenas cambia; el hueco de tensión en el POI se hace más
  profundo, y el grid-forming lo deja en algo más de la mitad que el grid-following.
- El panel del evento muestra la tensión mínima en el POI con cada control.
- `vega run event --grid weak` genera `event-weak-grid`, con su test de validación y de frescura.

### Nubes reales y plano de apertura (ADR 0017)
- En los días reales, la escena muestra la nubosidad del cuarto de hora: cielo más gris y con
  nubes, sol más débil y luz más difusa, y sombras de nubes que se mueven sobre el terreno. El run
  publica la GHI de cielo despejado (`ghi_clear_w_per_m2`, Ineichen) para calcularla; el modelo no
  la usa.
- La intro empieza con un vuelo desde lejos y en altura hasta la vista general (no se hace con
  movimiento reducido).
- `og:url`, `og:image` y los enlaces del README apuntan a la v1 (`web-ekwi.vercel.app`): el dominio
  antiguo sigue sirviendo la v0 y su imagen daba 404.

### La red de verdad (ADR 0016)
- En los días reales, la sala de control añade la demanda peninsular real y la prevista por Red
  Eléctrica (REData), con la parte que cubriría la planta en cada cuarto de hora. El navegador
  pide los datos a REE: el repositorio no guarda ni redistribuye series de REE. Hoy se refresca
  cada 5 min.

### La planta, ahora (ADR 0015)
- La portada muestra la planta **en directo**: el día de hoy, con el sol, las nubes y los precios
  reales de Mérida a la hora actual, los cinco valores de la vista principal y qué parte es
  observación por satélite y qué parte es previsión. Desde ahí se entra en el relato del día
  extremo o se abre el día de hoy en la sala de control. Si no hay run de hoy válido, la portada
  es la de siempre.
- Nuevo día real `today` en `vega run real-days`: irradiancia observada por satélite hasta la
  última hora publicada y prevista después, con precios OMIE del día. El workflow pasa a
  ejecutarse cada hora.
- La sala de control ofrece «hoy, en curso» (`?day=today`), que se abre en el cuarto de hora
  actual.
- Si Open-Meteo u OMIE no responden, `vega run real-days` reintenta y, si aun así fallan, publica
  los demás días en vez de fallar entera; el índice dice qué día falta y por qué.
### Portada y capa de flujos
- La portada ya no salta sola a la planta a los 20 s: la animación se detiene y espera a «Entrar
  en la planta» (`PRODUCT.md` §4).
- Los flujos de potencia se ven en todos los capítulos, también en el 1, donde se entra desde la
  portada. Un circuito sin potencia se dibuja como un trazo tenue y quieto, también de noche.
- Los enlaces directos (`/planta`, `/sala-de-control?day=…`, `/en/…`) ya no dan 404 en Vercel.
### Flujos de potencia en la escena
- Las líneas colectoras de 30 kV se dibujan enterradas: cada circuito en su propia zanja junto a
  los viales y los pasillos de la batería, sin cruzarse con otros ni pasar sobre los seguidores,
  y todos llegan a la cara norte del edificio GIS. En 220 kV, el flujo recorre las tres fases de
  la catenaria y usa la misma geometría que los conductores dibujados.
- La potencia viaja como paquetes en chevrón en el sentido de P. Su velocidad y longitud crecen
  con la carga del circuito. Sin potencia, la ruta queda como un trazo tenue y sin movimiento.
  Toda la capa se dibuja en 4 llamadas de dibujo.
### Días reales diarios (auditoría 3.1, ADR 0014)
- La sala de control ofrece, además del día extremo, **ayer** con irradiancia observada por
  satélite y **mañana** como programa con previsión meteorológica y precios OMIE ya publicados.
  Se recalculan cada día con el mismo motor y las mismas comprobaciones, y cada uno dice qué es
  observación, modelo o previsión. Enlace compartible `?day=observed|scheduled`.
- `vega run real-days` y el workflow `daily-run.yml`, que publica en la rama de datos
  `live-runs`. Si no hay datos válidos, la web sigue con el día extremo.
### Tolerancias de validación y revisión del candidato v1.1 (auditoría 2.4)
- ADR 0013: interpretación de «exacto» y «relativo», tolerancias que ya aplicaban los tests
  escritas en `VALIDATION.md`, contrastes débiles declarados y política para normas de pago
  verificadas con fuentes secundarias (`c_max` pasa a `kind: normative`).
- El rendimiento FV anual frente a PVGIS (`+4,3 %`, fuera de `≤ 3 %`) es ahora un test
  `xfail(strict=True)` en lugar de un test que pasaba con `diff > 0`.
- Contrafactual: misma definición en motor, UI y MODEL_CARD (batería parada sin auxiliares,
  transformadores energizados); cada valor contrafactual etiquetado; la escena oculta el SoC; el
  comparador se pausa con una ficha abierta; ingresos marcados como brutos.
- Sala de control: leyenda de P POI legible y serie contrafactual punteada. Ficha de equipo: la
  nota de total de planta va antes del número. Textos ES/EN alineados.
### Comparador contrafactual (auditoría 2.3)
- Capítulos 3 y 5: conmutador «Con batería / Sin batería (contrafactual)» que cambia texto, número
  protagonista, valores y flujos 3D al día sin batería (misma planta y red, recorte total con
  precio ≤ 0 €/MWh). Compartible con `?cf=1`.
- Sala de control: la tendencia de P en el POI añade la serie sin batería, discontinua y etiquetada.
- Motor: el Parquet del run publica las series por paso del contrafactual (`pv_only_*`) y la KPI
  `pv_only_poi_net_export_mwh`; `PRODUCT.md` §3.2, §5, §6 y §7 recogen el comparador.
- Registro: `c_max = 1,10` (IEC 60909-0) marcado como verificado.

### Fuentes y atribuciones (parte sin puerta de la auditoría 2.4)
- `/como-esta-hecho` muestra la atribución obligatoria de PVGIS bajo la tabla del contraste y la de
  Copernicus C3S (ERA5) con su exención bajo las series de terceros.
- `docs/LICENSING.md`: condiciones de ERA5/Copernicus verificadas; `c_max = 1,10` de IEC 60909-0
  confirmado con fuentes secundarias (`docs/OPEN_QUESTIONS.md`, nota en ADR 0007).

### Prelanzamiento — Bloque 2 de `docs/PRE_LAUNCH_AUDIT.md` (2.1 y 2.2)
- **Sala de control**: sombreado neutro de la energía FV recortada en la tendencia «FV real y
  disponible» y filtro de eventos por prioridad ISA-18.2 (forma + código, nunca solo color).
- **Cómo está hecho**: enlaces a la ficha del modelo y a las pruebas de validación en la cabecera;
  tabla del contraste anual frente a PVGIS 5.3 en tres pasos (irradiancia +0,48 %, cadena sin
  término térmico +0,02 %, rendimiento completo +4,33 %, fuera de tolerancia). Las cifras salen de
  `vega validation export`, que usa el mismo código que el test y tiene test de frescura.
- **Escena**: encinas de dehesa dispersas fuera del vallado (paisaje determinista, no seleccionable)
  y conductores de la línea y raíles del vallado fusionados en una malla por material.

### Prelanzamiento — Bloque 1 de `docs/PRE_LAUNCH_AUDIT.md` (PRs #43–#47 y `feat/launch-media`)
- **Línea de tiempo**: regla cronológica con perfil FV, precio OMIE, banda de precio ≤ 0, hitos de
  capítulo y corte de eje hacia el evento RMS; un solo control de reproducción también en el cap. 6.
- **Rendimiento**: 0 draw calls con la escena en reposo (antes 348 en 2 s); flujos solo en los
  capítulos que los explican o reproduciendo; 60 fps reproduciendo y 59,2 fps en el peor vuelo.
- **HUD**: valores con contexto (recorte, carga/descarga, ventana de SoC, auxiliares y pérdidas),
  intro con día real, rango de precio y motores, enlaces a la fuente en cap. 5 y 6, nota única de
  cifras ilustrativas en el cap. 6; en pantallas estrechas el panel del evento ya no tapa el HUD.
- **Fichas de equipo**: máximo 5 datos, el modo de control VSM visible en los 16 bloques BESS,
  datos de la estación meteorológica; la lista de equipos encuadra el equipo y es un diálogo modal
  con foco atrapado.
- **Escena**: suelo sin repetición visible (muestreo biescala) y bruma de horizonte compartida por
  cielo y niebla; colores de la escena en `@vega/ui-tokens`.
- **Difusión**: vídeo 4:5 animado a 30 fps con vuelos y reproducción reales, `og.png` al amanecer,
  URLs absolutas de Open Graph, favicon SVG y README con demo, validación y reproducción.
- Presupuesto: 462,4 / 475 kB JS+CSS gzip; 98,2 / 120 kB fuentes.

### Corregido
- **Estabilidad del contexto WebGL y reproducción fluida a 60 fps (Bloque 0, PR #40)**:
  - `<PlantScene>` permanece montado al navegar desde `/` («Entrar en la planta») a `/planta`, y el
    listener `webglcontextlost` ignora desmontajes intencionados de React para no caer nunca al vídeo
    de respaldo en equipos con GPU.
  - Sonda rAF en móvil aplazada hasta `frameReady` para evitar degradaciones falsas por la carga
    inicial de `.glb` y shaders.
  - Cabezal fraccionario continuo (`sampleSignal`, `sampleAzimuthDeg`, `transitionPlayhead`) que
    interpola sol, cielo y los 4.380 seguidores a 60 fps sin re-renders de React, más vuelos de
    cámara en arco cuadrático suave.

### Añadido
- **Escena 3D fotorrealista, subestación completa y activos paramétricos (Bloque 1, ADR 0012)**:
  - 23 dimensiones geométricas de escena añadidas en `data/registry/asset.yaml` (`kind: illustrative`,
    sin efecto en el modelo físico) y 11 activos `.glb` validados con `gltf-validator` (`VALIDATION §2.6`):
    `tracker-1p` (con marco anodizado, correas y actuador), `tracker-pile` (perfil H),
    `bess-container` (corrugado, puertas, rejillas HVAC y ventiladores), `bess-cutaway`, `bess-skid`,
    `mv-station`, `tr-30-220` (150 MVA con radiadores, conservador, pasatapas de porcelana y muros
    cortafuegos), `substation-ais` (pórticos de celosía e interruptores 220 kV), `substation-gis`,
    `ohl-tower-220kv` (apoyos de celosía con catenarias de 2 km) y `meteo-station`.
  - Cielo físico atmosférico en GLSL (dispersión Rayleigh/Mie, disco solar, crepúsculo y estrellas),
    mapa de entorno PMREM (IBL), tone mapping ACES Filmic, sombras proyectadas dinámicas enfocadas en
    el objetivo de cámara, alumbrado nocturno sobrio en subestación y patio BESS, texturas PBR
    procedurales deterministas (suelo de secano extremeño, grava compactada, células TOPCon), viales
    internos de 6 m, vallado perimetral 3D y horizonte lejano.
  - Todos los equipos protagonistas de subestación, evacuación e instrumentación son clicables en 3D
    y abren su ficha (`TR-30-220`, `AIS-220KV`, `GIS-30KV`, `OHL-220KV`, `POI-REE`, `MET-STATION`).
- **Flujos de energía 3D ADR 0009, despiece animado BESS y sincronización RMS (Bloque 2, ADR 0012)**:
  - Flujos eléctricos 3D vivos sobre las colectoras de 30 kV (`#82B3E5`), línea de evacuación 220 kV
    (`#C68F8A`), indicador de recorte por mercado (`#E9BB7C`) y barras arquitectónicas de `SoC` sobre
    los 64 contenedores BESS.
  - Despiece 3D animado del contenedor BESS desde el botón contextual «Ver interior 3D» en
    `EquipmentSheet` (8 racks LFP con barras de SoC en vivo, colectores de refrigeración líquida,
    PCS con barras de cobre y cilindros de extinción).
  - Capítulo 6 «El evento» sincronizado con el 3D: conmutador `Grid-forming (REGF2)` frente a
    `Grid-following (REGCP1)`, reproducción en cámara lenta `×0,5`, frente de onda recorriendo la
    línea 220 kV en `t = 1,0 s` y pulso de aporte inercial en torno a `TR-30-220` y el patio BESS.
  - Presupuesto JS+CSS gzip actualizado en `apps/web/budget.json` de `450` a `475 kB` (actual:
    `456,4 kB`) por los nuevos módulos de cielo físico, infraestructura, flujos 3D y despiece.

## [1.0.0] - 2026-12-09
### Añadido (semana 3 — profundidad, dinámica RMS y lanzamiento)
- **Sala de control ISA-101 (`/sala-de-control` y `/en/sala-de-control`, W3-1, PR #34)**:
  - `vega topology export` publica `apps/web/public/topology/topology.json` con `topology_hash` y
    `registry_hash`, comprobado en CI (`engine/tests/test_topology.py`).
  - Esquema unifilar IEC 60617 generado desde la topología (`SingleLineDiagram.tsx`, llegada del
    `TR-30-220` a `BUS-GIS-30-A`, acoplamiento `52`, tensión pu en ambas semibarras, reactiva de FV
    y BESS, y enlace directo a la ficha de cada equipo), 4 tendencias `uPlot` sincronizadas con
    paleta neutra ISA-101 (`TrendCharts.tsx`), lista de eventos ISA-18.2 (`EventList.tsx`, `events.ts`)
    y conmutador `Escena | Sala` sincronizado por URL `?t=`.
- **Página de metodología (`/como-esta-hecho` y `/en/como-esta-hecho`, W3-2, PR #35)**:
  - Lectura en columna única con resumen de diseño y etiquetas legibles, ADR `0001`–`0011`, KPIs del
    run `2026-05-26` y contrafactual solo FV, estado de validación, desglose de los 57 parámetros
    `illustrative` por alcance (run diario, evento RMS, ambos o escena 3D), registro buscable de los
    219 parámetros (`≤ 2` clics a fuente), normativa verificada en BOE y licencias.
- **Glosario contextual, etiquetas legibles y directorio accesible (W3-3, PR #36)**:
  - Glosario técnico ES/EN de primera aparición en prosa (`apps/web/src/glossary/`), etiquetas
    legibles ES/EN para códigos del registro (`codeLabels.{es,en}.json`) y directorio de 52 equipos
    navegable por teclado (`EquipmentDirectory.tsx` + enlace `.skip-directory`).
- **Dinámica fasorial RMS con ANDES `2.0.0` y Capítulo 6 «El evento» (W3-4, ADR 0011, PR #37) [modelo]**:
  - `andes>=2.0` como dependencia directa en `engine/pyproject.toml` (Linux y Windows CI).
  - `data/registry/dynamics.yaml` (48 parámetros: 39 `illustrative` + 9 `design`), esquema
    `packages/schema/event-manifest.schema.json` (TS + Pydantic), `engine/vega/dynamics/`, CLI
    `vega run event` → `event-gfm-vs-gfl.{parquet,manifest.json}` y 6 tests de `VALIDATION §2.4`
    (`test_dynamics_validation.py`).
  - Red de 3 barras con impedancia Thévenin externa e impedancia serie interna de planta desde el
    registro (`x_Eff` total visto en POI `0,397 pu ≤ 0,50 pu` ET-GFM), `GENROU + TGOV1 + SEXS` AVR,
    **`REGF2 + PLL2` (50 Hz)** frente a **`REGCP1 + REECA1 + PLL1`** (`49,53 Hz` vs `49,42 Hz`,
    `+111 mHz`, pico BESS `74,7 MW` frente a `48,1 MW`, estabilidad verificada hasta `t = 30 s` y
    paso a la mitad `5 ms → 2,5 ms` en `0,00017 %`).
  - Capítulo 6 y panel perezoso `EventChartPanel.tsx` con declaración explícita RMS ≠ EMT.
- **Móvil, caída a vídeo, `render:video` y Open Graph (W3-5, PR #38)**:
  - Sonda WebGL2 y rendimiento de fotogramas (`capability.ts` → `high | low | video`),
    `VideoFallback.tsx`, deslizamiento vertical entre capítulos en móvil, etiquetas OG/Twitter en
    `index.html`, y pipeline determinista `scripts/render-video.mjs` (`pnpm render:video` →
    `apps/web/public/og.png`, `apps/web/public/media/day-fallback.mp4` y `dist/media/post-vega-4x5.mp4`).
- **Cierre y auditorías independientes de semana 3 (W3-6, PR #39)**:
  - Correcciones completas tras auditorías limpias de `independent-reviewer` y `design-critic`
    (estabilidad RMS 30 s con `SEXS` + `REECA1` + `PLL2 50 Hz` + conversión de base + impedancia
    interna, 0 literales físicos en `event.py`, paleta ISA-101 estricta, `IBM Plex Mono 500`,
    espacio fino `\u202F` en `@vega/units`, WCAG AAA `≥ 7:1` en `textSecondary`, cobertura flotante
    Capítulo 6 `26,14 %`, `og.png` limpio sin cromo web, Lighthouse **100/100** en las 4 vistas,
    **59,9 fps** en GPU de escritorio y `444,0 / 450 kB` JS+CSS gzip).
  - Actualizados `docs/MODEL_CARD.md`, `docs/OPEN_QUESTIONS.md`, `docs/HANDOFF.md` y devlog
    `docs/devlog/2026-12-09-semana-3-sala-dinamica-y-lanzamiento.md`.

## [0.2.0] - 2026-12-08
### Añadido (semana 2)
- Cierre de semana 2 (W2-9, PRs #30–#33):
  - Suite Playwright (`pnpm test:visual`, `apps/web/e2e/visual.spec.ts`): 0 errores de consola,
    `pageerror` ni HTTP `≥ 400`; presupuesto de `≤ 5` grupos lógicos persistentes (`[data-control]`:
    `language`, `chapters`, `timeline`) y `≤ 5` valores; apertura y cierre con `Esc` de la ficha
    `?eq=PV-B03`; 14 capturas de referencia generadas en CI Linux (`*-hud.png` exactas con `<canvas>`
    oculto vía `stylePath`, `*-scene.png` con tolerancia WebGL).
  - Benchmark local de FPS (`pnpm --filter @vega/web test:fps`, excluido de CI): 60,0 fps en
    reproducción ×600 y 59,8 fps en vuelos de cámara `1→5` en GPU Intel integrada (`1280×720`).
  - Señal `data-frame-ready` en `.scene` tras cargar los `.glb` y renderizar los primeros
    fotogramas, `frameloop="demand"` en `PlantScene`, `<link rel="icon" href="data:," />` (elimina
    el 404 de `/favicon.ico`) y caché de navegadores Playwright en CI + workflow manual
    `.github/workflows/update-visual-snapshots.yml`.
  - Devlog de semana 2 (`docs/devlog/2026-12-08-semana-2-escena-y-relato.md`) y capturas directas de
    la app en `docs/devlog/img/` (completando también la sección §5 del devlog de semana 1 y
    corrigiendo la referencia 14:00 carga vs 22:00 descarga).
- Correcciones de `design-critic` (PR #31, 0 hallazgos bloqueantes `DESIGN §1`):
  - `color.veil` elevado a `rgba(16, 18, 20, 0.84)` con test WCAG AAA/AA sobre superficie diurna;
    colapso limpio del capítulo atenuado a miga de título (`21,45 % ≤ 35 %` con ficha abierta);
  - escena 3D con amanecer real en `/` (`sunriseStep + 5`), iluminación diferenciada por elevación
    solar (día, crepúsculo civil, noche) con tokens `sceneSky`, niebla de horizonte neutra y solera
    de zahorra en el patio BESS con `polygonOffset`;
  - `IBM Plex Mono` en valores de proceso y tabla, 1 decimal en `MW` en el HUD, `.story` a `33ch`
    (`≤ 46` caracteres reales), sparkline con rango y horas sin recorte, `.sheet__code` en 1 línea,
    marcas de línea de tiempo alineadas al tirador, `◀` deshabilitado en capítulo 1 y titular del
    capítulo 4 alineado con `PRODUCT §6` (`bess_captured_spread_eur_per_mwh`).
- Correcciones de `independent-reviewer` (PR #32, 0 hallazgos bloqueantes ni importantes):
  - Capítulo 3 (*Mediodía*): corrige la narrativa para reflejar la física real a las 14:00
    (`120 MW` AC disponibles tras clipping, precio `−0,39 €/MWh`, `96 MW` absorbidos por el BESS y
    `24 MW` recortados por mercado); Capítulo 5 refleja «de horas baratas a caras» y «día extremo»;
  - eliminados los literales de tensión de `name_es`/`name_en` en `data/assets/equipment.yaml`,
    endurecido `vega assets check` + `test_assets.py` y regenerado `equipment.json`;
  - ampliado `scripts/check-no-domain-literals.mjs` a `.json`, `e2e/`, `assets-src/` y `packages/`
    (49 ficheros); frescura de `vega/assets/generated.py` añadida al CI; comprobación de
    `registry_hash` entre run y registro en `PlantView.tsx`; `useStoryUrl` reiniciado al volver a
    `/`: solera BESS limitada exactamente a la unión de `layout.bessBlocks`; actualizados
    `docs/MODEL_CARD.md` (§2.6 y 18 ilustrativos) y `docs/VALIDATION.md`.
- ADR 0008: dependencias de la web. Vite 7 con Rollup y esbuild en su variante WASM
  (`pnpm-workspace.yaml` → `overrides`), porque Smart App Control bloquea el binding nativo de Rolldown
  (Vite 8).
- `apps/web` (W2-1): Vite 7 + React 19 + React Three Fiber en TypeScript estricto.
  - Rutas `/planta` y `/en/planta` con wouter; el idioma sale del prefijo `/en` y actualiza
    `<html lang>` y el título.
  - Barra superior con el disclaimer de planta ficticia siempre visible, y escena vacía.
  - Textos de UI en `src/i18n/{es,en}.json`, con un test de paridad de claves.
- `packages/ui-tokens`: escala tipográfica 12/13/15/18/24, rejilla de 8 px, neutros con test de
  contraste WCAG, movimiento y variables CSS. IBM Plex autoalojada, solo el subconjunto latino.
  Los colores por nivel de tensión quedan para el ADR 0009.
- `pnpm check:budget`: presupuesto de descarga en `apps/web/budget.json` (JS + CSS gzip ≤ 450 kB,
  fuentes ≤ 120 kB). Hoy: 313,4 kB y 83,7 kB.
- `.claude/launch.json` para arrancar la web desde el panel de vista previa.
- Escena 3D (W2-6), `apps/web/src/scene/`:
  - planta a escala real desde `layout.json`, con 4.380 seguidores y sus hincados instanciados, los
    contenedores BESS, la explanada de la subestación, el vallado y la línea hasta el POI;
  - el ángulo de los seguidores y el sol salen del run en el paso actual;
  - `frame.ts` convierte las coordenadas: con +Z norte y three.js dextrógiro, +X es oeste. Tiene
    tests de mano derecha, de signo del ángulo pvlib y del sol, y uno con el run real: a las 09:00
    los módulos miran al sol (producto escalar > 0,9);
  - `@react-three/drei` (ADR 0008) para cargar glTF, líneas y la cámara orbital;
  - web en 372,1 kB de 450 kB.
- Relato (W2-7), `apps/web/src/story/`:
  - capítulos 0–5 en `chapters.{es,en}.json`, sin cifras en el texto: cada hueco se llena del run, del
    registro o de los KPI del manifiesto, con un test que lo comprueba en los dos idiomas;
  - número protagonista por capítulo y los 5 valores (FV, BESS · SoC, POI / acceso, precio, hora);
  - línea de tiempo del día con marcas de capítulo, arrastre y reproducción a ×600; ◀ ▶ y ← →;
  - al entrar en un capítulo, tiempo y cámara se animan en 1,2 s (corte si se pide menos movimiento);
  - estado en la URL `?cap=&t=&eq=`; intro en `/` y `/en`; enlace ES/EN que conserva la consulta;
  - `packages/units`: `formatNumber`; los valores que redondean a cero ya no salen como "−0";
  - web en 378,9 kB de 450 kB.
- Ficha de equipo (W2-8):
  - `vega assets export` publica el catálogo en `apps/web/public/equipment/equipment.json`;
  - en la ficha: nombre, función, hasta 5 datos del registro con su fuente, y el valor ahora con
    la evolución del día;
  - se abre tocando un bloque en la escena o con `?eq=`, recuadra el bloque y se cierra con Esc;
  - `packages/units`: unidad `W/m²`; `scene/frame.ts`: `fromScene`.
- Activos 3D paramétricos (W2-5, ADR 0003, capa 1):
  - `assets-src/generators/` con `@gltf-transform/core` genera `tracker-1p.glb` (gira sobre su eje),
    `tracker-pile.glb` y `bess-container.glb` en `apps/web/public/assets/`; se regeneran con
    `pnpm assets:build`.
  - Tests VALIDATION §2.6: `gltf-validator` sin errores, caja envolvente del registro
    ≤ 1 % y salida idéntica byte a byte.
  - Entradas nuevas:
    - `vega registry export` publica el registro en `apps/web/public/registry/registry.json`, para
      los generadores y la futura ficha de equipo;
    - `data/registry/asset.yaml` con 4 valores `illustrative` de detalle visual;
    - `sceneMaterial` en `ui-tokens`.
- Implantación del campo (W2-4, ADR 0010):
  - `data/registry/layout.yaml` con 9 valores (2 `design`, 7 `illustrative`);
  - `vega.layout` coloca 20 bloques FV, el patio BESS, la subestación y la línea en coordenadas de
    escena (m, x este, z norte, origen en el POI);
  - `vega layout export` escribe `apps/web/public/layout/layout.json`, con 7 tests de geometría.
  - El run publicado se regenera por el nuevo `registry_hash`; sus datos no cambian.
- ADR 0009: colores por nivel de tensión en `ui-tokens` (`voltageLevel`), con test de
  contraste ≥ 3:1 sobre la escena y de separación OKLab ≥ 0,10 con protanopía, deuteranopía y
  tritanopía simuladas. Muestras en `docs/adr/assets/0009-muestras-tension.svg`.
- `data/assets/equipment.yaml` (W2-3): 52 equipos seleccionables (red, subestación,
  control, 4 circuitos y 20 bloques FV, 4 circuitos y 16 bloques BESS) con su esquema
  `packages/schema/equipment.schema.json`, tipos TS y pydantic generados y `vega assets check` en CI.
- ADR 0010: implantación del campo. 20 bloques de 3 × 73 seguidores en una rejilla de
  5 × 4, subestación y patio BESS al sur y POI en el origen de la escena; `layout.json` exportado
  por el motor.
- Capa de datos de la web (W2-2): `apps/web/src/data/`.
  - `parseRun` valida el manifiesto y el Parquet del run y los pasa a columnas: `Float64Array` por
    señal numérica, más indicadores, tiempo UTC y hora local.
  - `loadRun` los descarga con hyparquet y el decodificador zstd `fzstd`.
  - Store de Zustand con el paso de tiempo actual.
  - Tests contra el run publicado: cada valor coincide con el Parquet, las horas de los capítulos
    están en la serie y la suma de `revenue_step_eur` da el ingreso del manifiesto al céntimo.
  - Si la carga falla, la vista muestra un aviso en ES o EN en vez de quedarse en blanco.

### Añadido (cierre de la semana 1)
- `docs/devlog/2026-12-08-semana-1-motor-y-run-2026-05-26.md`: devlog del hito con la tabla de
  validación (48 tests de `engine/tests/validation`, en verde), límites, los 7 parámetros
  `illustrative`, cómo reproducir el run `vega-launch-2026-05-26` y el borrador del post. La captura
  queda pendiente de la escena (semana 2).

### Cambiado (revisión independiente, bloque B; ADR 0007)
- **[modelo]** Red externa como fuente ideal tras la impedancia de Thévenin de IEC 60909
  (`Z_th = c_max·U_n²/S''_k`): el SCR y X/R influyen ya en tensión, reactiva y pérdidas; P y Q del
  POI se miden en el extremo de la planta. El test IEC 60909 deja de ser circular.
- **[modelo]** PPC con control de tensión por estatismo en el POI (`ppc.voltage_droop_pct = 4 %`,
  `Q_max = 0,3·P_acceso`), resuelto con flujo de cargas exacto; el PPC lanza un error si no puede
  dejar P_POI bajo el techo.
- **[modelo]** FV con modificador de ángulo de incidencia de Martin y Ruiz (`a_r = 0,16`).
- §2.1: benchmark anual contra PVGIS 5.3 en Mérida (irradiancia en el plano +0,5 %; cadena sin
  término térmico +0,02 %; rendimiento completo +4,3 %, documentado como diferencia del modelo
  de módulo). Datos en `data/weather/pvgis/`.
- Run `2026-05-26` regenerado con columnas `q_pv_mvar` y `q_bess_mvar`: `57.525,76 €` híbrida frente a
  `12.734,91 €` del contrafactual solo FV (`+351,7 %`); FV AC `876,5 MWh` (antes `883,1`, por el IAM).

### Corregido (revisión independiente del cierre de la semana 1)
- Los 4 coeficientes del modelo térmico RC del BESS salen del código y pasan al registro como
  `illustrative` (`bess.thermal_*`); el run publicado no cambia (Parquet idéntico byte a byte).
- §1: la reproducibilidad del run publicado se comprueba con ≤ 1e-9 relativo (antes 1e-7).
- §2.5: nuevo recálculo realmente independiente del ingreso publicado (Parquet + CSV de OMIE, sin
  código de `vega`); el antiguo pasa a llamarse comprobación de coherencia interna del MILP.
- Literales de dominio: test AST en `engine/vega` (`tests/test_no_domain_literals.py`);
  `check:literals` avisa cuando el directorio de la web no existe en vez de dar un OK vacío.
- Manifiesto del run: bloque `assumptions` (previsión perfecta, coste de ciclado 0, sin
  degradación, día extremo, solo mercado diario) y bloque `counterfactual_pv_only` etiquetado;
  licencia de Open-Meteo bien resumida; `engine_version` 0.1.0.
- MODEL_CARD: separa lo implementado de lo previsto (dinámica RMS, degradación, anual) y añade los
  sesgos del arbitraje.

### Añadido
- Bases del proyecto: CLAUDE.md, arquitectura, diseño, validación, hoja de ruta, auditoría de la v0,
  ADR 0001 (planta de referencia), configuración de Claude Code (reglas por ruta, hooks, subagentes,
  comandos), CI, script de extracción de la v0 y comprobación de literales de dominio.
- ADR 0002: emplazamiento en el término de Mérida y BESS de 96 MW / 384 MWh **[modelo]**.
- ADR 0003: activos 3D producidos por agentes (generadores TS, scripts `bpy`, MCP de Blender).
- `docs/PRODUCT.md`: producto cerrado (tres destinos, capítulos, presupuesto de 5 controles, móvil, lanzamiento) y ROADMAP rehecho como lanzamiento de 3 semanas + actualizaciones.
- ADR 0004: repositorio público; `LICENSE` Apache-2.0, CC BY 4.0 para docs y datos; `SECURITY.md`.
- Monorepo: pnpm workspaces (TypeScript estricto, ESLint, Vitest), `packages/units` (formato de
  magnitudes) y motor `engine/vega` con uv (ruff, mypy estricto, pytest); `pnpm check` cubre TS y
  Python. CI con jobs condicionados a que existan la web y el registro, y pytest también en Windows.
- Herramientas compatibles con Smart App Control: mypy 1.18 en Python puro, invocación con
  `python -m` y HiGHS vía `scipy.optimize.milp`.
- `data/legacy/`: datos de la v0 extraídos de https://central-fv-bess.vercel.app (15 bloques,
  72 equipos), con test que fija el resultado. El script ya no usa la URL de un despliegue concreto.
- Registro de parámetros: `packages/schema/registry.schema.json` con tipos TS y modelos pydantic
  generados (`pnpm schema:gen`, comprobado en CI), campos `decided_in` y `typical_range`, y
  `vega registry check` (unidades por sufijo, reglas de `kind` y `verified`, ADR existentes,
  claves duplicadas, `registry_hash`).
- ADR 0006: dependencias de la semana 1 (PyYAML, pydantic, pint, datamodel-code-generator,
  json-schema-to-typescript, argparse, scipy fijado en 1.16 por Smart App Control).
- `data/registry/`: valores de las ADR 0001 y 0002 (emplazamiento, POI, subestación, FV y BESS,
  `kind: design` con `decided_in` y `legacy_key`) y cifras de proyectos reales como `market` con
  URL. Ninguno está verificado todavía (T6). Tests de coherencia: 16 × 4 = 64 contenedores,
  64 × 1,5 = 96 MW, 64 × 6,0 = 384 MWh, 4 h y DC/AC 1,35.
- `AGENTS.md` y `docs/HANDOFF.md`: relevo entre agentes (estado, entorno, puertas y bitácora).
- Topología eléctrica y red estática en pandapower **[modelo]**:
  - Esquema `packages/schema/topology.schema.json` con generación de tipos TS (`@vega/schema/topology`)
    y modelos Pydantic (`vega/topology/generated.py`) comprobados en CI (`scripts/generate-pydantic.py`).
  - `data/topology/plant.yaml`: 20 barras, 9 líneas, 9 bloques de transformadores, 12 interruptores 52
    (incluyendo acoplamiento de semibarras GIS 30 kV) y 8 inyecciones agregadas (4 grupos FV + 4 grupos
    BESS), referenciando todos los valores eléctricos al registro.
  - Nuevos sufijos de unidad (`_km`, `_ohm_per_km`, `_nf_per_km`) y 40 parámetros eléctricos
    `illustrative` en `data/registry/` (`grid.yaml`, `substation.yaml`, `pv.yaml`, `bess.yaml`) hasta
    aprobar la ADR 0005.
  - `vega.topology` (`vega topology check`) y `vega.grid` (constructor pandapower, flujo de cargas AC
    y cortocircuito IEC 60909 en el POI).
  - Validación `engine/tests/validation/test_grid_validation.py` (VALIDATION §1 y §2.3): IEEE 9 barras
    con comprobación KCL sobre `Ybus`, flujo de cargas vs cálculo analítico manual de `TR-30-220` en
    3 puntos de operación, cortocircuito IEC 60909 coherente con SCR normal (4,5) y débil (1,6), e
    invariantes `hypothesis` de balance de potencias, convenio de signos y determinismo.
- Verificación contra fuentes primarias (T6):
  - `data/registry/references.yaml`: los 12 parámetros de mercado de ADR 0001/0002 verificados
    (`verified: true`) contra BOE (`BOE-B-2026-34144`, `BOE-B-2026-23608`), notas oficiales de
    promotor/fabricante y prensa sectorial accesible.
  - `data/registry/grid.yaml` y `data/registry/poi.yaml`: `grid.nominal_frequency_hz` (50 Hz) pasa
    a `normative` verificada y se añaden `poi.reactive_q_over_p_min_ratio` (`0,3`, Orden TED/749/2020
    Anexo I §2.3.2.1 Fig. 10–11) y `poi.hybrid_limit_timer_s` (`30 s`, RD 1064/2026 Anexo V).
  - `data/registry/regulation.yaml`: 9 referencias normativas españolas verificadas en `boe.es`
    (corrigiendo la errata heredada de RD 1183/2020: `BOE-A-2020-17287` → `BOE-A-2020-17278`).
  - `data/registry/gfm.yaml`: los 21 parámetros de la propuesta técnica REE ET-GFM (nov-2025)
    verificados página a página contra el PDF oficial de REE (documentando su estado aún no
    vinculante hasta resolución DGPEM según RD 1064/2026 Anexo VI).
  - Análisis pandapower de capacidad reactiva en el POI (`±36 Mvar` a `120 MW`) y actualización de
    `docs/OPEN_QUESTIONS.md`, `docs/LEGACY_AUDIT.md` y `docs/MODEL_CARD.md`.
- ADR 0005: parámetros de diseño de la semana 1 (FV `660 Wp` bifacial TOPCon, bifacialidad efectiva `0,68`,
  seguidor 1P GCR `0,38`, inversores string `300 kW / 350 kVA` y estaciones MT de `7,0 MVA` con `S/P ≥ 1,15`
  para cumplimiento autónomo de reactiva en el POI; BESS `384 MWh` nominales BOL, SoC `5–95 %`, RTE `88 %`,
  auxiliares y recinto de `46 t`; PPC y MILP en `ppc.yaml` y `market.yaml`; reclasificación de 35
  parámetros eléctricos de T5 a `design`, dejando 4 `illustrative`) **[modelo]**.
- Selección del día del lanzamiento (T7):
  - Dependencias `pvlib`, `pandas`, `requests` y `tzdata` en `engine/pyproject.toml` (verificadas bajo
    Smart App Control, ADR 0006) y caché local `data/cache/` añadida a `.gitignore`.
  - Módulo `engine/vega/data/` (`omie.py`, `weather.py`, `day_selection.py`) y CLI `vega select-day`
    con gestión DST de OMIE (`marginalpdbc`, columna España verificada) y alineación horaria exacta de
    Open-Meteo Archive en UTC contra `pvlib` Ineichen a 1 min.
  - Día del lanzamiento confirmado: **`2026-05-26`** (#1 de 47 días bajo la regla estricta en
    `2026-03-21..2026-06-21`, diferencial `167,27 €/MWh`, índice diario de cielo claro `0,973`);
    documentado en `docs/DAY_SELECTION.md` y series fijadas en `data/market/omie_2026-05-26.csv` y
    `data/weather/open_meteo_merida_2026-05-26.csv` con `SOURCE.md` y condiciones verificadas en
    `docs/LICENSING.md`.
- Modelo físico FV y layout derivado en `pvlib` (T8) **[modelo]**:
  - `engine/vega/pv/layout.py`: deriva desde el registro `245.280` módulos (`660 Wp`), `8.760` strings
    (`161,88 MWp`), `4.380` seguidores 1P, `400` inversores string (`300 kW / 350 kVA`) y `20` estaciones
    MT (`5` por circuito × `4` circuitos = `140 MVA`), promocionando `pv.mv_stations_per_feeder_count` a
    `design` (quedan solo 3 parámetros `illustrative` de red externa).
  - `engine/vega/pv/model.py`: desagregación horaria → 15 min conservando exactamente la energía horaria
    con forma Ineichen, seguidor 1P con backtracking, irradiancia bifacial `Perez` + `infinite_sheds`,
    temperatura Faiman y generación PVWatts con pérdidas DC y recorte en inversor.
  - Validación `engine/tests/validation/test_pv_validation.py` (VALIDATION §1 y §2.1): ángulo de seguidor
    vs analítico en solsticios/equinoccios (`≤ 1e-12°`), conservación horaria en desagregación, día claro
    `2026-05-26` vs Ineichen (`0,57 %` en núcleo despejado 07–17 h CEST; `1264,7 MWh` AC, `126,6 MWh`
    recorte) y determinismo bit a bit.
- Modelo BESS electro-térmico y PPC híbrido acoplado a pandapower (T9 y T10) **[modelo]**:
  - `engine/vega/bess/model.py`: dinámica de SoC en `[5 %, 95 %]` sobre `384 MWh` nominales BOL,
    rendimiento simétrico AC-AC (`88 %` en PCS), servicios auxiliares en AC (`0,35 % P_nom + 0,50 % |P|`)
    y modelo térmico RC refrigerado por líquido (`28 °C` nominal, alarma `45 °C`).
  - `engine/vega/ppc/controller.py`: controlador de planta híbrida que aplica prioridad de carga desde
    FV (`charge_from_grid_default_flag = false`), límite estricto de acceso en el POI (`≤ 120 MW`),
    rampa operativa (`10 %/min`), envolvente aparente `|S| ≤ S_nom` y balance AC exacto vía pandapower.
  - Validación `engine/tests/validation/test_bess_validation.py` y `test_ppc_validation.py` (VALIDATION §1
    y §2.2): RTE `88,00 %` (±0,5 pp), tiempo de descarga `95→5 %` = `3,377 h`, conservación `ΔE ≤ 1e-6 MWh`,
    balance `P_FV + P_BESS − pérdidas − aux = P_POI` (`≤ 1e-6 pu`) y determinismo.
- Arbitraje MILP y run publicado del día del lanzamiento `2026-05-26` (T11 y T12, cierre de semana 1) **[modelo]**:
  - `engine/vega/market/arbitrage.py`: optimizador MILP diario a 15 min sobre HiGHS (`scipy.optimize.milp`,
    `mip_rel_gap = 0.0`, ADR 0006) con variable binaria de exclusividad carga/descarga incluso a precios
    negativos, condición cíclica `SoC_fin ≥ SoC_inicio` (`20 %`), prioridad de carga desde FV, límite POI
    `≤ 120 MW` y desempate lexicográfico infinitesimal determinista para caras degeneradas a precio `≤ 0 €/MWh`.
  - Validación `engine/tests/validation/test_market_validation.py` (VALIDATION §2.5): coincidencia exacta
    frente a enumeración exhaustiva `3^6` (6 h), prohibición de carga/descarga simultánea a precios negativos
    y recálculo independiente del beneficio diario real del `2026-05-26` (`< 1e-6 %`).
  - `engine/vega/sim/launch_day.py`, CLI `vega run launch-day` y dependencia `pyarrow` verificada bajo Smart
    App Control: publica `apps/web/public/runs/2026-05-26.parquet` (zstd, 96 pasos × 32 señales, 33 KB) y
    `apps/web/public/runs/2026-05-26.manifest.json` con trazabilidad completa (`registry_hash`, `topology_hash`,
    3 parámetros `illustrative`, fuentes, capítulos narrativos `04:00 / 09:00 / 14:00 / 22:00 / 23:45` y KPIs:
    `57.951,34 €` híbrida vs `13.161,62 €` solo FV, `+44.789,72 €` / `+340,3 %`, `336,1 MWh` desplazados a
    `137,21 €/MWh` de spread, `368,4 MWh` de recorte evitado, balance AC `≤ 4,74e-17 pu`), validado extremo a
    extremo en `engine/tests/validation/test_launch_day_run.py`.

### Corregido
- Incoherencias de la documentación: ejemplo del registro con el contenedor de 1,5 MW
  (ARCHITECTURE §4.1), pregunta de reactiva con ~132 MVA de inversores, modo en vivo como
  "actualización 6" y subestación vecina como "actualización 4", sin "F0" en el ROADMAP,
  `data/weather` y `data/market` en la estructura de CLAUDE.md, comentario del job `data` del CI,
  "prácticamente igual" en la ADR 0002 y contenedor de 6,0 MWh en VALIDATION §2.2.
- Alcance de la semana 1: de VALIDATION §2.2 solo RTE y tiempo de descarga (recarga diaria y
  degradación pasan a la actualización 2); run publicado como fichero estático, sin Supabase.
