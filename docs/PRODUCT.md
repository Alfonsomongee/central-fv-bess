# Producto — qué se lanza y cómo se usa

Documento cerrado antes de programar. Si una tarea añade un control, una pantalla o una función que
no está aquí, **no se hace** sin cambiar antes este documento (con ADR si cambia la experiencia).

## 1. La promesa
Una central FV + BESS de 162 MWp y 96 MW / 384 MWh que **se puede recorrer como si existiera**, un
día real de mercado, con la física calculada y cada número con su fuente.

En 60 segundos, alguien que no es ingeniero entiende qué hace la planta durante un día y por qué
importa la batería. En 5 minutos, un ingeniero encuentra el modelo, la validación y la fuente de
cualquier cifra.

## 2. Para quién
| Público | Llega desde | Qué necesita | Cómo lo cubre el producto |
|---|---|---|---|
| Red de LinkedIn general | Post con vídeo, móvil, navegador interno de LinkedIn | Entenderlo sin leer | Intro de cine + capítulos con una idea cada uno |
| Ingenieros del sector (red, BESS, FV) | Post o comentario, escritorio | Rigor, fuentes, límites del modelo | Ficha de equipo, sala de control, "Cómo está hecho" |
| Reclutadores técnicos | Perfil del autor | Ver nivel y criterio | Todo lo anterior + repo público y devlog |

## 3. Principios de experiencia (no negociables)
1. **Una idea por pantalla.** Cada capítulo cuenta una cosa, con un número protagonista.
2. **Presupuesto de controles: 5 en la vista principal**, nunca más: reproducir/línea de tiempo,
   capítulo anterior/siguiente, Escena ↔ Sala de control, idioma, "Cómo está hecho".
   Todo lo demás aparece **solo cuando hace falta** (al seleccionar un equipo, al entrar en un
   capítulo) y desaparece al salir. El único control contextual de capítulo es el comparador
   «Con batería / Sin batería» de los capítulos 3 y 5 (§5).
3. **La escena es la interfaz.** Se navega tocando la planta, no menús. Cada capítulo mueve la
   cámara, el tiempo y las capas por el usuario; nadie tiene que buscar el botón de "capa MT".
4. **Siempre se sabe dónde se está y cómo volver.** Título del capítulo visible, una flecha atrás,
   tecla Esc cierra lo abierto. Ningún estado sin salida.
5. **Profundidad bajo demanda.** Tres niveles: capítulo (todos) → ficha del equipo (curiosos) →
   "Cómo está hecho" (ingenieros). Nunca los tres a la vez.
6. **Calma visual.** Mucho aire, una sola columna de texto, máximo 5 valores numéricos a la vista
   en la escena. La densidad de la sala de control vive solo en la sala de control.
7. **Todo estado se puede compartir.** La URL refleja capítulo, hora y equipo seleccionado.
8. **Móvil de primera.** La mayoría del público llega desde la app de LinkedIn.

## 4. Arquitectura de información
```
/                     La planta, ahora (ADR 0015): el run de hoy a la hora real de Mérida, con
                      «En directo», los 5 valores, su procedencia y dos salidas («Entrar en la
                      planta» y «Ver el día de hoy en la sala de control»). Sin run de hoy válido:
                      intro de cine del día extremo (≈20 s; se queda hasta «Entrar en la planta»)
/planta               Vista principal: escena 3D + capítulos + línea de tiempo
/planta?cap=3&t=13:15&eq=BESS-B07      estado compartible (capítulo, hora local, equipo)
/sala-de-control      Pantalla de operación del mismo día (una sola pantalla)
/sala-de-control?day=observed|today|scheduled   ayer, hoy en curso o mañana (ADR 0014, 0015)
/como-esta-hecho      Metodología, validación, fuentes, límites, repo
/un-ano               Un año real de la planta, a nivel de energía (ADR 0020)
/en/...               Mismas rutas en inglés
```
Tres destinos en la barra superior, no más. `/un-ano` no ocupa un control: se llega desde el
balance del capítulo 5 y desde `/como-esta-hecho`. Sin menú hamburguesa, sin barra lateral permanente, sin pestañas anidadas.

## 5. Vista principal (`/planta`)

