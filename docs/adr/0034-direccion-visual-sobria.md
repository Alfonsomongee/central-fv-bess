# ADR 0034 — Dirección visual: cinco neutros, cinco tamaños, aire en vez de bordes

- Estado: **propuesta** (2026-12-16). La decide el autor al revisar el PR; hasta entonces no se
  fusiona.
- Sustituida por: ADR 0046 (2026-12-24)
- Fecha: 2026-12-16
- Origen: encargo «Trazabilidad de fuentes y revisión estética», fase 3. Medidas de partida en
  `docs/AUDIT_TRAZABILIDAD_Y_ESTILO.md` §2, tomadas con `scripts/audit/audit_style.mjs`.
- Toca: `packages/ui-tokens`, `apps/web/src/global.css` y `docs/DESIGN.md` §2–§4. No toca el
  modelo físico, los datos ni el convenio de signos.
- Relación con otras ADR: **parte de la ADR 0021** (lenguaje de instrumento, tono oscuro) y la
  concreta. **No sustituye a la ADR 0027** («Maqueta»: tono claro, escena de arcilla, tres
  destinos), que sigue abierta en el PR #71. Las dos son alternativas y decide el autor. Si aprueba
  la 0027, esta ADR se reescribe sobre ella: las reglas de §2–§5 valen para cualquier tono.

## Contexto
La auditoría midió que el color ya está contenido: saturación media 0,12 y ningún color sin
función. Lo que da aire de «hecho por un agente» es otra cosa:

1. **Todo a 12–13 px y con borde.** 12 px es el 90 % de los textos. «Cómo está hecho» tiene 1.779
   elementos con borde y «El año» 108, porque las tablas llevan rejilla completa.
2. **Medidas de compromiso que la guía no recoge:**
   - tamaños de 13,5 y 14 px escritos a mano;
   - pesos 600 junto a 400 y 500;
   - anchura de lectura de 112,5 %, mientras DESIGN dice 125;
   - 130 márgenes fuera de la rejilla (1, 2, 3, 5, 6, 7, 10, 14 y 22 px).
3. **Grises casi iguales.** `frame`, `slab`, `controlRoomBg`, `raised` y `controlRoomSurface`
   difieren menos de un 3 % en luminancia. Al no distinguirse, piden un borde para separarse.
4. **Texto largo a ancho completo.** Las páginas de lectura van a ~100 caracteres por línea
   (mediana de 92 a 99).

## Decisión

### 1. Paleta: cinco neutros y un acento
| Token | Valor | Uso |
|---|---|---|
| `color.bg` | `#15191C` | bisel (barras superior e inferior), fondo de los campos y de las pistas de selector |
| `color.surface` | `#1E2328` | panel del recorrido, fondo de «Hoy», «El año» y «Cómo está hecho» |
| `color.raised` | `#2A3036` | opción pulsada, paneles de la sala de control, cabecera de tabla |
| `color.textSecondary` | `#BCC3CA` | rótulos, unidades, texto secundario |
| `color.textPrimary` | `#ECEEF0` | texto y lecturas |
| `color.battery` | `#88C888` | el único acento, solo en el recorrido (ADR 0032) |

- **Pasos de luminancia más grandes**: 1,12 de `bg` a `surface` y 1,19 de `surface` a `raised`,
  frente a 1,08 y 1,11 antes. Las superficies se separan solas, sin borde.
- **Contraste**: el texto secundario queda en 7,5:1 o más sobre cualquier superficie (AAA) y el
  primario en 11,5:1 o más. Un test lo comprueba.
- **Grises de trazo derivados, no elegidos.** `line` (ejes, marcas, reglas) y `controlRoomNormal`
  (equipo en estado normal, ISA-101) se calculan en `@vega/ui-tokens` mezclando dos neutros.
  `veil` y los rellenos de las gráficas son neutros con transparencia. No hay ningún gris más que
  elegir a mano.
- **Paletas funcionales fuera de este cupo**, cada una con su propia decisión:
  - las alarmas ISA-18.2, solo en «Hoy» (DESIGN §2.1);
  - los niveles de tensión (ADR 0009);
  - los materiales y el cielo de la escena (DESIGN §2.3).
- **Se retiran** `frame`, `slab`, `controlRoomBg`, `controlRoomSurface` y `sceneBg`. Las
  superficies pasan a `bg`, `surface` o `raised`, y la escena arranca sobre `bg`. De las tres
  reglas de CSS (`--hairline-subtle`, `--hairline` y `--hairline-strong`) queda solo `--hairline`.

### 2. Tipografía: cinco tamaños, dos pesos, cifras tabulares
- **Tamaños**: 12 / 15 / 18 / 24 / 32 px. Sale el 13 y entra el 32, que ya existía como
  `display` fuera de la guía. Cada uso tiene su sitio:
  - 12: rótulos, unidades, pestañas y botones;
  - 15: texto de lectura y lecturas secundarias;
  - 18: títulos de sección y de paso;
  - 24: título de página;
  - 32: **la cifra protagonista**, una por vista.
- **Pesos**: 400 para el texto y 500 para rótulos, lecturas y énfasis. El 600 desaparece.
- **Anchuras**: 87,5 / 100 / 112,5 %. DESIGN §3 decía 125 para las lecturas, pero la web usa 112,5
  desde la ADR 0021. Se corrige DESIGN; el 125 nunca se probó en la barra inferior de 120 px.
