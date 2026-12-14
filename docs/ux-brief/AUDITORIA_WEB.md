# Auditoría de la web antes de relanzarla

Web: <https://web-ekwi.vercel.app> · Repositorio: <https://github.com/Alfonsomongee/central-fv-bess>
Observado el 14-12-2026 en la web publicada, con Chromium a 1440×900, 1280×720 y 390×844 (móvil
emulado). Capturas en [`capturas/`](capturas/).

El prompt para el agente externo está aparte, en [`PROMPT.md`](PROMPT.md).

---

## 1. Por qué existe la web

Según el documento de producto ([`docs/PRODUCT.md`](../PRODUCT.md)):

- **Promesa:** una central de 162 MWp fotovoltaicos con batería de 96 MW / 384 MWh y acceso de
  120 MW que se puede recorrer como si existiera, un día real de mercado, con la física calculada y
  cada número con su fuente.
- **En 60 segundos**, alguien que no es ingeniero entiende qué hace la planta durante un día y por
  qué importa la batería. **En 5 minutos**, un ingeniero encuentra el modelo, la validación y la
  fuente de cualquier cifra.
- **Público:** red general de LinkedIn (móvil, navegador interno), ingenieros del sector y
  reclutadores técnicos. Es un proyecto personal de portfolio.

**La web no dice nada de esto.** No explica quién la ha hecho, para qué ni qué puede sacar el
visitante. La portada describe la planta; la única explicación está en «Cómo está hecho».

Lo que hay detrás y es sólido: modelo FV (pvlib), flujo de cargas (pandapower), despacho optimizado
(HiGHS), dinámica RMS (ANDES), meteorología y precios OMIE reales, registro de 259 parámetros con
fuente, validaciones con tolerancias, días reales que se recalculan cada hora y un año completo
simulado.

## 2. Restricciones del proyecto

- Ninguna cifra visible sin origen (registro de parámetros o simulación).
- Aviso de planta ficticia siempre visible; los escenarios «sin batería» se etiquetan como
  contrafactuales; el modelo dinámico es RMS y la interfaz lo dice.
- Vista principal con un máximo de 5 controles persistentes y 5 valores.
- Estética sobria: sin degradados, glassmorphism, emojis, iconos decorativos ni textos de
  marketing. Criterio ISA-101 (gris, color solo para lo anormal) únicamente en Operación.
- Español e inglés. Sin marcas reales de equipos. Repositorio público.
- Stack: React + React Three Fiber, uPlot, Vercel. Guía visual en [`docs/DESIGN.md`](../DESIGN.md).

## 3. Qué ve una persona al entrar

### 3.1 Los primeros segundos

1. **Página en blanco.** Entre 0,45 y 0,7 s en tres cargas con la caché vacía; 3,4 s en la primera
   medición, con el navegador recién abierto. Es un fogonazo blanco antes de una web oscura
   (`00-primer-200ms.png`).
2. **Fondo gris oscuro con texto y botones**, sin planta (`00-primer-600ms.png`).
3. **Aparece la planta en 3D**, entre 1,8 y 3,5 s. La cámara gira despacio y el sol avanza unos 20
   segundos. La página no pasa sola al recorrido (`01-portada.png`).

Medido en un portátil con gráfica integrada Intel: 60 fotogramas por segundo, sin errores de
consola. No se ha medido en un móvil real ni con red 4G.

### 3.2 Portada (`/`)

- Arriba: «Vega del Guadiana | planta ficticia» a la izquierda; a la derecha **Recorrido,
  Operación, Histórico**, «Cómo está hecho» y «EN».
- Columna izquierda sobre la escena: «MÉRIDA · 26 de mayo de 2026», título «Un día real de sol,
  precios negativos y batería», una frase con la potencia de la planta, botón **Empezar
  recorrido** y enlace «Operación hoy en directo».
- Abajo a la izquierda, pequeño: rango de precios del día y las herramientas de simulación
  («pvlib, pandapower, HiGHS y ANDES (RMS)»).
