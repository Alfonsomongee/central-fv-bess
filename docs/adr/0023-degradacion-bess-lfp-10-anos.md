# ADR 0023 — Modelo de degradación LFP a 10 años (NREL BLAST-Lite `Lfp_Gr_250AhPrismatic`)

- Estado: aceptada
- Fecha: 2026-12-12
- Relacionada: ADR 0002 (capacidad BOL), ADR 0005 (parámetros BESS), ADR 0020 (simulación anual), ADR 0022 (coste de ciclado), `docs/VALIDATION.md` §2.2.

## Contexto
La matriz de validación (`docs/VALIDATION.md` §2.2) dejaba pendiente contrastar la retención de capacidad a 10 años bajo 1 ciclo/día frente a una publicación de referencia (`±2 pp`), mientras `MODEL_CARD.md` declaraba la ausencia de envejecimiento plurianual (`ROADMAP` actualización 7).

## Decisión
Adoptar el modelo semi-empírico abierto **NREL BLAST-Lite `Lfp_Gr_250AhPrismatic`** (Gasper et al., *Journal of Energy Storage*, 2023, `doi:10.1016/j.est.2023.109042`, licencia BSD-3-Clause; implementación oficial en `NatLabRockies/BLAST-Lite`), calibrado sobre celdas prismáticas LFP-grafito de gran formato (`>250 Ah`) para almacenamiento estacionario.

### Ecuaciones e integración diaria
- **Potencial de ánodo grafito `Ua(SoC)`:** ecuación de Safari & Delacourt (*J. Electrochem. Soc.* 158(5), A562, 2011, `doi:10.1149/1.3567007`) incorporada en `BatteryDegradationModel._get_Ua` de BLAST-Lite (`Xa = 0,0085 + SoC · (0,78 − 0,0085)`).
- **Tasa de envejecimiento calendario:** `k_cal = |p1| · exp(p2 / T_K) · exp(p3 · Ua / T_K)` promediada temporalmente en cada jornada (`q_loss_t(t) = k_cal · t_días^p_cal`).
- **Tasa de envejecimiento por ciclado:** `k_cyc = (p4 + p5 · DoD + p6 · C_rate) · (exp(p7 / T_K) + exp(−p8 / T_K))` (`q_loss_efc(EFC) = k_cyc · EFC^p_cyc`), reescalando `ΔEFC` y `C_rate` diarios por el estado de salud `SoH` vigente (ventana de SoC constante).
- **Actualización de estado diferencial:** `_update_power_state` de BLAST-Lite (`dy = k · p · (y0 / k)^((p − 1)/p) · dx`), manteniendo `SoH = 1 − q_loss_t − q_loss_efc`.
- **Los 10 coeficientes verificados en fuente primaria:** se incorporan a `data/registry/bess.yaml` con `verified: true` (`bess.deg_lfp_p1_ratio` .. `bess.deg_lfp_pcyc_ratio`).

## Contraste de referencia (`VALIDATION` §2.2)
Simulación de referencia a `25 °C` constantes con 1 ciclo diario en ventana `[5 %, 95 %]` (4 h carga + 4 h descarga, `0,225 C` activos):
- **Año 1:** `SoH = 97,95 %` (`−0,74 %` calendario, `−1,31 %` ciclado).
- **Año 5:** `SoH = 93,45 %` (`−1,73 %` calendario, `−4,82 %` ciclado).
- **Año 10:** `SoH = 89,17 %` (`−2,49 %` calendario, `−8,33 %` ciclado; forma cerrada constante sin reescalado: `88,62 %`).

## Alcance y límites declarados
- La proyección a 10 años incluida en `year.json` (`degradation_10y`) repite el perfil operativo real de 365 días (SoC y temperatura de celda `BessModel`) sin modelar aumento de potencia/energía de reposición (*augmentation* DC) ni reoptimizar el MILP cada año; la energía desplazada y los ingresos de años futuros se escalan en primera aproximación por `SoH(año) / 100`.
- Válido dentro del rango experimental del ajuste (`10–45 °C`).