```
┌──────────────────────────────────────────────────────────────────────────┐
│ Vega del Guadiana · planta ficticia            Escena|Sala   ES/EN   ⓘ  │  ← barra fina, 40 px
│                                                                          │
│  3 · Mediodía                                                            │
│  La FV podría dar 151 MW; el acceso                                      │
│  admite 120. La batería absorbe 31 MW                [ escena 3D         │
│  en vez de tirarlos.                                   a pantalla        │
│                                                        completa ]        │
│  ┌──────────┐                                                            │
│  │ 31 MW    │  ← número protagonista del capítulo                        │
│  └──────────┘                                                            │
│                                                                          │
│  FV 151 MW   BESS −31 MW · 42 %   POI 120 / 120 MW   −2 €/MWh   13:15    │  ← 5 valores
│  ◀  ▶ ───────────────●──────────────────────────────── 00:00 … 24:00  ▷   │  ← tiempo + capítulos
└──────────────────────────────────────────────────────────────────────────┘
```
(Las cifras del esquema son ilustrativas del formato; las reales salen del run.)

- **Línea de tiempo**: un día real a 15 min. Las marcas de los capítulos están sobre ella. Arrastrar
  mueve el sol, los seguidores, los flujos y los valores. Reproducir avanza a ×600 (24 h en 2,4 min).
- **Capítulos**: ◀ ▶ o teclas ← →, o desplazamiento vertical en móvil. Al entrar, cámara y tiempo
  se animan (≤ 1,5 s) y las capas necesarias se encienden solas.
- **Selección de equipo**: tocar un equipo lo resalta y abre una **ficha** a la derecha (en móvil,
  hoja inferior): nombre, qué hace en una frase, 3–5 datos con unidad y fuente (icono discreto que
  lleva al registro), su valor ahora mismo y una mini-tendencia del día. Esc o tocar fuera la cierra.
- **Términos técnicos** (SoC, GFM, POI…): subrayado sólido sutil la primera vez (distinto del
  punteado reservado a valores ilustrativos); al tocarlo, definición de una línea. No hay botón de
  glosario.
- **Comparador contrafactual** (solo capítulos 3 y 5): un conmutador de dos opciones, «Con batería»
  y «Sin batería (contrafactual)», bajo el texto del capítulo. «Sin batería» cambia el texto, el
  número protagonista, los valores y los flujos 3D al escenario contrafactual del run (misma planta y
  red, batería fuera de servicio, recorte total con precio ≤ 0 €/MWh), y lo dice en el propio texto.
  No es un control persistente: no aparece en los demás capítulos, se desactiva al cambiar de
  capítulo o reproducir, y la URL lo recoge (`&cf=1`).
- **Disclaimer** "Planta ficticia" siempre visible en la barra superior, en texto, sin modal.

## 6. Capítulos del lanzamiento (un día real + un evento)
| # | Capítulo | Qué se ve | Número protagonista |
|---|---|---|---|
| 0 | Intro | Vuelo al amanecer sobre la planta, seguidores girando | — |
| 1 | Antes del amanecer | Planta parada, batería en reserva | SoC inicial |
| 2 | Amanecer | Backtracking, la producción sube | MW a la hora de salida del sol + 2 h |
| 3 | Mediodía | FV por encima del acceso; la batería carga en vez de recortar; precio bajo o negativo. Comparador: sin batería se recorta toda la FV | MW que absorbe el BESS (sin batería: MW recortados) |
| 4 | Atardecer | La batería descarga cuando el precio sube | €/MWh capturado frente al de mediodía |
| 5 | El balance | Energía del día, recorte evitado, ciclos, ingresos. Comparador: energía, recorte e ingresos del día sin batería | MWh desplazados (sin batería: MWh recortados) |
| 6 | El evento | Pérdida de generación en el sistema: respuesta grid-forming frente a grid-following, a cámara lenta; control contextual «Red fuerte / Red débil» (SCR del registro, ADR 0019) | RoCoF o nadir con y sin GFM; tensión mínima en el POI |
| → | Cómo está hecho | Enlace a la página de metodología | — |

El **día** se elige con criterio publicado, no a dedo: un día despejado de primavera de 2026 en
Mérida con precio diario ≤ 0 €/MWh en al menos 4 h centrales y el mayor diferencial tarde−mediodía
de ese periodo (lo selecciona un script con datos de OMIE y meteorología; ver OPEN_QUESTIONS).

