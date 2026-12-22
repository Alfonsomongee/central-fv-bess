"""RMS dynamic contingency simulation (GFM REGF2 vs GFL REGCP1) using ANDES (ADR 0011).

Scope boundary: positive-sequence phasor RMS dynamics (fixed integration step) with generic
WECC/EPRI inverter models, never electromagnetic transients (EMT) or vendor models.
Sign convention: ``p_bess_mw > 0`` discharging toward the grid (matches ``CLAUDE.md``).

References:
    [andes-2.0.0] modelos GENROU, TGOV1, SEXS, REGF2, REGCP1, REECA1, PLL1, PLL2
    [cui2021] ANDES
    [epri-gfm-memo] modelo REGF2 (cita del docstring de ANDES)
"""

from __future__ import annotations

import math
from collections.abc import Callable, Mapping
from dataclasses import dataclass, replace
from pathlib import Path
from typing import Any, Literal

import andes
import numpy as np
import pandas as pd

from vega import __version__
from vega.artifacts import write_json, write_parquet
from vega.dynamics.generated import EventManifest
from vega.registry.check import (
    DEFAULT_ADR_DIR,
    DEFAULT_REGISTRY_DIR,
    REPO_ROOT,
    Registry,
    load_registry,
)
from vega.registry.generated import Kind

DEFAULT_EVENT_ID = "event-gfm-vs-gfl"
#: Same contingency on the weak grid of the registry (ADR 0019).
WEAK_GRID_EVENT_ID = "event-weak-grid"
GridStrength = Literal["normal", "weak"]
DEFAULT_RUNS_DIR = REPO_ROOT / "apps" / "web" / "public" / "runs"

# Export stride relative to integration step: 5 ms * 2 = 10 ms (1 201 rows for 12 s).
EXPORT_STRIDE = 2
# System base power for ANDES per-unit conversions (MVA).
SYSTEM_BASE_MVA = 100.0
# Voltage-freeze disable threshold for REECA1 in frequency-event mode (no LVRT fault freezing).
_REEC_V_UNBOUNDED_PU = 1e3  # literal-ok: non-binding voltage limit to keep REECA1 in P-control mode


