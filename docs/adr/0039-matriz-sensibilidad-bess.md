# ADR 0039 — Matriz precalculada de sensibilidad de dimensionado BESS

- Estado: **aceptada** (2026-12-16). Se publica en `apps/web/public/runs/bess_sensitivity.json` y se lee en «El año» (`PRODUCT.md` §8), con el barrido de coste de ciclado de la batería de referencia en la pestaña de degradación
- Fecha: 2026-12-16
- Relacionadas: ADR 0001 y ADR 0002 (dimensionado de referencia 96 MW / 384 MWh), ADR 0020 (año real), ADR 0022 (coste de ciclado), ADR 0023 (degradación 10 años), ADR 0036 (proyectos BOE), `docs/research/EXPLORACION_DATOS.md` §3 y §7.2.

## Contexto

La planta de referencia tiene `162 MWp` de FV, `120 MW` de capacidad de acceso en el POI y una batería de `96 MW / 384 MWh` (4 h, `0,80 × P_acceso`). Todo visitante con cultura técnica o ingeniería pregunta: *«¿Por qué 96 MW / 384 MWh y no otra potencia u otra duración?»*.

La ejecución real en `scripts/research/explore_line_a.py` (`2026-12-16`) demostró que simular una malla 4×4 (`30, 60, 96, 120 MW` × `1, 2, 4, 6 h`) con el mismo despacho MILP de 48 h y `BessModel` completo tarda `244,06 s` (`9,85–19,53 s` por configuración) de forma determinista y sin llamadas a red, reproduciendo exactamente los `12 842 092 €` de ingreso añadido anual de `year.json` en la celda de referencia `96 MW / 4 h`.

## Decisión

1. **Módulo precalculado en el motor (`engine/vega/sim/sensitivity.py`):**
   - Calcular una matriz 4×4 parametrizada por potencia BESS (`0,25`, `0,50`, `0,80` y `1,00` de `poi.access_capacity_mw`: `30, 60, 96, 120 MW`) y duración nominal (`1, 2, 4, 6 h`), con `cycle_cost_eur_per_mwh` y parámetros del registro actual (`data/registry/`).
   - Reportar para cada celda: ingreso total y añadido respecto a «solo FV» (`€` y `€/MW·año`, `€/MWh·año`), energía descargada (`GWh`), ciclos equivalentes anuales (`EFC`), recorte FV evitado (`GWh`), exportación neta (`GWh`), consumos auxiliares (`GWh`) y, opcionalmente mediante flag CLI `--with-degradation`, proyección de SoH a 10 años con BLAST-Lite.
2. **Contorno y cautelas obligatorias:**
   - La matriz se precalcula en CLI (`python -m vega sensitivity --out-dir <tmp>`), **nunca** en tiempo real en el navegador ni dentro del cron horario `daily-run.yml`.
   - El esquema declara explícitamente que la potencia FV (`162 MWp`), el límite POI (`120 MW`) y el despacho (MILP de 48 h deslizante con previsión perfecta, el mismo de `year.json`) se mantienen fijos, y que las cifras miden **ingreso bruto añadido sin descontar CAPEX ni costes fijos de O&M** (no es un VAN ni un análisis de retorno hasta cruzarlo en el futuro con referencias de costes como NLR ATB 2025).
3. **Licencias y trazabilidad:**
   - Cero fuentes nuevas en el prototipo base (mismas series OMIE y Open-Meteo ERA5 ya auditadas en `docs/DATA_LICENSES.md`).

## Consecuencias

- Permite al usuario responder en una tabla o mapa de calor compacto dentro de «El año» o «Cómo está hecho» cómo escala el arbitraje desde `1,10 M€/año` (`30 MW / 1 h`) hasta `21,25 M€/año` (`120 MW / 6 h`) y por qué el ingreso marginal por MWh instalado disminuye de `36 828 €/MWh·año` a `29 516 €/MWh·año`.
- Consume `0` minutos mensuales de GitHub Actions al regenerarse únicamente cuando cambia el registro o el año de referencia.
