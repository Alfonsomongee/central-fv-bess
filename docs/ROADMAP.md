# Hoja de ruta

Dos tramos: el **lanzamiento** (≈3 semanas, alcance cerrado en `docs/PRODUCT.md`) y las
**actualizaciones** posteriores, cada una publicable por sí misma. El lanzamiento se mide por la
calidad de lo que enseña, no por la cantidad: lo que no llegue con nivel se queda fuera y pasa a
actualización.

## Lanzamiento v1.0 — "Un día en la planta"

| Semana | Objetivo | Entregables | Criterio de salida |
|---|---|---|---|
| 1 · Motor y datos | Calcular el día elegido de principio a fin | Monorepo + CI; registro y topología; selección del día por script; FV con pvlib y meteorología real; BESS + PPC cuasiestático; despacho óptimo con precios OMIE a 15 min; run publicado en Parquet como fichero estático (sin Supabase) | VALIDATION §1, §2.1 (día claro), §2.2 (solo RTE y tiempo de descarga) y §2.5 en verde; `independent-reviewer` sin bloqueantes |
| 2 · Escena y relato | Que la planta se pueda recorrer | Activos paramétricos (seguidor 1P, contenedor, skid, estación MT, subestación, viales, vallado); sol y seguidores gobernados por el run; línea de tiempo; capítulos 0–5; HUD de 5 valores; ficha de equipo; URL compartible | Presupuesto de controles y de rendimiento; `design-critic` sin hallazgos de §1 |
| 3 · Profundidad y pulido | Que resista a un ingeniero y funcione en móvil | Sala de control; capítulo 6 (evento GFM vs GFL con ANDES); "Cómo está hecho"; versión EN; móvil y caída a vídeo; vídeo del post y imagen OG; pruebas con personas | Criterios de aceptación de PRODUCT §12 |

**Plan B del capítulo 6.** Si el 3.er día de la semana 3 la validación dinámica (VALIDATION §2.4)
no está en verde, el lanzamiento sale con los capítulos 0–5 y el evento pasa a ser la
actualización 1. No se publica una dinámica sin validar.

**Ritmo.** Supone sesiones diarias de Claude Code con revisión del autor. Si una semana se alarga,
se mueve la fecha de lanzamiento, no se recorta el criterio de salida.

## Actualizaciones (una cada 2–3 semanas, cada una con su post)

| # | Actualización | Qué añade a la experiencia | Equivale a |
|---|---|---|---|
| 1 | El evento (si no entró) o "La red débil" | Capítulo: misma falta con SCR 4,5 y 1,6 | Dinámica RMS |
| 2 | Un año entero | Página/capítulo con el año TMY: energía, recorte, ciclos, días sin recarga completa, degradación (VALIDATION §2.2) | Simulación anual |
| 3 | Otro día, tú eliges | Selector de fecha real (un único control nuevo, en la línea de tiempo) | Mercado y meteorología históricos |
| 4 | La subestación vecina | Capítulo: el operador pide tensión, el PPC responde | Subestación + control de tensión |
| 5 | Dentro del contenedor | Despiece protagonista (Blender por script) y lógica de seguridad térmica | Seguridad BESS |
| 6 | En vivo | La planta corre en tiempo real con consignas que el visitante puede mover dentro de límites | Modo live |
| 7 | Envejecer | 20 años de degradación y su efecto en el negocio | Ciclo de vida |

Cada actualización respeta el presupuesto de controles de PRODUCT §3: si necesita un control, se
quita o se integra otro.

## Cierre de cada entrega
Tag de git, `/devlog`, validaciones en verde, revisión de `independent-reviewer`, vídeo o captura
desde la propia app, post con el disclaimer de planta ficticia y modelo RMS.

## Fuera de alcance (salvo decisión explícita)
EMT, modelos de fabricante, conexión con sistemas reales, certificaciones.