@dataclass(frozen=True)
class DynamicsConfig:
    """All physical and numerical parameters read from ``data/registry/`` (zero domain literals)."""

    f_nom_hz: float
    v_poi_kv: float
    mv_voltage_kv: float
    scr_normal: float
    x_over_r: float
    c_max_ratio: float
    poi_access_mw: float
    # Internal plant series impedance ingredients (bess.yaml, substation.yaml, grid.yaml)
    bess_power_mw: float
    bess_s_nom_mva: float
    bess_p_max_pu: float
    bess_initial_power_mw: float
    bess_mv_feeder_count: float
    bess_skid_vk_pct: float
    bess_skid_vkr_pct: float
    mv_cable_r_ohm_per_km: float
    mv_cable_x_ohm_per_km: float
    mv_bess_feeder_length_km: float
    main_trafo_sn_mva: float
    main_trafo_vk_pct: float
    main_trafo_vkr_pct: float
    evac_line_length_km: float
    evac_line_r_ohm_per_km: float
    evac_line_x_ohm_per_km: float
    # GFM / REE ET-GFM bounds and REGF2 settings
    gfm_h_s: float
    gfm_h_min_s: float
    gfm_h_max_s: float
    gfm_xeff_pu: float
    gfm_xeff_min_pu: float
    gfm_xeff_max_uge_pu: float
    gfm_xeff_max_poc_hv_pu: float
    gfm_damping_bess_min_pct: float
    gfm_freq_droop_ratio: float
    gfm_damping_dd_pu: float
    gfm_rf_pu: float
    gfm_plim_tpm_s: float
    gfm_plim_kp_pu: float
    gfm_plim_ki_pu: float
    gfm_pll_kp_pu: float
    gfm_pll_ki_pu: float
    # GFL REGCP1 + REECA1 + PLL1 settings
    gfl_converter_lag_s: float
    gfl_pll_kp_pu: float
    gfl_pll_ki_pu: float
    gfl_reec_tp_s: float
    gfl_reec_imax_pu: float
    gfm_model_code: str
    gfl_model_code: str
    # Reduced synchronous grid equivalent (GENROU + TGOV1 + SEXS)
    sys_equiv_sn_mva: float
    sys_equiv_h_s: float
    sys_equiv_d_pu: float
    sys_equiv_droop_ratio: float
    sys_equiv_initial_load_mw: float
    sys_equiv_xd_pu: float
    sys_equiv_xq_pu: float
    sys_equiv_xd1_pu: float
    sys_equiv_xq1_pu: float
    sys_equiv_xd2_pu: float
    sys_equiv_xq2_pu: float
    sys_equiv_xl_pu: float
    sys_equiv_td10_s: float
    sys_equiv_tq10_s: float
    sys_equiv_td20_s: float
    sys_equiv_tq20_s: float
    sys_equiv_gov_vmax_pu: float
    sys_equiv_gov_t1_s: float
    sys_equiv_gov_t2_s: float
    sys_equiv_gov_t3_s: float
    sys_equiv_avr_tatb_ratio: float
    sys_equiv_avr_tb_s: float
    sys_equiv_avr_gain_pu: float
    sys_equiv_avr_te_s: float
    sys_equiv_avr_emax_pu: float
    # Contingency & integration window
    contingency_trip_mw: float
    contingency_time_s: float
    window_duration_s: float
    timestep_s: float
    rocof_start_offset_s: float
    rocof_window_duration_s: float
    step_halving_max_diff_pct: float

    @classmethod
    def from_registry(cls, reg: Registry) -> DynamicsConfig:
        xeff_range = reg.parameters["gfm.xeff_default_pu"].typical_range
        if xeff_range is None:
            raise ValueError("gfm.xeff_default_pu must declare typical_range in gfm.yaml")

        bess_power_mw = reg.number("bess.power_mw")
        bess_s_nom_mva = reg.number("bess.block_count") * reg.number("bess.block_skid_rating_mva")
        return cls(
            f_nom_hz=reg.number("grid.nominal_frequency_hz"),
            v_poi_kv=reg.number("poi.voltage_kv"),
            mv_voltage_kv=reg.number("substation.mv_voltage_kv"),
            scr_normal=reg.number("grid.scr_normal_ratio"),
            x_over_r=reg.number("grid.x_over_r_ratio"),
            c_max_ratio=reg.number("grid.sc_voltage_factor_cmax_ratio"),
            poi_access_mw=reg.number("poi.access_capacity_mw"),
            bess_power_mw=bess_power_mw,
            bess_s_nom_mva=bess_s_nom_mva,
            bess_p_max_pu=bess_power_mw / bess_s_nom_mva,
            bess_initial_power_mw=reg.number("dynamics.bess_initial_power_mw"),
            bess_mv_feeder_count=reg.number("bess.mv_feeder_count"),
            bess_skid_vk_pct=reg.number("bess.block_skid_trafo_vk_pct"),
            bess_skid_vkr_pct=reg.number("bess.block_skid_trafo_vkr_pct"),
            mv_cable_r_ohm_per_km=reg.number("substation.mv_cable_r_ohm_per_km"),
            mv_cable_x_ohm_per_km=reg.number("substation.mv_cable_x_ohm_per_km"),
            mv_bess_feeder_length_km=reg.number("substation.mv_bess_feeder_length_km"),
            main_trafo_sn_mva=reg.number("substation.transformer_rating_mva"),
            main_trafo_vk_pct=reg.number("substation.transformer_vk_pct"),
            main_trafo_vkr_pct=reg.number("substation.transformer_vkr_pct"),
            evac_line_length_km=reg.number("grid.evacuation_line_length_km"),
            evac_line_r_ohm_per_km=reg.number("grid.evacuation_line_r_ohm_per_km"),
            evac_line_x_ohm_per_km=reg.number("grid.evacuation_line_x_ohm_per_km"),
            gfm_h_s=reg.number("gfm.h_default_s"),
            gfm_h_min_s=reg.number("gfm.h_min_s"),
            gfm_h_max_s=reg.number("gfm.h_max_s"),
            gfm_xeff_pu=reg.number("gfm.xeff_default_pu"),
            gfm_xeff_min_pu=float(xeff_range[0]),
            gfm_xeff_max_uge_pu=reg.number("gfm.xeff_max_uge_lv_pu"),
            gfm_xeff_max_poc_hv_pu=reg.number("gfm.xeff_max_poc_hv_pu"),
            gfm_damping_bess_min_pct=reg.number("gfm.damping_bess_min_pct"),
            gfm_freq_droop_ratio=reg.number("dynamics.gfm_freq_droop_ratio"),
            gfm_damping_dd_pu=reg.number("dynamics.gfm_damping_dd_pu"),
            gfm_rf_pu=reg.number("dynamics.gfm_rf_pu"),
            gfm_plim_tpm_s=reg.number("dynamics.gfm_plim_tpm_s"),
            gfm_plim_kp_pu=reg.number("dynamics.gfm_plim_kp_pu"),
            gfm_plim_ki_pu=reg.number("dynamics.gfm_plim_ki_pu"),
            gfm_pll_kp_pu=reg.number("dynamics.gfm_pll_kp_pu"),
            gfm_pll_ki_pu=reg.number("dynamics.gfm_pll_ki_pu"),
            gfl_converter_lag_s=reg.number("dynamics.gfl_converter_lag_s"),
            gfl_pll_kp_pu=reg.number("dynamics.gfl_pll_kp_pu"),
            gfl_pll_ki_pu=reg.number("dynamics.gfl_pll_ki_pu"),
            gfl_reec_tp_s=reg.number("dynamics.gfl_reec_tp_s"),
            gfl_reec_imax_pu=reg.number("dynamics.gfl_reec_imax_pu"),
            gfm_model_code=reg.text("dynamics.gfm_model_code"),
            gfl_model_code=reg.text("dynamics.gfl_model_code"),
            sys_equiv_sn_mva=reg.number("dynamics.sys_equiv_sn_mva"),
            sys_equiv_h_s=reg.number("dynamics.sys_equiv_h_s"),
            sys_equiv_d_pu=reg.number("dynamics.sys_equiv_d_pu"),
            sys_equiv_droop_ratio=reg.number("dynamics.sys_equiv_droop_ratio"),
            sys_equiv_initial_load_mw=reg.number("dynamics.sys_equiv_initial_load_mw"),
            sys_equiv_xd_pu=reg.number("dynamics.sys_equiv_xd_pu"),
            sys_equiv_xq_pu=reg.number("dynamics.sys_equiv_xq_pu"),
            sys_equiv_xd1_pu=reg.number("dynamics.sys_equiv_xd1_pu"),
            sys_equiv_xq1_pu=reg.number("dynamics.sys_equiv_xq1_pu"),
            sys_equiv_xd2_pu=reg.number("dynamics.sys_equiv_xd2_pu"),
            sys_equiv_xq2_pu=reg.number("dynamics.sys_equiv_xq2_pu"),
            sys_equiv_xl_pu=reg.number("dynamics.sys_equiv_xl_pu"),
            sys_equiv_td10_s=reg.number("dynamics.sys_equiv_td10_s"),
            sys_equiv_tq10_s=reg.number("dynamics.sys_equiv_tq10_s"),
            sys_equiv_td20_s=reg.number("dynamics.sys_equiv_td20_s"),
            sys_equiv_tq20_s=reg.number("dynamics.sys_equiv_tq20_s"),
            sys_equiv_gov_vmax_pu=reg.number("dynamics.sys_equiv_gov_vmax_pu"),
            sys_equiv_gov_t1_s=reg.number("dynamics.sys_equiv_gov_t1_s"),
            sys_equiv_gov_t2_s=reg.number("dynamics.sys_equiv_gov_t2_s"),
            sys_equiv_gov_t3_s=reg.number("dynamics.sys_equiv_gov_t3_s"),
            sys_equiv_avr_tatb_ratio=reg.number("dynamics.sys_equiv_avr_tatb_ratio"),
            sys_equiv_avr_tb_s=reg.number("dynamics.sys_equiv_avr_tb_s"),
            sys_equiv_avr_gain_pu=reg.number("dynamics.sys_equiv_avr_gain_pu"),
            sys_equiv_avr_te_s=reg.number("dynamics.sys_equiv_avr_te_s"),
            sys_equiv_avr_emax_pu=reg.number("dynamics.sys_equiv_avr_emax_pu"),
            contingency_trip_mw=reg.number("dynamics.contingency_trip_mw"),
            contingency_time_s=reg.number("dynamics.contingency_time_s"),
            window_duration_s=reg.number("dynamics.window_duration_s"),
            timestep_s=reg.number("dynamics.timestep_ms") / 1000.0,
            rocof_start_offset_s=reg.number("dynamics.rocof_window_start_offset_s"),
            rocof_window_duration_s=reg.number("dynamics.rocof_window_duration_s"),
            step_halving_max_diff_pct=reg.number("dynamics.step_halving_max_diff_pct"),
        )


