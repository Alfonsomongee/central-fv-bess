# Producto — qué se lanza y cómo se usa

Documento cerrado antes de programar. Si una tarea añade un control, una pantalla o una función que
no está aquí, **no se hace** sin cambiar antes este documento (con ADR si cambia la experiencia).

## 1. La promesa
Una central FV + BESS de 162 MWp y 96 MW / 384 MWh que **se puede recorrer como si existiera**, un
día real de mercado, con la física calculada y cada número con su fuente.

La web responde a una pregunta (ADR 0032): **¿qué gana una planta solar por tener una batería?**

En 60 segundos, alguien que no es ingeniero entiende qué hace la planta durante un día y por qué
importa la batería. En 5 minutos, un ingeniero encuentra el modelo, la validación y la fuente de
cualquier cifra.

## 2. Para quién
| Público | Llega desde | Qué necesita | Cómo lo cubre el producto |
|---|---|---|---|
| Red de LinkedIn general | Post con vídeo, móvil, navegador interno de LinkedIn | Entenderlo sin leer | Portada con el resultado + 4 pasos con una idea cada uno |
| Ingenieros del sector (red, BESS, FV) | Post o comentario, escritorio | Rigor, fuentes, límites del modelo | Ficha de equipo, sala de control, "Cómo está hecho" |
| Reclutadores técnicos | Perfil del autor | Ver nivel y criterio | Todo lo anterior + repo público y devlog |

## 3. Principios de experiencia (no negociables)
1. **Una idea por pantalla.** Cada paso cuenta una cosa, con un número protagonista.
2. **Presupuesto de controles: 5 en la vista principal**, nunca más: reproducir/línea de tiempo,
   desplazarse entre capítulos (las marcas con nombre de la gráfica; ADR 0041), selector de vista
   (`El día | Hoy | El año`), idioma, "Cómo está hecho". Todo lo demás aparece **solo cuando hace
   falta** (al seleccionar un equipo, al entrar en un paso) y desaparece al salir. El único control
   contextual de paso es el comparador «Con batería / Sin batería» del paso 2 (§5). Los enlaces de
   referencia del paso y el desplegable «Fuentes de estas cifras» son consulta, no controles
   (enmienda propuesta en ADR 0033 §4, pendiente del autor).
3. **La escena es la interfaz.** Se navega tocando la planta, no menús. Cada paso mueve la
   cámara, el tiempo y las capas por el usuario; nadie tiene que buscar el botón de "capa MT".
4. **Siempre se sabe dónde se está y cómo volver.** Título del paso visible, una flecha atrás,
   tecla Esc cierra lo abierto. Ningún estado sin salida.
5. **Profundidad bajo demanda.** Tres niveles: paso (todos) → ficha del equipo (curiosos) →
   "Cómo está hecho" (ingenieros). Nunca los tres a la vez.
6. **Calma visual.** Mucho aire, una sola columna de texto, máximo 4 valores numéricos a la vista
   en la escena. La densidad de la sala de control vive solo en la sala de control.
7. **Todo estado se puede compartir.** La URL refleja paso, hora y equipo seleccionado.
8. **Móvil de primera.** La mayoría del público llega desde la app de LinkedIn.

