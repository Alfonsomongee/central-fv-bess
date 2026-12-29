# ADR 0032 — El recorrido responde a una pregunta

- Estado: **aceptada** (2026-12-14). El autor delegó las decisiones que dependían de él («toma las
  mejores decisiones si alguna de ellas dependen de mí»); las toma Claude Code y quedan al final.
  Desbloquea las tareas T11–T21 del backlog del relanzamiento.
- Fecha: 2026-12-14
- Enmendada por: ADR 0041 (2026-12-17). La navegación entre pasos pasa a ser un scroll con un
  capítulo por pantalla; desaparecen «Anterior / Siguiente», «Paso n de 4» y el panel de altura fija (T15).
- Enmendada por: ADR 0049 (2026-12-29). La portada deja de enseñar el resultado y lo pregunta.
- Sustituye en parte: ADR 0026 (nombres de las pestañas), PRODUCT §5 y §6 (capítulos)

## Contexto
La web enseña mucho y no dice para qué. El recorrido tiene seis capítulos y una intro, mezcla el
día de mercado con un evento de red que ocurre en otra escala de tiempo, y la barra inferior pide
leer siglas y signos. El backlog del relanzamiento (2026-12-14) propone ordenarlo todo alrededor de
una pregunta.

## Decisión

### Pregunta guía
**«¿Qué gana una planta solar por tener una batería?»** Cada pantalla del recorrido responde a una
parte; lo que no responde, sale del recorrido.

### Pantallas
| Orden | Paso (`id`) | Hora | Responde a | Número protagonista |
|---|---|---|---|---|
| 0 | Portada | — | De qué va y cuál es el resultado | Ingresos del día con y sin batería |
| 1 | Mañana (`morning`) | 09:00 | ¿Qué hace la planta cuando sale el sol? | MW que entrega a la red |
| 2 | Mediodía (`noon`) | 14:00 | ¿Qué hace con la energía que vale poco? | MW que guarda la batería |
| 3 | Noche (`night`) | 22:00 | ¿Cuándo la vende? | MW que entrega y precio |
| 4 | Balance (`balance`) | día | ¿Cuánto cambia el resultado? | Dos barras: con batería y sin batería (contrafactual) |
| — | Cierre (`close`) | año | ¿Vale para un año? | Ingresos del año con y sin batería, con su base |

- Se quitan «Antes del amanecer» y «Amanecer» como capítulos separados: quedan en el paso 1.
- El **evento** deja de ser el paso 6 y pasa a **anexo** en `/planta?anexo=red`, con entrada desde el
  cierre, desde «Hoy» y desde «Cómo está hecho».
- El comparador «Con batería / Sin batería» solo existe en el paso 2; el paso 4 enseña los dos casos
  a la vez.

### Direcciones
`?paso=1..4`, `?paso=cierre` y `?anexo=red`. Los enlaces antiguos se redirigen:

| Antiguo | Nuevo |
|---|---|
| `cap=0` (vista general) | `/` (portada) |
| `cap=1`, `cap=2` | `paso=1` |
| `cap=3` | `paso=2` |
| `cap=4` | `paso=3` |
| `cap=5` | `paso=4` |
| `cap=6` | `anexo=red` |

Al redirigir se conserva `eq` (equipo seleccionado) y se descarta `t`: cada paso tiene su hora. `cf=1`
solo se conserva en `cap=3&cf=1` (→ `paso=2&cf=1`); el paso 4 ya enseña los dos casos.

El backlog proponía reutilizar `?cap=1..4`. No sirve: `cap=3` es hoy Mediodía y pasaría a ser Noche,
y un enlace antiguo no se distingue de uno nuevo. Por eso el parámetro cambia de nombre.

### Pestañas
«El día · Hoy · El año» (EN: «The day · Today · The year»), más «Cómo está hecho» y el idioma. Las
rutas no cambian (`/planta`, `/operacion`, `/historico`).

### Presupuesto
- Controles persistentes: los mismos 5 grupos. Las marcas con nombre (Mañana, Mediodía, Noche) son
  botones del grupo de pasos.