def plant_series_impedance_pu(cfg: DynamicsConfig) -> tuple[float, float]:
    """Equivalent series ``(r, x)`` on ``SYSTEM_BASE_MVA`` from BESS LV terminals to 220 kV POI.

    Aggregates the 16 parallel BESS block skids, 4 parallel 30 kV BESS collector feeders, main
    step-up transformer ``TR-30-220`` and 220 kV evacuation line ``OHL-220KV`` from the registry.
    """
    r_skid = (cfg.bess_skid_vkr_pct / 100.0) * (SYSTEM_BASE_MVA / cfg.bess_s_nom_mva)
    x_skid = math.sqrt(
        (cfg.bess_skid_vk_pct / 100.0) ** 2 - (cfg.bess_skid_vkr_pct / 100.0) ** 2
    ) * (SYSTEM_BASE_MVA / cfg.bess_s_nom_mva)

    z_base_mv = cfg.mv_voltage_kv**2 / SYSTEM_BASE_MVA
    r_mv = (
        cfg.mv_cable_r_ohm_per_km * cfg.mv_bess_feeder_length_km / cfg.bess_mv_feeder_count
    ) / z_base_mv
    x_mv = (
        cfg.mv_cable_x_ohm_per_km * cfg.mv_bess_feeder_length_km / cfg.bess_mv_feeder_count
    ) / z_base_mv

    r_tr = (cfg.main_trafo_vkr_pct / 100.0) * (SYSTEM_BASE_MVA / cfg.main_trafo_sn_mva)
    x_tr = math.sqrt(
        (cfg.main_trafo_vk_pct / 100.0) ** 2 - (cfg.main_trafo_vkr_pct / 100.0) ** 2
    ) * (SYSTEM_BASE_MVA / cfg.main_trafo_sn_mva)

    z_base_hv = cfg.v_poi_kv**2 / SYSTEM_BASE_MVA
    r_ohl = (cfg.evac_line_r_ohm_per_km * cfg.evac_line_length_km) / z_base_hv
    x_ohl = (cfg.evac_line_x_ohm_per_km * cfg.evac_line_length_km) / z_base_hv

    return (r_skid + r_mv + r_tr + r_ohl, x_skid + x_mv + x_tr + x_ohl)


