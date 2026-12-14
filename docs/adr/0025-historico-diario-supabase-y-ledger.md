# ADR 0025 — Histórico diario acumulativo en `live-runs` y esquema Supabase/Postgres

- Estado: aceptada
- Fecha: 2026-12-12
- Relacionada: ADR 0014 y ADR 0015 (`live-runs`), ADR 0024 (comparativa EMS), `CLAUDE.md` (directorio `supabase/`).

## Contexto
Hasta v1.1, `.github/workflows/daily-run.yml` reiniciaba la rama `live-runs` desde cero (`git init`) en cada ejecución horaria: al cambiar de día desaparecía el Parquet de ayer y no se conservaba histórico real de precios, FV observada frente a prevista `D−1`, ciclos BESS ni ingresos comparados por estrategia EMS.

## Decisión
Adoptar una persistencia dual **sin secretos obligatorios**:
1. **Histórico acumulativo en la rama de datos `live-runs` (`history/`):**
   - Antes de ejecutar `vega run real-days`, `daily-run.yml` descarga el árbol actual de `live-runs` (conservando `history/`) en lugar de partir de un directorio vacío; el push a `live-runs` mantiene un único commit huérfano para que el historial de git no crezca, pero **los archivos dentro de `history/` sí se acumulan día tras día**:
     - `history/daily-ledger.json` y `history/daily-ledger.csv`: tabla diaria acumulativa ordenada por `date_local` (fusión idempotente: un día cerrado como `observed` nunca se degrada a `today`).
     - `history/forecasts/YYYY-MM-DD.json`: instantánea `D−1` de `p_pv_ac_available_mw` guardada desde `scheduled` y reutilizada al día siguiente por `observed` / `today` para medir con rigor el coste del error de previsión en `vega.market.ems` (ADR 0024).
     - `history/days/YYYY-MM-DD.parquet`: copia del día observado completo para descarga y auditoría.
   - **Contorno de las columnas de ingreso (enmienda 2026-12-14):** `pv_only_revenue_eur`,
     `revenue_rules_eur`, `revenue_mpc_eur` y `revenue_perfect_eur` se miden en el mismo contorno,
     el del EMS de ADR 0024 (sin pérdidas de la red de la planta). Antes, `pv_only_revenue_eur`
     salía del flujo de cargas y las reglas fijas aparecían por encima de «solo FV» cuando en su
     contorno quedaban por debajo. El relato y los KPI del manifiesto siguen midiendo en el punto
     de conexión.
2. **Esquema SQL oficial en Supabase/Postgres (`supabase/migrations/0001_daily_ledger.sql`):**
   - Tabla `public.daily_ledger` con clave primaria `date_local`, Row Level Security (RLS) activado, política pública de solo lectura (`SELECT` para `anon`/`authenticated`) y escritura restringida al rol `service_role`.
   - `daily-run.yml --sync-supabase` ejecuta *upsert* idempotente vía PostgREST (`on_conflict=date_local`) únicamente cuando los secretos `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` están definidos en GitHub Actions; en caso contrario omite la sincronización sin error.

## Consecuencias y seguridad
- El sitio web funciona al 100 % **sin ningún secreto configurado** leyendo `live-runs/history/daily-ledger.json`, y activa automáticamente Postgres si el propietario añade la migración SQL y las variables públicas `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` en Vercel.
- Ninguna clave privada (`SUPABASE_SERVICE_ROLE_KEY`) entra jamás en `apps/web` ni en el cliente.
