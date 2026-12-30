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
1. **Todo lo espectacular es un dato** (ADR 0046). La luz, las nubes, los colores del campo y los pulsos de energía salen
   del run, del aire del día o del registro. Lo que es representación, se dice.
2. **Una idea por plano**, con un número protagonista.
3. **Presupuesto de controles: 5 en la vista principal**: la gráfica con su reproducción y sus capítulos,
   «Seguir», las tres vistas (`El día | Hoy | El año`), «Cómo está hecho» y el idioma. Lo demás sale **solo cuando hace
   falta** (al elegir un equipo, al entrar en un plano) y se va al salir. El control contextual del mediodía es
   «Con batería / Sin batería». Las fuentes y las definiciones son consulta, no controles. En la portada el control es
   uno, la batería (ADR 0049). En «Hoy» y en la portada con el día cerrado, donde la escena se mueve durante dos minutos, hay
   además «Parar la escena». Lo parado sigue parado en toda la visita.
4. **La escena es la interfaz.** Se navega desplazándose y tocando la planta. Cada plano mueve la cámara, la hora y la luz.
5. **Siempre se sabe dónde se está y cómo volver.** Esc cierra lo abierto. Ningún estado sin salida.
6. **Profundidad bajo demanda:** plano (todos), ficha del equipo (curiosos), «Cómo está hecho» (ingenieros).
7. **Como mucho 5 valores a la vista** en la vista principal. La densidad vive en «Hoy», debajo de la primera pantalla.
8. **Todo estado se puede compartir** con la URL: capítulo, plano, hora y equipo, y la hora a la que se vendió en la portada.
9. **Nada espera a la escena.** El texto y las cifras salen antes que el 3D, y sin 3D la web dice lo mismo. Tampoco espera el gesto
   de la portada, que corre sobre fotogramas de la propia escena.
10. **Móvil de primera.** La mayoría llega desde la aplicación de LinkedIn.

## 4. Arquitectura de información
```
/                     Portada: la pregunta y un botón, que es la batería. Debajo, tres salidas: el día por pasos,
                      la planta ahora y la película (esta, si el dispositivo dibuja la escena)
/?suelta=20:45        La portada con el día cerrado: lo que se ingresa vendiendo desde esa hora
/?cine=1              La película del día a pantalla completa
/planta               El día: 4 capítulos, un cierre y un anexo
/planta?paso=2&plano=3&t=14:00&eq=BESS-B07     estado compartible (capítulo, plano, hora local, equipo)
/planta?paso=cierre   Cierre del recorrido
/planta?anexo=red     Anexo: la planta ante una pérdida de generación en la red (RMS)
/operacion            Hoy: la planta ahora (alias /sala-de-control); si no hay día real válido, el día del recorrido
/operacion?day=observed|today|scheduled|extreme   día elegido (ADR 0014, 0015, 0026)
/operacion?day=2026-12-21   un día cerrado del archivo (ADR 0044)
/historico            El año pintado sobre el campo; registro diario (ADR 0025) y degradación a 10 años (ADR 0023)
/como-esta-hecho      Metodología, validación, fuentes, límites, decisiones y repo
/en/...               Las mismas rutas en inglés
```
Dos parámetros para probar la escena: `?quality=ultra|high|medium|low|video` y `?gpu=webgl`.

La barra superior lleva el nombre (vuelve a la portada), «planta ficticia», las tres vistas, «Cómo está hecho» y el
idioma. Sin menú plegado ni pestañas anidadas.

Los enlaces antiguos se redirigen: `cap=0` a `/`, `cap=1` y `cap=2` a `paso=1`, `cap=3` a `paso=2`, `cap=4` a
`paso=3`, `cap=5` a `paso=4` y `cap=6` a `anexo=red`; se conserva `eq`, se descarta `t` y `cf` solo
se conserva en `cap=3` (ADR 0032).

## 5. Vista principal (`/planta`)