def total_xeff_at_poi_pu(cfg: DynamicsConfig) -> float:
    """Total effective reactance seen from the 220 kV POI on BESS apparent-power base (pu)."""
    _, x_plant_sys = plant_series_impedance_pu(cfg)
    return cfg.gfm_xeff_pu + x_plant_sys * (cfg.bess_s_nom_mva / SYSTEM_BASE_MVA)


@dataclass(frozen=True)
class CaseTrace:
    """Single-mode RMS simulation trace and derived event metrics."""

    mode: Literal["gfm", "gfl"]
    converged: bool
    t_s: np.ndarray
    f_hz: np.ndarray
    p_bess_mw: np.ndarray
    v_poi_pu: np.ndarray
    f_nadir_hz: float
    t_nadir_s: float
    rocof_hz_per_s: float
    p_bess_peak_mw: float
    p_bess_delta_mw: float
    v_poi_min_pu: float


@dataclass(frozen=True)
class EventOutput:
    """Combined GFM vs GFL timeseries dataframe and schema-validated manifest."""

    event_id: str
    timeseries: pd.DataFrame
    manifest: dict[str, Any]


def build_system(
    cfg: DynamicsConfig,
    *,
    mode: Literal["gfm", "gfl"],
    disturbance: Callable[[andes.System], None],
    gfl_controls: Mapping[str, float] | None = None,
) -> andes.System:
    """Three-bus network with the BESS inverter, not yet set up.

    ``disturbance`` adds the event (a unit trip, a fault); ``gfl_controls`` overrides REECA1
    parameters of the grid-following case.
    """
    ss = andes.System(default_config=True, no_output=True)
    ss.config.freq = cfg.f_nom_hz
    ss.config.mva = SYSTEM_BASE_MVA
    ss.PQ.config.pq2z = 0
    ss.PQ.config.p2p = 1.0
    ss.PQ.config.p2z = 0.0

    # Three-bus reduced positive-sequence network:
    # Bus 1 = synchronous grid source, Bus 2 = 220 kV POI, Bus 3 = aggregated BESS AC terminals.
    ss.add("Bus", idx=1, name="GRID-SRC", Vn=cfg.v_poi_kv, v0=1.0, a0=0.0)
    ss.add("Bus", idx=2, name="POI-220", Vn=cfg.v_poi_kv, v0=1.0, a0=0.0)
    ss.add("Bus", idx=3, name="BESS-AC", Vn=cfg.v_poi_kv, v0=1.0, a0=0.0)

    # External grid Thevenin impedance at 220 kV from SCR and X/R (IEC 60909 c_max, ADR 0007).
    s_sc_mva = cfg.scr_normal * cfg.poi_access_mw
    z_th_pu = cfg.c_max_ratio * SYSTEM_BASE_MVA / s_sc_mva
    r_th_pu = z_th_pu / math.sqrt(1.0 + cfg.x_over_r**2)
    x_th_pu = cfg.x_over_r * r_th_pu
    ss.add(
        "Line",
        idx=1,
        bus1=1,
        bus2=2,
        r=r_th_pu,
        x=x_th_pu,
        b=0.0,
        Sn=SYSTEM_BASE_MVA,
        Vn1=cfg.v_poi_kv,
        Vn2=cfg.v_poi_kv,
        fn=cfg.f_nom_hz,
    )

    # Aggregated internal plant impedance between 220 kV POI and BESS LV terminals.
    r_plant_pu, x_plant_pu = plant_series_impedance_pu(cfg)
    ss.add(
        "Line",
        idx=2,
        bus1=2,
        bus2=3,
        r=r_plant_pu,
        x=x_plant_pu,
        b=0.0,
        Sn=SYSTEM_BASE_MVA,
        Vn1=cfg.v_poi_kv,
        Vn2=cfg.v_poi_kv,
        fn=cfg.f_nom_hz,
    )

    p_sync_mw = cfg.sys_equiv_initial_load_mw - cfg.contingency_trip_mw - cfg.bess_initial_power_mw
    ss.add(
        "Slack",
        idx="SL_SYS",
        bus=1,
        p0=p_sync_mw / SYSTEM_BASE_MVA,
        q0=0.0,
        v0=1.0,
        a0=0.0,
        Sn=cfg.sys_equiv_sn_mva,
    )
    ss.add(
        "PV",
        idx="TRIP_UNIT",
        bus=1,
        p0=cfg.contingency_trip_mw / SYSTEM_BASE_MVA,
        q0=0.0,
        v0=1.0,
        Sn=cfg.contingency_trip_mw * 2.0,
    )
    ss.add(
        "PV",
        idx="BESS_PV",
        bus=3,
        p0=cfg.bess_initial_power_mw / SYSTEM_BASE_MVA,
        q0=0.0,
        v0=1.0,
        Sn=cfg.bess_s_nom_mva,
    )
    ss.add("PQ", idx="LOAD_SYS", bus=1, p0=cfg.sys_equiv_initial_load_mw / SYSTEM_BASE_MVA, q0=0.0)

    ss.add(
        "GENROU",
        idx="G_SYS",
        bus=1,
        gen="SL_SYS",
        Sn=cfg.sys_equiv_sn_mva,
        Vn=cfg.v_poi_kv,
        fn=cfg.f_nom_hz,
        M=2.0 * cfg.sys_equiv_h_s,
        D=cfg.sys_equiv_d_pu,
        xd=cfg.sys_equiv_xd_pu,
        xq=cfg.sys_equiv_xq_pu,
        xd1=cfg.sys_equiv_xd1_pu,
        xq1=cfg.sys_equiv_xq1_pu,
        xd2=cfg.sys_equiv_xd2_pu,
        xq2=cfg.sys_equiv_xq2_pu,
        xl=cfg.sys_equiv_xl_pu,
        Td10=cfg.sys_equiv_td10_s,
        Tq10=cfg.sys_equiv_tq10_s,
        Td20=cfg.sys_equiv_td20_s,
        Tq20=cfg.sys_equiv_tq20_s,
    )
    ss.add(
        "TGOV1",
        idx=1,
        syn="G_SYS",
        R=cfg.sys_equiv_droop_ratio,
        VMAX=cfg.sys_equiv_gov_vmax_pu,
        VMIN=0.0,
        T1=cfg.sys_equiv_gov_t1_s,
        T2=cfg.sys_equiv_gov_t2_s,
        T3=cfg.sys_equiv_gov_t3_s,
        Dt=0.0,
    )
    ss.add(
        "SEXS",
        idx=1,
        syn="G_SYS",
        TATB=cfg.sys_equiv_avr_tatb_ratio,
        TB=cfg.sys_equiv_avr_tb_s,
        K=cfg.sys_equiv_avr_gain_pu,
        TE=cfg.sys_equiv_avr_te_s,
        EMIN=-cfg.sys_equiv_avr_emax_pu,
        EMAX=cfg.sys_equiv_avr_emax_pu,
    )
    disturbance(ss)

    if mode == "gfm":
        # Explicit 50 Hz PLL2 for REGF2 auxiliary damping (avoids ANDES default 60 Hz auto-PLL2).
        ss.add(
            "PLL2",
            idx="PLL_GFM",
            bus=3,
            fn=cfg.f_nom_hz,
            Kp=cfg.gfm_pll_kp_pu,
            Ki=cfg.gfm_pll_ki_pu,
        )
        # REGF2 mf and wdrp do not carry power=True in ANDES, so convert from BESS MVA base
        # (S_bess = 105.6 MVA) onto SYSTEM_BASE_MVA (100 MVA) explicitly.
        bess_to_sys = cfg.bess_s_nom_mva / SYSTEM_BASE_MVA
        ss.add(
            "REGF2",
            idx="BESS_INV",
            bus=3,
            gen="BESS_PV",
            pll="PLL_GFM",
            Sn=cfg.bess_s_nom_mva,
            fn=cfg.f_nom_hz,
            mf=2.0 * cfg.gfm_h_s * bess_to_sys,
            dd=cfg.gfm_damping_dd_pu,
            wdrp=cfg.gfm_freq_droop_ratio / bess_to_sys,
            xf=cfg.gfm_xeff_pu,
            rf=cfg.gfm_rf_pu,
            Tpm=cfg.gfm_plim_tpm_s,
            KPplim=cfg.gfm_plim_kp_pu,
            KIplim=cfg.gfm_plim_ki_pu,
            Pmax=cfg.bess_p_max_pu,
            Pmin=-cfg.bess_p_max_pu,
        )
    else:
        ss.add(
            "PLL1",
            idx="PLL_BESS",
            bus=3,
            fn=cfg.f_nom_hz,
            Kp=cfg.gfl_pll_kp_pu,
            Ki=cfg.gfl_pll_ki_pu,
        )
        ss.add(
            "REGCP1",
            idx="BESS_INV",
            bus=3,
            gen="BESS_PV",
            pll="PLL_BESS",
            Sn=cfg.bess_s_nom_mva,
            Tg=cfg.gfl_converter_lag_s,
        )
        # Attach WECC REECA1 electrical controller so the GFL inverter holds active-power command
        # across small voltage dips instead of behaving as an unregulated constant-current injector.
        reec: dict[str, float] = {
            "PFFLAG": 0,
            "VFLAG": 0,
            "QFLAG": 0,
            "PFLAG": 0,
            "PQFLAG": 0,
            "VMAX": _REEC_V_UNBOUNDED_PU,
            "VMIN": -_REEC_V_UNBOUNDED_PU,
            "Imax": cfg.gfl_reec_imax_pu,
            "Tp": cfg.gfl_reec_tp_s,
            "Tpord": cfg.gfl_reec_tp_s,
            "PMAX": cfg.bess_p_max_pu,
            "PMIN": -cfg.bess_p_max_pu,
        }
        reec.update(gfl_controls or {})
        ss.add("REECA1", idx="REEC_BESS", reg="BESS_INV", bus=3, Sn=cfg.bess_s_nom_mva, **reec)

    return ss


