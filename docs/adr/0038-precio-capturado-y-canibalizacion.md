# ADR 0038 — Métricas de precio capturado y canibalización solar

- Estado: **aceptada** (2026-12-16, el autor pidió implementar las mejoras; `PRODUCT.md` §8 enmendado). Publicado en `apps/web/public/runs/capture_prices.json` y leído en «El año»
- Fecha: 2026-12-16
- Relacionadas: ADR 0020 (año real), ADR 0024 (contorno EMS y `pv_only`), ADR 0028 (licencias), ADR 0033 (trazabilidad), `docs/research/EXPLORACION_DATOS.md` §3 y §7.1.

## Contexto

La simulación anual actual (`apps/web/public/runs/year.json`) calcula y muestra los ingresos anuales de la planta híbrida (`26 084 997 €`) frente al contrafactual «solo FV» (`13 242 905 €`), pero el visitante sigue sin ver de forma explícita por qué el valor del MWh solar cae al mediodía (canibalización solar) y en qué medida la batería recupera ese valor desplazando energía hacia las horas de precio alto.

La exploración de Línea A (`scripts/research/explore_line_a.py`, `2026-12-16`) midió sobre los datos ya existentes en el repositorio (`data/market/omie_year_2025-12_2026-11.csv` y `data/weather/open_meteo_merida_year_2025-12_2026-11.csv`) que, frente a un precio medio aritmético de mercado (*baseload*) de `90,00 €/MWh`:

- la FV disponible sin recorte capturaría `40,56 €/MWh` (`45,1 %` del *baseload*; en febrero de 2026 cae hasta `1,24 €/MWh`, un `7,5 %`);
- la FV sola exportada (recortando precios `<= 0 €/MWh` y vertidos `> 120 MW`) captura `60,84 €/MWh`;
- la planta híbrida exportando neto en el POI captura `104,21 €/MWh` (`115,8 %`, ganancia de `+43,37 €/MWh`).

## Decisión

1. **Nuevo módulo determinista de motor (`engine/vega/sim/capture.py`):**
   - Calcular para el año completo y para cada mes natural (`YYYY-MM`, zona `Europe/Madrid`):
     - precio medio aritmético de mercado (`baseload_eur_mwh`);
     - precio capturado por la FV disponible limitada a acceso (`min(pv_avail, p_access)` sin recorte económico, `pv_no_curtail_captured_eur_mwh`);
     - precio capturado por la FV sola exportada con recorte económico cuando `price <= 0` (`pv_only_exported_captured_eur_mwh`);
     - precio capturado neto híbrido en el POI (`hybrid_net_captured_eur_mwh`);
     - ratios de captura (`pv_capture_ratio_pct`, `hybrid_capture_ratio_pct`), descuento de canibalización (`€/MWh` y `%`) y ganancia de captura por la batería (`capture_gain_eur_mwh`).
   - Todas las cifras se calculan a partir de las mismas series reales de `omie_year_*.csv` (`omie-marginal`), `open_meteo_merida_year_*.csv` (`open-meteo`, `hersbach2020`), `simulate_pv` y el despacho MILP de 48 h + `BessModel` (`scipy-1.16`, `huangfu2018`).
2. **Contrato de datos y validación:**
   - Esquema validado en Pydantic v2 en el motor; el comando `python -m vega capture --out-dir <tmp>` escribe `capture_prices.json` en un directorio temporal (sin tocar `apps/web/public/` hasta aprobar el diseño visual en `PRODUCT.md`).
3. **Licencias y trazabilidad:**
   - Cero fuentes nuevas (usa `omie-marginal` y `open-meteo` / `hersbach2020`, ya cubiertas en `docs/DATA_LICENSES.md`).
   - Registro en `data/bibliography/references.yaml` y docstrings `References:` conformes a `scripts/check_citations.py`.

## Consecuencias

- Permite implementar y verificar en fase 3 un prototipo limpio y offline en el motor sin ampliar costes de Actions ni cambiar la interfaz web.
- Cuando se apruebe la integración visual, los 12 puntos mensuales y KPIs anuales pueden encajar en la vista «El año» (`apps/web`) añadiendo `< 5 kB` al artefacto anual o como JSON adjunto.
