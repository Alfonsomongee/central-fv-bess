# ADR 0009 — Colores por nivel de tensión

- Estado: aceptada (el autor la aprueba en la conversación del 2026-12-08, «Approve all three»).
- Fecha: 2026-12-08

## Contexto
DESIGN §2.2 pide un único código de color por nivel de tensión para la escena 3D, el unifilar y la
leyenda de capas, definido en `packages/ui-tokens`, desaturado, distinguible para daltonismo y
fijado en un ADR con muestras antes de que un componente lo use. W2-1 dejó los tokens neutros y
aplazó estos colores a este ADR.

Condiciones de partida:
- Se dibujan sobre la escena (fondo `sceneBg` `#2A2F33`) y sobre la sala de control (`#1E2226`).
- Son elementos gráficos, no texto: WCAG 2.2 §1.4.11 pide un contraste de 3:1 con lo que los rodea.
- Hay cinco niveles; con cinco tonos, algún par se acerca bajo protanopía o deuteranopía si todos
  tienen la misma luminosidad. La separación tiene que venir también de la luminosidad.

## Decisión

### Paleta
| Nivel | Token | Color | Contraste con `sceneBg` |
|---|---|---|---|
| DC 1500 V | `voltageLevel.dc1500` | `#E9BB7C` | 7,64:1 |
| BT AC (690/800 V) | `voltageLevel.lvAc` | `#828037` | 3,28:1 |
| MT 30 kV | `voltageLevel.mv30` | `#82B3E5` | 6,14:1 |
| AT 220 kV | `voltageLevel.hv220` | `#C68F8A` | 4,96:1 |
| Control y comunicaciones | `voltageLevel.control` | `#83E5EB` | 9,26:1 |

Muestras con visión normal y simulada: [`assets/0009-muestras-tension.svg`](assets/0009-muestras-tension.svg).

### Cómo se eligió
- Búsqueda aleatoria en OKLab (Ottosson, 2020) con croma entre 0,06 y 0,10, que es desaturado frente
  a los colores de interfaz habituales (0,15–0,25). La luminosidad L varía entre 0,58 y 0,90 y cada
  nivel tiene un intervalo de tono que conserva una asociación reconocible: DC ámbar, BT oliva,
  MT azul, AT rosa teja, control cian.
- Restricción: contraste ≥ 3:1 con `sceneBg`. Objetivo: maximizar la distancia mínima entre dos
  colores cualesquiera, con visión normal y con protanopía, deuteranopía y tritanopía simuladas.
- La simulación usa las matrices de Machado, Oliveira y Fernandes (2009), severidad 1,0, aplicadas
  en sRGB lineal.

| Visión | Distancia OKLab mínima entre dos niveles |
|---|---|
| Normal | 0,136 |
| Protanopía | 0,120 |
| Deuteranopía | 0,126 |
| Tritanopía | 0,119 |

Una diferencia apenas perceptible en OKLab ronda 0,02 (el umbral que usa Color.js para
`deltaEOK`). El umbral del test es **0,10**, cinco veces esa cifra.

### Reglas de uso
- **El color nunca va solo.** En el unifilar, cada nivel lleva también su etiqueta de tensión; en
  la leyenda de capas, el nombre del nivel. La redundancia de DESIGN §2.1 vale también aquí.
- La capa eléctrica solo se superpone a la escena cuando el usuario la activa (DESIGN §2.3). Los
  materiales de la escena no usan estos colores.
- Ningún componente define colores de tensión propios. Solo se leen de `voltageLevel`.

### Verificación
`packages/ui-tokens/src/index.test.ts` comprueba en cada `pnpm check`:
- el contraste de cada color con `sceneBg` (≥ 3:1);
- la distancia OKLab mínima entre pares (≥ 0,10) con visión normal y con las tres simulaciones.

Si alguien cambia un color y rompe una de las dos condiciones, el test falla con el par que falla.
Se comprobó que el test falla con la primera paleta candidata, cuyo violeta de control era
`#9C86C9`: MT y control quedaban a 0,084 con deuteranopía.

## Consecuencias
- W2-6 (escena) y el unifilar de la sala de control usan estos tokens.
- El BT AC oliva es el color más oscuro (3,28:1). Si sobre el terreno de la escena se pierde, se
  sube su luminosidad y se repite la búsqueda; no se elige otro tono a mano.
- Las alarmas ISA-18.2 (DESIGN §2.1) tienen su propia paleta y no se mezclan con esta.

## Alternativas descartadas
- **Okabe–Ito sin modificar**: es seguro para daltonismo, pero saturado y pensado para gráficos
  sobre fondo claro.
- **Convención de colores de algún operador o norma de cableado**: no hay una que cubra los cinco
  niveles a la vez, y ninguna está pensada para fondo oscuro.