## 4. Arquitectura de información
```
/                     Portada: la pregunta, el resultado del día de referencia con y sin batería y un
                      solo botón, «Ver el día en 4 pasos» (mismo día que /planta, ADR 0026)
/planta               El día (recorrido 3D): 4 pasos y un cierre sobre el día extremo de referencia
/planta?paso=2&t=14:00&eq=BESS-B07     estado compartible (paso, hora local, equipo)
/planta?paso=cierre   Cierre del recorrido
/planta?anexo=red     Anexo: la planta ante una pérdida de generación en la red (RMS)
/operacion            Hoy: operación diaria y comparativa EMS (alias: /sala-de-control); prioriza los
                      días reales y recurre al día del recorrido si no hay run real válido
/operacion?day=observed|today|scheduled|extreme   selección explícita de día (ADR 0014, 0015, 0026)
/operacion?day=2026-12-21   un día cerrado del archivo (ADR 0044), al que se llega desde el registro diario
/historico            El año: 1 año real (ADR 0020), registro diario (ADR 0025) y degradación LFP a
                      10 años (ADR 0023), con exportación CSV/JSON (alias: /un-ano)
/como-esta-hecho      Metodología, validación, fuentes, límites, catálogo de ADRs y repo
/en/...               Mismas rutas en inglés
```
La barra superior conmuta entre tres vistas (`El día | Hoy | El año`) en el mismo grupo `view-switch`,
más el acceso discreto a `/como-esta-hecho` y el cambio de idioma (`ES`/`EN`). El nombre de la planta
devuelve a la portada (`/`). Sin menú hamburguesa, sin barra lateral permanente, sin pestañas
anidadas. En móvil la barra es una sola fila; dentro del recorrido lleva solo el nombre, «ficticia» y
el idioma, y las vistas se alcanzan desde la portada y el cierre.

Los enlaces antiguos se redirigen: `cap=0` a `/`, `cap=1` y `cap=2` a `paso=1`, `cap=3` a `paso=2`, `cap=4` a
`paso=3`, `cap=5` a `paso=4` y `cap=6` a `anexo=red`; se conserva `eq`, se descarta `t` y `cf` solo
se conserva en `cap=3` (ADR 0032).

## 5. Vista principal (`/planta`)

```
┌──────────────────────────────────────────────────────────────────────────┐
│ Vega del Guadiana · planta ficticia      El día | Hoy | El año   ES/EN   │  ← barra fina
│ ┌──────────────┐                                                         │
│ │ 14:00        │                                                         │
│ │ Mediodía     │              [ escena 3D fija, un solo flujo            │
│ │ texto        │                de energía y una etiqueta                │
│ │ 96 MW        │                sobre el objeto del que se habla ]       │
│ │      ↓       │   (cada capítulo ocupa una pantalla; se baja con scroll)│
│ └──────────────┘                                                         │
│  Sol entrega …   Batería guarda …   Red entrega …   Precio …             │  ← 4 valores
│  Precio, €/MWh    ▁▂▃▂▁▁▁▁▁▂▅▇▆                                          │
│  Potencia, MW     ▁▃▆▇▇▆▃▁   Mañana · Mediodía · Noche     00 … 24       │
└──────────────────────────────────────────────────────────────────────────┘
```
(Las cifras del esquema son ilustrativas del formato; las reales salen del run.)

- **Lecturas**: cuatro, en lenguaje llano: Sol, Batería, Red y Precio. El verbo sale del signo: la
  batería «guarda», «entrega» o está «en espera»; la red «entrega» o «toma (consumo propio)». Sin
  signos menos ni las siglas FV, BESS o POI en el recorrido. La barra de SoC se queda.
- **Gráfica de dos carriles**: «Precio, €/MWh» (línea escalonada, cero rotulado, trama con precio
  ≤ 0) y «Potencia, MW» (sol a la red en gris; batería en el color de acento, hacia arriba cuando
  guarda y hacia abajo cuando entrega; sol disponible en contorno punteado). Las marcas con nombre
  llevan a su paso; la aguja lleva la hora. Arrastrar mueve el sol, los seguidores, el flujo y los
  valores. Reproducir recorre las 24 h en 2 min. Cada carril tiene un resumen para lector de pantalla.
- **Capítulos** (ADR 0041): cada uno es una sección de una pantalla y se pasa de uno a
  otro desplazándose, con las marcas de la gráfica o con ← → y Av Pág / Re Pág. La escena queda fija;
  al cambiar de capítulo, cámara y tiempo se animan (≤ 1,5 s). Sin «Anterior / Siguiente» ni
  «Paso n de 4».
- **Selección de equipo**: tocar un equipo lo resalta y abre una **ficha** a la derecha (en móvil,
  hoja inferior): nombre, qué hace en una frase, 3–5 datos con unidad y fuente, su valor ahora mismo
  y una mini-tendencia del día. Esc o tocar fuera la cierra.