- Es la pantalla más limpia. No dice por qué ese día es interesante ni qué se va a aprender.

### 3.3 Anatomía del recorrido (`/planta`)

Tres capas fijas sobre la escena 3D:

**Caja izquierda (relato).** 392 px de ancho (27 % de la pantalla), pegada arriba, opaca. Lleva
«Paso N de 6», título, un párrafo, a veces el selector «Con batería / Sin batería», una cifra
grande, a veces enlaces, y «Anterior / Siguiente». Su altura cambia en cada paso (de 328 a 493 px),
así que los botones **cambian de sitio** al avanzar. Tapa escena: en el paso 1 oculta parte del
campo solar; en el paso 5 (y en el 3 con 720 px de alto) tapa parte del parque de baterías y la
línea, que son de lo que habla. En un portátil de 720 px ocupa entre el 60 % y el 90 % del alto
libre.

**Barra inferior, fila de valores.** Cinco lecturas del instante: `FV 96,0 MW 24,0 MW recortados`,
`BESS −96,0 MW · 69 % carga` (con una barrita de estado de carga), `POI −2,6 / 120 MW auxiliares y
pérdidas`, `Precio −0,39 €/MWh`, `Hora local 14:00`. Texto pequeño y todo con el mismo peso.
«FV», «BESS», «POI» y el signo negativo no se explican.

**Barra inferior, gráfica del día.** Es la que «nadie sabe lo que es». Contiene, superpuesto en
unos 30 px de alto:
- un área gris: potencia fotovoltaica (la leyenda dice «Sol»), con un segundo tono para la
  disponible;
- una línea blanca escalonada: precio OMIE;
- una trama rayada: horas con precio menor o igual que cero;
- una línea de puntos (cero), una aguja (hora actual) y un eje 00–24;
- los números 1 a 5 encima, que son accesos a los pasos, no datos;
- a la derecha, separado por «‖», el botón «6 Evento»; a la izquierda, «Reproducir ×600».

No tiene título, eje vertical ni unidades. Mezcla potencia y precio sin escala. La leyenda es
diminuta y está en la esquina opuesta a donde se mira. Es a la vez gráfica, barra de reproducción
y menú de capítulos.

**Escena.** Se puede girar arrastrando y tocar equipos (el cursor cambia a mano). Solo se avisa de
lo segundo, y solo en el paso 1. Líneas de colores (azul, rojo) representan flujos y tensiones sin
leyenda.

### 3.4 El recorrido natural, paso a paso

| Paso | Cámara y hora | Texto (resumen) | Cifra grande | Qué falla |
|---|---|---|---|---|
| 1 Antes del amanecer | Baterías de noche, 04:00 | La batería espera con un 20 % | 20 % | Primera pantalla del recorrido: oscura y sin que pase nada |
| 2 Amanecer | Seguidores, 09:00 | Los seguidores giran; 97 MW | 97 MW | La batería ha bajado de 20 % a 5 % (vendió al alba) y no se cuenta |
| 3 Mediodía | Vista general, 14:00 | Precio negativo: la batería absorbe 96 MW, se recortan 24 | 96 MW | Es la idea central y en la escena no se ve cargar la batería |
| 4 Atardecer | Baterías, 22:00 | Descarga 96 MW a 167 €/MWh | 142 €/MWh | «Vende a 142 lo que cargó a 0 (diferencial de 142)»: repetido y confuso |
| 5 El balance | Noche, 23:45 | 793 MWh entregados, 324 desplazados, 368 no recortados | 324 MWh | **No aparece dinero.** La barra inferior muestra ceros de medianoche |
| 6 El evento | 22:00, escala de 12 s | Grid-forming aporta 26,7 MW y frena la frecuencia en 49,53 Hz | 26,7 MW | Cambia de tema: de mercado a estabilidad de red |

El dato más potente de la web, **56.653 € con batería frente a 11.918 € sin ella**, solo aparece si
en el paso 5 se pulsa «Sin batería (contrafactual)» (`14-sin-bateria-paso-5.png`).

