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


def test_verified_sources_from_t6(reg: Registry) -> None:
    for prefix in ("references.", "regulation.", "gfm."):
        keys = [k for k in reg.parameters if k.startswith(prefix)]
        assert keys, f"expected keys under {prefix}"
        for key in keys:
            param = reg.parameters[key]
            assert param.verified is True, key
            assert param.source_url is not None, key
            assert param.verified_on is not None, key
            assert param.verified_by is not None, key
            if param.kind == Kind.normative:
                assert param.section is not None, key

    for key in (
        "grid.nominal_frequency_hz",
        "poi.reactive_q_over_p_min_ratio",
        "poi.hybrid_limit_timer_s",
    ):
        param = reg.parameters[key]
        assert param.kind == Kind.normative, key
        assert param.verified is True, key
        assert param.section is not None, key

    # Regression guard against the transposed BOE ID inherited from v0 (BOE-A-2020-17287).
    assert reg.parameters["regulation.rd_1183_2020_code"].value == "BOE-A-2020-17278"


def test_gfm_parameters_are_internally_consistent(reg: Registry) -> None:
    assert _num(reg, "gfm.tm_proposed_s") == pytest.approx(2.0 * _num(reg, "gfm.h_proposed_s"))
    assert (
        _num(reg, "gfm.h_min_s")
        <= _num(reg, "gfm.h_default_s")
        <= _num(reg, "gfm.h_proposed_s")
        <= _num(reg, "gfm.h_max_s")
    )
    assert (
        _num(reg, "gfm.xeff_default_pu")
        <= _num(reg, "gfm.xeff_max_uge_lv_pu")
        <= _num(reg, "gfm.xeff_max_poc_hv_pu")
    )
    assert (
        _num(reg, "gfm.voltage_step_t90_inst_ms")
        < _num(reg, "gfm.voltage_step_t90_posseq_ms")
        <= _num(reg, "gfm.settling_time_ms")
    )
    assert _num(reg, "gfm.island_response_max_ms") < _num(reg, "gfm.island_settling_max_ms")
    assert _num(reg, "gfm.damping_mpe_min_pct") <= _num(reg, "gfm.damping_bess_min_pct")


def test_no_equipment_brand_names_in_registry_prose(reg: Registry) -> None:
    forbidden_brands = (
        "catl",
        "sungrow",
        "envision",
        "power electronics",
        "ingeteam",
        "huawei",
        "jinko",
        "hithium",
        "narada",
        "sunwoda",
        "tesla",
        "byd",
        "wartsila",
        "wärtsilä",
    )
    for key, param in reg.parameters.items():
        prose = f"{param.source} {param.rationale or ''} {param.section or ''}".lower()
        for brand in forbidden_brands:
            assert brand not in prose, f"{key} mentions equipment brand {brand!r} in prose"