- **Términos técnicos**: subrayado sólido sutil solo en la primera aparición (distinto del punteado
  reservado a valores ilustrativos); al tocarlo, definición de una línea. No hay botón de glosario.
- **Comparador contrafactual** (solo paso 2): «Con batería» y «Sin batería (contrafactual)». Cambia
  el texto, el número protagonista, las lecturas y el flujo al escenario contrafactual del run (misma
  planta y red, batería fuera de servicio, recorte total con precio ≤ 0 €/MWh), y lo dice. No es
  persistente: se desactiva al cambiar de paso o reproducir, y la URL lo recoge (`&cf=1`).
- **Anexo de red** (`?anexo=red`): un solo selector (red fuerte o débil, ADR 0019), las dos
  respuestas (grid-forming y grid-following) en las mismas gráficas, dos indicadores (nadir y aporte
  de la batería) y el resto en «Para ingenieros». La escena se atenúa. En la barra, la potencia de la
  batería antes del evento en lugar de las lecturas del día. Una sola nota dice qué es ilustrativo.
- **Disclaimer** "Planta ficticia" siempre visible en la barra superior, en texto, sin modal.

## 6. Recorrido: cuatro pasos, cierre y anexo (ADR 0032)
| # | Paso | Hora | Qué se ve | Número protagonista |
|---|---|---|---|---|
| 0 | Portada | — | La pregunta y el resultado del día | Ingresos con y sin batería |
| 1 | Mañana | 09:00 | La producción sube y va a la red | MW que entrega a la red |
| 2 | Mediodía | 14:00 | El precio cae y la batería guarda lo que se recortaría. Comparador sin batería | MW que guarda (sin batería: MW recortados) |
| 3 | Noche | 22:00 | La batería entrega cuando el precio sube | MW que entrega y precio |
| 4 | Balance | día | Dos barras: con batería y sin batería (contrafactual) | Ingresos del día |
| → | Cierre | año | Tres ideas, la cifra del año con su base, «Ver el año completo» y enlaces | Ingresos del año |
| + | Anexo de red | evento | Pérdida de generación en el sistema, a cámara lenta | Nadir y aporte de la batería |

En cada paso ninguna cifra se repite entre el párrafo y la cifra grande.

El **día** se elige con criterio publicado, no a dedo: un día despejado de primavera de 2026 en
Mérida con precio diario ≤ 0 €/MWh en al menos 4 h centrales y el mayor diferencial tarde−mediodía
de ese periodo (lo selecciona un script con datos de OMIE y meteorología; ver OPEN_QUESTIONS).

## 7. Hoy (`/operacion`, alias `/sala-de-control`)
Una sola pantalla ISA-101 que responde a «¿qué gana hoy la planta con la batería?». Orden: la
pregunta, la comparativa EMS en barras (protagonista: lo que añade la estrategia predictiva D−1 frente
a solo FV), el resumen del día, las curvas con su línea de tiempo dentro del bloque (sin nada fijo
salvo la barra superior), el unifilar con las lecturas del instante, los eventos plegados a 5 filas y
las fuentes. En móvil el unifilar es una lista de equipos con su potencia. Desde aquí se abre el
anexo de red. Contiene:
- **El día en cifras**, encima de las lecturas del instante: solar producida, descarga (despacho óptimo) de
  la batería, precio mínimo y máximo, y horas con precio ≤ 0 €/MWh, calculadas sobre el run entero
  del día (con el día de hoy, el rótulo dice que mezcla observación y previsión).
- Unifilar simplificado (POI, trafo, barras de 30 kV, 4 grupos FV, 4 grupos BESS) con flujos.
- 4 tendencias del día: P en POI (con la serie contrafactual sin batería en trazo discontinuo y
  etiquetada), FV vs disponible, P y SoC del BESS, precio. Debajo, plegada, la tabla «Valores de cada
  hora» con las mismas magnitudes: es la alternativa en texto de las curvas, no una lectura nueva.
