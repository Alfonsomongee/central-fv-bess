# ADR 0005 — Parámetros de diseño de la semana 1 (FV, BESS, PPC, mercado y red)

- Estado: aceptada (aprobada por el autor el 2026-12-07 tras T6)
- Fecha: 2026-12-07
- Complementa: ADR 0001 (planta de referencia), ADR 0002 (emplazamiento y BESS 96 MW / 384 MWh)
- Cierra: `OPEN_QUESTIONS` (margen de reactiva de inversores FV en el POI); aclara `VALIDATION §2.2` (energía nominal vs útil del contenedor BESS)

## Contexto

Las ADR 0001 y 0002 cerraron la escala de la planta ficticia Vega del Guadiana (`162 MWp` / `120 MW` FV,
`96 MW` / `384 MWh` BESS en 64 contenedores, `120 MW` de acceso en 220 kV, término de Mérida), pero
dejaron abiertos los parámetros de ingeniería necesarios para los modelos de la semana 1 (`vega.pv`,
`vega.bess`, `vega.ppc`, `vega.market`) y los 39 valores eléctricos introducidos como `illustrative` en T5.

Además, la verificación contra fuentes primarias (T6) aportó dos datos vinculantes para cerrar el diseño:
1. La **Orden TED/749/2020** (`BOE-A-2020-8965`, Anexo I §2.3.2.1, Fig. 10–11) —mantenida por el
   **RD 1064/2026** (Anexos II y VI, vigor 01-01-2027)— exige a un MPE tipo D en 220 kV una capacidad
   de potencia reactiva en el POI de $Q/P_{\max} \in [-0,3,\; +0,3]$ ($\pm 36\text{ Mvar}$ a $120\text{ MW}$)
   en $0,95\text{–}1,05\text{ pu}$ (extendido a $0,90\text{–}1,10\text{ pu}$ con OLTC), compensando las
   pérdidas reactivas internas de la planta. La **Resolución CNMC de 30-06-2026** (P.O. 7.4, apdo. 6.1.1)
   establece además que la capacidad reactiva obligatoria de una instalación híbrida es la suma de las
   capacidades obligatorias de sus módulos constituyentes.
2. El flujo de cargas en pandapower sobre `data/topology/plant.yaml` (T6) mostró que entregar
   $120\text{ MW} + 36\text{ Mvar}$ en el POI **solo con el campo FV** exige `134,3 MVA` ($S/P \ge 1,12$)
   por `~19,8 Mvar` de pérdidas inductivas internas en trafos y líneas, superando los `132 MVA`
   provisionales (`20 × 6,6 MVA`).

## Decisión

### 1. Campo fotovoltaico (`pv.*`) y dimensionado de reactiva (Opción A)

Se adopta el **dimensionado autónomo del campo FV para el requisito de reactiva en el POI** (`S/P ≥ 1,15`),
de modo que el campo FV cumpla $\pm 36\text{ Mvar}$ en el POI a plena potencia activa incluso con el BESS
desconectado y sin consumir capacidad reactiva del almacenamiento bajo P.O. 7.4 §6.1.1.

