# Diseño visual y de interacción

Dirección «Cal y zócalo» (ADR 0046): paredes encaladas y una franja pintada en su pie, como en los pueblos de
Extremadura. Qué pantallas hay y qué controles tienen está en `docs/PRODUCT.md`; este documento dice cómo se ven.
Los valores viven en `packages/ui-tokens`: aquí solo se nombran.

## 0. Tres reglas
1. **Todo lo espectacular es un dato.** Si algo brilla, se mueve o cambia de color, hay una serie detrás. Si no la
   hay, se quita.
2. **El color es la entidad.** Un pigmento significa lo mismo en la escena, en las gráficas y en la pared.
3. **Lo primero que se diseña es qué no aparece.** En la vista principal, como mucho 5 controles y 5 valores.

## 1. Lo que no se hace
- Degradados decorativos, cristal esmerilado, neón, partículas, auroras.
- Tarjetas iguales en rejilla, contornos de 1 px alrededor de cada bloque, sombras suaves.
- Rótulos en mayúsculas espaciadas encima de los títulos, metadatos unidos con «·», flechas «→» en botones.
- Contadores que suben, pulsos que no comunican nada, animaciones de entrada en cada sección.
- Emojis, iconos decorativos, logotipos de fabricantes, frases comerciales, exclamaciones.
- Cifras gigantes sin decir de qué son. Datos de relleno.

## 2. Color

| Pigmento | Token | Entidad |
|---|---|---|
| Cal | `bg`, `surface`, `raised` | La pared: fondo de la interfaz |
| Tinta | `textPrimary`, `textSecondary` | Texto |
| Ocre | `sun` | El sol y lo que da |
| Añil | `battery` | La batería, guarde o entregue |
| Añil oscuro | `night` | La noche, cuando solo trabaja la batería |
| Almagra | `lost` | Lo que se pierde |
| Granito | `grid` | La red |

- Los tonos derivados (rejilla, relleno de una curva, filete) salen de mezclar esos con `mix`, no se eligen a mano.
- El ocre sobre cal no llega a 3:1: una forma ocre lleva el borde `sunEdge` o su rótulo al lado.
- El texto usa tinta, nunca el pigmento de la serie. Sobre un pigmento se usa `inkOn`.
- Ningún estado se dice solo con color: siempre hay rótulo, forma o trama.
- `pnpm check:contrast` comprueba cada pareja de tinta y fondo que se usa.

### 2.1 Alarmas de «Hoy» (ISA-18.2)
Cuatro prioridades, siempre con la marca P1 a P4 escrita. De ISA-101 queda lo que sirve: un equipo normal va en
gris y el color aparece con significado.

### 2.2 Niveles de tensión (ADR 0009)
Un código único para el unifilar y su leyenda, separable con daltonismo simulado y siempre con el nombre del nivel.

## 3. Tipografía
Una familia, **Archivo** variable (OFL, autoalojada). Todo sale de `packages/ui-tokens`; un test (`typeScale.test.ts`)
impide escribir en las hojas un tamaño, peso, anchura, interlineado o espaciado de letra suelto.

- **Tres anchuras** (`fontStretch`): 62 % lo pintado en la pared, 90 % los títulos y los rótulos de gráfica, 100 % lo que
  se lee y las cifras de un panel. Por debajo del 90 % las palabras de un rótulo de 13 px se juntan en una pantalla a 1×.
- **Tres pesos** (`fontWeight`): 400 lo que se lee, 500 lo que se señala dentro, 640 títulos y rótulos pintados.
- **Cinco tamaños**: 13 rótulos, 16 texto, 20 títulos de sección, 28 títulos de página, 44 cifra de un panel.
- **Rótulos pintados**, con sus propios escalones (`wallSize` y `lettering`): el título de una página de lectura
  (44 a 92 px), los importes (34 a 84; 26 a 40 en un móvil; 34 a 64 en el panel de la planta), la frase de la portada (24), la hora de la
  portada (40, 44, 52 o 72 según la pantalla), la figura y el texto del vídeo, la cifra compacta (34) y el texto de un
  móvil donde el alto está contado (15). La cifra del zócalo y los importes de sus franjas se calculan para caber en su ancho.
- **Un interlineado por papel** (`lineHeight`): 0,92 rótulo pintado, 1 cifra sola en su línea, 1,12 título, 1,2 rótulo
  (el de la página) y 1,5 texto seguido; 1,34 para el texto seguido de un móvil donde el alto está contado: el zócalo y
  las secciones de «Hoy». La excepción son las líneas que se centran en una banda de alto fijo.
- **Espaciado de letra** (`tracking`): −0,012 em en lo pintado, −0,01 em en títulos, y ninguno en lo demás.

