# ADR 0027 — Maqueta: tono claro, escena de arcilla y tres destinos

- Estado: **propuesta** (2026-12-14). No se toca código de producto hasta que el autor la apruebe.
- Sustituye, cuando se apruebe: ADR 0012 (fotorrealismo de la escena; el resto sigue), ADR 0021
  (bisel de grafito y paleta oscura; Archivo sigue), ADR 0026 (cuatro áreas) y los valores de color
  de ADR 0009 sobre fondo claro.
- Enmienda: `PRODUCT.md` §3, §4, §5, §7, §8 y §9; `DESIGN.md` §0 a §6, §8 y §9.

## Contexto

El PR #70 cambió miles de líneas de CSS y la web se ve casi igual: se ajustaron tokens sin tocar lo
que define el tono. En la build de `36ac3a1`:

- las cuatro áreas pesan lo mismo y ninguna pantalla tiene un elemento protagonista;
- la portada abre con cuatro magnitudes, dos acciones, un rango de precios y nombres de librerías;
- el bisel de grafito encierra la escena, que en móvil queda en una franja;
- la escena es un fotorrealismo a medias (suelo beige plano, cielo gris);
- hay errores visibles: «+−1.733 €» en el panel EMS, enums en crudo en el histórico, la barra de
  tiempo tapando contenido, la barra superior partida en dos filas en móvil.

## Decisión

**Una central que no existe, mostrada como una maqueta de arquitectura sobre papel, con datos de un
día real.** La honestidad del proyecto pasa a ser la estética.

1. **Tono claro.** Papel `#F4F3EF`, tinta `#121416`, secundario `#5F646A`, regla `#D8D6D0`. La
   página de Datos, que hereda la sala de control, usa un gris claro neutro `#EBECEC` (ISA-101 de
   alto rendimiento). Sin color de acento. Sin modo oscuro global.
2. **Contraste de escala.** Archivo se mantiene. Escala 13 / 15 / 17 / 21 / 28 / 44 / 72 en
   escritorio y 13 / 15 / 17 / 21 / 28 / 40 en móvil. Como máximo un elemento de 72 px por pantalla.
3. **Sin bisel ni tarjetas.** Sin cajas, fondos tintados, sombras ni radios. Se separa con aire; la
   regla de 1 px queda para tablas y para la barra superior al hacer scroll. El único degradado es el
   velo de papel que hace legible el texto sobre la escena.
4. **Escena de arcilla.** Materiales mate en tres o cuatro luminancias, sin texturas fotográficas,
   suelo claro, cielo casi blanco. El color solo aparece en los flujos de energía y en las capas
   eléctricas.
5. **Tres destinos.** `/` Recorrido (portada y relato en scroll), `/datos` (escala `Día · Año ·
   10 años`) y `/metodo`. Las rutas anteriores siguen como alias y la URL refleja el estado.
6. **Relato en scroll.** La escena queda fija y cada capítulo es una sección de 100 svh: hora,
   frase de 18 palabras como máximo y un número protagonista. Desaparecen «Anterior/Siguiente» y
   «Paso n de 6»; quedan seis marcas, que son botones con nombre accesible y zona táctil de 24 px.
7. **Movimiento** de 160 a 240 ms, ease-out, solo para cambios de estado; cortes con
   `prefers-reduced-motion`.

## Maquetas

HTML estático en [`assets/0027/`](assets/0027/), con las cifras y curvas del run publicado del
26 de mayo de 2026.

| Pantalla | 1440 × 900 | 390 × 844 |
|---|---|---|
| Portada | [png](assets/0027/portada-1440.png) | [png](assets/0027/portada-390.png) |
| Capítulo del mediodía | [png](assets/0027/capitulo-1440.png) | [png](assets/0027/capitulo-390.png) |
| Datos, día | [png](assets/0027/datos-1440.png), [entera](assets/0027/datos-1440-completa.png) | [png](assets/0027/datos-390.png), [entera](assets/0027/datos-390-completa.png) |

Las imágenes de la escena no son el visor: son su grafo de escena (la geometría real de
`layout.json` y los activos `.glb`) vuelto a renderizar aparte con materiales de arcilla, sombras y
oclusión ambiental. Sirven para aprobar el aspecto; **no demuestran** que se alcance a 60 fps. Esa
oclusión es un postproceso que el visor no tiene hoy, y en móvil no se usa (PRODUCT §9). La Fase 4
mide el coste y, si no cabe, usa sombras de contacto precalculadas.

