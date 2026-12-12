# ADR 0024 — Motor EMS en sombra sobre datos reales: reglas fijas, MPC D−1 y cota óptima

- Estado: aceptada
- Fecha: 2026-12-12
- Relacionada: ADR 0006 (MILP de arbitraje), ADR 0014 y ADR 0015 (días reales), ADR 0022 (coste de ciclado).

## Contexto
El optimizador MILP de ADR 0006 calcula el despacho diario con **previsión perfecta** de irradiancia y precios OMIE: proporciona una cota superior teórica útil para auditar el valor máximo del almacenamiento, pero no mide lo que logra un sistema de gestión de energía (EMS) causal en operación real.

En España, a partir de las ~13:00 CET de `D−1`, el precio marginal horario/cuartohorario de OMIE para el día `D` ya es firme, mientras que la producción fotovoltaica solo se conoce mediante previsión meteorológica NWP (Open-Meteo Forecast API), sujeta a error frente a la irradiancia observada por satélite al día siguiente.

## Decisión
Incorporar el módulo `vega.market.ems` para evaluar y publicar lado a lado sobre los mismos datos reales e idéntico modelo físico `BessModel`:
1. **Reglas fijas (`fixed_rules`):** estrategia causal sin optimizador:
   - Carga FV hasta `bess.power_mw` cuando hay vertido por límite de acceso (`P_pv > P_acceso`), cuando `precio ≤ 0 €/MWh` o cuando `precio ≤ min(ems_rule_charge_price_max, percentil(ems_rule_charge_percentile_pct))` durante generación solar.
   - Descarga en las franjas más caras (`precio ≥ percentil(ems_rule_discharge_percentile_pct)`) siempre que el precio supere `coste_medio_carga / RTE + coste_ciclado + ems_rule_discharge_min_margin_eur_per_mwh`, respetando SoC, potencia y límite en el POI.
   - En ejecuciones de un solo día aislado (`launch_day` / `real_day`), mantiene como reserva mínima `market.final_soc_min_pct` para no consumir carga inicial gratuita; en el año continuo (`annual.py`), utiliza toda la ventana `[SoC_min, SoC_max]` arrastrando carga entre días.
2. **Predictivo D−1 (`predictive_mpc`):** *Model Predictive Control* con horizonte deslizante reoptimizado cada hora (`4` cuartos de hora) sobre la previsión FV disponible y el SoC real alcanzado, ejecutado físicamente sobre la FV observada (recortando cargas no respaldadas por el sol real y respetando estrictamente `P_POI ≤ P_acceso`). Permite medir el **coste del error de previsión solar** en euros (`forecast_error_cost_eur = óptimo_teórico − predictivo_MPC`).
3. **Óptimo teórico (`perfect_foresight`):** el MILP de ADR 0006 evaluado sobre `BessModel` a igualdad de contorno con las otras dos estrategias para aislar limpiamente el valor de la información perfecta y el coste de la incertidumbre meteorológica.

## Alcance honesto
- El motor opera exclusivamente en **simulación en abierto (*shadow EMS*)**: nunca actúa sobre equipos físicos ni recibe telemetría de planta real.
- Se limita al **mercado diario OMIE**; no modela mercado intradiario continuo/subastas ni servicios de ajuste de REE (`aFRR`, `mFRR`), que requerirían integrar series reales de `e·sios` en backend.

## Validación (`VALIDATION.md` §1 y §2.5)
- Todas las estrategias verifican conservación de energía de `BessModel`, ventana de SoC, límite en el POI, carga exclusiva desde FV y cero carga/descarga simultánea.
- Sobre los días reales de `engine/tests/fixtures/live/` y `2026-05-26`, `ingreso(reglas) ≤ ingreso(óptimo)` y `ingreso(MPC) ≤ ingreso(óptimo)`, y cuando la previsión coincide con la observación (`pv_forecast == pv_actual`), `ingreso(MPC)` iguala al óptimo teórico.