**Reproducir** recorre el día en unos dos minutos y cambia de paso solo (comprobado hasta el 4).

**Paso 6** (`03-paso-6-evento.png`): se abre además un panel derecho de 392 px con «Dinámica RMS:
GFM frente a GFL», «ANDES 2.0.0 — REGF2 frente a REGCP1», dos selectores (tipo de control y
fortaleza de red, «SCR 4,5 / 1,6»), cuatro indicadores (nadir, RoCoF, pico BESS, tensión mínima
«pu») y dos gráficas de 12 s. La caja izquierda sigue, la barra inferior cambia a otra gráfica de
frecuencia pero mantiene los valores del día, y en la escena aparece un **anillo gris grande** sin
explicación (representa la respuesta de la batería). Entre los dos paneles quedan 740 de 1440 px
para la escena. Para quien no es ingeniero es ilegible.

Al terminar, «Siguiente» queda desactivado y la salida es un enlace pequeño, «Abrir operación →».

### 3.5 Fichas y lista de equipos

- Tocar un equipo abre una **ficha a la derecha**: nombre, código (`BESS-B07 · =B2.G3`), qué hace,
  potencia de toda la batería con minigráfica del día, cinco datos con enlace «fuente», «Ver
  interior 3D» y «Todos los equipos». La caja izquierda se reduce a «← 3 Mediodía»
  (`06-ficha-equipo.png`).
- La potencia que muestra es la de la planta entera, no la del bloque tocado (lo avisa en pequeño).
- «Ver interior 3D» abre un corte del contenedor sin ninguna etiqueta
  (`13-interior-bateria.png`).
- La lista de 52 equipos, con buscador, usa códigos IEC 81346 (`05-lista-de-equipos.png`).
- Las palabras subrayadas abren una definición de una línea (`15-definicion-glosario.png`); el
  subrayado casi no se percibe.

### 3.6 Operación (`/operacion`)

`07-operacion.png`, `07-operacion-pagina-completa.png`, `19-operacion-dia-extremo.png`.

Una sala de control densa: título y selector de día (Día extremo, Ayer, **Hoy** por defecto,
Mañana); cinco tarjetas; unifilar eléctrico; cuatro gráficas y la demanda peninsular; comparativa
de cuatro estrategias de despacho; tabla de unos 20 eventos; y la misma barra de tiempo fija abajo.
34 elementos pulsables.

- Aparece sin preámbulo para quien viene del recorrido: no dice qué pregunta responde.
- La barra de tiempo fija tapa parte del contenido al hacer scroll.
- En «Hoy» a 1440×900 queda una franja vacía encima del unifilar.
- Vocabulario de especialista sin traducir a lenguaje llano: POI, SoC, SCR, pu, Mvar, OLTC, MPC.
- La comparativa de estrategias, lo más interesante, está al final.

### 3.7 Histórico (`/historico`)

`08-historico.png`, `17-historico-anual.png`, `18-historico-degradacion.png`.

Página de lectura con un recuadro técnico (MILP, SoC, modelo térmico RC) y tres pestañas. Se abre
en **«Registro diario (3)»**, con tres días de datos, y no en **«Año completo»**, que es donde está
el resultado fuerte: 26,1 M€ con batería frente a 13,2 M€ sin ella (contrafactual). Esa cifra es
una de diez tarjetas del mismo tamaño. La tercera pestaña es la degradación a diez años.

En el registro diario, «reglas fijas» ingresa menos (269.769 €) que no tener batería (274.755 €) y
no se explica.

### 3.8 Cómo está hecho (`/como-esta-hecho`)

Columna de lectura de unos 6.200 px con diseño, validación, parámetros ilustrativos, registro
buscable y normativa. Cumple su función para un ingeniero. Es la que explica para qué no sirven los
resultados.

### 3.9 Móvil (390×844)

