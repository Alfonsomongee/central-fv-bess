# Prototipo 2 · Matriz de sensibilidad de dimensionado BESS (`ADR 0039`)

- **Rama:** `research/sensibilidad-bess`
- **Módulo de motor:** [`engine/vega/sim/sensitivity.py`](../../engine/vega/sim/sensitivity.py)
- **Comando CLI:** `engine\.venv\Scripts\python.exe -m vega sensitivity --out-dir <dir_temporal>`
- **Tests offline:** [`engine/tests/test_bess_sensitivity.py`](../../engine/tests/test_bess_sensitivity.py) (fixtures de 3 días en `engine/tests/fixtures/sensitivity_sample_*.csv`)
- **Licencias y bibliografía:** No introduce fuentes nuevas; reutiliza OMIE diario (`[omie-marginal]`), Open-Meteo ERA5 (`[open-meteo]`, `[hersbach2020]`), el modelo FV (`[pvlib-0.16.1]`), el optimizador MILP (`[scipy-1.16]`, `[huangfu2018]`) y la degradación LFP (`[blast-lite]`, `[gasper2023]`, `[safari2011]`), todos en [`docs/DATA_LICENSES.md`](../DATA_LICENSES.md) y [`data/bibliography/references.yaml`](../../data/bibliography/references.yaml).

---

## 1. Ejecución reproducida y metadatos del artefacto

- **Comando ejecutado:** `engine\.venv\Scripts\python.exe -m vega sensitivity --out-dir <scratch>/phase3/sensitivity`
- **Periodo (`Europe/Madrid`):** `2025-12-01` a `2026-11-30` (`365` días locales).
- **`registry_hash`:** `aee977ee8b4923f5da24cf0be15d4fc7a5d7150c07a67c59bb92342b3b6db8f6`
- **Versión de esquema:** `1.0.0` (`artifact_id: "bess-sensitivity"`). El escritor rechaza cualquier ruta dentro de `apps/web/public/`.
- **Parámetros fijos del contorno:**
  - `pv_dc_power_mwp = 162,0 MWp`, `pv_ac_power_mw = 120,0 MW`, `poi_access_mw = 120,0 MW`
  - `cycle_cost_eur_per_mwh = 10,0 €/MWh`, `rte_ac_pct = 88,0 %`, `soc_min_pct = 5,0 %`, `soc_max_pct = 95,0 %`
- **Contrafactual «solo FV» (`pv_only_baseline`):** `13 242 905,01 €` de ingreso anual, `324,413 GWh` disponibles, `217,654 GWh` exportados y `106,760 GWh` recortados (`precio <= 0`).

---

## 2. Matriz completa de 16 configuraciones (`bess_sensitivity.json`)