- Valores en la escena: **de 5 a 4** (Sol, Batería, Red, Precio). La hora pasa a la aguja de la
  gráfica.

### Barra inferior
- Lecturas en lenguaje llano. El verbo sale del signo: la batería «guarda», «entrega» o está «en
  espera»; la red «entrega» o «toma (consumo propio)». Sin signos menos y sin las siglas FV, BESS o
  POI en el recorrido.
- Gráfica de **dos carriles**: «Precio, €/MWh» (línea escalonada, cero rotulado, trama con precio ≤ 0)
  y «Potencia, MW» (sol a la red en gris, batería en el color de acento, hacia arriba cuando guarda y
  hacia abajo cuando entrega, sol disponible en contorno punteado). Sin leyenda en la esquina.

### Color de acento «batería»
`#88C888`, solo en el recorrido. Se añadirá como `color.battery` a `packages/ui-tokens` en la tarea
T14, con su prueba; hoy no existe.

| Distancia OKLab (umbral del proyecto 0,10, ADR 0009) | Valor |
|---|---|
| Al gris del sol (`#8A929A`), mínima con visión normal y con protanopía, deuteranopía y tritanopía simuladas | 0,130 |
| Al color de tensión más cercano (DC 1500 V), visión normal | 0,128 |
| Contraste con `sceneBg` `#2A2F33` y con `frame` `#15191C` | 6,9:1 y 9,0:1 |

Con daltonismo simulado se acerca a DC 1500 V (0,015, protanopía) y a MT 30 kV (0,044, tritanopía).
Se admite porque las capas de tensión no se dibujan en el recorrido y el color nunca va solo (rótulo
del carril y lado del cero).

### Escena y panel
- Un solo flujo de energía en el recorrido, en el color de acento: sol → red, sol → batería y batería
  → red. Las capas de tensión se quedan en «Hoy».
- Panel de texto de altura fija, con la navegación siempre en el mismo sitio, y una etiqueta sobre
  el objeto del que se habla.

## Alternativas descartadas
- **Mantener seis capítulos y acortar textos.** No resuelve que el evento corte el hilo del día ni
  que la pregunta no esté dicha.
- **Dejar el evento como paso final.** Obliga a explicar frecuencia e inercia a quien venía a ver
  qué hace una batería en un día.
- **Acento ámbar.** Se lee como «sol» y coincide con la alarma P2.
- **Acento azul `#8FB0F0`** (la primera propuesta). Es casi el color de MT 30 kV (0,025).

## Fuera del recorrido
La misma pregunta ordena las demás pantallas; lo detallan PRODUCT y las tareas del backlog:

- **Portada (T12):** un solo botón. Desaparece el enlace «Operación hoy en directo» (ADR 0026); a
  «Hoy» se llega por la pestaña. Desaparece el rango de precios.
- **Reproducción (T14):** las 24 h en 2 min (antes 2,4 min).
- **Hoy (T17):** la comparativa EMS pasa arriba y en barras, eventos plegados a 5 filas, línea de
  tiempo dentro de las curvas y, en móvil, unifilar como lista.
- **El año (T18):** abre siempre en el año completo (antes, en el registro diario si tenía filas).
- **Móvil (T19, T21):** barra superior de una fila; en el recorrido, gráfica de un solo carril (precio
  sobre la energía), texto abajo y deslizar para cambiar de paso.

## Consecuencias
- Se enmiendan PRODUCT §1, §3–§9 y §12 y DESIGN §0, §2 y §4.
- Las capturas de regresión del recorrido se rehacen al implementar T11–T16.
- El backlog cita un «documento de revisión» (textos, pruebas y medición) que **no está en el
  repositorio**. Los textos ES y EN se redactan en cada tarea y el autor los revisa en su PR.
- La medición (T22) queda pendiente: exige que el autor elija herramienta y cree la cuenta.

## Decisiones tomadas por delegación
1. `?paso=` como parámetro nuevo.
2. Los números protagonistas de la tabla de pantallas.
3. El acento `#88C888`.