- **Cifras tabulares** (`tabular-nums`) en todo valor que cambie, como ya pedía DESIGN.
- **Medida de lectura**: unos 66 caracteres en párrafos y listas de las páginas de lectura (`--measure-reading`, 56ch: `ch` es el ancho del «0», más ancho que la letra media del español).
  Las tablas pueden ocupar más ancho; el texto no. La columna del recorrido sigue en 46 caracteres
  (DESIGN §0).
- Los tamaños del unifilar SVG (13,5 y 14 unidades) pasan a la escala: 12 y 15.

### 3. Rejilla y separación
- **Rejilla de 4/8 px** para márgenes, rellenos y huecos. El 4 es medio paso. Los trazos de 1–2 px
  no son espaciado.
- **Aire en vez de bordes.** Las tablas no llevan rejilla. Las filas se separan con 8 px de
  relleno, y la cabecera es una banda `raised` fija. Las secciones se separan por espacio, no por
  reglas.
- **Excepción**: la sala de control («Hoy») conserva sus reglas finas, porque ISA-101 las pide en
  lugar de cajas (DESIGN §4).

### 4. Una cifra protagonista por vista
- Recorrido: la cifra del paso a 32 px. Las lecturas de la barra inferior quedan a 15 px.
- «El año»: la cifra de lo que añade la batería, ya a 32 px.
- «Hoy»: la cifra del EMS, ya a 32 px.
- «Cómo está hecho» no tiene cifra protagonista: es una página de lectura.

### 5. Escena y movimiento
- **Escena**: no se toca su paleta. La auditoría midió una saturación media de 0,20 en los 17
  colores literales, ningún color puro y mapeo tonal ACES. Lo único que cambia es que la escena
  arranca sobre `bg` en vez de `sceneBg`. Un test de `@vega/ui-tokens` fija un tope de saturación
  para los materiales.
- **Movimiento**: `prefers-reduced-motion` ya anula transiciones y animaciones en CSS, y la cámara
  corta en vez de volar (`storyStore`). Se mantiene sin cambios.

## Medidas antes y después
Mismo script (`node scripts/audit/audit_style.mjs`) sobre la compilación de producción servida con
`vite preview`, antes (commit `b7ca39d`) y después de este cambio. Detalle por vista en
`scripts/audit/out/style.json`.

| Vista | Colores | Tamaños | Pesos | Espaciados fuera de 4 px | Bordes | Línea (mediana/máx) | Contraste < AA |
|---|---|---|---|---|---|---|---|
| paso1@desktop | 6 → 6 | 5 → 4 | 3 → 2 | 7 → 1 | 12 → 4 | — → — | 0 → 0 |
| hoy@desktop | 12 → 11 | 4 → 3 | 3 → 2 | 9 → 1 | 76 → 75 | 99/115 → 99/115 | 0 → 0 |
| el-ano@desktop | 9 → 7 | 6 → 5 | 3 → 2 | 7 → 2 | 108 → 9 | 75/97 → 66/97 | 0 → 0 |
| como-esta-hecho@desktop | 8 → 6 | 5 → 4 | 4 → 2 | 7 → 2 | 1779 → 10 | 92/115 → 60/73 | 0 → 0 |
| paso2@mobile | 6 → 6 | 4 → 3 | 3 → 2 | 6 → 0 | 9 → 3 | — → — | 0 → 0 |
| como-esta-hecho@mobile | 8 → 6 | 5 → 4 | 4 → 2 | 4 → 0 | 1779 → 10 | 50/64 → 42/52 | 0 → 0 |

- «Hoy» conserva sus filetes (ISA-101) y sus líneas largas: son tablas y rótulos de proceso, no
  prosa.
- Rendimiento (`pnpm --filter @vega/web test:fps`, escritorio, Intel integrada): reproducción 60 FPS
  antes y después; vuelos de cámara 55,6–55,7 FPS antes y después, por un tirón de 383 ms en el
  paso 3→4 que ya existía. El objetivo de 59 FPS en los vuelos no se cumple, y no es por este
  cambio.

## Consecuencias
- Cambian las capturas de referencia de casi todas las vistas. Se regeneran con el flujo
  `update-visual-snapshots`, no en local.
- La sala de control cambia muy poco: su fondo pasa de `#1E2226` a `#1E2328` y sus paneles de
  `#252A30` a `#2A3036`.
- El cuerpo del recorrido en móvil sube de 13 a 15 px. Ocupa más alto, pero el panel ya tiene
  desplazamiento propio.
- La medida antes/después de la fase 3 está en el HANDOFF y en el PR, tomada con el mismo script
  sobre la build de producción.

## Alternativas descartadas
- **Seis neutros: un gris de trazo elegido aparte.** Se descarta porque vuelve a abrir la puerta a
  grises casi iguales. Derivarlo de dos neutros lo ata a ellos.
- **Mantener el 13 px como texto de lectura.** Se descarta: es la causa de la jerarquía plana
  medida.
- **Subir las lecturas a anchura 125 como decía DESIGN.** Se descarta sin una prueba en la barra
  inferior; se corrige DESIGN a lo que funciona.

## Decisiones que quedan al autor
1. Elegir entre esta ADR (tono oscuro, ADR 0021) y la ADR 0027 (tono claro, PR #71).
2. Aceptar los cinco tamaños (12/15/18/24/32), con el 13 fuera.
