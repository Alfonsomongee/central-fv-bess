# ADR 0046 — «Cal y zócalo»: dirección visual y motor gráfico

- Estado: aceptada (el encargo del autor del 2026-12-23 autoriza a rehacer la dirección visual y a decidirla)
- Fecha: 2026-12-24
- Sustituye: ADR 0021 (bisel de instrumento), ADR 0034 (dirección sobria sobre grafito), el «Tono A» de
  `DESIGN.md` §6 y, de la ADR 0012, la forma de dibujar los flujos y el cielo. De la 0021 quedan la familia
  Archivo y el nombre en texto. De la 0032 y la 0041 quedan la pregunta, los cuatro capítulos y el
  desplazamiento; cambia cómo se ven. No tiene relación con el PR #71 (ADR 0027).
- Enmendada por: ADR 0049 (2026-12-29). La apertura deja la portada y queda en la película; el zócalo de la portada es otro.
- No cambia ningún modelo, cifra publicada, esquema ni el convenio de signos.

## Contexto
La web era rigurosa y no se recordaba. El campo era un plano, la noche era marrón, cada capítulo tenía un
encuadre fijo, los flujos eran cintas verdes y la interfaz podía ser la de cualquier panel de control. El
encargo pide una web memorable **y de este lugar**, con una regla: todo lo espectacular que se ve es un dato.

## Tres direcciones

Cada una con un fotograma de la escena y una pantalla de datos, con las cifras del día de referencia. La
elección se hizo con bocetos; estas maquetas se montaron después con fotogramas de la escena ya construida,
para que las tres se comparen con la misma imagen.

**A. Cal y zócalo.** Las paredes encaladas de los pueblos de Extremadura y la franja pintada de su pie.

![Cal y zócalo](assets/0046-a-cal-y-zocalo.jpg)

**B. Cuaderno topográfico.** Papel, tinta ocre y las curvas de nivel reales del lugar.

![Cuaderno topográfico](assets/0046-b-cuaderno-topografico.jpg)

**C. Documental nocturno.** Imagen a sangre, subtítulos y casi nada más.

![Documental nocturno](assets/0046-c-documental-nocturno.jpg)

| Criterio | A. Cal y zócalo | B. Cuaderno | C. Documental |
|---|---|---|---|
| Es de este sitio | Sí: cal, ocre, añil y almagra son sus colores | Sí, por el relieve | No: valdría para cualquier planta |
| Deja ver la escena con su luz real | Sí: la pared clara la enmarca | No: el tinte de tinta borra la hora, que es un dato | Sí, la que más |
| El color dice algo | Un pigmento por entidad, igual en la escena, las gráficas y la pared | Una tinta para casi todo | Blanco sobre imagen |
| Se leen 96 cuartos de hora y una tabla | Sí | Sí | Mal: la imagen compite con los datos |
| Contraste AA sin trucos | Sí, comprobado pigmento a pigmento | Justo | Depende del fotograma |
| Se confunde con otra web | No | Se parece a otros mapas antiguos | Es la web oscura con texto blanco |

Se elige **A**. De C queda el modo cine, donde esa forma sí es la adecuada. De B queda el relieve, que es la
sierra de verdad detrás de la planta.

## Decisión

### 1. El color es la entidad
Ocre es el sol; añil, la batería; añil oscuro, la noche; almagra, lo que se pierde; granito, la red. Un pigmento
significa lo mismo en la escena, en las gráficas y en la pared, y nunca va solo: lo acompañan un rótulo o la
forma. Los valores están en `packages/ui-tokens` y los comprueba `pnpm check:contrast`.

### 2. La página es una pared
De arriba abajo: barra de cal, escena panorámica, gráfica del día y **zócalo pintado**. El zócalo lleva la cifra
del momento en letra de rótulo, con el pigmento de quien la produce. En la portada, el zócalo es además la
gráfica: la franja añil y la ocre miden, a la misma escala, el ingreso del día con batería y sin ella.
Archivo se queda como única familia; la anchura separa lo que se pinta (condensada) de lo que se lee (normal).

