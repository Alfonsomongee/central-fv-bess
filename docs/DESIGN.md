# Diseño visual y de interacción

Objetivo: que cualquiera entienda la planta sin instrucciones, que un ingeniero de operación
reconozca la sala de control como suya y que un diseñador no encuentre nada genérico. Referencias:
documentales de divulgación bien hechos (para la escena y el relato), salas de control bien
diseñadas (solo para `/sala-de-control`) y planos de ingeniería (para el rigor de los datos).

La experiencia, las pantallas y el presupuesto de controles están en `docs/PRODUCT.md`; este
documento dice cómo se ven.

## 0. Simplicidad
- Lo primero que se diseña es qué **no** aparece. Cada elemento en pantalla justifica su sitio.
- Vista principal: máximo 5 controles persistentes y 4 valores numéricos (PRODUCT §3). Lo demás es
  contextual y desaparece al salir.
- Sin iconos sin texto salvo los universales (reproducir, cerrar, flechas). Sin tooltips para
  explicar botones: si un botón necesita explicación, sobra o está mal nombrado.
- Texto sobre la escena: una sola columna a la izquierda, ancho ≤ 38 caracteres en móvil y ≤ 46
  en escritorio, sobre un velo oscuro suave para legibilidad (no una tarjeta).
- Un solo foco de atención por momento: cuando habla el capítulo, la escena acompaña; cuando se
  abre una ficha, el capítulo se atenúa.

## 1. Lo que no se hace (lista de “AI slop”)

- Degradados morados, azules o “aurora”; fondos con partículas; glassmorphism; neón.
- Emojis, iconos decorativos junto a cada título, ilustraciones isométricas genéricas.
- Tarjetas redondeadas con sombra grande flotando sobre fondo oscuro, todas del mismo tamaño.
- Cifras gigantes sin contexto (“120 MW” sin referencia a límite, tendencia o estado).
- Verde/rojo para todo; semáforos decorativos.
- Textos tipo “Unleash the power of…”, “Revolutionary”, “Seamless”, signos de exclamación.
- Animaciones que no comunican estado (pulsos, brillos, contadores que suben al cargar).
- Fuentes por defecto del sistema mezcladas, o Inter en todo sin jerarquía.
- El kit de plantilla: cada bloque en una caja con contorno de 1 px, monoespaciada para cualquier
  rótulo pequeño, metadatos unidos con «·», rótulos en mayúsculas con tracking (ADR 0021).
- Lorem ipsum, datos de relleno, capturas “de ejemplo”.

## 2. Color

### 2.0 Neutros de toda la interfaz (ADR 0034)
Cinco neutros y un acento. `bg` `#15191C` (bisel, campos, pistas), `surface` `#1E2328` (panel del
recorrido, fondo de las páginas de lectura y de «Hoy»), `raised` `#2A3036` (opción activa, paneles
de «Hoy», banda de cabecera de tabla), `textSecondary` `#BCC3CA` y `textPrimary` `#ECEEF0`. Los
grises de trazo (`line`, `controlRoomNormal`) se obtienen mezclando esos neutros, no se eligen a
mano. Los valores viven en `@vega/ui-tokens`; aquí solo se nombran.

### 2.1 Sala de control (ISA-101, alto rendimiento; solo en `/sala-de-control`)
- Fondo de pantalla: gris neutro medio-oscuro, no negro puro (`surface`; paneles en `raised`).
- Equipos en estado normal: grises de distinta luminancia. **El color se gana** con un estado
  anormal o con información que lo requiera.
- Alarmas (ISA-18.2): prioridad 1 rojo, 2 ámbar, 3 amarillo, 4 cian/azul. Siempre con forma o
  texto redundante (no solo color: accesibilidad).
- Contraste mínimo WCAG AA para texto; AAA para valores de proceso.

### 2.2 Niveles de tensión (escena 3D, unifilar y capas)
Un único código en todo el proyecto, definido en `packages/ui-tokens`:

| Nivel | Uso |
|---|---|
| DC 1500 V | strings, cajas de nivel, lado DC de inversores y PCS |
| BT AC (690/800 V) | salida de inversor y PCS |
| MT 30 kV | colectora, celdas, skids |
| AT 220 kV | trafo principal (lado AT), AIS, línea, POI |
| Control/comunicaciones | PPC, EMS, BMS, fibra |

