# ADR 0035 — Vigencia de las normas citadas (fase 4.1)

- Estado: **propuesta** (decide el autor)
- Fecha: 2026-12-16
- Relacionadas: ADR 0033 (bibliografía y `consolidated_on`), `docs/AUDIT_TRAZABILIDAD_Y_ESTILO.md` §3

## Contexto
La bibliografía cita normas del BOE por su texto consolidado y anota la fecha de la versión que se
leyó (`consolidated_on`). Si el BOE publica una modificación, el registro puede citar un apartado
que ya no dice lo mismo, y hoy nada lo avisa. El Radar Normativo ya consulta la API de legislación
consolidada para sus normas ancla: guarda las normas modificadoras y una huella por bloque, sin LLM.
La auditoría de la fase 1 midió que esta es la parte útil del radar para este repo (§3).

## Decisión
1. **Contrato en el radar.** El radar publica `vigencia.json` con el contrato
   `radar-normativo/vigencia` (SemVer, v1.0.0). El esquema está en
   `radar-normativo/packages/contracts/vigencia.v1.schema.json`, generado del modelo Pydantic.
   El cambio va en su propio PR: Alfonsomongee/radar-normativo#1. Añade como anclas las seis normas
   consolidadas que cita este repo y que el radar aún no vigilaba. La séptima, RD 1183/2020, ya era
   ancla.
2. **Copia del esquema aquí.** `packages/schema/vigencia.v1.schema.json` es una copia literal. Un
   cambio mayor del contrato crea `vigencia.v2.schema.json` en los dos repos; este lector rechaza
   cualquier versión que no sea 1.x.
3. **Lector sin LLM.** `scripts/check_vigencia.py` valida el documento contra la copia del esquema
   con un validador mínimo de la biblioteca estándar, sin dependencias nuevas, y lo compara con
   `data/bibliography/references.yaml`. Considera hallazgo:
   - una versión consolidada posterior a `consolidated_on`, con las normas modificadoras desde
     entonces y los bloques que cambiaron;
   - una norma derogada o con la vigencia agotada, según la API;
   - una norma citada con `consolidated_on` que el radar no vigila;
   - un contrato con más de 14 días.
4. **Flujo semanal** `.github/workflows/vigencia.yml`, los martes, después de la ejecución del radar
   de los lunes. Si hay hallazgos o el contrato no es válido, abre el issue «Normas citadas con
   cambios» o comenta en él. No bloquea ningún PR.
5. **Fuera de este control:** las disposiciones sin texto consolidado. Son la Orden TED/82/2026,
   que es modificadora (su efecto se ve en TED/749/2020, que sí se vigila), y la Resolución CNMC del
   P.O. 7.4. El informe las lista aparte.

## Consecuencias
- El radar es privado y su sitio no está desplegado (la URL de Vercel devolvía 404 el 2026-12-16),
  así que **el flujo no tiene fuente hasta que el autor elija una**. Mientras tanto falla con un
  error que dice qué configurar y no abre issues. Las dos fuentes posibles:
  - variable `VIGENCIA_URL`, si publica el sitio del radar (`/data/vigencia.json`);
  - secret `RADAR_READ_TOKEN`: token de solo lectura con permiso «Contents» sobre
    `radar-normativo`. No se guarda en el código.
- `vigencia.json` no existe en el radar hasta que se fusione su PR y corra su flujo del lunes.
- Comprobado con datos reales: `radar consolidada` contra la API (2026-12-16) en una copia temporal
  y este lector sobre el resultado. Las siete normas vigiladas coinciden con `consolidated_on`: 0
  hallazgos, y las dos sin consolidar aparecen como fuera de control.

## Alternativas descartadas
- **Consultar la API del BOE desde aquí.** Duplica el código del radar (resolución de anclas,
  cortesía, huellas) en un repo cuyo fin es otro.
- **Hacer público el repo del radar.** No es una decisión técnica de este encargo.

## Decisiones que quedan al autor
1. Fusionar Alfonsomongee/radar-normativo#1.
2. Elegir la fuente: publicar el sitio del radar (`VIGENCIA_URL`) o crear `RADAR_READ_TOKEN`.
