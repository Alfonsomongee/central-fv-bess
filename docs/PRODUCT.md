# Producto — qué se lanza y cómo se usa

Documento cerrado antes de programar. Si una tarea añade un control, una pantalla o una función que
no está aquí, **no se hace** sin cambiar antes este documento (con ADR si cambia la experiencia).

> Enmienda ADR 0027 (**propuesta**, 2026-12-14): §3, §4, §5, §7, §8 y §9 describen la experiencia
> «Maqueta». Hasta que se apruebe y se implemente, la web publicada sigue la de ADR 0026.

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
1. **Una idea por pantalla y un solo elemento dominante.** Como máximo un texto o número de 72 px.
2. **Presupuesto de controles: 5 en la vista principal**, nunca más: `Datos`, `Método`, idioma, el
   recorrido (scroll, teclado y las seis marcas de capítulo) y, al explorar, la línea de tiempo con
   reproducir. El comparador «Con batería / Sin batería» de los capítulos 3 y 5 es contextual.
3. **La escena es la interfaz.** Ningún marco la encierra. El recorrido mueve la cámara, el tiempo y
   las capas; nadie tiene que buscar un botón.
4. **Siempre se sabe dónde se está y cómo volver.** Marcas de capítulo, el nombre de la planta lleva
   al principio y Esc cierra lo abierto. Ningún estado sin salida.
5. **Profundidad bajo demanda.** Capítulo (todos), explorar y ficha de equipo (curiosos), Método
   (ingenieros). Nunca los tres a la vez.
6. **Calma visual.** Mucho aire, una columna de texto y, en el relato, un solo número. Los cinco
   valores de planta aparecen al explorar.
7. **Nada fijo tapa contenido.** Si algo es fijo, el contenido reserva su espacio.
8. **Todo estado se puede compartir.** La URL refleja capítulo, hora, equipo, día y escala.
9. **Móvil de primera.** La mayoría del público llega desde la app de LinkedIn.

## 4. Arquitectura de información
Tres destinos (ADR 0027):
```
/                  Recorrido: portada y relato en scroll, un solo flujo (día extremo de referencia)
/?cap=3&t=14:00&eq=BESS-B07     estado compartible (capítulo, hora local, equipo)
/datos             Datos, con selector de escala `Día · Año · 10 años`
/datos?day=extreme|observed|today|scheduled    selección explícita de día (ADR 0014, 0015)
/metodo            Método: cómo está hecho, ADR, registro, validación y límites
/en/...            mismas rutas en inglés

Alias que siguen funcionando:
/planta → /        /operacion, /sala-de-control, /historico, /un-ano → /datos (con su escala)
/como-esta-hecho → /metodo
```
Barra superior de 48 px: nombre de la planta y «planta ficticia» a la izquierda; `Datos`, `Método` e
idioma a la derecha. Es transparente sobre la escena y, al hacer scroll, pasa a papel con una regla
inferior. Sin menú hamburguesa, sin barra lateral permanente.

## 5. Vista principal: el recorrido (`/`)

1. **Portada** (100 svh): la escena a sangre, un titular, un subtítulo y el indicador de scroll. Como
   máximo 25 palabras bajo la barra; sin magnitudes, librerías ni precios; una sola acción.
   - «Un día real en una central que no existe.»
   - «Sol, batería y red: el 26 de mayo de 2026 la luz bajó de cero.»
2. **Ficha técnica**: tres líneas con las magnitudes de la planta, leídas del registro. Aparecen
   solo aquí en el recorrido.
3. **Capítulos** (§6): la escena queda fija y cada capítulo es una sección de 100 svh con la hora,
   una frase de 18 palabras como máximo y un número protagonista con su contexto. Se avanza con
   scroll, rueda o teclas ← →; seis marcas finas dicen dónde se está.
4. **Explorar**: en el último capítulo, o al tocar la escena, aparecen los 5 valores y la línea de
   tiempo. Antes no.

En escritorio el texto va en una columna a la izquierda, sobre papel o sobre un velo claro. En móvil
la escena ocupa al menos el 60 % de la altura y el texto va debajo sobre papel, sin superponerse.

- **Línea de tiempo** (al explorar): un día real a 15 min; reproducir avanza a ×600.
- **Selección de equipo**: tocar un equipo abre su **ficha** (a la derecha; en móvil, hoja
  inferior): nombre, qué hace en una frase, 3–5 datos con unidad y fuente, su valor ahora y una
  mini-tendencia. Esc o tocar fuera la cierra.
- **Términos técnicos** (SoC, GFM, POI…): subrayado sutil la primera vez; al tocarlo, definición de
  una línea.
- **Comparador contrafactual** (capítulos 3 y 5): «Con batería» y «Sin batería (contrafactual)».
  Cambia texto, número y flujos al escenario contrafactual del run, y lo dice en el propio texto. Se
  desactiva al cambiar de capítulo; la URL lo recoge (`&cf=1`).
