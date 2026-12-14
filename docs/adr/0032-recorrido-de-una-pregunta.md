# ADR 0032 — El recorrido responde a una pregunta

- Estado: **propuesta**. La aprueba el autor fusionando su PR; hasta entonces no se empieza ninguna
  tarea con «Puerta: sí» del backlog del relanzamiento (T11–T22).
- Fecha: 2026-12-14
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
| `cap=1`, `cap=2` | `paso=1` |
| `cap=3` | `paso=2` |
| `cap=4` | `paso=3` |
| `cap=5` | `paso=4` |
| `cap=6` | `anexo=red` |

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
`#8FB0F0`, como `color.battery` en `packages/ui-tokens`, solo en el recorrido.

| Comprobación | Valor |
|---|---|
| Contraste con `sceneBg` `#2A2F33` | 6,2:1 |
| Contraste con `frame` `#15191C` | 8,1:1 |
| Distancia OKLab mínima al gris del sol (`#8A929A`), normal y con protanopía, deuteranopía y tritanopía simuladas | 0,116 |

El umbral del proyecto es 0,10 (ADR 0009). El azul queda cerca de MT 30 kV y de la alarma P4
(0,079 con visión normal), que no aparecen en el recorrido: las capas de tensión se apagan en él y
las alarmas son solo de «Hoy». El color nunca va solo (rótulo del carril y lado del cero). La prueba
automática entra con el token (tarea T14).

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

## Consecuencias
- Se enmiendan PRODUCT §1, §3–§9 y §12 y DESIGN §0, §2 y §4.
- Las capturas de regresión del recorrido se rehacen al implementar T11–T16.
- Los textos nuevos, en ES y EN, los fija el documento de revisión (secciones 7 y 9), que **no está en
  el repositorio**: hace falta antes de T11, T12 y T16. La medición (T22) depende de su sección 10 y
  de que el autor elija herramienta.

## Preguntas para el autor
1. ¿`?paso=` como parámetro nuevo, o `?cap=` aunque los enlaces antiguos a `cap=1..4` cambien de
   sentido?
2. ¿Valen los números protagonistas de la tabla? El backlog no los fija.
3. ¿El azul `#8FB0F0`?