| Parámetro | Clave en registro | Valor | Rango típico | Motivo |
|---|---|---:|---|---|
| Módulo bifacial TOPCon | `pv.module_power_wp` | **660 Wp** | `[620, 720]` | Centro de la clase fijada en ADR 0001; dimensiones `2,38 × 1,30 m` |
| Cadena y tensión DC | `pv.modules_per_string_count`, `pv.string_max_voltage_v` | **28**, **1500 V** | `[26, 30]` | Estándar utility-scale IEC 1500 Vdc (`18,48 kWp/string`) |
| Coeficiente térmico | `pv.module_temp_coeff_pdc_pct_per_k` | **−0,30 %/K** | `[-0,32, -0,28]` | Típico de células n-type TOPCon |
| Bifacialidad nominal / efectiva | `pv.bifaciality_nominal_ratio` / `pv.bifaciality_effective_ratio` | **0,80** / **0,68** | `[0,75, 0,85]` / `[0,60, 0,72]` | Descuento del 15 % sobre nominal (ADR 0001) para evitar sobrestimar ganancia trasera |
| Albedo del terreno | `pv.albedo_ratio` | **0,22** | `[0,18, 0,28]` | Suelo agrícola / dehesa extremeña |
| Seguidor 1P N-S | `pv.tracker_max_tilt_deg`, `pv.tracker_gcr_ratio`, `pv.tracker_axis_height_m` | **±60°**, **0,38**, **1,5 m** | GCR `[0,33, 0,42]` | Configuración estándar 1P con backtracking en España |
| Modelo térmico Faiman | `pv.faiman_u0_w_per_m2_k`, `pv.faiman_u1_w_per_m2_k_per_ms` | **25,0**, **6,84** | — | Parámetros de referencia `pvlib.temperature.faiman` para montaje abierto |
| Pérdidas DC / sistema | `pv.dc_soiling_loss_pct`, `mismatch`, `wiring`, `availability` | **2,0 / 1,0 / 1,5 / 1,0 %** | — | Total `~5,5 %` en DC/sistema; las pérdidas AC en MT/AT las calcula `vega.grid` (sin doble conteo) |
| Inversor string | `pv.inverter_ac_power_kw`, `pv.inverter_apparent_power_kva`, `pv.inverter_efficiency_pct` | **300 kW / 350 kVA**, **98,6 %** | `[98,2, 99,0] %` | Clase string 800 Vac / 1500 Vdc con $S/P = 1,167 \ge 1,15$ |
| Ratio mínimo S/P y estación MT | `pv.inverter_s_over_p_min_ratio`, `pv.mv_station_rating_mva` | **1,15**, **7,0 MVA** | `[6,0, 7,5] MVA` | 20 inversores × 350 kVA = `7,0 MVA` por estación (`20 × 7,0 = 140 MVA`); FV sola cumple `120 MW ± 36 Mvar` en el POI |

El número exacto de módulos, strings, seguidores, inversores y estaciones MT lo calculará `vega.pv.layout`
en T8; `pv.mv_stations_per_feeder_count` (`5`) se mantiene como `illustrative` provisional hasta entonces.

### 2. Sistema de almacenamiento BESS (`bess.*`)

Se fija explícitamente que los **`6,0 MWh` por contenedor (`384 MWh` totales) son energía nominal instalada
al inicio de vida (BOL)** (aclara `VALIDATION §2.2`), evitando sobredimensionamiento oculto.

| Parámetro | Clave en registro | Valor | Rango típico | Motivo |
|---|---|---:|---|---|
| Química y base energética | `bess.chemistry_code`, `bess.energy_basis_code` | **`LFP`**, **`nominal_bol`** | — | `384 MWh` nominales; con SoC 5–95 %, energía útil DC = `345,6 MWh` (~`3,38 h` continuas a `96 MW` AC) |
| Ventana operativa de SoC | `bess.soc_min_pct`, `bess.soc_max_pct` | **5 %** – **95 %** | `[5, 10]` – `[90, 95]` | Práctica utility-scale LFP para proteger vida útil y margen operativo |
| Rendimiento RTE AC-AC | `bess.rte_ac_pct` | **88,0 %** | `[85,0, 90,0]` | En bornes AC del PCS ($\eta_{\text{ch}} = \eta_{\text{dis}} = \sqrt{0,88} \approx 0,9381$); pérdidas MT/AT calculadas por `vega.grid` |
| Servicios auxiliares | `bess.aux_standby_pct`, `bess.aux_active_pct` | **0,35 %** $P_{\text{nom}}$ + **0,50 %** $|P|$ | — | Refrigeración líquida, climatización y BMS en espera y en carga/descarga |
| Térmica de celda | `bess.cell_temp_nominal_c`, `bess.cell_temp_alarm_c` | **28 °C** / **45 °C** | `[22, 32]` / `[42, 50]` | Consigna de refrigeración líquida y umbral preventivo |
| Recinto con huella de 20 ft | `bess.container_length_m`, `width_m`, `height_m`, `mass_t` | **6,06 × 2,44 × 2,90 m**, **46 t** | masa `[42, 50] t` | Redactado como «recinto con huella de 20 ft» (no «ISO 20 ft estándar», cuyo límite ISO 668 es ~30,5–36 t); `verified: false` hasta abrir ≥ 2 fichas PDF directas |

