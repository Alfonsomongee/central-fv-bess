"""Where the revenue that the battery adds over PV alone comes from (ADR 0042).

The difference between a strategy and the PV-only counterfactual is an exact sum, quarter by
quarter, at the boundary of the EMS (no grid losses):

    price * (p_poi - p_pv_only) =   price * p_discharge                 energy sold later
                                  - opportunity(price) * p_charge_pv    what that PV would earn
                                  - price * p_charge_grid               energy bought
                                  + opportunity(price) * avoided        PV that alone was lost
                                  - price * p_aux                       auxiliaries

PV alone stops at a price of zero or below, so its opportunity price is ``max(price, 0)``: energy
stored then gives up nothing, and the curtailment it avoids is worth nothing yet either. That
energy shows its value when it is sold. Cycling is a cost of the plant and not of the market, so
it stays out of the sum.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from vega.market.arbitrage import ArbitrageConfig, pv_only_export_mw


@dataclass(frozen=True)
class AddedValue:
    """Signed contributions to the added revenue; they add up to ``total_eur``."""

    discharge_sale_eur: float
    charge_opportunity_eur: float
    curtailment_avoided_eur: float
    auxiliaries_eur: float
    curtailment_avoided_mwh: float
    auxiliaries_mwh: float

    @property
    def total_eur(self) -> float:
        return (
            self.discharge_sale_eur
            + self.charge_opportunity_eur
            + self.curtailment_avoided_eur
            + self.auxiliaries_eur
        )

    def to_manifest(self, *, revenue_eur: float, pv_only_revenue_eur: float) -> dict[str, float]:
        """Contributions rounded so that they add up to the difference of the rounded revenues."""
        parts = {
            "discharge_sale_eur": self.discharge_sale_eur,
            "charge_opportunity_eur": self.charge_opportunity_eur,
            "curtailment_avoided_eur": self.curtailment_avoided_eur,
            "auxiliaries_eur": self.auxiliaries_eur,
        }
        total_cents = round(revenue_eur * 100) - round(pv_only_revenue_eur * 100)
        cents = _round_to_total([v * 100 for v in parts.values()], total_cents)
        return {
            **{name: c / 100 for name, c in zip(parts, cents, strict=True)},
            "total_eur": total_cents / 100,
            "curtailment_avoided_mwh": round(self.curtailment_avoided_mwh, 3) + 0.0,  # no -0.0
            "auxiliaries_mwh": round(self.auxiliaries_mwh, 3),
        }


def _round_to_total(values: list[float], total: int) -> list[int]:
    """Round to integers that add up to ``total``, moving the ones that rounding moved most.

    Rounding can move each value and each of the two revenues by at most one: a larger gap is a
    wrong account, not a rounding.
    """
    rounded = [round(v) for v in values]
    if abs(total - sum(rounded)) > len(values) + 2:
        raise ValueError(f"The breakdown {rounded} does not add up to {total} cents")
    while gap := total - sum(rounded):
        step = 1 if gap > 0 else -1
        errors = [step * (v - r) for v, r in zip(values, rounded, strict=True)]
        rounded[errors.index(max(errors))] += step
    return rounded


def added_value(
    *,
    prices_eur_per_mwh: np.ndarray,
    pv_available_mw: np.ndarray,
    p_pv_mw: np.ndarray,
    p_charge_mw: np.ndarray,
    p_discharge_mw: np.ndarray,
    p_aux_mw: np.ndarray,
    cfg: ArbitrageConfig,
) -> AddedValue:
    """Break down the revenue of a dispatch against the same day with PV alone."""
    price = prices_eur_per_mwh
    opportunity = np.maximum(price, 0.0)
    charge_from_pv = np.minimum(p_charge_mw, p_pv_mw)
    charge_from_grid = p_charge_mw - charge_from_pv
    avoided = p_pv_mw - pv_only_export_mw(price, pv_available_mw, cfg.p_access_mw)
    dt_h = cfg.dt_h
    return AddedValue(
        discharge_sale_eur=float(np.sum(price * p_discharge_mw) * dt_h),
        charge_opportunity_eur=-float(
            np.sum(opportunity * charge_from_pv + price * charge_from_grid) * dt_h
        ),
        curtailment_avoided_eur=float(np.sum(opportunity * avoided) * dt_h),
        auxiliaries_eur=-float(np.sum(price * p_aux_mw) * dt_h),
        curtailment_avoided_mwh=float(np.sum(avoided) * dt_h),
        auxiliaries_mwh=float(np.sum(p_aux_mw) * dt_h),
    )