- **Disclaimer** «planta ficticia» siempre visible en la barra superior.
- El acceso a «hoy en directo» vive en Datos, no en la portada.

## 6. Capítulos del lanzamiento (un día real + un evento)
| # | Capítulo | Qué se ve | Número protagonista |
|---|---|---|---|
| 0 | Portada | La maqueta en un plano fijo, titular y subtítulo (§5) | — |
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

## 7. Datos, escala Día (`/datos`)
Una sola página ISA-101 sobre gris claro, sin cajas, con la línea de tiempo en el flujo (no fija):
arriba cinco lecturas grandes, después el unifilar a todo el ancho, las curvas en rejilla 2 × 2, los
eventos y el EMS. Sirve para seguir la operación real y comparar estrategias:
- Unifilar simplificado (POI, trafo, barras de 30 kV, 4 grupos FV, 4 grupos BESS) con flujos.
- 4 tendencias del día: P en POI (con la serie contrafactual sin batería en trazo discontinuo y
  etiquetada), FV vs disponible, P y SoC del BESS, precio.
- Lista de eventos del día (consignas del PPC, límites alcanzados).
- Bloque EMS sombra (ADR 0024): compara para el mismo día **Solo FV**, **Reglas fijas** (tarifa horaria e irradiance forecast), **Predictivo D−1 (MPC)** y **Óptimo teórico (OMIE ex post)**, mostrando el coste en euros del error de previsión y aclarando explícitamente que actúa como modo sombra sobre precios publicados (OMIE, sin servicios de ajuste).
- Selector «Día» (ADR 0014, ADR 0015, ADR 0026): sin parámetro `?day=` arranca automáticamente en el
  día real más reciente disponible (`today` → `observed` → `scheduled`); puede conmutarse a **hoy, en curso**, **ayer** (satélite), **mañana** (previsión + OMIE) o al **día extremo** de referencia.
  Se recalculan cada hora; una nota dice qué es observación, qué es modelo y qué es previsión. El relato de `/planta` permanece siempre en el día extremo de referencia.
- En los días reales, una quinta tendencia (ADR 0016): demanda peninsular real y prevista de Red
  Eléctrica (REData), leída por el navegador, con la parte que cubriría la planta y la fuente con
  fecha y hora completas de consulta.
Estilo ISA-101: gris, el color solo para lo anormal.

## 8. Datos, escalas Año y 10 años, y Método
- **`/datos`**, escalas largas: una gráfica protagonista, tres cifras resumen, la tabla y las
  descargas como enlaces de texto. Contienen — año real de 365 días (ADR 0020 con arrastre 48 h, auxiliares y térmica), proyección de degradación LFP a 10 años (ADR 0023) y registro diario acumulado de mercado real (ADR 0025) con exportación CSV/JSON. Arranca en el registro diario si tiene filas acumuladas, o en el año completo si aún no hay registros diarios.
- **`/metodo`**: página de lectura de 60 caracteres con índice lateral en escritorio; la primera
  frase avisa de que la planta no existe. Contiene: qué es y qué no es, diseño de la planta y por qué (ADR resumidas),
  modelos y herramientas, resultados de validación (de MODEL_CARD), límites, fuentes, repo y devlog.
  Es la página que un ingeniero escéptico abre: tiene que resistir.

## 9. Móvil
- Escena 3D con calidad reducida (LOD agresivo, sin AO, sombras simplificadas) si el dispositivo lo
  aguanta; prueba de rendimiento en los 2 primeros segundos.
- Si no lo aguanta o WebGL falla: **vídeo del día** renderizado desde la propia app, con los mismos
  capítulos y textos encima. Nunca pantalla en blanco ni aviso de "usa un ordenador".
- Capítulos con desplazamiento vertical; ficha como hoja inferior; controles a la altura del pulgar.
- A 390 px la barra cabe en una fila, ningún selector se parte y nada fijo tapa contenido.

## 10. Lanzamiento
- **Vídeo para el post**: 45–60 s, 4:5 (1080 × 1350), renderizado fotograma a fotograma desde la
  app (determinista), con subtítulos incrustados; sin música obligatoria.
- **Imagen para enlaces** (Open Graph) 1200 × 627 desde el visor.
- **Post**: hallazgo técnico en la primera línea, enlace a la web, enlace al repo, disclaimer.
- **Después**: una actualización cada 2–3 semanas con algo nuevo y verificable (ver ROADMAP).

## 11. Fuera del lanzamiento
Modo en vivo segundo a segundo (los días reales diarios y el histórico acumulado de `/datos` sí entran, ADR 0014, 0025), subestación vecina interactiva, protocolos industriales, escenarios de seguridad del BESS, comparador de configuraciones, modo VR. Entran como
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