Cifras tabulares en todo valor que cambia. Los párrafos de lectura miden unos 66 caracteres. Las magnitudes se escriben
solo con `packages/units`: coma decimal en español, punto en inglés, espacio fino antes de la unidad.

El texto de gráficas y diagramas mide en pantalla lo que dice su tamaño, 13 o 16 px, sea cual sea la escala del
dibujo, y un eje crece hasta donde quepa su cifra más larga. En el unifilar, cuando la columna de un ramal mide menos
de 60 px, las potencias bajo los ramales se alternan en dos renglones. Los trazos tienen cuatro grosores (`strokeWidth`):
1 para la rejilla, las conexiones y las líneas de cero, de umbral y de cursor; 1,5 para las series que acompañan,
sus límites y los contornos de los símbolos del unifilar; 2 para la serie de la que trata la gráfica y las muestras
de las leyendas; y 4 para las barras del unifilar. En las series densas del año, un punto por día, la principal baja
a 1,5 y las que acompañan a 1. Cada grosor se redondea a píxeles enteros del dispositivo
(`apps/web/src/draw/pixels.ts`), y los lienzos tienen esos mismos píxeles, también al cambiar de pantalla o de zoom.

## 4. Composición
- **El día y el año:** barra de cal, escena panorámica, gráfica y zócalo pintado, en ese orden y a todo lo ancho.
- **El zócalo es la voz de la página:** la cifra del momento, qué es, una frase y las lecturas. Cambia de pigmento
  cuando cambia el protagonista.
- **En la portada hay un solo pigmento, el añil del botón, y el botón es la batería** (ADR 0049): su relleno es la carga. Al cerrar
  el día, el ancho de la barra ocre frente a la añil es el ingreso sin batería frente al ingreso con ella, a la misma escala.
  Nada cambia de sitio cuando cambia lo que se dice: el botón y la gráfica no se mueven bajo el dedo.
- **Hoy:** la escena y el unifilar van juntos; el grosor de cada línea del unifilar son sus megavatios. Desde 1101 px de
  ancho y con 768 de alto, la cabecera, la planta, la gráfica y el ingreso del día caben en la primera pantalla, con o
  sin 3D.
- **Páginas de lectura:** columnas sobre cal, sin cajas. Separa el espacio, no las líneas.
- **Leyendas:** la misma en todos los dibujos, en la tinta de un rótulo: un cuadrado de `swatch.areaPx` (12 px) con filete
  para un área y un trazo de `swatch.linePx` (16 px) para una línea, a 8 px de su nombre y con 16 px entre entradas. Una
  entrada no se parte: en la gráfica del día la columna de nombres mide 192 px.
- **Una cifra y lo que la acompaña** van en la misma línea; si no caben, el acompañante pasa entero a la siguiente. Las dos
  franjas de un ingreso reparten las mismas filas: sus cifras quedan a la misma altura.
- Rejilla de 8 px, con pasos de 4 dentro de los controles.
- **Un solo eje izquierdo** a cada ancho de ventana, el mismo para la barra, los títulos y el contenido: `--gutter`,
  `gutter.phone` (16 px) y `gutter.wide` (24 px) desde 768 px. Por debajo de 360 px la barra usa 8 px, porque en inglés
  los nombres de las páginas llegarían al de la planta.
- **Puntos de corte**, y no otros (un test lo vigila en las hojas):

  | Ancho | Qué cambia |
  |---|---|
  | menos de 360 | la barra deja el eje y usa 8 px |
  | menos de 390 | barra apretada y frase de la portada a 20 px |
  | 560, con 560 de alto o menos | móvil en horizontal: la escena a la izquierda |
  | 768 | tableta: eje a 24 px y zócalo en columnas |
  | hasta 900 / desde 900 | las gráficas del anexo tras una pestaña y más sitio junto a la hora de la aguja / la portada en dos columnas |
  | hasta 1100 | la sala de control y las páginas de lectura, en una columna |
  | hasta 1180 | zócalo de tableta, más bajo |

  En alto: 560 (ventana baja), 600 (móvil pequeño, la portada quita la pregunta con el día cerrado), 800 (la portada da
  más sitio a lo que dice) y 960 (tapiz del año más alto).
- En móvil todo se apila en el mismo orden y nada queda tapado por otra cosa. Con el móvil en horizontal no hay alto para
  apilar: la escena ocupa el 40 % izquierdo y lo demás va a su derecha, en el mismo orden.

### 4.1 Estados de un control
Reposo, encima (`raised` o subrayado), foco, pulsado y desactivado. En móvil, 44 px de alto como mínimo; en escritorio,
24 px (WCAG 2.2, 2.5.8), que se ganan ampliando la zona sensible y no el dibujo. Con colores forzados por el sistema,
la opción elegida toma el color de resalte del lector.
- **Encima** solo donde hay un puntero que pueda estar encima (`@media (hover: hover)`): en una pantalla táctil, un
  toque no deja el control pintado.