| Potencia (`P / POI`) | Dur. | `E_nom` (`MWh`) | Ingreso total (`€`) | Añadido vs FV (`€`) | Añadido / MW (`€/MW·año`) | Añadido / MWh (`€/MWh·año`) | Descarga (`GWh`) | EFC Año 1 | Recorte evitado (`GWh`) | SoH Año 10 (`%`) | Añadido 10 años (`€`) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `30 MW` (`0,25`) | `1 h` | `30` | `14 347 745,70` | `1 104 840,69` | `36 828,02` | `36 828,02` | `9,445` | `349,8` | `4,364` | `88,89 %` | `10 272 349,64` |
| `30 MW` (`0,25`) | `2 h` | `60` | `15 435 949,35` | `2 193 044,34` | `73 101,48` | `36 550,74` | `18,320` | `339,3` | `8,535` | `89,06 %` | `20 410 066,38` |
| `30 MW` (`0,25`) | `4 h` | `120` | `17 363 607,13` | `4 120 702,12` | `137 356,74` | `34 339,18` | `35,341` | `327,2` | `16,235` | `89,11 %` | `38 349 773,41` |
| `30 MW` (`0,25`) | `6 h` | `180` | `18 972 648,70` | `5 729 743,69` | `190 991,46` | `31 831,91` | `51,212` | `316,1` | `22,746` | `89,11 %` | `53 305 774,77` |
| `60 MW` (`0,50`) | `1 h` | `60` | `15 445 249,09` | `2 202 344,08` | `36 705,73` | `36 705,73` | `18,545` | `343,4` | `8,695` | `89,02 %` | `20 493 998,99` |
| `60 MW` (`0,50`) | `2 h` | `120` | `17 610 389,61` | `4 367 484,61` | `72 791,41` | `36 395,71` | `36,066` | `333,9` | `17,016` | `89,16 %` | `40 674 106,57` |
| `60 MW` (`0,50`) | `4 h` | `240` | `21 417 331,68` | `8 174 426,68` | `136 240,44` | `34 060,11` | `69,189` | `320,3` | `32,312` | `89,25 %` | `76 146 803,06` |
| `60 MW` (`0,50`) | `6 h` | `360` | `24 553 297,44` | `11 310 392,44` | `188 506,54` | `31 417,76` | `99,243` | `306,3` | `45,218` | `89,34 %` | `105 387 727,29` |
| `96 MW` (`0,80`) | `1 h` | `96` | `16 751 924,37` | `3 509 019,37` | `36 552,29` | `36 552,29` | `29,195` | `337,9` | `13,873` | `89,14 %` | `32 678 662,31` |
| `96 MW` (`0,80`) | `2 h` | `192` | `20 178 508,41` | `6 935 603,40` | `72 245,87` | `36 122,93` | `56,523` | `327,1` | `27,085` | `89,29 %` | `64 646 338,42` |
| **`96 MW` (`0,80`, ref.)** | **`4 h`** | **`384`** | **`26 084 996,70`** | **`12 842 091,69`** | **`133 771,79`** | **`33 442,95`** | **`107,011`** | **`309,6`** | **`51,275`** | **`89,48 %`** | **`119 809 714,56`** |
| `96 MW` (`0,80`) | `6 h` | `576` | `30 828 012,46` | `17 585 107,45` | `183 178,20` | `30 529,70` | `150,474` | `290,3` | `70,980` | `89,70 %` | `164 248 285,10` |
| `120 MW` (`1,00`) | `1 h` | `120` | `17 615 089,61` | `4 372 184,60` | `36 434,87` | `36 434,87` | `36,246` | `335,6` | `17,296` | `89,19 %` | `40 730 741,53` |
| `120 MW` (`1,00`) | `2 h` | `240` | `21 855 013,81` | `8 612 108,80` | `71 767,57` | `35 883,79` | `69,866` | `323,5` | `33,699` | `89,36 %` | `80 310 438,17` |
| `120 MW` (`1,00`) | `4 h` | `480` | `29 008 562,18` | `15 765 657,17` | `131 380,48` | `32 845,12` | `130,278` | `301,6` | `63,267` | `89,64 %` | `147 240 026,38` |
| `120 MW` (`1,00`) | `6 h` | `720` | `34 494 700,18` | `21 251 795,18` | `177 098,29` | `29 516,38` | `180,361` | `278,3` | `86,148` | `89,98 %` | `198 857 317,78` |

### Verificación contra el artefacto anual publicado (`year.json`)

La celda marcada `is_reference: true` (`96 MW / 384 MWh`) coincide al dígito con los indicadores de `apps/web/public/runs/year.json`:

- Ingreso añadido anual: `12 842 091,69 €` (`12 842 092 €` redondeado en `year.json`);
- Ciclos equivalentes Año 1: `309,6 EFC` (`107,011 GWh` descargados);
- Estado de salud al Año 10: `89,48 %` (`2 780,2` ciclos equivalentes acumulados).

---

## 3. Límites del modelo

- **Ingreso operativo bruto sin CAPEX ni O&M:** Las cifras crecen monótonamente con la potencia y duración (`1,10 M€` → `21,25 M€`), pero el rendimiento unitario por MWh instalado cae (`36 828` → `29 516 €/MWh·año`). Sin restar inversión por kW y kWh, la tabla por sí sola no determina el óptimo financiero ni el periodo de retorno.
- **Contorno fijo:** Fija la planta FV (`162 MWp` DC / `120 MW` AC), el acceso (`120 MW`), la eficiencia AC (`88 %`), la ventana de precios D−1 de un único año (`2025-12..2026-11`) y el contorno energético sin pérdidas eléctricas de colector/subestación ni ingresos de mercado intradiario o servicios de ajuste.
- **Proyección a 10 años:** Repite la trayectoria operativa del año 1 sobre el modelo `BLAST-Lite` (`Lfp_Gr_250AhPrismatic`) sin re-optimizar el despacho conforme cae el SoH.

---

## 4. Qué faltaría para llevarlo a la web

1. **Decisión de producto y ADR:** Aprobar `docs/adr/0039-matriz-sensibilidad-bess.md` y enmendar `docs/PRODUCT.md` para integrar el selector/mapa de calor 4×4 en «El año» o «Cómo está hecho · Diseño de la planta».
2. **Esquema y trazabilidad:** Añadir `packages/schema/bess-sensitivity.schema.json`, regenerar tipos (`pnpm schema:gen`) y enlazar en `engine/vega/trace.py`.
3. **Interfaz ES/EN y cautela:** Mostrar de forma destacada que las cifras representan ingresos brutos de arbitraje D−1 sin descontar inversión, destacando la celda de referencia `96 MW / 384 MWh` y opcionalmente cruzando en el futuro estimaciones de CAPEX rotuladas (p. ej. NLR ATB) sin literales en `apps/web/src`.