```
┌───────────────────────────────────────────────────────────────┐
│ Vega del Guadiana  planta ficticia    El día  Hoy  El año  …  │  barra de cal
├───────────────────────────────────────────────────────────────┤
│                                                               │
│                     escena panorámica                         │
│                                                               │
├───────────────────────────────────────────────────────────────┤
│ Reproducir │ precio y potencia del día, con la hora           │  gráfica del día
├───────────────────────────────────────────────────────────────┤
│ 96 MW      │ título y una frase   │ Sol Batería Red Precio    │  zócalo pintado
└───────────────────────────────────────────────────────────────┘
```

- **Zócalo**: la cifra del plano en letra de rótulo, con el pigmento de quien la produce. Al lado, un título, una o dos
  frases, las fuentes plegadas y las lecturas.
- **Lecturas**: Sol, Batería, Red y Precio, en lenguaje llano. El verbo sale del signo: «guarda», «entrega», «toma». Sin
  siglas ni signos menos, salvo en un precio negativo.
- **Gráfica del día**: precio arriba y potencia abajo, apilada por destino: a la red, por la batería y recortada. Arrastrar la
  hora mueve el sol, los seguidores, la luz y los valores. Si la hora se aparta de la del plano, el rótulo de la cifra dice
  a qué hora es. Reproducir recorre el día entero. Tiene resumen en texto.
- **Capítulos y planos** (ADR 0041 y 0046): desplazarse o usar las flechas pasa de plano; Av Pág y Re Pág, de capítulo. Mañana,
  mediodía y noche tienen tres planos, cada uno con su cifra; el balance y el cierre, uno (`docs/GUION_PLANOS.md`).
- **Equipo**: tocarlo lleva la cámara a su lado y abre su **ficha**: qué hace, de 3 a 5 datos con unidad y fuente, su
  valor a esa hora y su curva del día. Esc la cierra y la cámara vuelve. Hay un directorio con los mismos equipos para teclado.
- **Términos técnicos**: subrayados la primera vez, con su definición al tocarlos.
- **Sin batería** (solo a mediodía): cambian el texto, la cifra, las lecturas y la escena, que tiñe de almagra lo que se
  pierde. Se rotula como contrafactual. Se apaga al cambiar de capítulo y va en la URL (`&cf=1`).
- **Anexo de red** (`?anexo=red`): red fuerte o débil (ADR 0019), las dos respuestas en las mismas gráficas, dos
  indicadores y el resto plegado. Dice que es RMS y no EMT.
- **Planta ficticia**: siempre visible en la barra.

## 6. Portada, recorrido, cierre y anexo
**Portada: el visitante es la batería** (ADR 0049). Son las 12:00 del día publicado y el campo está de almagra: nadie paga por
ese sol. Mientras se aprieta el botón, el día corre y la batería guarda; al soltar, vende hasta vaciarse. A las 24:00 se ve lo
que ha ingresado frente a la misma planta sin batería (contrafactual), y se puede probar otra hora.
- Se ve en todo momento qué pasa (una frase), el precio, la hora y la carga. Los euros salen al final, con su base debajo, y entonces
  se quita el precio del momento.
- La curva lleva su nombre y su máximo («Precio de la luz, hasta…»). Las frases del final no contradicen a los importes que tienen debajo.
- Un toque corto no vende: el día sigue hasta el toque siguiente, y un doble toque cuenta como uno. Vale el dedo, el ratón, la barra espaciadora e Intro.
- Hay un programa del motor por cada cuarto de hora en que se puede vender, y uno más si no se vende: 49. La web elige uno; no calcula ninguno.
- La escena en tres dimensiones se carga después de cerrar un día, y releva al último fotograma.
- No hay contador de euros en marcha, ni puntuación, ni clasificación.

**Película del día.** Unos 88 s a pantalla completa, con subtítulos y sin interfaz. Pausa, salir y Esc.

