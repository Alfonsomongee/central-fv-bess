# ADR 0041 — Relato en scroll: un capítulo por pantalla

- Estado: **aceptada** (2026-12-17, aprobada por el autor). Condiciones: primero escritorio; en móvil
  se revisa antes de cerrar y, si la escena fija no funciona, se queda la navegación actual; se
  implementa después de fusionar el trabajo en curso.
- Fecha: 2026-12-17
- Toma de: ADR 0027 (PR #71), punto 6, **sin** su tono claro ni la escena de arcilla. El autor eligió
  el tono A, colores reales apagados (`DESIGN.md` §6, PR #125). PR #71 queda como está.
- Enmienda, cuando se apruebe: ADR 0032 (navegación del recorrido), `PRODUCT.md` §3, §5 y §9, y el
  criterio T15 del panel de altura fija.

## Contexto

El recorrido de `/planta` tiene seis pantallas: portada, cuatro pasos (mañana, mediodía, noche y
balance) y cierre. Se navega con «Anterior / Siguiente», «Paso n de 4», las teclas ← → y las marcas
de la gráfica. Al comparar en el visor real (2026-12-17), el autor prefirió las **pantallas
independientes** de la maqueta de la ADR 0027, en las que cada capítulo ocupa la pantalla y se pasa
de uno a otro desplazándose, y no su tono claro.

El gesto de desplazar es el que el visitante ya sabe hacer en cualquier web. Los botones obligan a
encontrar el control y a leer «Paso 2 de 4» para saber cuánto queda.

## Decisión

1. **La escena queda fija y cada capítulo es una sección de `100svh`.** El capítulo activo es el que
   cruza la mitad de la ventana (`IntersectionObserver`). Al cambiar, la cámara y la hora se animan
   como hoy (≤ 1,5 s). **El scroll no arrastra la cámara fotograma a fotograma**: así se mantiene el
   renderizado bajo demanda y el presupuesto de rendimiento (PRODUCT §9).
2. **Cada sección lleva la hora, una frase y el número protagonista**, con el mismo texto de
   `chapters.<lang>.json` que hoy (ninguna cifra repetida, ADR 0032). En escritorio va sobre el velo de
   la columna izquierda (tono A). En móvil va bajo la escena, que ocupa la parte de arriba.
3. **Desaparecen «Anterior / Siguiente» y «Paso n de 4».** La posición la dan las marcas con nombre
   de la gráfica (Mañana, Mediodía, Noche), que ya existen. Pasan a ser botones con nombre accesible
   y zona táctil ≥ 24 px que desplazan hasta su sección. Las teclas ← → y Av Pág / Re Pág siguen
   funcionando. El presupuesto de controles baja en uno.
4. **Lo que no cambia:** las cuatro lecturas y la gráfica de dos carriles (fijas abajo), la ficha
   del equipo, el comparador «Con batería / Sin batería» dentro de la sección del mediodía, el
   anexo de red (que sigue siendo `?anexo=red`, fuera del scroll) y el aviso de planta ficticia en la
   barra.
5. **URL.** `?paso=` sigue valiendo. Al cargar, la página baja hasta esa sección. Al desplazarse, la
   URL se actualiza con `history.replaceState`, no `pushState`, para no llenar el historial: «atrás»
   sale del recorrido, como hoy.
6. **Movimiento y accesibilidad.** `scroll-snap-type: y proximity`, no `mandatory`, para no
   atrapar a quien lee despacio o usa zoom. Con `prefers-reduced-motion`, la cámara corta en lugar de
   animarse y no hay desplazamiento suave. Cada sección es una región con su encabezado. El foco del
   teclado pasa al encabezado de la sección al saltar desde una marca.

## Enmiendas de `PRODUCT.md` (en este mismo PR)

- §3.2: el control «paso anterior/siguiente» se sustituye por «desplazarse entre capítulos».
- §5: esquema y viñeta «Pasos».
- §9: en móvil se cambia de capítulo desplazándose, no deslizando en horizontal.

## Alternativas consideradas

- **Arrastrar la cámara con el scroll** (*scrollytelling* continuo). Da más efecto, pero obliga a
  renderizar en cada evento de scroll, choca con el renderizado bajo demanda y marea con
  `prefers-reduced-motion`.
- **Dejar los botones y añadir el scroll.** Habría dos formas de hacer lo mismo y el panel seguiría
  teniendo altura fija para que los botones no se muevan (T15).
- **La ADR 0027 completa.** El autor la descartó en lo que toca al tono.

## Consecuencias

- Se regeneran las capturas de regresión del recorrido.
- Cambian las pruebas e2e que pulsan «Siguiente» o comprueban «Paso n de 4». La prueba de
  presupuesto de controles (PRODUCT §3) baja en uno.
- El panel de altura fija (T15) deja de hacer falta: cada sección mide una pantalla.
- El modelo, los runs y los datos no cambian. Es un PR de interfaz, separado de cualquier cambio de
  tono.

## Fases

1. Secciones y observador del capítulo activo, con la URL y las teclas. Las marcas de la gráfica
   pasan a desplazar.
2. Retirar «Anterior / Siguiente» y «Paso n de 4». Ajustar la e2e y regenerar las capturas.
3. Móvil: escena arriba y secciones debajo. Medir el rendimiento en los dos primeros segundos.

## Implementación (2026-12-17)

- **Dónde se desplaza.** El scroll vive en la columna del relato (escritorio) o bajo la gráfica
  (móvil). Cada sección mide lo mismo que esa columna. Sobre la escena, la rueda sigue acercando la
  cámara hacia el cursor (commit 7d6a8ea). Si toda la página se desplazara, la rueda haría dos
  cosas distintas según dónde estuviera el cursor.
- **El capítulo activo** es la sección que cruza la mitad de la columna (`IntersectionObserver`,
  `StoryReel.tsx`). Las secciones inactivas se atenúan. Las teclas, las marcas de la gráfica y los
  botones del cierre siguen llamando a `goToChapter`; la columna baja entonces hasta su sección: con
  animación si es la contigua y sin ella si es un salto, en la primera colocación o con movimiento
  reducido.
- **Móvil.** Se revisó a 375 × 812 (condición del autor): la escena sigue fija arriba y el scroll
  cambia de capítulo, así que el móvil se queda con el scroll. Las tres lecturas pasan a la barra
  inferior, bajo la gráfica, para que no se desplacen con el texto. El deslizamiento horizontal
  queda solo en el anexo.
- **Controles persistentes:** cuatro (cambio de vista, «Cómo está hecho», idioma y gráfica).