def run_single_case(
    cfg: DynamicsConfig,
    *,
    mode: Literal["gfm", "gfl"],
    timestep_s: float | None = None,
    window_duration_s: float | None = None,
) -> CaseTrace:
    """Build and integrate one ANDES RMS contingency case (GFM REGF2 or GFL REGCP1 + REECA1)."""
    dt_s = cfg.timestep_s if timestep_s is None else timestep_s
    tf_s = cfg.window_duration_s if window_duration_s is None else window_duration_s

    def unit_trip(system: andes.System) -> None:
        system.add("Toggle", idx=1, model="StaticGen", dev="TRIP_UNIT", t=cfg.contingency_time_s)

    ss = build_system(cfg, mode=mode, disturbance=unit_trip)
    ss.setup()
    ss.PFlow.run()
    ss.TDS.config.tf = tf_s
    ss.TDS.config.fixt = 1
    ss.TDS.config.tstep = dt_s
    ss.TDS.run()

    converged = ss.exit_code == 0
    t_s = np.asarray(ss.dae.ts.t, dtype=float)
    f_hz = np.asarray(ss.dae.ts.x[:, ss.GENROU.omega.a[0]], dtype=float) * cfg.f_nom_hz
    inv_model = ss.REGF2 if mode == "gfm" else ss.REGCP1
    p_bess_mw = np.asarray(ss.dae.ts.y[:, inv_model.Pe.a[0]], dtype=float) * SYSTEM_BASE_MVA
    v_poi_pu = np.asarray(ss.dae.ts.y[:, ss.Bus.v.a[1]], dtype=float)

    nadir_idx = int(np.argmin(f_hz))
    f_nadir_hz = float(f_hz[nadir_idx])
    t_nadir_s = float(t_s[nadir_idx])

    i0 = int(np.searchsorted(t_s, cfg.contingency_time_s + cfg.rocof_start_offset_s))
    i1 = int(
        np.searchsorted(
            t_s,
            cfg.contingency_time_s + cfg.rocof_start_offset_s + cfg.rocof_window_duration_s,
        )
    )
    rocof = float((f_hz[i1] - f_hz[i0]) / (t_s[i1] - t_s[i0]))

    p_bess_peak = float(np.max(p_bess_mw))
    p_bess_init = float(p_bess_mw[0])
    v_poi_min = float(np.min(v_poi_pu))

    return CaseTrace(
        mode=mode,
        converged=converged,
        t_s=t_s,
        f_hz=f_hz,
        p_bess_mw=p_bess_mw,
        v_poi_pu=v_poi_pu,
        f_nadir_hz=f_nadir_hz,
        t_nadir_s=t_nadir_s,
        rocof_hz_per_s=rocof,
        p_bess_peak_mw=p_bess_peak,
        p_bess_delta_mw=p_bess_peak - p_bess_init,
        v_poi_min_pu=v_poi_min,
    )


