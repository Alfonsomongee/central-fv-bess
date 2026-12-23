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

## Enmienda 2026-12-22 — el histórico no se degrada ni se pierde
Contexto: una repetición con menos datos podía borrar cifras buenas, un `history/` ilegible se
trataba como «no hay histórico», y un fallo de Supabase paraba la publicación entera. Se decide:

1. **Columnas aditivas** (`LEDGER_COLUMNS` de `vega.sim.ledger`; migración
   `0002_daily_ledger_additive.sql`). Ninguna columna de 0001 cambia de nombre ni desaparece.
   - `pv_available_mwh`: energía disponible antes del recorte. Es la que se compara con la previsión;
     `pv_observed_mwh` sigue siendo la entregada.
   - `plant_aux_mwh`: auxiliares de toda la planta. `bess_aux_mwh` conserva el nombre antiguo y lleva
     el mismo valor.
   - `forecast_error_net_eur`: el coste del error de previsión después de restar el ciclado.
   - `cycle_basis`: `usable` si los ciclos se miden sobre la energía utilizable (definición única,
     `MODEL_CARD.md`). Las filas antiguas se convierten una vez y quedan marcadas; repetirlo no cambia
     nada.
   - `forecast_origin`, `forecast_issued_utc`, `forecast_first_issued_utc`, `forecast_run_kind` y
     `forecast_run_utc`: de dónde sale la previsión de la fila.
2. **Fusión por grupos.** `observed` gana a `today`; entre iguales gana la última. Un nulo nunca borra
   un valor. El grupo de previsión se mueve entero, con su procedencia, y una previsión emitida el
   mismo día nunca sustituye a una de D−1.
3. **Emisión de la previsión.** `history/forecasts/<fecha>.json` guarda la primera y la última emisión
   con su `issued_utc`. El MPC usa la última y lo declara en el manifiesto (`pv_forecast`). Si el
   modelo FV cambió después de emitirla, no se usa y se dice por qué.
4. **Ausente no es ilegible.** Un registro diario que falta es un histórico vacío; uno que no se puede
   leer detiene la ejecución (código 3) sin escribir nada. Una previsión ilegible solo deja sin
   calcular su día, y `live-watch` lo señala.
5. **Publicar no puede encoger.** `scripts/live_runs.py` compara lo que va a publicar con lo que hay:
   si faltan fechas, días, meses o previsiones, no publica, salvo los días que la compactación mensual
   (ADR 0037) ya ha metido en su mes. El `push` usa `--force-with-lease` sobre el commit leído; si otra
   ejecución publicó entre medias, esta se descarta (código 4) y la siguiente parte de lo publicado.
6. **Supabase es una copia.** Se sincroniza después de escribir la publicación. Si está caída, tarda o
   le falta una columna, la ejecución publica igual, lo anota sin mostrar la clave y reintenta en la
   siguiente. Sin la migración 0002 se sincronizan las columnas de 0001.
7. **Un día que falla no arrastra a los demás** y conserva su última publicación de la misma fecha.
   `index.json` lleva `last_attempt` con el motivo y, por fichero, `sha256` y tamaño.

Alternativa descartada: guardar cada ejecución en un commit propio de `live-runs`. Daría el histórico
gratis, pero la rama crecería sin límite, que es lo que ADR 0014 evitó.

## Consecuencias y seguridad
- El sitio web funciona al 100 % **sin ningún secreto configurado** leyendo `live-runs/history/daily-ledger.json`, y activa automáticamente Postgres si el propietario añade la migración SQL y las variables públicas `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` en Vercel.
- Ninguna clave privada (`SUPABASE_SERVICE_ROLE_KEY`) entra jamás en `apps/web` ni en el cliente.