- Lista de eventos del día (consignas del PPC, límites alcanzados).
- Bloque EMS sombra (ADR 0024): compara para el mismo día **Solo FV**, **Reglas fijas** (tarifa horaria e irradiance forecast), **Predictivo D−1 (MPC)** y **Óptimo teórico (irradiancia observada)**, mostrando el coste en euros del error de previsión y aclarando explícitamente que actúa como modo sombra sobre precios publicados (OMIE, sin servicios de ajuste). Si una estrategia no carga ni descarga en el día, una línea bajo la tabla dice que su diferencia con solo FV es el consumo de los auxiliares de la batería.
- Selector «Día», «Ayer · Hoy · Mañana · día del recorrido» (ADR 0014, ADR 0015, ADR 0026): sin parámetro `?day=` arranca automáticamente en el
  día real más reciente disponible (`today` → `observed` → `scheduled`); puede conmutarse a **hoy, en curso**, **ayer** (satélite), **mañana** (previsión + OMIE) o al **día extremo** de referencia.
  El cálculo se programa cada hora, pero GitHub puede saltarse ejecuciones: una nota dice la hora real de publicación y qué es observación, qué es modelo y qué es previsión. El relato de `/planta` permanece siempre en el día extremo de referencia.
- Dentro de «Ver la tabla completa», **de dónde sale lo que añade la batería** (ADR 0042): una frase con
  las cifras del día y una tabla de cuatro partidas por estrategia que suman lo añadido frente a solo FV.
  El coste del error de previsión se da **tras el ciclado**; si el run es anterior a esa cifra, se da el
  bruto y se dice. Un coste negativo no se oculta: se explica cuándo ocurre.
- **Un día del archivo** (`?day=AAAA-MM-DD`, ADR 0044): se abre desde la fila del registro diario o con
  el enlace. No añade otro selector: ocupa una casilla más, la primera, mientras está abierto, y las
  demás casillas sacan de él. Una fecha imposible, futura, sin datos o calculada con otros parámetros
  da un aviso con salida a «Hoy»; nunca se enseña otro día en su lugar.
- **«Hoy» se mantiene al día sola**: con la pestaña a la vista, la página comprueba de vez en cuando,
  al volver a ella y al cambiar el día local si hay una publicación nueva. La cambia entera de una
  vez, sin perder la hora elegida ni la posición, y lo anuncia a los lectores de pantalla. Si la
  comprobación falla, siguen los datos que había; si son de otro día, un aviso lo dice.
- En los días reales, una quinta tendencia (ADR 0016): demanda peninsular real y prevista de Red
  Eléctrica (REData), leída por el navegador, con la parte que cubriría la planta y la fuente con
  fecha y hora completas de consulta.
Estilo ISA-101: gris, el color solo para lo anormal.

## 8. Histórico y metodología (`/historico` y `/como-esta-hecho`)
- **`/historico`** (alias `/un-ano`): abre siempre en el año completo, con una cifra protagonista
  (ingresos con batería frente a solo FV, con su base; «neto» solo si descuenta el ciclado), barras
  por mes con y sin batería y tres cifras de apoyo; el resto en «Más cifras». Debajo, «Cuánto cobra
  cada MWh» (ADR 0038): precio capturado del año (media del mercado, solo FV y FV con batería) en tres
  cifras de lectura, sin controles nuevos, y la tabla mes a mes plegada. Tres horizontes en pestañas — año real de 365 días (ADR 0020 con arrastre 48 h, auxiliares y térmica), proyección de degradación LFP a 10 años (ADR 0023) y registro diario acumulado de mercado real (ADR 0025) con exportación CSV/JSON.
- **Registro diario**: todos los días, sin corte; los acumulados suman solo días cerrados y «hoy» se
  nombra aparte. Los ciclos van sobre la energía útil. La fecha enlaza con su día en `/operacion` si el
  archivo lo conserva. Cada pestaña carga y falla por su cuenta: el registro no necesita el año.
- **«¿Acierta la previsión del día anterior?»** (ADR 0043), bajo el registro: tres cifras con su número de
  días, barras de energía prevista y disponible por día, y la tabla plegada. Sin controles nuevos. Con
  menos días de los que pide el fichero no se saca ninguna conclusión, y se dice.