Estado anterior (`36ac3a1`: portada, capítulo del mediodía y Operación):
[escritorio](assets/0027/antes-1440.jpg) y [móvil](assets/0027/antes-390.jpg).

No hay maqueta de la escena de noche, de Método ni de las escalas Año y 10 años.

## Puntos en los que el encargo choca con el repositorio (decide el autor)

1. **Aviso de planta ficticia.** El encargo lo saca de la barra; `CLAUDE.md` (regla 5) exige que
   esté «siempre visible». Las maquetas lo mantienen en la barra (en móvil, bajo el nombre).
   Variante del encargo: [escritorio](assets/0027/portada-variante-aviso-1440.png) y
   [móvil](assets/0027/portada-variante-aviso-390.png). Si se elige, hay que cambiar la regla 5.
2. **Colores de tensión.** El encargo dice «sin cambios», pero los de ADR 0009 se eligieron para
   fondo oscuro y sobre papel no llegan a 3:1 (DC 1,59; MT 1,98; AT 2,46; control 1,32). Se propone
   la misma familia de tonos, oscurecida. Muestras en
   [`assets/0027/muestras-tension.svg`](assets/0027/muestras-tension.svg).

| Nivel | ADR 0009 | Propuesta | Contraste en `#F4F3EF` | en `#EBECEC` |
|---|---|---|---|---|
| DC 1500 V | `#E9BB7C` | `#70562D` | 6,18 | 5,80 |
| BT AC | `#828037` | `#8A8639` | 3,41 | 3,20 |
| MT 30 kV | `#82B3E5` | `#214480` | 8,58 | 8,05 |
| AT 220 kV | `#C68F8A` | `#5D2628` | 10,67 | 10,00 |
| Control | `#83E5EB` | `#2E7D8C` | 4,27 | 4,01 |

   Distancia OKLab mínima entre pares: 0,142 en visión normal, 0,136 en protanopía, 0,126 en
   deuteranopía y 0,131 en tritanopía (umbral de ADR 0009: 0,10; misma simulación de Machado).
   Las alarmas ISA-18.2 tampoco valen tal cual sobre claro; se fijan y se prueban en la Fase 1.
3. **Palabras de la portada.** El texto propuesto en el encargo suma 28 palabras entre titular y
   subtítulo, por encima de su propio límite de 25. Se acorta el subtítulo a «Sol, batería y red:
   el 26 de mayo de 2026 la luz bajó de cero.», con lo que quedan 25 contando «Desplaza» y sin
   contar la barra.

## Alternativas consideradas

- **Seguir puliendo el tema oscuro.** Barato y sin riesgo de rendimiento, pero es lo que hizo el
  PR #70 y no cambió la jerarquía.
- **Tono claro sin tocar la escena.** Deja el fotorrealismo a medias dentro de una página sobre
  papel; el contraste entre ambos se ve como un vídeo incrustado.
- **Maqueta sobre peana**, como un objeto aislado sobre la página. Muy reconocible, pero sin
  horizonte y con la planta entera reducida a una textura; el encargo pide horizonte bajo.

Se elige el tono claro con escena de arcilla: es lo único que cambia la captura de forma evidente y
usa la geometría que ya existe.

## Consecuencias

- Se regeneran todas las capturas de regresión visual.
- `global.css` (3.443 líneas) se parte por vistas y baja a 1.600 como máximo en total.
- Se retiran el cielo físico, las texturas procedurales y las nubes de la escena (ADR 0012 y 0017);
  con ellos desaparece parte del presupuesto de bundle.
- ADR 0017 (nubes reales) queda sin representación en la escena: si el autor quiere conservarlas,
  hay que decir cómo se ven en arcilla antes de la Fase 4.
- El modelo, los runs y los datos no cambian.

## Fases

1. Cimientos: tokens, escala, barra superior, sin bisel, `global.css` por vistas.
2. Recorrido: portada y relato en scroll; HUD y línea de tiempo al explorar.
3. Datos: fusión de Operación e Histórico, alias y errores visibles.
4. Escena maqueta: solo materiales, luz y cámaras.
5. Método y cierre: lectura, limpieza, capturas, `design-critic`, `independent-reviewer`.
