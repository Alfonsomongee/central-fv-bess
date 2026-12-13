# ADR 0026 · Compartimentación de la web en cuatro áreas y separación relato vs. operación

- **Estado:** Aceptada
- **Fecha:** 2026-12-13
- **Sustituye parcialmente a:** [ADR 0015](0015-la-planta-ahora.md) (entrada directa en `/`) y enmienda [PRODUCT.md](../PRODUCT.md) (§3.2, §4, §7, §8, §11)

## Contexto

Con la entrada de la simulación diaria automática ([ADR 0014](0014-operacion-diaria-observada.md), [ADR 0015](0015-la-planta-ahora.md)), la pantalla inicial `/` pasó a mostrar el run de hoy en curso y un botón «Entrar en la planta» que saltaba silenciosamente al día extremo de referencia (`2026-05-26`). Para quien abre la web sin conocer el repositorio, dos días distintos aparecían mezclados bajo el mismo flujo visual, mientras el resumen anual ([ADR 0020](0020-un-ano-real.md)), el histórico diario acumulado ([ADR 0025](0025-historico-diario-supabase-y-ledger.md)) y el motor EMS ([ADR 0024](0024-motor-ems-reglas-mpc-optimo.md)) necesitaban espacios claros sin sobrecargar la escena 3D ni romper el presupuesto de controles de `PRODUCT.md`.

## Decisión

Se compartimenta la aplicación web en **cuatro áreas funcionales** con rutas principales dedicadas, manteniendo intactos los alias históricos y el presupuesto de `≤ 5` grupos `[data-control]` en la vista principal:

1. **Relato 3D (`/`, `/planta`)**: anclado estrictamente en el día extremo de referencia (`2026-05-26`) y el evento de frecuencia (`SCR`). La entrada `/` conserva la intro cinematográfica del día extremo para que entrar en la planta mantenga exactamente la misma fecha y física. Cuando exista un run de hoy válido en `live-runs`, se ofrece un enlace secundario discreto a `/operacion` sin mezclar cifras de otro día en la escena 3D.
2. **Operación diaria (`/operacion`, alias compatible `/sala-de-control`)**: pantalla ISA-101 pensada para operación diaria. Sin parámetro `?day=` explícito, prioriza el día real más reciente válido (`today` → `observed` → `scheduled`) y solo recurre al día extremo si `live-runs` no está disponible o no coincide con el `registry_hash`. Incorpora la comparativa del motor EMS sombra ([ADR 0024](0024-motor-ems-reglas-mpc-optimo.md)) y la nota horaria completa con fecha en el pie REData ([ADR 0016](0016-demanda-peninsular-redata.md)).
3. **Histórico y año (`/historico`, alias compatible `/un-ano`)**: reúne el histórico diario acumulado de mercado real ([ADR 0025](0025-historico-diario-supabase-y-ledger.md), desde Supabase cuando esté configurado o desde `live-runs/history/daily-ledger.json` en caso contrario), la simulación horaria de 365 días con arrastre de carga de 48 h y térmicos/auxiliares ([ADR 0020](0020-un-ano-real.md)), la proyección LFP a 10 años ([ADR 0023](0023-degradacion-bess-lfp-10-anos.md)) y la descarga directa en CSV/JSON.
4. **Ingeniería (`/como-esta-hecho`)**: metodología, arquitectura de datos, validaciones, tabla de ADRs (incluidas `0013`–`0026`), límites explícitos y enlaces de descarga.

La barra superior (`data-control="view-switch"`) pasa a ofrecer tres pestañas hermanas (`Relato | Operación | Histórico`), conservando el botón discreto `ⓘ` (`data-control="how-it-works"`) y el selector de idioma (`data-control="language"`), de modo que el total de grupos `[data-control]` en `/planta` permanece en `5`.

## Consecuencias

- Ninguna visita desde `/`, `/sala-de-control` o `/un-ano` se rompe: las rutas clásicas siguen montando las mismas vistas y conservan la compatibilidad con los enlaces compartidos.
- Cada dato tiene un lugar inequívoco: narrativa física en `/planta`, seguimiento real y EMS diario en `/operacion`, series acumuladas y largo plazo en `/historico`, y trazabilidad técnica en `/como-esta-hecho`.