def _nadir_excursion_diff_pct(
    base_f_nadir_hz: float,
    fine_f_nadir_hz: float,
    f_nom_hz: float,
) -> float:
    """Relative step-halving error (%) normalized by frequency excursion ``f_nom - f_nadir``."""
    excursion = abs(f_nom_hz - base_f_nadir_hz)
    if excursion <= 1e-9:
        return 0.0
    return abs(base_f_nadir_hz - fine_f_nadir_hz) / excursion * 100.0


def run_gfm_vs_gfl_event(
    *,
    grid: GridStrength = "normal",
    registry_dir: Path = DEFAULT_REGISTRY_DIR,
    adr_dir: Path = DEFAULT_ADR_DIR,
) -> EventOutput:
    """Run paired GFM vs GFL RMS contingency, check dt/2 step-halving on both, assemble manifest.

    ``grid="weak"`` (ADR 0019) repeats the same contingency with the Thevenin equivalent built
    from ``grid.scr_weak_ratio`` instead of ``grid.scr_normal_ratio``; nothing else changes.
    """
    reg = load_registry(registry_dir, adr_dir)
    if not reg.ok:
        raise ValueError(f"Invalid registry: {[str(i) for i in reg.issues]}")

    cfg = DynamicsConfig.from_registry(reg)
    scr_key = "grid.scr_weak_ratio" if grid == "weak" else "grid.scr_normal_ratio"
    if grid == "weak":
        cfg = replace(cfg, scr_normal=reg.number(scr_key))
    event_id = WEAK_GRID_EVENT_ID if grid == "weak" else DEFAULT_EVENT_ID
    gfm = run_single_case(cfg, mode="gfm", timestep_s=cfg.timestep_s)
    gfl = run_single_case(cfg, mode="gfl", timestep_s=cfg.timestep_s)
    gfm_half = run_single_case(cfg, mode="gfm", timestep_s=cfg.timestep_s / 2.0)
    gfl_half = run_single_case(cfg, mode="gfl", timestep_s=cfg.timestep_s / 2.0)

    if not (gfm.converged and gfl.converged and gfm_half.converged and gfl_half.converged):
        raise RuntimeError("ANDES RMS event simulation failed to converge")

    gfm_diff_pct = _nadir_excursion_diff_pct(gfm.f_nadir_hz, gfm_half.f_nadir_hz, cfg.f_nom_hz)
    gfl_diff_pct = _nadir_excursion_diff_pct(gfl.f_nadir_hz, gfl_half.f_nadir_hz, cfg.f_nom_hz)
    nadir_diff_pct = max(gfm_diff_pct, gfl_diff_pct)
    step_halving_pass = nadir_diff_pct <= cfg.step_halving_max_diff_pct

    x_eff_poi_pu = total_xeff_at_poi_pu(cfg)
    gfm_params_ok = (
        cfg.gfm_h_min_s <= cfg.gfm_h_s <= cfg.gfm_h_max_s
        and cfg.gfm_xeff_min_pu <= cfg.gfm_xeff_pu <= cfg.gfm_xeff_max_uge_pu
        and x_eff_poi_pu <= cfg.gfm_xeff_max_poc_hv_pu
        and 0.0 < cfg.bess_p_max_pu <= 1.0
    )

    # Interpolate both traces onto a clean uniform export grid [0, window_duration_s].
    export_dt_s = cfg.timestep_s * EXPORT_STRIDE
    n_export = round(cfg.window_duration_s / export_dt_s) + 1
    t_grid = np.linspace(0.0, cfg.window_duration_s, n_export)

    df = pd.DataFrame(
        {
            "t_s": np.round(t_grid, 4),
            "f_gfm_hz": np.interp(t_grid, gfm.t_s, gfm.f_hz),
            "f_gfl_hz": np.interp(t_grid, gfl.t_s, gfl.f_hz),
            "p_bess_gfm_mw": np.interp(t_grid, gfm.t_s, gfm.p_bess_mw),
            "p_bess_gfl_mw": np.interp(t_grid, gfl.t_s, gfl.p_bess_mw),
            "v_poi_gfm_pu": np.interp(t_grid, gfm.t_s, gfm.v_poi_pu),
            "v_poi_gfl_pu": np.interp(t_grid, gfl.t_s, gfl.v_poi_pu),
        }
    )

    illustrative_keys = sorted(
        k
        for k in reg.keys_of_kind(Kind.illustrative)
        if k.startswith("dynamics.") or k in {scr_key, "grid.x_over_r_ratio"}
    )

    dt_ms = round(cfg.timestep_s * 1000.0, 3)
    half_dt_ms = round(dt_ms / 2.0, 3)
    v_poi_kv_str = f"{cfg.v_poi_kv:g}"
    manifest_dict: dict[str, Any] = {
        "event_id": event_id,
        "model_scope": (
            "Simulación fasorial RMS en secuencia positiva (ANDES, modelos genéricos WECC/EPRI). "
            "No representa transitorios electromagnéticos (EMT), armónicos ni modelos "
            "de fabricante."
        ),
        "fictional_plant_disclaimer": (
            "Planta híbrida ficticia Vega del Guadiana (Mérida); equivalente de red externa y "
            "contingencia ilustrativos (ADR 0011)."
        ),
        "engine_version": __version__,
        "andes_version": str(andes.__version__),
        "registry_hash": reg.registry_hash,
        "gfm_model": cfg.gfm_model_code,
        "gfl_model": cfg.gfl_model_code,
        "timestep_ms": dt_ms,
        "export_step_ms": round(export_dt_s * 1000.0, 3),
        "window_duration_s": cfg.window_duration_s,
        "contingency_time_s": cfg.contingency_time_s,
        "steps": len(df),
        "illustrative_parameters": illustrative_keys,
        "assumptions": {
            "solver": (
                f"ANDES positive-sequence RMS time-domain simulation with fixed {dt_ms:g} ms "
                f"integration step, verified against {half_dt_ms:g} ms step-halving on both GFM "
                "and GFL normalized by Δf_nadir (VALIDATION §2.4)."
            ),
            "system_equivalent": (
                "Illustrative reduced synchronous grid equivalent (GENROU + TGOV1 + SEXS AVR) "
                f"coupled to the {v_poi_kv_str} kV POI through Thevenin impedance "
                f"(SCR {cfg.scr_normal:g} from {scr_key}, X/R) and "
                "to the BESS AC terminals through aggregated plant impedance (skids, MV feeders, "
                "TR-30-220 and OHL-220KV)."
            ),
            "gfm_control": (
                f"Generic EPRI/WECC virtual synchronous machine ({cfg.gfm_model_code} + 50 Hz "
                f"PLL2) parameterized within verified REE ET-GFM draft ranges (H_v, x_Eff at "
                f"terminals and {x_eff_poi_pu:.3f} pu <= {cfg.gfm_xeff_max_poc_hv_pu:g} pu at "
                f"{v_poi_kv_str} kV POI, Pmax/Pmin)."
            ),
            "gfl_control": (
                f"Generic WECC grid-following inverter ({cfg.gfl_model_code} + REECA1 + PLL1) "
                "holding active-power reference under identical initial dispatch and contingency."
            ),
            "limits": (
                "Phasor RMS only: no EMT switching, harmonics, sub-cycle fault-current clamping "
                "or vendor-specific black-box controllers."
            ),
        },
        "validation_checks": {
            "gfm_converged": gfm.converged,
            "gfl_converged": gfl.converged,
            "step_halving_nadir_diff_pct": round(nadir_diff_pct, 6),
            "step_halving_pass": step_halving_pass,
            "gfm_params_in_et_gfm_range": gfm_params_ok,
        },
        "kpis": {
            "contingency_trip_mw": round(cfg.contingency_trip_mw, 2),
            "bess_initial_power_mw": round(cfg.bess_initial_power_mw, 2),
            "nominal_frequency_hz": round(cfg.f_nom_hz, 2),
            "f_nadir_gfm_hz": round(gfm.f_nadir_hz, 4),
            "f_nadir_gfl_hz": round(gfl.f_nadir_hz, 4),
            "f_nadir_improvement_mhz": round((gfm.f_nadir_hz - gfl.f_nadir_hz) * 1000.0, 2),
            "t_nadir_gfm_s": round(gfm.t_nadir_s, 3),
            "t_nadir_gfl_s": round(gfl.t_nadir_s, 3),
            "rocof_gfm_hz_per_s": round(gfm.rocof_hz_per_s, 4),
            "rocof_gfl_hz_per_s": round(gfl.rocof_hz_per_s, 4),
            "p_bess_gfm_peak_mw": round(gfm.p_bess_peak_mw, 2),
            "p_bess_gfl_peak_mw": round(gfl.p_bess_peak_mw, 2),
            "p_bess_gfm_delta_mw": round(gfm.p_bess_delta_mw, 2),
            "p_bess_gfl_delta_mw": round(gfl.p_bess_delta_mw, 2),
            "v_poi_gfm_min_pu": round(gfm.v_poi_min_pu, 4),
            "v_poi_gfl_min_pu": round(gfl.v_poi_min_pu, 4),
        },
    }

    # Validate manifest strictly against generated Pydantic schema before returning.
    EventManifest.model_validate(manifest_dict)
    return EventOutput(event_id=event_id, timeseries=df, manifest=manifest_dict)


def write_event_artifacts(
    output: EventOutput,
    *,
    out_dir: Path = DEFAULT_RUNS_DIR,
) -> tuple[Path, Path]:
    """Write zstd-compressed Parquet timeseries and JSON manifest to ``out_dir``."""
    return (
        write_parquet(out_dir / f"{output.event_id}.parquet", output.timeseries, index=False),
        write_json(
            out_dir / f"{output.event_id}.manifest.json",
            output.manifest,
            sort_keys=True,
            contract=EventManifest,
        ),
    )
