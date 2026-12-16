"""Multi-year LFP capacity fade model (NREL BLAST-Lite ``Lfp_Gr_250AhPrismatic``, ADR 0023).

Implements the open-source BSD-3-Clause capacity degradation model fitted to large-format (>250 Ah)
prismatic LFP-graphite cells (Gasper et al., J. Energy Storage, 2023, doi:10.1016/j.est.2023.109042)
with the Safari & Delacourt (2011) graphite anode potential ``Ua(SoC)``.

References:
    [blast-lite] modelo Lfp_Gr_250AhPrismatic, _params_life (líneas 96 a 109 del commit fdd0c77)
    [gasper2023] datos de envejecimiento del modelo
    [safari2011] potencial del ánodo Ua(SoC)
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import numpy as np

from vega.registry.check import Registry


def _num(reg: Registry, key: str) -> float:
    val = reg.parameters[key].value
    if not isinstance(val, int | float) or isinstance(val, bool):
        raise TypeError(f"Registry parameter {key!r} must be numeric, got {type(val).__name__}")
    return float(val)


@dataclass(frozen=True)
class LfpDegradationParams:
    """Empirical calendar + cycling coefficients of NREL BLAST-Lite ``Lfp_Gr_250AhPrismatic``."""

    p1: float
    p2: float
    p3: float
    pcal: float
    p4: float
    p5: float
    p6: float
    p7: float
    p8: float
    pcyc: float

    @classmethod
    def from_registry(cls, reg: Registry) -> LfpDegradationParams:
        return cls(
            p1=_num(reg, "bess.deg_lfp_p1_ratio"),
            p2=_num(reg, "bess.deg_lfp_p2_ratio"),
            p3=_num(reg, "bess.deg_lfp_p3_ratio"),
            pcal=_num(reg, "bess.deg_lfp_pcal_ratio"),
            p4=_num(reg, "bess.deg_lfp_p4_ratio"),
            p5=_num(reg, "bess.deg_lfp_p5_ratio"),
            p6=_num(reg, "bess.deg_lfp_p6_ratio"),
            p7=_num(reg, "bess.deg_lfp_p7_ratio"),
            p8=_num(reg, "bess.deg_lfp_p8_ratio"),
            pcyc=_num(reg, "bess.deg_lfp_pcyc_ratio"),
        )


@dataclass(frozen=True)
class YearlyDegradationPoint:
    """End-of-year health and usable energy snapshot (Year 0 is BOL)."""

    year: int
    soh_pct: float
    calendar_loss_pct: float
    cycling_loss_pct: float
    usable_energy_mwh: float
    cumulative_efc: float
    projected_shifted_mwh: float
    projected_added_revenue_eur: float

    def to_dict(self) -> dict[str, int | float]:
        return {
            "year": self.year,
            "soh_pct": round(self.soh_pct, 2),
            "calendar_loss_pct": round(self.calendar_loss_pct, 2),
            "cycling_loss_pct": round(self.cycling_loss_pct, 2),
            "usable_energy_mwh": round(self.usable_energy_mwh, 2),
            "cumulative_efc": round(self.cumulative_efc, 1),
            "projected_shifted_mwh": round(self.projected_shifted_mwh, 1),
            "projected_added_revenue_eur": round(self.projected_added_revenue_eur, 0),
        }


def graphite_anode_potential_v(soc_frac: np.ndarray) -> np.ndarray:
    """Anode-to-Li+ potential Ua(SoC) from Safari & Delacourt (2011), as in BLAST-Lite."""
    soc = np.clip(np.asarray(soc_frac, dtype=float), 0.0, 1.0)
    xa = 8.5e-3 + soc * (0.78 - 8.5e-3)  # literal-ok: Safari & Delacourt 2011 stoichiometry
    ua = (
        0.6379  # literal-ok: Safari & Delacourt 2011 graphite Ua(soc)
        + 0.5416 * np.exp(-305.5309 * xa)  # literal-ok: Safari & Delacourt 2011 graphite Ua(soc)
        + 0.044 * np.tanh(-(xa - 0.1958) / 0.1088)  # literal-ok: Safari & Delacourt 2011
        - 0.1978 * np.tanh((xa - 1.0571) / 0.0854)  # literal-ok: Safari & Delacourt 2011
        - 0.6875 * np.tanh((xa + 0.0117) / 0.0529)  # literal-ok: Safari & Delacourt 2011
        - 0.0175 * np.tanh((xa - 0.5692) / 0.0875)  # literal-ok: Safari & Delacourt 2011
    )
    return np.asarray(ua, dtype=float)


def update_power_state(y0: float, dx: float, k: float, p: float) -> float:
    """Differential power-law state increment matching BLAST-Lite ``_update_power_state``."""
    if dx <= 0.0 or k <= 0.0:
        return 0.0
    if y0 <= 0.0:
        return float(k * (dx**p))
    dydx = float(k * p * ((y0 / k) ** ((p - 1.0) / p)))
    return float(dydx * dx)


@dataclass(frozen=True)
class _DayStressorSummary:
    delta_t_days: float
    delta_efc_base: float
    dod: float
    crate_base: float
    kcal: float
    temp_k_mean: float


def _extract_day_summaries(
    soc_pct_series: np.ndarray,
    temp_cell_c_series: np.ndarray,
    dt_h: float,
    params: LfpDegradationParams,
) -> list[_DayStressorSummary]:
    """Slice a multi-day quarter-hourly profile into daily BLAST-Lite stressor summaries."""
    hours_per_day = 24.0  # literal-ok: hours per day
    steps_per_day = max(1, round(hours_per_day / dt_h))
    kelvin_offset = 273.15  # literal-ok: Celsius to Kelvin offset
    crate_active_min = 1e-2  # literal-ok: BLAST-Lite storage C-rate noise floor
    n_total = len(soc_pct_series)
    summaries: list[_DayStressorSummary] = []

    for start in range(0, n_total, steps_per_day):
        end = min(n_total, start + steps_per_day)
        if end - start < 2:
            continue
        soc = np.clip(soc_pct_series[start:end] / 100.0, 0.0, 1.0)
        temp_k = temp_cell_c_series[start:end] + kelvin_offset
        t_h = np.arange(len(soc), dtype=float) * dt_h
        t_s = t_h * 3600.0
        delta_t_s = float(t_s[-1] - t_s[0])
        delta_t_days = (len(soc) * dt_h) / 24.0  # literal-ok: hours per day

        ua = graphite_anode_potential_v(soc)
        kcal_inst = abs(params.p1) * np.exp(params.p2 / temp_k) * np.exp(params.p3 * ua / temp_k)
        kcal = float(np.trapezoid(kcal_inst, x=t_s) / delta_t_s)

        delta_efc_base = float(np.sum(np.abs(np.diff(soc))) / 2.0)
        dod = float(np.max(soc) - np.min(soc))
        inst_crate = np.abs(np.diff(soc) / dt_h)
        inst_crate = np.where(inst_crate < crate_active_min, 0.0, inst_crate)
        day_days = max(1e-9, t_h[-1] / hours_per_day)
        t_days = t_h[1:] / hours_per_day
        crate_base = float(np.trapezoid(inst_crate, x=t_days) / day_days)

        summaries.append(
            _DayStressorSummary(
                delta_t_days=delta_t_days,
                delta_efc_base=delta_efc_base,
                dod=dod,
                crate_base=crate_base,
                kcal=kcal,
                temp_k_mean=float(np.mean(temp_k)),
            )
        )
    return summaries


def simulate_degradation_multiyear(
    *,
    soc_pct_series: np.ndarray,
    temp_cell_c_series: np.ndarray,
    dt_h: float,
    params: LfpDegradationParams,
    e_nom_mwh: float,
    soc_min_pct: float,
    soc_max_pct: float,
    years: int = 10,
    annual_shifted_mwh_y1: float = 0.0,
    annual_added_revenue_y1_eur: float = 0.0,
) -> list[YearlyDegradationPoint]:
    """Repeat the annual SoC/temp trajectory over ``years`` using BLAST-Lite updates."""
    if len(soc_pct_series) != len(temp_cell_c_series):
        raise ValueError("soc_pct_series and temp_cell_c_series must have equal length")
    if years < 1:
        raise ValueError("years must be >= 1")

    summaries = _extract_day_summaries(soc_pct_series, temp_cell_c_series, dt_h, params)
    if not summaries:
        raise ValueError("Operational profile is too short to extract daily stressors")

    usable_bol = e_nom_mwh * (soc_max_pct - soc_min_pct) / 100.0
    points: list[YearlyDegradationPoint] = [
        YearlyDegradationPoint(
            year=0,
            soh_pct=100.0,
            calendar_loss_pct=0.0,
            cycling_loss_pct=0.0,
            usable_energy_mwh=usable_bol,
            cumulative_efc=0.0,
            projected_shifted_mwh=0.0,
            projected_added_revenue_eur=0.0,
        )
    ]

    q_t = 0.0
    q_efc = 0.0
    cum_efc = 0.0

    for year in range(1, years + 1):
        for s in summaries:
            soh = max(0.0, 1.0 - q_t - q_efc)
            de = s.delta_efc_base * soh
            crate_eff = s.crate_base * soh
            temp_factor = float(
                np.exp(params.p7 / s.temp_k_mean) + np.exp(-params.p8 / s.temp_k_mean)
            )
            kcyc = (params.p4 + params.p5 * s.dod + params.p6 * crate_eff) * temp_factor

            q_t += update_power_state(q_t, s.delta_t_days, s.kcal, params.pcal)
            q_efc += update_power_state(q_efc, de, kcyc, params.pcyc)
            cum_efc += de

        soh_end = max(0.0, 1.0 - q_t - q_efc)
        points.append(
            YearlyDegradationPoint(
                year=year,
                soh_pct=soh_end * 100.0,
                calendar_loss_pct=q_t * 100.0,
                cycling_loss_pct=q_efc * 100.0,
                usable_energy_mwh=usable_bol * soh_end,
                cumulative_efc=cum_efc,
                projected_shifted_mwh=annual_shifted_mwh_y1 * soh_end,
                projected_added_revenue_eur=annual_added_revenue_y1_eur * soh_end,
            )
        )
    return points


def degradation_to_dicts(points: list[YearlyDegradationPoint]) -> list[dict[str, Any]]:
    """Serialize yearly degradation points for ``year.json``."""
    return [pt.to_dict() for pt in points]