- **Foco**: un anillo de `state.focusPx` (2 px) a 2 px del control, en tinta; sobre un zócalo pintado, en la tinta que se
  lee sobre su pigmento (`--focus-ink`). Va por dentro en lo que toca a sus vecinos o al borde de la ventana. La escena,
  que es una imagen clara u oscura según la hora, lleva tinta por fuera y cal por dentro.
- **Elegido** en un grupo: una marca de `state.markPx` (4 px) en el borde de abajo, o en el de la izquierda en una lista.
  En el unifilar, el contorno del símbolo con ese mismo grosor. La elección no cambia el peso de la letra de la barra,
  que empujaría a sus vecinas.
- **Desactivado**: con `disabled` y en la tinta `color.disabled`, que se lee sobre cualquier pared (≥ 3:1, comprobado en
  `pnpm check:contrast`); nunca atenuado con `opacity`.
- **Cargando**: lo que llega con los datos tiene su sitio desde el primer fotograma (el dinero del cierre, la línea de
  antes del evento, el pie del tapiz). Sin esqueletos animados.

## 5. Movimiento
- Interfaz: 160 ms para un cambio de estado y 700 ms para pintar el zócalo de otro pigmento.
- Entre páginas, la escena se queda y cambia lo de alrededor (View Transitions). Sin esa API, corte.
- Cámara: posición, velocidad y aceleración continuas; no cruza equipos (`docs/GUION_PLANOS.md`).
- La escena se mueve sola 26 s y se para. En la portada con el día cerrado y en «Hoy» dura 120 s y tiene un botón para pararla.
- En la portada el tiempo lo lleva quien aprieta: si suelta o le interrumpen, el día se para o vende, nunca sigue solo sin decirlo.
- `prefers-reduced-motion`: ninguna transición (tampoco instantánea), cortes entre planos fijos, sin nubes en marcha y sin pulsos. En la portada, el botón no se insinúa y al
  vender se pasa directamente a las 24:00.

## 6. La escena
- **Lugar.** Relieve real del MDT25 alrededor de un centro nivelado: no se señala ninguna parcela. Pasto seco, encinas
  de cuatro siluetas, viales, vallado, cunetas y zanjas. La hierba se mueve con el viento del día si se conoce.
- **Luz.** Cielo por dispersión física, con el sol del run y la luna y las estrellas de esa fecha. Nubes a tres alturas con
  la cobertura del día; sus sombras cruzan el campo. El día de referencia no tiene datos de nubes por altura:
  se deducen de su irradiancia, y se dice.
- **Noche.** Azul, nunca marrón: con poca luz el ojo se va al azul. Las farolas alumbran el patio, no el cielo.
- **Equipos.** Modelos de Blender hechos con scripts versionados, con las medidas del registro y un error máximo del 1 %. Lo
  que el registro no fija (rótulos, interiores) es ilustrativo.
- **Energía.** Luz guardada: pulsos en los cables con la cadencia de su potencia y en su sentido, y una línea de luz en
  cada contenedor con su carga. Son representaciones y se dice.
- **Recorte.** Los seguidores que sobran se pintan de almagra, por delante y por detrás: por la tarde la planta se ve desde el
  dorso de los módulos, y el sol se sigue perdiendo.
- **El año pintado.** Un color que se lee contra una leyenda no recibe la luz de la escena: se pone encima de la imagen ya
  revelada, plano y con el mismo valor que la leyenda y el tapiz. Con la luz, el ocre salía naranja y el añil, morado.
- **Óptica.** De 22 a 40 mm, halo contenido, grano mínimo, sin destellos de lente añadidos.
- Las constantes visuales están en `apps/web/src/stage/look.ts`, comentadas. No son datos de la planta.
- Prohibido: objetos flotando, sombras sin contacto, parpadeo en las filas, repetición visible, marcas.

## 7. Texto e idioma
- ES y EN con la misma calidad; no traducción automática sin revisión.
- Registro técnico sobrio. Verbos concretos: “limita”, “absorbe”, “inyecta”, “dispara”.
- Cada escenario: qué pasa, qué hace cada sistema, qué dice la norma, qué límites tiene el modelo.
- Glosario heredado de la v0 (71 términos) revisado término a término.

### 7.1 Glosario de términos de la interfaz (ES / EN)