| # | Capítulo | Hora | Qué cuenta | Número protagonista |
|---|---|---|---|---|
| 1 | Mañana | 09:00 | La producción sube y va a la red | MW que entrega a la red |
| 2 | Mediodía | 14:00 | El precio cae y la batería guarda | MW que guarda (sin batería: MW recortados) |
| 3 | Noche | 22:00 | La batería entrega cuando el precio sube | MW que entrega |
| 4 | Balance | día | Con batería y sin batería | Ingreso añadido en el día |
| | Cierre | año | Las dos franjas del balance, a la escala del año, y las salidas | Ingreso añadido en el año |
| + | Anexo de red | evento | Pérdida de generación en el sistema | Nadir y aporte de la batería |

En un mismo plano ninguna cifra se repite, y la carga de la batería se lee solo donde queda sitio en los cinco valores.

El **día** se elige con criterio publicado, no a dedo: un día despejado de primavera de 2026 en
Mérida con precio diario ≤ 0 €/MWh en al menos 4 h centrales y el mayor diferencial tarde−mediodía
de ese periodo (lo selecciona un script con datos de OMIE y meteorología; ver OPEN_QUESTIONS).

## 7. Hoy: «La planta ahora» (`/operacion`, alias `/sala-de-control`)
**La primera pantalla es la planta en este momento**: la escena con la luz, las nubes y el viento de esa hora; al lado, el
unifilar, cuyas líneas son tan gruesas como sus megavatios y cuyos equipos llevan la cámara a su sitio; debajo, la hora,
cuatro lecturas y la gráfica del día; y en el zócalo, lo que ingresa el sol solo (contrafactual) y lo que añade la
batería, con la base del cálculo. Si la escena falla, un aviso lo dice y el resto de la pantalla sigue entero.
Un rótulo dice si el sol de esa hora está observado o es previsión. Si la última publicación no es de hoy, cada día
lleva su nombre («Miércoles»): solo se llama «Hoy» a hoy.

Debajo, para quien siga:
- **Estrategias de la batería** (EMS sombra, ADR 0024): solo FV, reglas fijas, predictivo D−1 y óptimo con irradiancia
  observada, con el coste del error de previsión.
- **El día en curvas**, con los pigmentos de siempre, y su tabla «Valores de cada hora». En el móvil las curvas esperan
  plegadas: la gráfica de la primera pantalla ya cuenta el día. También se pliegan allí las barras de las estrategias, las
  curvas de las subastas y la figura del aire; quedan a la vista la conclusión de cada bloque, sus cifras y sus fuentes.
- **Subastas intradiarias** (ADR 0047): precio de cada una y diferencia con el diario. Se dice que la planta no participa
  y que no es ingreso suyo. Solo en días cerrados.
- **El aire del día** (ADR 0047): nubes por altura, viento, visibilidad y polvo, con su fuente. Dice que son salidas de
  modelos y que no entran en el cálculo de producción.
- **Lo que no hay de este día**: una línea por cada dato del aire o de las subastas que falta, y si las nubes de la escena
  se han deducido de la irradiancia. Con el dato completo, este bloque no sale.
- **Eventos** del día, plegados, y las fuentes.

Sin desplegar nada, la página mide en el móvil 2.800 px como mucho (antes, 2.200: no había aire, subastas ni barras a escala).

Reglas:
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
- Si falta el fichero de aire, de subastas o de demanda, falta ese bloque y se dice; lo demás sigue.
- En los días reales, una quinta tendencia (ADR 0016): demanda peninsular real y prevista de Red
  Eléctrica (REData), leída por el navegador, con la parte que cubriría la planta y la fuente con
  fecha y hora completas de consulta.

## 8. Histórico y metodología (`/historico` y `/como-esta-hecho`)
- **`/historico`** (alias `/un-ano`): **el año en una imagen**. El campo entero visto desde arriba con su año pintado: cada
  fila de seguidores es un día y cada octavo de seguidor, un cuarto de hora. Debajo, el mismo año como tapiz, con un
  cursor común a los dos, y en el zócalo lo que habría ingresado el sol solo y lo que añade la batería, a escala. El color
  dice a dónde va la mayor parte de la energía, con las tintas planas de la leyenda, iguales en el campo y en el tapiz (los
  megavatios se leen al señalar). Se lee con ratón, dedo o teclado y se descarga en CSV.
  Después, ingresos por mes, «Cuánto cobra cada MWh» (ADR 0038), más cifras y tablas plegadas. Tres horizontes en
  pestañas: el año (ADR 0020), el registro diario (ADR 0025) y la degradación a 10 años (ADR 0023).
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