### 3. El motor: WebGPU con TSL y sin React Three Fiber
Se hicieron dos prototipos del plano más difícil, el campo entero al amanecer, a 1080p y en el portátil de
referencia (tarjeta integrada), esperando a que la tarjeta acabara cada fotograma:

| Prototipo | Mediana por fotograma, dos pasadas | Código (gzip) |
|---|---|---|
| WebGPU y TSL | 19 y 24,5 ms | 187 kB |
| WebGL clásico y posproceso | 27,9 y 50,6 ms | 105 kB |

Son prototipos con oclusión ambiental y sin optimizar: sirven para comparar, no como medida de la web final.

- **three r187, `three/webgpu` y sombreadores en TSL.** Un solo código sirve WebGPU y, si el navegador no lo
  tiene, WebGL2; se comprobó que dan la misma imagen con la misma tarjeta. `?gpu=webgl` fuerza el segundo.
- **Un escenario imperativo** (`src/stage/`) con un solo lienzo para toda la visita. React Three Fiber aportaba
  un árbol de componentes que aquí no hace falta: casi todo son instancias y texturas calculadas. Salen
  `@react-three/fiber` y `@react-three/drei`.
- **Cielo físico propio** (Hillaire, 2020) con sol, luna y estrellas en su sitio, y con nubes, polvo y viento del
  día cuando los hay. Se miró `@takram/three-atmosphere` 0.19.1 (MIT): ocupa 36,9 MB sin comprimir y pide
  React Three Fiber, drei y postprocessing, justo lo que sale de la web. No se adopta. Las nubes también son propias.
- **Sombras de las filas en forma cerrada**: cada píxel calcula qué filas le tapan el sol. Son exactas a
  cualquier distancia y no parpadean. El resto usa un mapa de sombras.
- **Dibuja solo cuando algo cambia.** Quieta, la escena sigue viva 26 s (nubes, hierba) a 30 imágenes por segundo como
  mucho y luego se para del todo; en la portada y en «Hoy», 120 s, con un botón para pararla. Con `prefers-reduced-motion` no se mueve nada por su cuenta.

### 4. Cuatro niveles de calidad
`ultra`, `high`, `medium` y `low` (`src/stage/levels.ts`), más el vídeo del día. El nivel inicial sale de lo que el
navegador dice de su tarjeta y su memoria. La resolución se adapta fotograma a fotograma y, si no basta, la
escena baja un nivel sin volver a cargarse. Por debajo del último, vídeo. Con un renderizador por software, vídeo
desde el principio. Si el navegador pierde la tarjeta gráfica, la escena se rehace una vez; a la segunda, vídeo.

### 5. La energía es luz guardada
Desaparecen las cintas verdes. La potencia se ve en pulsos de luz sobre los cables reales, con cadencia
proporcional a los megavatios y en su sentido. La carga es una línea de luz en cada contenedor, tan larga como
su estado de carga. **El recorte pinta de almagra los seguidores que sobran**: sin batería, el campo entero. La web
dice que son representaciones.

### 6. Los planos están escritos
`src/stage/camera/film.ts` y `docs/GUION_PLANOS.md`. Las trayectorias son continuas en velocidad y en aceleración,
y hay un test que comprueba que no atraviesan el suelo ni los equipos.

## Consecuencias
- `PRODUCT.md` y `DESIGN.md` se reescriben con esta ADR.
- La imagen para enlaces enseña dos cifras del día, algo que la ADR 0021 no permitía. Salen del run.
- La sala de control deja de ser una pantalla gris. «Hoy» conserva de ISA-101 lo que sirve: alarmas con prioridad y
  marca escrita, y color solo con significado.
- La primera carga de la escena pesa más que antes. Lo que pesa y lo que tarda está medido en `HANDOFF.md`; los
  presupuestos suben en `apps/web/budget.json` (ADR 0048).
- En Linux sin tarjeta gráfica, el navegador de pruebas dibuja por software: las capturas de referencia se
  hacen con `?quality=low`.
