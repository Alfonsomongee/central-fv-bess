# ADR 0021 — Lenguaje visual de instrumento: Archivo y bisel

- Estado: sustituida por la ADR 0046 (2026-12-24), salvo la familia Archivo y el nombre en texto; aceptada el 2026-12-12
- Contexto: DESIGN §1, §3, §4 y §9; ADR 0012 (presupuesto de fuentes)

## Contexto

El autor pidió una interfaz «más estética, sobria, digital, tecnológica» y dijo que la actual
parecía hecha por plantilla. La revisión de las pantallas lo confirma; el problema no son los
colores, que ya eran sobrios, sino la gramática:

- IBM Plex Sans + IBM Plex Mono es la pareja por defecto de casi cualquier interfaz «técnica».
- Cada bloque es una caja gris con contorno de 1 px, del mismo radio y con el mismo peso visual.
- La monoespaciada se usa para cualquier cifra o rótulo pequeño.
- Los metadatos se unen con «·» («3 · Mediodía», «Vega del Guadiana · planta ficticia»).

## Decisión

1. **Tipografía: Archivo** (Omnibus-Type, OFL-1.1), variable, con ejes de peso y de anchura,
   autoalojada con `@fontsource-variable/archivo`. Sustituye a las dos familias Plex. La anchura
   pasa a ser la jerarquía:
   - las lecturas van expandidas, como en la carátula de un analizador de redes;
   - el texto va a anchura normal;
   - los rótulos van condensados.

   Un solo fichero `woff2` (subconjunto latino, ejes de peso y anchura) de 88 kB entra en el
   presupuesto de 120 kB de ADR 0012; las dos Plex sumaban 98 kB.
2. **Bisel en vez de tarjetas.** La barra superior, el panel del capítulo y la barra inferior son
   superficies opacas de grafito pegadas al borde de la ventana. Se distinguen de la escena por
   luminancia y no llevan contorno.
3. **Selectores con índice.** La opción activa se marca con texto primario y una regla inferior
   de 2 px, no con un contorno por botón.
4. **Sin «·» en la interfaz del relato.** Los metadatos se separan con espacio y con un cambio de
   anchura o de luminancia. La sala de control conserva sus rótulos de plano (ISA-101), donde el
   separador es convención.
5. **Sin color de acento.** El color se sigue ganando con estado o información (DESIGN §2.1).

## Consecuencias

- Las capturas de referencia de la regresión visual cambian todas y se regeneran.
- `fontFamily.mono` desaparece de `@vega/ui-tokens`. Las gráficas de uPlot usan `fontFamily.data`,
  que es la misma familia, con la anchura expandida aplicada por CSS donde el lienzo no la admite.
- Dependencia nueva (`@fontsource-variable/archivo`) en lugar de `@fontsource/ibm-plex-sans` y
  `@fontsource/ibm-plex-mono`, por la regla de dependencias de `CLAUDE.md`.