- Barra superior de dos filas (67 px).
- Paso 3: el relato ocupa 328 px y la barra inferior 203. Quedan **246 px de 3D (29 %)**
  (`22-movil-cap3.png`). El relato va arriba, lejos del pulgar.
- Paso 6: pestañas «Relato / Gráficas RMS»; las gráficas tapan la escena casi entera
  (`23-movil-cap6.png`).
- Operación: unos 3.000 px de scroll y el unifilar ilegible por tamaño
  (`24-movil-operacion.png`).
- La portada funciona bien (`20-movil-portada.png`).

## 4. Qué puede pulsar el usuario hoy

| Dónde | Controles |
|---|---|
| En todas | Nombre (vuelve a la portada), Recorrido, Operación, Histórico, Cómo está hecho, EN/ES |
| Portada | Empezar recorrido, Operación hoy en directo, término subrayado |
| Recorrido | Anterior, Siguiente, teclas ← →, Reproducir/Pausa, arrastrar la línea de tiempo, números 1–5, 6 Evento, términos subrayados, girar la escena, tocar un equipo |
| Pasos 3 y 5 | Con batería / Sin batería |
| Paso 1 | Lista de equipos |
| Paso 5 | Cómo se calcula este balance, El año entero |
| Paso 6 | Grid-forming / Grid-following, Red fuerte / Red débil, Cómo se valida el modelo RMS, Abrir operación |
| Ficha | Cerrar (o Esc), fuente (×5), Ver interior 3D, Todos los equipos |
| Operación | Día (4), Reproducir, línea de tiempo, clic en gráficas, equipos del unifilar, horas de los eventos, filtros P3/P4, ADR 0024 |
| Histórico | Tres pestañas, descargar CSV/JSON, enlaces a ADR |
| Cómo está hecho | Índice, buscador del registro, enlaces a fuentes |

## 5. Mapa del recorrido actual

```text
Portada ──► Paso 1 ► 2 ► 3 ► 4 ► 5 ► 6 ──► «Abrir operación» ──► Operación
   │                          │    │
   │                          │    └─► «El año entero» ──► Histórico
   └─► «Operación hoy en directo» ──► Operación
Barra superior: Recorrido · Operación · Histórico (mismo peso) · Cómo está hecho
```

No hay un final: ni conclusión, ni resumen, ni invitación clara a lo siguiente.

## 6. Diagnóstico inicial (opinión, a contrastar)

**De fondo**
1. No hay una pregunta que guíe la visita. Candidata: «¿Qué gana una planta solar por tener una
   batería?».
2. Conviven tres productos (relato para público general, sala de control para ingenieros,
   simulación de largo plazo) presentados como pestañas iguales.
3. La respuesta, en euros, está escondida: tras un selector en el paso 5 y en la segunda vista del
   Histórico.
4. El relato mezcla el día de mercado con la estabilidad de red (paso 6).
5. Las cifras compiten: en el paso 3 hay a la vez la del texto, la grande, cinco abajo y la
   gráfica; varias repiten lo mismo.
6. La escena 3D es bonita pero ilustra poco: no se ve la energía ir del sol a la batería o a la
   red.

**Errores visibles que conviene corregir ya**
- Operación, comparativa: `+−1.733 €` (doble signo).
- Histórico, registro diario: «today» y «observed» sin traducir.
- Operación promete «minuto a minuto»; los datos son cuarto-horarios.
- Fogonazo blanco al cargar.
- La barra de tiempo tapa contenido en Operación.

**Lo que funciona y conviene conservar**
- La portada: limpia y con una sola acción principal.
- El paso a paso con «Siguiente: …» nombrando lo que viene.
- El contraste «Con / Sin batería».
- El enlace «fuente» en cada dato y la página «Cómo está hecho».
- La URL guarda paso, hora y equipo.

## 7. Lo que esta auditoría no cubre

Móvil físico, Safari, navegador interno de LinkedIn, lector de pantalla, versión en inglés y
pruebas con usuarios reales.