- En la pestaña del año, una tabla estática «¿Por qué esta batería y no otra?» (ADR 0039): ingreso
  bruto añadido de 16 tamaños precalculados de batería, con la de la planta marcada. En la pestaña de
  degradación, la misma batería con siete costes de ciclado (ciclos, SoH al año diez, ingreso). Son
  tablas de lectura sin controles; no son el «comparador de configuraciones» del §11.
- **`/como-esta-hecho`**: página de lectura, una columna: qué es y qué no es, quién lo ha hecho y por qué (solo lo que ya dicen `CITATION.cff` y el README), diseño de la planta y por qué (ADR resumidas),
  modelos y herramientas, resultados de validación (de MODEL_CARD), límites, fuentes, repo y devlog.
  Es la página que un ingeniero escéptico abre: tiene que resistir.
- **«Servicios de red»** (ADR 0045), en la misma página y tras la validación: respuesta a un hueco de
  tensión (tensión, P y Q con red normal y débil, y el perfil de la Orden) y control de tensión (ingreso
  potencial bajo consigna ilustrativa por mes y curva P-Q). Lectura sin controles nuevos, con los límites
  a la vista. No se suma a los ingresos de mercado ni se dice que la planta «cumple».

## 9. Móvil
- Escena 3D con calidad reducida (menos resolución y sombras más sencillas) si el dispositivo lo
  aguanta; prueba de rendimiento en los 2 primeros segundos.
- Si no lo aguanta o WebGL falla: **vídeo del día** renderizado desde la propia app, con los mismos
  pasos y textos encima. Nunca pantalla en blanco ni aviso de "usa un ordenador".
- Recorrido: escena arriba (≈ 45 % del alto), gráfica de un carril y, abajo, el texto con las
  lecturas en una línea; se cambia de capítulo desplazándose en vertical (ADR 0041).
  Áreas táctiles ≥ 44 px.
- Ficha como hoja inferior; controles a la altura del pulgar.

## 10. Lanzamiento
- **Vídeo para el post**: 45–60 s, 4:5 (1080 × 1350), renderizado fotograma a fotograma desde la
  app (determinista), con subtítulos incrustados; sin música obligatoria.
- **Imagen para enlaces** (Open Graph) 1200 × 627 desde el visor.
- **Post**: hallazgo técnico en la primera línea, enlace a la web, enlace al repo, disclaimer.
- **Después**: una actualización cada 2–3 semanas con algo nuevo y verificable (ver ROADMAP).

## 11. Fuera del lanzamiento
Modo en vivo segundo a segundo (los días reales diarios de `/operacion` y el histórico acumulado de `/historico` sí entran, ADR 0014, 0025), subestación vecina interactiva, protocolos industriales, escenarios de seguridad del BESS, comparador de configuraciones, modo VR. Entran como
actualizaciones, cada una con su capítulo nuevo o su página, respetando el presupuesto de controles.

## 12. Criterios de aceptación del lanzamiento
- [ ] Prueba con 3 personas no ingenieras: explican qué gana la planta con la batería tras 60 s, sin
  ayuda.
- [ ] En 1440×900 y 390×844 la portada tiene un solo botón primario y el resultado en euros se ve sin
  desplazar.
- [ ] Los enlaces antiguos (`cap=0..6`) llevan a su pantalla nueva.
- [ ] En el recorrido, 4 valores como máximo y ninguna cifra repetida en una misma pantalla.
- [ ] Prueba con 2 ingenieros del sector: encuentran la fuente de 3 cifras elegidas por ellos en ≤ 2 clics.
- [ ] Vista principal con ≤ 5 controles persistentes (contados en la regresión visual).
- [ ] Desktop de referencia: 60 fps; móvil de gama media: ≥ 30 fps o caída a vídeo sin error.
- [ ] Primer fotograma visible (póster) < 1,5 s; escena interactiva < 6 s en 4G en móvil medio.
- [ ] Cero errores de consola; Lighthouse accesibilidad ≥ 95.
- [ ] Toda cifra visible procede del run publicado o del registro (comprobación de CI).
- [ ] Revisión del subagente `independent-reviewer` sin hallazgos bloqueantes.