| Español (`es`) | Inglés (`en`) | Ámbito y regla de uso |
|---|---|---|
| batería | battery | Término único en portada, recorrido (`/planta`), lecturas (`StoryValues`) y prosa divulgativa; nunca «BESS» en la vista principal |
| BESS | BESS | Solo en vistas técnicas (`/operacion`, `/historico`, fichas de equipo y tablas del registro) |
| planta ficticia | fictional plant | Aviso permanente obligatorio en todas las rutas, incluida `404` y errores |
| ilustrativo | illustrative | Cifras o parámetros sin fuente primaria verificada (marca visible en la interfaz y nota expresa en el anexo) |
| contrafactual | counterfactual | Escenario sin batería calculado con el mismo sol, red parada y recorte a precio ≤ 0; se declara siempre junto al dato o en el comparador |
| recorte | curtailment | Energía solar disponible en AC no entregada ni almacenada por límite de red o precio ≤ 0; en la ficha de paso y en `/operacion` |
| precio capturado | captured price | Media ponderada de ingreso por MWh neto entregado en el POI (`Captured price` en EN, ADR 0038) |
| punto de conexión (POI) | point of interconnection (POI) / grid connection | En el recorrido se dice «red»; «POI» solo en `/operacion`, `/historico`, fichas y el anexo |
| despacho | dispatch | Asignación cuarto-horaria o horaria de potencia del BESS frente a precios y red |
| estado de carga (SoC) | state of charge (SoC) | En % de la energía útil o total según la vista; acompañado de su rango de operación |
| estado de salud (SoH) | state of health (SoH) | En %, proyección a 10 años en `/historico` (NREL BLAST-Lite) |
| grid-forming | grid-forming | Mismo término técnico inglés en ES y EN en el anexo RMS y en `/operacion` |
| grid-following | grid-following | Mismo término técnico inglés en ES y EN en el anexo RMS |
| flujos AC cuasiestáticos · sin EMT | quasi-static AC flow · no EMT | Límite de modelo visible en `/operacion` y `/como-esta-hecho`; el anexo usa dinámica fasorial RMS sin EMT |

### 7.2 Siglas de `/operacion`

La vista técnica usa las siglas del oficio, y cada una se escribe con todas sus letras donde sale por
primera vez: en el título de su bloque («Potencia en el punto de conexión (POI)») o, las que solo están
en el dibujo del unifilar, en la nota de debajo. Van siempre a la vista, sin ventanas, `title` ni
botones, para que se lean igual con ratón, teclado, dedo o lector de pantalla. Lo comprueba
`e2e/vocabulary.spec.ts` sobre la página.

| Sigla | Español (`es`) | Inglés (`en`) | Dónde |
|---|---|---|---|
| EMS | gestor de energía | energy manager | título |
| BESS | batería | battery | nota del unifilar |
| MPC | control predictivo | predictive control | nombre de la estrategia |
| POI | punto de conexión | grid connection | nota del unifilar y título de su curva |
| SoC | estado de carga | state of charge | nota del unifilar y título de su curva |
| PPC | control de planta | plant controller | evento en que actúa |
| Q | potencia reactiva | reactive power | nota del unifilar |
| pu | por unidad (1 es la nominal) | per unit (1 is nominal) | nota del unifilar |
| SCR | relación de cortocircuito | short-circuit ratio | nota del unifilar |
| OLTC | cambiador de tomas en carga | on-load tap changer | nota del unifilar |
| GIS | aparamenta aislada en gas | gas-insulated switchgear | nota del unifilar |

## 8. Accesibilidad
- Navegación completa por teclado en HMI (foco visible, orden lógico); la escena 3D tiene
  alternativa: directorio de equipos navegable con la misma ficha técnica. La escena recibe el foco
  solo donde las flechas la mueven, y su nombre lo dice.
- El foco no queda nunca detrás de otra capa: en móvil, el tabulador no sale de la ficha abierta.
- Tablas de valores con marcado semántico para lectores de pantalla: cada columna y cada fila con su
  cabecera. La caja de una tabla dice siempre qué tabla es y recibe el foco solo mientras se desplaza
  (`src/tables/ScrollBox.tsx`); si todo cabe, no es una parada del teclado.
- Toda gráfica tiene al lado sus valores en una tabla o un resumen en texto. Dos curvas de una misma
  leyenda se distinguen por el trazo, no solo por el tono.
- Ningún estado comunicado solo por color (forma, texto o patrón redundante).
- `prefers-reduced-motion` y `prefers-contrast` respetados.

## 9. Identidad
- Nombre en texto, en Archivo condensada, con «planta ficticia» al lado. Sin logotipo ni símbolo de sol o rayo.
- La imagen para enlaces es la portada antes de tocarla: el campo de almagra a mediodía y la pregunta, sacados de la propia web
  (`pnpm render:video --only=og`).

## 10. Referencias
- ANSI/ISA-101.01 y ANSI/ISA-18.2 (pantallas y alarmas), IEC 60617 (símbolos), IEC 81346 (designación).
- Hillaire (2020), «A Scalable and Production Ready Sky and Atmosphere Rendering Technique».
- Encalados y zócalos de la arquitectura popular extremeña, como referencia de color y no de motivo.
