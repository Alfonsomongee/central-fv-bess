# Diseño visual y de interacción

Objetivo: que cualquiera entienda la planta sin instrucciones, que un ingeniero de operación
reconozca la sala de control como suya y que un diseñador no encuentre nada genérico. Referencias:
documentales de divulgación bien hechos (para la escena y el relato), salas de control bien
diseñadas (solo para `/sala-de-control`) y planos de ingeniería (para el rigor de los datos).

La experiencia, las pantallas y el presupuesto de controles están en `docs/PRODUCT.md`; este
documento dice cómo se ven.

Dirección (ADR 0027, **propuesta**): una central que no existe, mostrada como una maqueta de
arquitectura sobre papel, con datos de un día real.

## 0. Simplicidad
- Lo primero que se diseña es qué **no** aparece. Cada elemento en pantalla justifica su sitio.
- Vista principal: máximo 5 controles persistentes y 5 valores numéricos (PRODUCT §3). Lo demás es
  contextual y desaparece al salir.
- Sin iconos sin texto salvo los universales (reproducir, cerrar, flechas). Sin tooltips para
  explicar botones: si un botón necesita explicación, sobra o está mal nombrado.
- Texto sobre la escena: una sola columna a la izquierda, ancho ≤ 38 caracteres en móvil y ≤ 46
  en escritorio, sobre un velo de papel para legibilidad (no una tarjeta). Es el único degradado.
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
| Token | Color | Uso |
|---|---|---|
| Papel | `#F4F3EF` | fondo de Recorrido y Método |
| Gris claro neutro | `#EBECEC` | fondo de Datos (sala de control) |
| Tinta | `#121416` | texto y valores de proceso (AAA) |
| Secundario | `#5F646A` | rótulos y contexto (AA) |
| Regla | `#D8D6D0` (`#D0D2D3` en Datos) | tablas y barra superior |

Sin color de acento. El color solo aparece en niveles de tensión, flujos de energía y estados
anormales de alarma. Lo oscuro queda donde el mundo es oscuro: la noche de la escena. Sin modo
oscuro global.

### 2.1 Datos como sala de control (ISA-101, alto rendimiento)
- Equipos en estado normal: tinta y grises. **El color se gana** con un estado anormal o con
  información que lo requiera.
- Alarmas (ISA-18.2): prioridad 1 rojo, 2 ámbar, 3 ocre, 4 cian/azul, ajustados a 3:1 sobre el
  gris claro. Siempre con forma y texto redundantes.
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
Los colores definitivos se fijan en un ADR con muestras (ADR 0027 para fondo claro); no se
improvisan en componentes.

### 2.3 Escena
- Arcilla y yeso mate en torno a `#ECEBE7`, con dos o tres variaciones de luminancia para separar
  suelo, módulos, equipos y acero. Nada saturado.
- Color solo en los flujos de energía y en las capas eléctricas cuando se activan.

## 3. Tipografía
- **Una sola familia: Archivo** (variable; OFL, autoalojada). El contraste de escala es la
  jerarquía.
- Escala en px: 13 / 15 / 17 / 21 / 28 / 44 / 72 en escritorio; 13 / 15 / 17 / 21 / 28 / 40 en
  móvil. Sin tamaños intermedios.
- Un único elemento de 72 px (40 en móvil) por pantalla: la frase o el número protagonista, peso
  600, anchura 112,5, tracking −0,02 em.
- Texto corrido a 17 px, interlineado 1,5, medida ≤ 60 caracteres.
- Rótulos en caja normal, nunca en mayúsculas con tracking. Sin monoespaciada.
- Cifras tabulares en todo valor que cambie.
- Formato de magnitudes centralizado en `packages/units`: coma decimal en ES, punto en EN; espacio
  fino entre número y unidad; decimales por magnitud (MW 1, pu 3, Hz 3, °C 1, % 0).

## 4. Composición
- **Sin bisel y sin tarjetas**: ni cajas, ni fondos tintados, ni sombras, ni radios. Se separa con
  aire. La regla de 1 px queda para tablas y para la barra superior al hacer scroll.
- Rejilla de 8 px. En escritorio, márgenes de 96 px y al menos 96 px entre secciones.
- Selectores: texto; la opción activa en tinta con una regla inferior de 2 px.
- Barra superior de 48 px, transparente sobre la escena. Nada fijo tapa contenido.
- Cada valor se muestra con su contexto: límite, consigna o rango.
- Sin «·» fuera de la sala de control. z-index solo desde la escala de tokens.

## 5. Movimiento
- UI: 160–240 ms, ease-out, solo para cambios de estado o de vista.
- En el recorrido, las transiciones de cámara van ligadas al scroll.
- Cámara: trayectorias suaves (Bezier/Catmull-Rom), velocidad angular limitada, sin rebote ni
  zoom brusco; respeta `prefers-reduced-motion` (cortes en lugar de vuelos, sin scroll ligado).
- Animaciones de proceso (flujos de potencia, rotación de seguidores) a velocidad proporcional a
  la magnitud real o al factor de tiempo declarado en pantalla (“×60”).

## 6. Escena 3D: dirección de arte
- **Maqueta de arquitectura**, no fotorrealismo: materiales mate, suelo claro, cielo casi blanco,
  sombras de contacto y oclusión ambiental suaves. Sin texturas fotográficas.
- La posición del sol sigue siendo la del día y la hora, en 38,9° N.
- Noche: la misma maqueta bajo luz azul grisácea, sin estrellas ni efectos.
- Cámara: pocos vuelos y planos fijos bien compuestos, como fotos de producto; horizonte bajo y
  mucho aire.
- Modelado paramétrico por código con dimensiones del registro; topología limpia, normales
  correctas, bisel en aristas visibles.
- Prohibido: modelos de bancos de assets sin revisar escala, logos de fabricantes, objetos flotando,
  z-fighting, sombras sin contacto.

## 7. Texto e idioma
- ES y EN con la misma calidad; no traducción automática sin revisión.
- Registro técnico sobrio. Verbos concretos: “limita”, “absorbe”, “inyecta”, “dispara”.
- Cada escenario: qué pasa, qué hace cada sistema, qué dice la norma, qué límites tiene el modelo.
- Glosario heredado de la v0 (71 términos) revisado término a término.

## 8. Accesibilidad
- Las marcas de capítulo son botones con nombre accesible y zona táctil de al menos 24 px.
- Navegación completa por teclado en HMI (foco visible, orden lógico); la escena 3D tiene
  alternativa: directorio de equipos navegable con la misma ficha técnica.
- Tablas de valores con marcado semántico para lectores de pantalla.
- Ningún estado comunicado solo por color (forma, texto o patrón redundante).
- `prefers-reduced-motion` y `prefers-contrast` respetados.

## 9. Identidad
- Nombre en texto (wordmark) con Archivo expandida; sin logotipo ilustrado ni símbolo de sol o rayo.
- Una sola imagen de cabecera para redes: la maqueta al amanecer con los seguidores en backtracking,
  renderizada desde el propio visor (no una ilustración aparte).

## 10. Referencias para calibrar el criterio
- ANSI/ISA-101.01 (HMI), ANSI/ISA-18.2 (alarmas), IEC 60617 (símbolos), IEC 81346 (designación).
- “The High Performance HMI Handbook” (Hollifield et al.).
- Cartografía técnica y planos as-built de plantas FV (convenciones de capa y grosor de línea).