## 9. Calidad y móvil
- **Cuatro niveles de escena** (ADR 0046), elegidos según la tarjeta y la memoria que declara el navegador. Si la escena no
  mantiene el ritmo baja la resolución; si no basta, baja de nivel sin corte; si tampoco, pasa al vídeo.
- **Vídeo del día** cuando no hay WebGL, cuando se dibuja por software o cuando la tarjeta falla dos veces. Los textos, la
  gráfica y las cifras son los mismos. En «Hoy», sin escena no hay vídeo: enseñaría otro día. La página lo dice en una línea.
- En móvil el orden es el mismo, apilado: escena, gráfica y zócalo. Áreas táctiles de 44 px. La barra dice «Método» en
  vez de «Cómo está hecho», y «El año» enseña el tapiz sin el campo pintado, que a ese tamaño no se lee.
- La ficha de equipo es una hoja inferior.
- **Móvil en horizontal** (ventana de 560 px de alto o menos): dos columnas, la planta a la izquierda y la gráfica con el zócalo
  a la derecha. Solo se desplaza el texto; «Seguir» y la entrada de la portada quedan siempre enteros.

## 10. Lanzamiento
- **Vídeos**: la película del día en 16:9 y en 4:5, fotograma a fotograma desde la propia web, con subtítulos y sin
  sonido (`pnpm render:video --gpu --only=film` y `--only=post`).
- **Imagen para enlaces** 1200 × 627: la portada antes de tocarla, con la pregunta y el aviso de planta ficticia.
- **Post**: hallazgo técnico en la primera línea, enlace a la web, enlace al repo, disclaimer.
- **Después**: una actualización cada 2–3 semanas con algo nuevo y verificable (ver ROADMAP).

## 11. Fuera del lanzamiento
Modo en vivo segundo a segundo (los días reales diarios de `/operacion` y el histórico acumulado de `/historico` sí entran, ADR 0014, 0025), subestación vecina interactiva, protocolos industriales, escenarios de seguridad del BESS, comparador de configuraciones, modo VR. Entran como
actualizaciones, cada una con su capítulo nuevo o su página, respetando el presupuesto de controles.

## 12. Criterios de aceptación del lanzamiento
- [ ] Prueba con 3 personas no ingenieras: explican qué gana la planta con la batería tras 60 s, sin
  ayuda.
- [ ] En 1440×900 y 390×844 la portada tiene un solo botón primario, y con el día cerrado el resultado en euros se ve sin
  desplazar.
- [ ] De tres personas que llegan a la portada sin instrucciones, dos cierran un día en 15 s y dicen qué ha hecho la batería.
- [ ] Los enlaces antiguos (`cap=0..6`) llevan a su pantalla nueva.
- [ ] En el recorrido, 5 valores como máximo y ninguna cifra repetida en un mismo plano.
- [ ] Prueba con 2 ingenieros del sector: encuentran la fuente de 3 cifras elegidas por ellos en ≤ 2 clics.
- [ ] Vista principal con ≤ 5 controles persistentes (contados en la regresión visual).
- [ ] Portátil de referencia: 60 fps a 1080p, percentil 95 ≤ 20 ms; móvil de gama media: ≥ 30 fps o caída a vídeo sin error.
- [ ] Texto y cifra principal sin esperar a la escena; escena útil < 3 s en el portátil de referencia y < 6 s en 4G simulado.
- [ ] Cero errores de consola; Lighthouse accesibilidad ≥ 95.
- [ ] Toda cifra visible procede del run publicado o del registro (comprobación de CI).
- [ ] Revisión del subagente `independent-reviewer` sin hallazgos bloqueantes.
