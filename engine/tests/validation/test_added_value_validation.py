"""VALIDATION §2.5: where the revenue that the battery adds comes from (ADR 0042)."""

from __future__ import annotations

from dataclasses import replace

import numpy as np
import pytest
from synthetic_days import synthetic_day

from vega.bess import BessModel
from vega.market import (
    AddedValue,
    ArbitrageConfig,
    EmsComparison,
    EmsRuleConfig,
    added_value,
    compare_ems_strategies,
)
from vega.registry.check import load_registry

REG = load_registry()
CFG = ArbitrageConfig.from_registry(REG)
EUR_PARTS = (
    "discharge_sale_eur",
    "charge_opportunity_eur",
    "curtailment_avoided_eur",
    "auxiliaries_eur",
)


def _by_hand(cfg: ArbitrageConfig = CFG, **series: list[float]) -> AddedValue:
    zeros = [0.0] * len(series["prices"])
    p = {
        k: np.array(series.get(k, zeros)) for k in ("available", "pv", "charge", "discharge", "aux")
    }
    return added_value(
        prices_eur_per_mwh=np.array(series["prices"]),
        pv_available_mw=p["available"],
        p_pv_mw=p["pv"],
        p_charge_mw=p["charge"],
        p_discharge_mw=p["discharge"],
        p_aux_mw=p["aux"],
        cfg=cfg,
    )


def test_each_source_of_revenue_by_hand() -> None:
    """Four quarters, one per case; every figure is worked out in the comments.

    1. 40 EUR/MWh, 100 MW of sun, 20 MW stored: gives up 20 x 0.25 x 40 = 200 EUR.
    2. 40 EUR/MWh, 130 MW of sun over an access of 120: stores 10 MW that would be lost.
       The charge counts at 40 (100 EUR) and the avoided curtailment gives it back.
    3. -10 EUR/MWh, 80 MW of sun: PV alone would stop, so storing 50 MW gives up nothing.
    4. 100 EUR/MWh, night: sells 60 MW, 1500 EUR, and the auxiliaries spend 1 MW, 25 EUR.
    """
    got = _by_hand(
        prices=[40.0, 40.0, -10.0, 100.0],
        available=[100.0, 130.0, 80.0, 0.0],
        pv=[100.0, 130.0, 50.0, 0.0],
        charge=[20.0, 10.0, 50.0, 0.0],
        discharge=[0.0, 0.0, 0.0, 60.0],
        aux=[0.0, 0.0, 0.0, 1.0],
    )
    assert got.discharge_sale_eur == pytest.approx(1500.0, abs=1e-9)
    assert got.charge_opportunity_eur == pytest.approx(-300.0, abs=1e-9)
    assert got.curtailment_avoided_eur == pytest.approx(100.0, abs=1e-9)
    assert got.auxiliaries_eur == pytest.approx(-25.0, abs=1e-9)
    assert got.total_eur == pytest.approx(1275.0, abs=1e-9)
    # 10 MW of clipping and 50 MW at a negative price, a quarter each.
    assert got.curtailment_avoided_mwh == pytest.approx(15.0, abs=1e-12)
    assert got.auxiliaries_mwh == pytest.approx(0.25, abs=1e-12)


def test_energy_bought_from_the_grid_pays_its_price_even_when_negative() -> None:
    """20 MW from the grid at -10 EUR/MWh for a quarter: the plant is paid 50 EUR."""
    cfg = replace(CFG, charge_from_grid_allowed=True)
    got = _by_hand(cfg, prices=[-10.0], available=[80.0], charge=[20.0])
    assert got.charge_opportunity_eur == pytest.approx(50.0, abs=1e-9)
    assert got.curtailment_avoided_mwh == 0.0


def test_discharging_while_the_sun_fills_the_access_costs_curtailment() -> None:
    """The battery takes 30 MW of the 120 MW access from a PV plant that could fill it."""
    got = _by_hand(prices=[80.0], available=[120.0], pv=[90.0], discharge=[30.0])
    assert got.curtailment_avoided_eur == pytest.approx(-600.0, abs=1e-9)
    assert got.total_eur == pytest.approx(0.0, abs=1e-9)


def _compare(cfg: ArbitrageConfig, day: dict[str, np.ndarray]) -> EmsComparison:
    return compare_ems_strategies(
        **day,
        arb_cfg=cfg,
        rule_cfg=EmsRuleConfig.from_registry(REG),
        bess_model=BessModel.from_registry(REG),
    )


@pytest.mark.parametrize(
    ("seed", "price_low", "price_high", "sun", "grid"),
    [
        (1, 5.0, 180.0, 90.0, False),  # ordinary day
        (2, -40.0, 90.0, 135.0, False),  # negative prices
        (3, 20.0, 160.0, 220.0, False),  # clipping at the access limit
        (4, 50.0, 50.5, 80.0, False),  # flat prices: nothing to gain by cycling
        (5, -40.0, 120.0, 120.0, True),  # charging from the grid allowed
        (6, -60.0, -1.0, 110.0, False),  # PV alone earns nothing
    ],
)
def test_the_sources_add_up_to_the_published_difference(
    seed: int, price_low: float, price_high: float, sun: float, grid: bool
) -> None:
    """No residual: the parts of the manifest add up to the cent, whatever the day."""
    day = synthetic_day(
        np.random.default_rng(seed), price_low=price_low, price_high=price_high, sun=sun
    )
    manifest = _compare(replace(CFG, charge_from_grid_allowed=grid), day).to_manifest()
    pv_only = manifest["pv_only_revenue_eur"]
    for name, strategy in manifest["strategies"].items():
        value = strategy["added_value"]
        cents = sum(round(value[k] * 100) for k in EUR_PARTS)
        assert cents == round(value["total_eur"] * 100), name
        assert cents == round(strategy["revenue_eur"] * 100) - round(pv_only * 100), name
        assert value["auxiliaries_mwh"] > 0.0


def test_a_breakdown_that_misses_money_is_an_error_not_a_rounding() -> None:
    """Rounding moves a few cents; anything more is a wrong account and must not be published."""
    got = _by_hand(prices=[100.0], available=[50.0], pv=[50.0], discharge=[40.0])
    published = got.to_manifest(revenue_eur=got.total_eur + 0.01, pv_only_revenue_eur=0.0)
    assert published["total_eur"] == pytest.approx(got.total_eur + 0.01, abs=1e-9)
    with pytest.raises(ValueError, match="does not add up"):
        got.to_manifest(revenue_eur=got.total_eur + 1.0, pv_only_revenue_eur=0.0)


def test_a_day_without_cycling_only_pays_the_auxiliaries() -> None:
    day = synthetic_day(np.random.default_rng(4), price_low=50.0, price_high=50.5, sun=80.0)
    optimum = _compare(CFG, day).to_manifest()["strategies"]["perfect_foresight"]
    assert optimum["bess_discharged_mwh"] == 0.0
    value = optimum["added_value"]
    assert value["discharge_sale_eur"] == value["charge_opportunity_eur"] == 0.0
    assert value["curtailment_avoided_eur"] == 0.0
    assert value["total_eur"] == value["auxiliaries_eur"] < 0.0
    assert str(value["curtailment_avoided_mwh"]) == "0.0"
