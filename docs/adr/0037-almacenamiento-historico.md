# ADR 0037 — Almacenamiento del histórico creciente (`live-runs` compactado)

- Estado: **aceptada** (2026-12-16, el autor pidió implementar las mejoras). La compactación la hace `vega run real-days` (`engine/vega/sim/history.py`) al final de cada ejecución, no un paso aparte del workflow
- Fecha: 2026-12-16
- Relacionadas: ADR 0014 y ADR 0015 (`live-runs`), ADR 0016 (REData sin redistribución), ADR 0025 (histórico y Supabase opcional), ADR 0028 (licencias), `docs/research/EXPLORACION_DATOS.md` §5.

## Contexto

La rama huérfana `live-runs` guarda hoy `358 961 B` (`359,0 kB` en `17` blobs a `2026-12-16`), creciendo a razón de `~48,8–53,0 kB/día` (`44,8 kB` del Parquet diario de 96 cuartos + `6,1 kB` de instantánea de previsión y manifiesto/índice). Ese ritmo proyecta `~19,5 MB` en 1 año, `~58,2 MB` en 3 años y `~96,9 MB` en 5 años.

Las simulaciones diarias en tiempo real combinan fuentes con licencias heterogéneas:

- **Redistribuibles con atribución:** OMIE mercado diario (citando la fuente, sin alterar precios), Open-Meteo archivo/previsión (CC BY 4.0) y artefactos propios del motor (CC BY 4.0).
- **No redistribuibles:** REData de Red Eléctrica (uso informativo no comercial, consulta directa desde el navegador del visitante según ADR 0016) y cualquier serie cuya licencia prohíba redistribución externa.

Antes de añadir nuevas series históricas o herramientas de consulta, es necesario comparar la rama `live-runs` frente a DuckDB-WASM sobre Parquet mensual, Supabase Postgres y Cloudflare R2 con límites medidos el `2026-12-16`.

## Decisión

1. **Mantener la opción (a) evolucionada — `live-runs` con compactación mensual de Parquets — como almacén principal sin coste ni secretos obligatorios:**
   - Los días del mes en curso siguen publicándose en `history/days/YYYY-MM-DD.parquet`, junto con `history/daily-ledger.json` y `history/forecasts/YYYY-MM-DD.json`.
   - Al cerrarse cada mes completo, `daily-run.yml` compacta `history/days/YYYY-MM-*.parquet` en un único fichero `history/months/YYYY-MM.parquet` (~`1,2–1,5 MB`/mes con compresión Zstd, manteniendo 12 ficheros al año en lugar de 365 blobs sueltos).
   - La web sigue leyendo los Parquet directamente en el navegador con el paquete ligero ya integrado `hyparquet` + `fzstd` (~40 kB frente a los `8,3 MB` comprimidos de `@duckdb/duckdb-wasm`).
2. **Mantener Supabase Postgres (ADR 0025) estrictamente opcional y acotado a `public.daily_ledger`:**
   - Solo para el registro resumen diario (`~150–300 kB` en 5 años), con RLS de solo lectura (`anon`/`authenticated`) y escritura por `service_role`.
   - Nunca almacenar en Supabase series cuarto-horarias (`~13–65 MB` indexados en 5 años, con riesgo de pausa automática tras 7 días de inactividad del plan gratuito si fallan los crons).
3. **Reservar Cloudflare R2 (opción d) como contingencia futura:**
   - Activar la migración de `history/months/*.parquet` a R2 (`10 GB-mes` gratis, egress `$0` ilimitado) únicamente si el árbol histórico supera ~`500 MB` (lo que al ritmo actual requeriría más de 15–20 años o la incorporación masiva de curvas agregadas/conjuntos completos).
4. **Regla innegociable de licencias (ADR 0016 y ADR 0028):**
   - Ninguna alternativa de almacenamiento recibe jamás datos de REData ni fuentes sin permiso de redistribución (`Energy-Charts`, precios día siguiente de `ENTSO-E`, boletines completos de ESIOS).

## Comparativa cuantificada (verificada el `2026-12-16`)

| Criterio | (a) `live-runs` (compactada) | (b) Parquet + DuckDB-WASM | (c) Supabase Postgres | (d) Cloudflare R2 |
|---|---|---|---|---|
| Volumen a 1 / 3 / 5 años | `19,5` / `58,2` / `96,9 MB` | `~18` / `~54` / `~90 MB` + `8,3 MB` WASM gzip | `~13` / `~39` / `~65 MB` en tabla 15-min | `~18` / `~54` / `~90 MB` |
| Límites verificados del plan gratuito | Archivo `< 100 MiB`; repo ideal `< 1 GB` (`< 5 GB` rec.) | GitHub Pages/Vercel 100 MB fuente; DuckDB WASM `149,4 MB` paquete | `500 MB` BD, `5 GB` egress/mes, **pausa tras 7 días inactivos** | `10 GB-mes`, 1 M op. A, 10 M op. B, **$0 egress** (exige tarjeta) |
| Coste mensual a 1 / 3 / 5 años | `0 €` | `0 €` | `0 €` | `0 €` (con tarjeta asociada) |
| Latencia en navegador | `< 150 ms` (`raw.githubusercontent.com`, CORS `*`) | `1,5–4 s` primer arranque WASM (`8,3 MB` gzip) | `80–250 ms` PostgREST JSON | `50–150 ms` con dominio custom; `r2.dev` limitado |
| Reproducibilidad desde el repo | Total (git `fetch`) | Total si Parquet en repo | Parcial (requiere instancia externa) | Parcial (bucket externo + secretos) |

## Alternativas descartadas

- **Opción (b) DuckDB-WASM en el navegador:** Añade `8,098 MB` gzip (`35,91 MB` sin comprimir de `duckdb-eh.wasm`) más `189 kB` del worker frente al presupuesto de `475 kB` de la aplicación (incluso bajo demanda resulta desproporcionado cuando `hyparquet` ya lee Parquet sin SQL).
- **Opción (c) Supabase como almacén principal cuarto-horario:** Introduce dependencia de credenciales privadas (`SUPABASE_SERVICE_ROLE_KEY`), techo de `500 MB` de Postgres y riesgo de hibernación a los 7 días de inactividad.
- **Opción (d) Cloudflare R2 desde hoy:** Requiere tarjeta bancaria y gestión de secretos S3 en Actions sin necesidad real por debajo de `500 MB`.

## Decisión pendiente del autor

- Aprobar o rechazar esta ADR para habilitar la compactación mensual automática en `.github/workflows/daily-run.yml` (la rama actual sigue siendo suficiente sin cambios urgentes durante los primeros años).
