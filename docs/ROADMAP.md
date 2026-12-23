# Hoja de ruta

El **lanzamiento** está publicado y las **actualizaciones** van detrás, cada una publicable por sí
misma. Manda la calidad de lo que se enseña, no la cantidad: lo que no llegue con nivel se queda fuera.
El estado del día a día está en `docs/HANDOFF.md`; los cambios, en `CHANGELOG.md`.

## Lanzamiento — "Un día en la planta" (hecho: `v0.1` a `v1.2`)

| Semana | Objetivo | Criterio de salida |
|---|---|---|
| 1 · Motor y datos | Calcular el día elegido de principio a fin | VALIDATION §1, §2.1 (día claro), §2.2 y §2.5 en verde |
| 2 · Escena y relato | Que la planta se pueda recorrer | Presupuesto de controles y de rendimiento; `design-critic` sin hallazgos de §1 |
| 3 · Profundidad y pulido | Que resista a un ingeniero y funcione en móvil | Criterios de aceptación de PRODUCT §12 |

## Actualizaciones

| # | Actualización | Qué añade a la experiencia | Estado |
|---|---|---|---|
| 1 | La red débil | Misma pérdida de generación con SCR 4,5 y 1,6 | Hecho (ADR 0019) |
| 2 | Un año entero | Energía, recorte, ciclos e ingresos de un año real | Hecho (ADR 0020), con precio capturado y tamaño de la batería (ADR 0038 y 0039) |
| 3 | Otro día | Los días reales, y no solo el de referencia | Hecho: ayer, hoy, mañana (ADR 0014 y 0015) y el archivo desde el registro diario (ADR 0044). Sin selector de fecha libre |
| 4 | La subestación vecina | El operador pide tensión, el PPC responde | Sin empezar. Hechos el control de tensión y el hueco de tensión de la propia planta (ADR 0030 y 0031), con su sitio en la web (ADR 0045) |
| 5 | Dentro del contenedor | Despiece y lógica de seguridad térmica | Modelo 3D hecho y oculto: falta una fuente para la protección contra incendios (OPEN_QUESTIONS) |
| 6 | En vivo | La planta corre en tiempo real con consignas que el visitante mueve dentro de límites | Sin empezar; pide servidor y presupuesto (OPEN_QUESTIONS) |
| 7 | Envejecer | La degradación y su efecto en el negocio | Hecho a 10 años (ADR 0023). A 20 años, sin empezar |

Cada actualización respeta el presupuesto de controles de PRODUCT §3: si necesita un control, se
quita o se integra otro.

## Cierre de cada entrega
Tag de git, `/devlog`, validaciones en verde, revisión de `independent-reviewer`, vídeo o captura
desde la propia app, post con el disclaimer de planta ficticia y modelo RMS.

## Fuera de alcance (salvo decisión explícita)
EMT, modelos de fabricante, conexión con sistemas reales, certificaciones.