Paleta desaturada y distinguible para daltonismo (validar con simulador deuteranopía/protanopía).
Los colores definitivos se fijan en un ADR con muestras; no se improvisan en componentes.

### 2.3 Escena
- Colores de materiales por medición o referencia (albedo de suelo de dehesa/secano extremeño,
  vidrio solar con AR, acero galvanizado, contenedor RAL estándar). Nada saturado.
- La paleta de capas eléctricas se superpone sobre la escena solo cuando el usuario la activa.

### 2.4 Acento «batería» (solo en el recorrido, ADR 0032)
`#88C888` (`color.battery` en `@vega/ui-tokens`) marca en la gráfica y, más adelante, en el flujo 3D lo que
hace la batería. El sol es gris (`controlRoomNormal`). No se usa en «Hoy», donde manda ISA-101. Nunca va solo: el carril tiene
rótulo y el sentido (guarda o entrega) lo da el lado del cero.

## 3. Tipografía
- **Una sola familia: Archivo** (variable, ejes de peso y de anchura; OFL, autoalojada; ADR 0021).
  La **anchura es la jerarquía**, como en la carátula de un instrumento de medida:
  - lecturas (valores de proceso, cifras de capítulo): anchura 112,5, peso 500, cifras tabulares;
  - texto: anchura 100, peso 400;
  - rótulos, unidades e identificadores: anchura 87,5, peso 500, en caja normal.
- Sin monoespaciada: las cifras tabulares de Archivo alinean las columnas.
- Cifras tabulares (`font-variant-numeric: tabular-nums`) en todo valor que cambie.
- Cinco tamaños (ADR 0034): 12 rótulos y controles · 15 texto y lecturas · 18 títulos de sección ·
  24 títulos de página · 32 la cifra protagonista de la vista (una por vista). Sin tamaños
  intermedios ni literales, tampoco en el unifilar.
- Dos pesos: 400 y 500. La negrita no existe; el énfasis en prosa es 500.
- Medida: los párrafos de las páginas de lectura miden unos 66 caracteres (`--measure-reading`).
- Formato de magnitudes centralizado en `packages/units`: coma decimal en ES, punto en EN; espacio
  fino entre número y unidad (`120 MW`); decimales por magnitud (MW 1, pu 3, Hz 3, °C 1, % 0).
- Siglas técnicas en versalita o mayúscula con tracking leve; nunca en negrita gritona.

## 4. Composición
- **Bisel, no tarjetas** (ADR 0021): la barra superior, el panel del capítulo y la barra inferior
  son superficies opacas de grafito pegadas al borde de la ventana, sin contorno ni esquinas
  redondeadas, que enmarcan la escena como el bisel de un instrumento. Se separan de la escena y
  entre sí por luminancia, no por líneas.
- Selectores (vista, comparador, red): pista de grafito; la opción activa lleva texto primario y
  una regla inferior de 2 px, como el índice de un selector rotativo. Nada de contorno por botón.
- El panel de texto del recorrido es una columna de 400 px (360 px por debajo de 1366 px de ancho)
  de la barra superior a la inferior, con la navegación anclada abajo. La cámara encuadra el objeto
  del paso en el centro del área libre y lo nombra con una sola etiqueta, sin cifras.
- La barra inferior del recorrido mide como mucho 120 px en escritorio.
- En el recorrido hay un solo flujo de energía a la vez; las capas de tensión son de «Hoy».
- Rejilla de 4/8 px: todo margen, relleno y hueco es múltiplo de 4. En la escena y en los
  capítulos, mucho aire. **El espacio separa, no las líneas**: fuera de «Hoy» no hay filetes entre
  bloques ni rejilla en las tablas (fila con 8 px de relleno y banda de cabecera `raised`). En la
  sala de control, densidad ordenada como un plano: una sola línea fina (`--hairline`) en vez de
  cajas.
- Cada valor se muestra con su contexto: límite, consigna o rango (barra de rango fina, no gauge
  circular decorativo).
- Tres destinos (planta, sala de control, cómo está hecho), sin menús anidados ni modales para
  información principal (PRODUCT §4).
- La escena 3D y el HMI conviven: el 3D no tapa datos; el panel no tapa la escena más del 35 %.