### 3. PPC y despacho de mercado (`ppc.*`, `market.*`)

| Parámetro | Clave en registro | Valor | Rango típico | Motivo |
|---|---|---:|---|---|
| Rampa operativa del PPC | `ppc.poi_ramp_rate_pct_per_min` | **10 %/min** (`12 MW/min`) | `[5, 20]` | Rampa en operación normal; en transitorios de frecuencia/GFM respeta la temporización de 30 s del RD 1064/2026 Anexo V |
| Carga desde red por defecto | `ppc.charge_from_grid_default_flag` | **`false`** | — | Hibridación cargada prioritariamente desde FV (ADR 0002); activable por escenario |
| Modo de control de reactiva | `ppc.reactive_control_mode_code` | **`voltage_q_combined`** | — | Esquema combinado Q/V requerido por RD 1064/2026 Anexo II §1.2.2 |
| Paso y condición cíclica MILP | `market.timestep_min`, `market.initial_soc_pct`, `market.final_soc_min_pct` | **15 min**, **20 %**, **20 %** | — | Paso de 15 min alineado con OMIE (01-10-2025); `SoC_fin ≥ SoC_inicio` evita regalar energía del día anterior |
| Coste marginal de ciclado | `market.bess_cycle_cost_eur_per_mwh` | **0 €/MWh** | `[0, 20]` | Caso base de arbitraje puro sin penalización; configurable para análisis de sensibilidad |

### 4. Reclasificación de los 39 parámetros eléctricos `illustrative` de T5

- **35 parámetros de equipo e instalación** (impedancias `vk`, `vkr`, `pfe`, `i0`, grupo de conexión y OLTC
  de `TR-30-220`, trafos de estaciones MT FV y skids BESS, impedancias y longitudes equivalentes de cables
  30 kV y línea aérea 220 kV, `800 Vac`, 4 circuitos FV y 4 BESS, y consigna nominal `1,0 pu` en el POI)
  pasan de `illustrative` a **`kind: design`** (`decided_in: ADR-0005`), conservando `typical_range` y
  `verified: false` al corresponder a valores típicos de ingeniería de una planta ficticia.
- **`pv.mv_stations_per_feeder_count`** (`5`) permanece `illustrative` de forma provisional hasta que
  `vega.pv.layout` (T8) calcule el reparto exacto.
- **3 parámetros de red externa** (`grid.scr_normal_ratio = 4,5`, `grid.scr_weak_ratio = 1,6` y
  `grid.x_over_r_ratio = 10,0`) **se mantienen explícitamente como `kind: illustrative`** conforme a
  `LEGACY_AUDIT §1` y `MODEL_CARD.md`, porque la subestación de transporte vecina es ficticia y estos
  parámetros dominan los resultados dinámicos.

## Consecuencias

- `data/registry/` pasa a tener solo **4 parámetros `illustrative`** (los 3 del equivalente de red externa
  y el contador provisional de estaciones MT FV hasta T8).
- `engine/tests/validation/test_grid_validation.py` añade un test de verificación pandapower que demuestra
  que el campo FV con `20 × 7,0 MVA = 140 MVA` entrega `120 MW ± 36 Mvar` en el POI de forma autónoma
  dentro de su potencia aparente instalada.
- Queda desbloqueada la implementación de T8 (`vega.pv`), T9 (`vega.bess`), T10 (`vega.ppc`) y T11
  (`vega.market`) sin introducir literales de dominio en el código.