def test_adr_0005_design_parameters_are_coherent(reg: Registry) -> None:
    assert _num(reg, "pv.bifaciality_effective_ratio") < _num(reg, "pv.bifaciality_nominal_ratio")
    inv_s_over_p = _num(reg, "pv.inverter_apparent_power_kva") / _num(
        reg, "pv.inverter_ac_power_kw"
    )
    assert inv_s_over_p >= _num(reg, "pv.inverter_s_over_p_min_ratio")
    assert 0.0 < _num(reg, "bess.soc_min_pct") < _num(reg, "market.initial_soc_pct")
    assert _num(reg, "market.initial_soc_pct") <= _num(reg, "market.final_soc_min_pct")
    assert _num(reg, "market.final_soc_min_pct") <= _num(reg, "bess.soc_max_pct") < 100.0
    assert _num(reg, "bess.cell_temp_nominal_c") < _num(reg, "bess.cell_temp_alarm_c")
    assert 80.0 < _num(reg, "bess.rte_ac_pct") < 100.0
    # After ADR 0005, T8, W2-5, ADR 0011 (revised W3-6) and ADR 0012: 3 external-grid parameters,
    # 4 BESS RC thermal coefficients, 7 scene-only layout values, 27 scene-only 3D asset geometry
    # values, and 39 RMS dynamics system-equivalent/controller/contingency parameters remain
    # explicitly illustrative.
    assert reg.keys_of_kind(Kind.illustrative) == [
        "asset.ais_gantry_height_m",
        "asset.ais_yard_depth_m",
        "asset.ais_yard_width_m",
        "asset.bess_skid_height_m",
        "asset.bess_skid_length_m",
        "asset.bess_skid_width_m",
        "asset.fence_height_m",
        "asset.fence_post_spacing_m",
        "asset.gis_building_height_m",
        "asset.gis_building_length_m",
        "asset.gis_building_width_m",
        "asset.main_trafo_height_m",
        "asset.main_trafo_length_m",
        "asset.main_trafo_width_m",
        "asset.meteo_base_m",
        "asset.meteo_mast_height_m",
        "asset.module_thickness_m",
        "asset.mv_station_height_m",
        "asset.mv_station_length_m",
        "asset.mv_station_width_m",
        "asset.ohl_tower_arm_span_m",
        "asset.ohl_tower_base_m",
        "asset.ohl_tower_height_m",
        "asset.ohl_tower_span_m",
        "asset.pile_section_m",
        "asset.pile_spacing_m",
        "asset.torque_tube_side_m",
        "bess.thermal_ambient_coupling_ratio",
        "bess.thermal_load_exponent_ratio",
        "bess.thermal_rise_full_load_c",
        "bess.thermal_time_constant_h",
        "dynamics.bess_initial_power_mw",
        "dynamics.contingency_trip_mw",
        "dynamics.gfl_converter_lag_s",
        "dynamics.gfl_pll_ki_pu",
        "dynamics.gfl_pll_kp_pu",
        "dynamics.gfl_reec_imax_pu",
        "dynamics.gfl_reec_tp_s",
        "dynamics.gfm_damping_dd_pu",
        "dynamics.gfm_plim_ki_pu",
        "dynamics.gfm_plim_kp_pu",
        "dynamics.gfm_plim_tpm_s",
        "dynamics.gfm_pll_ki_pu",
        "dynamics.gfm_pll_kp_pu",
        "dynamics.gfm_rf_pu",
        "dynamics.sys_equiv_avr_emax_pu",
        "dynamics.sys_equiv_avr_gain_pu",
        "dynamics.sys_equiv_avr_tatb_ratio",
        "dynamics.sys_equiv_avr_tb_s",
        "dynamics.sys_equiv_avr_te_s",
        "dynamics.sys_equiv_d_pu",
        "dynamics.sys_equiv_droop_ratio",
        "dynamics.sys_equiv_gov_t1_s",
        "dynamics.sys_equiv_gov_t2_s",
        "dynamics.sys_equiv_gov_t3_s",
        "dynamics.sys_equiv_gov_vmax_pu",
        "dynamics.sys_equiv_h_s",
        "dynamics.sys_equiv_initial_load_mw",
        "dynamics.sys_equiv_sn_mva",
        "dynamics.sys_equiv_td10_s",
        "dynamics.sys_equiv_td20_s",
        "dynamics.sys_equiv_tq10_s",
        "dynamics.sys_equiv_tq20_s",
        "dynamics.sys_equiv_xd1_pu",
        "dynamics.sys_equiv_xd2_pu",
        "dynamics.sys_equiv_xd_pu",
        "dynamics.sys_equiv_xl_pu",
        "dynamics.sys_equiv_xq1_pu",
        "dynamics.sys_equiv_xq2_pu",
        "dynamics.sys_equiv_xq_pu",
        "grid.scr_normal_ratio",
        "grid.scr_weak_ratio",
        "grid.x_over_r_ratio",
        "layout.bess_block_gap_m",
        "layout.bess_container_gap_m",
        "layout.fence_setback_m",
        "layout.internal_road_width_m",
        "layout.substation_depth_m",
        "layout.substation_width_m",
        "layout.tracker_column_gap_m",
    ]