### 4.1 Estados interactivos
Cada botón, pestaña y enlace usa cinco estados uniformes construidos únicamente con los cinco neutros de `@vega/ui-tokens` (sin bordes ni colores añadidos):
- **Reposo:** superficie base (`bg` o `surface`) con texto primario o secundario (`textPrimary` / `textSecondary`).
- **Hover (`:hover:not(:disabled)`):** sube un escalón de luminancia (`raised`) en botones/pestañas o pasa a `textPrimary` en enlaces de texto.
- **Foco de teclado (`:focus-visible`):** perfil de `1 px solid var(--color-text)` (`-1 px` interior en selectores y botones de bisel; `2 px` exterior en enlaces e ítems en línea).
- **Pulsado (`:active:not(:disabled)`):** baja a `bg` (o `surface` con opacidad `0,84` en botones sobre `bg`; opacidad `0,78` en CTA y enlaces) para devolver respuesta táctil inmediata.
- **Deshabilitado (`:disabled`):** opacidad reducida (`0,36`–`0,40`) y `cursor: not-allowed`, sin efecto en hover ni pulsado.

En móvil (`≤ 767 px`, PRODUCT §9), todo control interactivo responde en `44 px` de altura como mínimo, también los enlaces sueltos, los plegables y la barra superior. Los que se ven más bajos conservan su tamaño y amplían solo la zona que responde. Quedan fuera las palabras del glosario y las referencias dentro de una frase, una tabla o una lista, que se leen como texto. Con colores forzados por el sistema, la opción elegida toma el color de resalte del lector y las gráficas conservan su paleta sobre fondo oscuro.

## 5. Movimiento
- UI: 120–200 ms, ease-out, solo para cambios de estado o de vista.
- Cámara: trayectorias suaves (Bezier/Catmull-Rom), velocidad angular limitada, sin rebote ni
  zoom brusco; respeta `prefers-reduced-motion` (cortes en lugar de vuelos).
- Animaciones de proceso (flujos de potencia, rotación de seguidores) a velocidad proporcional a
  la magnitud real o al factor de tiempo declarado en pantalla (“×60”).

## 6. Escena 3D: dirección de arte
- Fotorrealismo técnico, no publicitario: luz de un día concreto, a una hora concreta, en 38,9° N.
- **Tono A (2026-12-17, elegido por el autor frente al tono claro de la ADR 0027):** colores reales
  apagados. Materiales con un 55 % de la saturación de partida, tierra seca más clara, y el vidrio
  de los módulos claro para que refleje el cielo en vez de leerse como un bloque azul oscuro. En
  escritorio, la columna del recorrido es un velo (90 % → 60 % de opacidad) y no un bloque opaco,
  para que la planta siga a la vista. Los valores viven en `sceneMaterial` y `sceneSoil` de
  `packages/ui-tokens`; los `.glb` se regeneran con `pnpm assets:build`.
- Modelado paramétrico por código (y Blender para piezas protagonistas) con dimensiones del registro; topología limpia, normales correctas,
  bisel en aristas visibles, UVs para texturas de detalle (rotulación técnica, rejillas, tornillería).
- Texturas KTX2 con mipmaps; materiales PBR (metallic/roughness) calibrados con referencias.
- Detalles que dan credibilidad: zanjas de cable, viales de zahorra, vallado perimetral, drenaje,
  cámaras CCTV, estación meteorológica con piranómetros, puesta a tierra visible, señalética.
- Prohibido: modelos de bancos de assets genéricos sin revisar escala, logos de fabricantes,
  objetos flotando, z-fighting, sombras sin contacto.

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
| ilustrativo | illustrative | Cifras o parámetros sin fuente primaria verificada (subrayado punteado en la interfaz y nota expresa en el anexo) |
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
| BESS | batería | battery | texto bajo el título del EMS y título de su curva |
| MPC | control predictivo | predictive control | nombre de la estrategia |
| POI | punto de conexión | grid connection | título de su curva |
| SoC | estado de carga | state of charge | título de su curva |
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
- Nombre en texto (wordmark) con Archivo expandida; sin logotipo ilustrado ni símbolo de sol o rayo.
- Una sola imagen de cabecera para redes: la planta al amanecer con los seguidores en backtracking,
  renderizada desde el propio visor (no una ilustración aparte).

## 10. Referencias para calibrar el criterio
- ANSI/ISA-101.01 (HMI), ANSI/ISA-18.2 (alarmas), IEC 60617 (símbolos), IEC 81346 (designación).
- “The High Performance HMI Handbook” (Hollifield et al.).
- Cartografía técnica y planos as-built de plantas FV (convenciones de capa y grosor de línea).
