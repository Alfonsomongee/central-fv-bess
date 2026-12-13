# ADR 0022 — Coste marginal de ciclado del BESS en el despacho (`market.bess_cycle_cost_eur_per_mwh`)

- Estado: aceptada
- Fecha: 2026-12-12
- Relacionada: ADR 0005 (`market.bess_cycle_cost_eur_per_mwh: 0.0`), ADR 0023 (degradación LFP a 10 años).

## Contexto
En ADR 0005 el parámetro `market.bess_cycle_cost_eur_per_mwh` se dejó en `0,0 €/MWh` como caso base de arbitraje puro sin penalización de desgaste. Aunque la función objetivo de `engine/vega/market/arbitrage.py` ya incorpora el término `cycle_cost_eur_per_mwh · p_dis · dt`, al valer cero el optimizador alterna entre carga y descarga por diferenciales marginales inferiores al desgaste físico de las celdas LFP cuando los precios OMIE oscilan ligeramente al atardecer o en mesetas planas.

## Decisión
Fijar `market.bess_cycle_cost_eur_per_mwh = 10.0` €/MWh descargado (`kind: design`, `typical_range: [5.0, 25.0]`, `decided_in: ADR-0022`).

### Justificación y referencias públicas consultadas
- **CAPEX de sistema LFP utility-scale:** Fraunhofer ISE (*Levelized Cost of Electricity – Renewable Energy Technologies*, julio de 2024) sitúa la inversión total de sistemas estacionarios utility-scale en `400–800 €/kWh` (media del sector para 4 h en descenso hacia el límite inferior), coherente con las proyecciones de NREL (*Cost Projections for Utility-Scale Battery Storage*, 2023/2025). En sistemas llave en mano, la fracción correspondiente estrictamente a celdas y bastidores reemplazables se sitúa en el orden del 25–35 % (~100–150 €/kWh).
- **Vida útil por ciclado:** la correlación empírica verificada NREL BLAST-Lite `Lfp_Gr_250AhPrismatic` (`doi:10.1016/j.est.2023.109042`, ADR 0023) a 25 °C y 90 % DoD arroja un desgaste por ciclado de `~8,3 %` tras `~3.285 EFC` (1 ciclo/día durante 10 años), lo que proyecta del orden de `8.000–10.000 EFC` antes de alcanzar el umbral combinado de reemplazo de celdas.
- **Orden resultante:** amortizar ~80–120 €/kWh reemplazables sobre `~8.000–10.000` ciclos útiles arroja un coste marginal de desgaste puramente por ciclado del orden de **10 €/MWh** descargado (dentro del rango `[5,0, 25,0]` €/MWh). Al tratarse de una derivada de diseño sobre rangos publicados (no un coeficiente medido en catálogo), permanece explícitamente como `kind: design`, `verified: false`.

## Impacto en el caso de estudio (`2026-05-26`)
- Con `0,0 €/MWh`: `8` cambios de signo carga/descarga, `335,15 MWh` descargados, `58.350,02 €` brutos.
- Con `10,0 €/MWh`: elimina las micro-alternancias marginales (`2` transiciones limpias carga mediodía → descarga tarde/noche), reduce los ciclos marginales a `324,20 MWh` descargados (`−10,95 MWh` de desgaste evitado) con un impacto en ingreso bruto de solo `−65,30 €` (`−0,11 %`, `58.284,72 €`). Con `15,0 €/MWh` el despacho físico resulta idéntico al de `10,0 €/MWh`, lo que confirma que `10,0 €/MWh` sitúa el despacho en una meseta estable.

## Consecuencias y alcance
- Los manifiestos diarios (`launch_day` / `real_day`) y la simulación anual (`annual.py`) siguen publicando el **ingreso bruto de mercado OMIE** (`hybrid_revenue_eur`) para preservar la reconciliación contable exacta `sum(precio × P_POI × dt)`, e incorporan además los campos explícitos `bess_cycle_cost_eur` y `hybrid_net_after_cycle_cost_eur`.
- Cambia `registry_hash` y obliga a regenerar los artefactos y contrastar `docs/VALIDATION.md` §2.5.