## 7. Sala de control (`/sala-de-control`)
Una sola pantalla para quien quiera ver "lo de verdad", sincronizada con la misma línea de tiempo:
- Unifilar simplificado (POI, trafo, barras de 30 kV, 4 grupos FV, 4 grupos BESS) con flujos.
- 4 tendencias del día: P en POI (con la serie contrafactual sin batería en trazo discontinuo y
  etiquetada), FV vs disponible, P y SoC del BESS, precio.
- Lista de eventos del día (consignas del PPC, límites alcanzados).
- Selector «Día» (ADR 0014, ADR 0015): el día extremo del relato, **ayer** con irradiancia
  observada por satélite, **hoy, en curso** (satélite hasta la última hora publicada y previsión
  después; se abre en el cuarto de hora actual) o **mañana** como programa con previsión y precios
  OMIE ya publicados. Se recalculan cada hora; una nota dice qué es observación, qué es modelo y qué es previsión. Si no hay día
  real válido, se muestra el día extremo y se dice. El relato de `/planta` no cambia de día.
- En los días reales, una quinta tendencia (ADR 0016): demanda peninsular real y prevista de Red
  Eléctrica (REData), leída por el navegador, con la parte que cubriría la planta y la fuente con
  su hora de consulta.
Estilo ISA-101: gris, el color solo para lo anormal. Sin submenús ni pantallas de detalle en el
lanzamiento.

## 8. Cómo está hecho (`/como-esta-hecho`)
Página de lectura, una columna: qué es y qué no es, diseño de la planta y por qué (ADR resumidas),
modelos y herramientas, resultados de validación (de MODEL_CARD), límites, fuentes, repo y devlog.
Es la página que un ingeniero escéptico abre: tiene que resistir.

## 9. Móvil
- Escena 3D con calidad reducida (LOD agresivo, sin AO, sombras simplificadas) si el dispositivo lo
  aguanta; prueba de rendimiento en los 2 primeros segundos.
- Si no lo aguanta o WebGL falla: **vídeo del día** renderizado desde la propia app, con los mismos
  capítulos y textos encima. Nunca pantalla en blanco ni aviso de "usa un ordenador".
- Capítulos con desplazamiento vertical; ficha como hoja inferior; controles a la altura del pulgar.

## 10. Lanzamiento
- **Vídeo para el post**: 45–60 s, 4:5 (1080 × 1350), renderizado fotograma a fotograma desde la
  app (determinista), con subtítulos incrustados; sin música obligatoria.
- **Imagen para enlaces** (Open Graph) 1200 × 627 desde el visor.
- **Post**: hallazgo técnico en la primera línea, enlace a la web, enlace al repo, disclaimer.
- **Después**: una actualización cada 2–3 semanas con algo nuevo y verificable (ver ROADMAP).

## 11. Fuera del lanzamiento
Modo en vivo segundo a segundo (los días reales diarios de la sala de control sí entran, ADR 0014), subestación vecina interactiva, protocolos industriales, escenarios de seguridad del BESS, comparador de configuraciones, modo VR. Entran como
actualizaciones, cada una con su capítulo nuevo o su página, respetando el presupuesto de controles.

## 12. Criterios de aceptación del lanzamiento
- [ ] Prueba con 3 personas no ingenieras: explican qué hace la batería tras 60 s, sin ayuda.
- [ ] Prueba con 2 ingenieros del sector: encuentran la fuente de 3 cifras elegidas por ellos en ≤ 2 clics.
- [ ] Vista principal con ≤ 5 controles persistentes (contados en la regresión visual).
- [ ] Desktop de referencia: 60 fps; móvil de gama media: ≥ 30 fps o caída a vídeo sin error.
- [ ] Primer fotograma visible (póster) < 1,5 s; escena interactiva < 6 s en 4G en móvil medio.
- [ ] Cero errores de consola; Lighthouse accesibilidad ≥ 95.
- [ ] Toda cifra visible procede del run publicado o del registro (comprobación de CI).
- [ ] Revisión del subagente `independent-reviewer` sin hallazgos bloqueantes.
