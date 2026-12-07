"""Coherence of data/registry/ (ADR 0001 and ADR 0002): derived values must add up."""

import pytest

from vega.registry.check import Registry, load_registry
from vega.registry.generated import Kind


@pytest.fixture(scope="module")
def reg() -> Registry:
    return load_registry()


def _num(reg: Registry, key: str) -> float:
    value = reg.parameters[key].value
    assert isinstance(value, int | float) and not isinstance(value, bool), key
    return float(value)


def test_registry_is_valid(reg: Registry) -> None:
    assert reg.issues == []


def test_bess_containers_add_up(reg: Registry) -> None:
    containers = _num(reg, "bess.container_count")
    assert _num(reg, "bess.block_count") * _num(reg, "bess.containers_per_block_count") == (
        containers
    )
    assert containers * _num(reg, "bess.container_power_mw") == pytest.approx(
        _num(reg, "bess.power_mw")
    )
    assert containers * _num(reg, "bess.container_energy_mwh") == pytest.approx(
        _num(reg, "bess.energy_mwh")
    )


def test_bess_duration(reg: Registry) -> None:
    assert _num(reg, "bess.energy_mwh") / _num(reg, "bess.power_mw") == pytest.approx(
        _num(reg, "bess.duration_h")
    )


def test_pv_dc_ac_ratio(reg: Registry) -> None:
    ratio = _num(reg, "pv.dc_power_mwp") / _num(reg, "pv.ac_power_mw")
    assert ratio == pytest.approx(_num(reg, "pv.dc_ac_ratio"), abs=0.005)


def test_pv_and_bess_fit_the_poi(reg: Registry) -> None:
    access = _num(reg, "poi.access_capacity_mw")
    assert _num(reg, "pv.ac_power_mw") <= access
    assert _num(reg, "bess.power_mw") <= access
    assert _num(reg, "substation.transformer_rating_mva") >= access


def test_block_skid_covers_block_power(reg: Registry) -> None:
    block_mw = _num(reg, "bess.containers_per_block_count") * _num(reg, "bess.container_power_mw")
    assert _num(reg, "bess.block_skid_rating_mva") >= block_mw


def test_mv_feeders_and_transformers_are_physically_consistent(reg: Registry) -> None:
    assert _num(reg, "bess.mv_feeder_count") * _num(reg, "bess.blocks_per_feeder_count") == (
        _num(reg, "bess.block_count")
    )
    pv_total_mva = (
        _num(reg, "pv.mv_feeder_count")
        * _num(reg, "pv.mv_stations_per_feeder_count")
        * _num(reg, "pv.mv_station_rating_mva")
    )
    assert pv_total_mva >= _num(reg, "pv.ac_power_mw") * _num(reg, "pv.inverter_s_over_p_min_ratio")

    # Physically realizable transformers: vkr < vk (X > 0) and no-load loss <= i0 (Bm real).
    for prefix, sn_key in (
        ("substation.transformer", "substation.transformer_rating_mva"),
        ("pv.mv_station_trafo", "pv.mv_station_rating_mva"),
        ("bess.block_skid_trafo", "bess.block_skid_rating_mva"),
    ):
        assert _num(reg, f"{prefix}_vkr_pct") < _num(reg, f"{prefix}_vk_pct"), prefix
        pfe_pct = (_num(reg, f"{prefix}_pfe_kw") / (_num(reg, sn_key) * 1000.0)) * 100.0
        assert pfe_pct <= _num(reg, f"{prefix}_i0_pct"), prefix


def test_design_values_are_decided_in_an_adr(reg: Registry) -> None:
    for key in reg.keys_of_kind(Kind.design):
        assert reg.parameters[key].decided_in is not None, key
