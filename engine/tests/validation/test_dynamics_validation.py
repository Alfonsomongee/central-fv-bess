"""Validation benchmarks for RMS dynamics in ANDES (VALIDATION §2.4, ADR 0011).

Covers all five required benchmarks:
1. Official ANDES solar/inverter example (`ieee14/ieee14_solar.xlsx`) reproduces quantitatively.
2. Single-generator analytical RoCoF AND nadir (`GENCLS` + `TGOV1`) within <= 1 %.
3. VSM (`REGF2`) 2nd-order swing response within <= 5 % + unmodified production `REGF2`
   measured logarithmic-decrement damping >= REE ET-GFM minimum (`gfm.damping_bess_min_pct`).
4. GFM parameters (`H_v`, `x_Eff` at UGE & 220 kV POI, `P_max`, `RoCoF`) within verified
   REE ET-GFM ranges read from `data/registry/gfm.yaml`.
5. Step-halving numerical stability (`5 ms -> 2.5 ms`) on BOTH GFM and GFL normalized on
   ``Delta f_nadir`` (<= 0.1 %), plus 30 s post-contingency voltage/frequency stability and
   steady-state primary droop accuracy.
Plus sign/monotonicity invariants and published event artifact freshness.
"""

from __future__ import annotations

import json
import math
from collections.abc import Callable, Iterator

import andes
import numpy as np
import pandas as pd
import pytest
from shared_runs import SharedRuns

from vega.contracts import EventManifest
from vega.defaults import DEFAULT_RUNS_DIR
from vega.dynamics import (
    DEFAULT_EVENT_ID,
    WEAK_GRID_EVENT_ID,
    CaseTrace,
    DynamicsConfig,
    run_gfm_vs_gfl_event,
    run_single_case,
    total_xeff_at_poi_pu,
)
from vega.dynamics.event import SYSTEM_BASE_MVA
from vega.registry.check import load_registry

pytestmark = pytest.mark.heavy


@pytest.fixture(scope="module", autouse=True)
def single_case_once(shared_runs: SharedRuns) -> Iterator[Callable[..., CaseTrace]]:
    """The published event is made of cases that the step-halving test integrates too."""
    once = shared_runs.once(run_single_case)
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr("vega.dynamics.event.run_single_case", once)
        yield once


def test_andes_official_ieee14_solar_case_runs() -> None:
    """VALIDATION §2.4 #1: reproduce official ANDES IEEE-14 solar case quantitatively."""
    case = andes.get_case("ieee14/ieee14_solar.xlsx")
    ss = andes.run(case, routine="tds", no_output=True, default_config=True)
    assert ss is not None
    assert ss.exit_code == 0

    t = np.asarray(ss.dae.ts.t, dtype=float)
    f_hz = np.asarray(ss.dae.ts.x[:, ss.GENROU.omega.a[0]], dtype=float) * float(ss.config.freq)
    v_all = np.asarray(ss.dae.ts.y[:, ss.Bus.v.a], dtype=float)
    p_reg_mw = np.asarray(ss.dae.ts.y[:, ss.REGCA1.Pe.a[0]], dtype=float) * float(ss.config.mva)

    assert len(t) > 50
    assert float(t[-1]) == pytest.approx(20.0, abs=0.1)
    assert np.all(np.isfinite(ss.dae.ts.x))
    assert np.all(np.isfinite(ss.dae.ts.y))
    # Steady-state start & post-disturbance recovery of frequency, bus voltages, and PV inverter.
    assert float(f_hz[0]) == pytest.approx(60.0, abs=0.01)
    assert 59.90 <= float(np.min(f_hz)) <= 59.99
    assert float(f_hz[-1]) == pytest.approx(60.0, abs=0.02)
    assert float(np.min(v_all)) >= 0.95
    assert float(p_reg_mw[0]) == pytest.approx(35.0, abs=0.5)
    assert float(p_reg_mw[-1]) == pytest.approx(35.0, abs=0.5)


def test_single_generator_analytical_rocof_and_nadir() -> None:
    """VALIDATION §2.4 #2: GENCLS + TGOV1 matches exact analytical RoCoF and nadir within <= 1 %."""
    f0_hz = 50.0
    s_gen_mva = 1000.0
    h_s = 5.0
    m_pu = 2.0 * h_s
    d_pu = 2.0
    r_droop = 0.05
    t1_s = 1.0
    dp_mw = 50.0
    dp_pu = dp_mw / s_gen_mva  # 0.05 pu on generator MVA base

    ss = andes.System(default_config=True, no_output=True)
    ss.config.freq = f0_hz
    ss.config.mva = SYSTEM_BASE_MVA
    ss.PQ.config.pq2z = 0
    ss.PQ.config.p2p = 1.0
    ss.PQ.config.p2z = 0.0
    ss.add("Bus", idx=1, name="B1", Vn=220.0, v0=1.0, a0=0.0)
    ss.add("Bus", idx=2, name="B2", Vn=220.0, v0=1.0, a0=0.0)
    ss.add(
        "Line",
        idx=1,
        bus1=1,
        bus2=2,
        r=0.0,
        x=0.05,
        b=0.0,
        Sn=SYSTEM_BASE_MVA,
        Vn1=220.0,
        Vn2=220.0,
        fn=f0_hz,
    )
    ss.add("Slack", idx="SL1", bus=1, p0=4.5, q0=0.0, v0=1.0, a0=0.0, Sn=s_gen_mva)
    ss.add("PQ", idx="L1", bus=2, p0=4.5, q0=0.0)
    ss.add(
        "GENCLS",
        idx="G1",
        bus=1,
        gen="SL1",
        Sn=s_gen_mva,
        Vn=220.0,
        fn=f0_hz,
        M=m_pu,
        D=d_pu,
        xd1=0.2,
    )
    # Single-lag governor (T2 = 0, T3 -> 0) yields an exact 2nd-order closed-form ODE for Δω(t).
    ss.add(
        "TGOV1",
        idx=1,
        syn="G1",
        R=r_droop,
        VMAX=1.5,
        VMIN=0.0,
        T1=t1_s,
        T2=0.0,
        T3=1e-4,
        Dt=0.0,
    )
    ss.add(
        "Alter",
        idx=1,
        model="PQ",
        dev="L1",
        src="Ppf",
        attr="v",
        method="+",
        amount=dp_mw / SYSTEM_BASE_MVA,
        t=1.0,
    )
    ss.setup()
    ss.PFlow.run()
    ss.TDS.config.tf = 12.0
    ss.TDS.config.fixt = 1
    ss.TDS.config.tstep = 0.005
    ss.TDS.run()

    assert ss.exit_code == 0
    t = np.asarray(ss.dae.ts.t, dtype=float)
    f_hz = np.asarray(ss.dae.ts.x[:, ss.GENCLS.omega.a[0]], dtype=float) * f0_hz

    # Exact initial RoCoF at t = 1.0+ s: -dp_pu * f0 / M.
    i0 = int(np.searchsorted(t, 1.005))
    i1 = int(np.searchsorted(t, 1.055))
    rocof_sim = float((f_hz[i1] - f_hz[i0]) / (t[i1] - t[i0]))
    rocof_exact = (-dp_pu * f0_hz) / m_pu
    rocof_err_pct = abs(rocof_sim - rocof_exact) / abs(rocof_exact) * 100.0
    assert rocof_err_pct <= 1.0, f"RoCoF error {rocof_err_pct:.4f}% > 1%"

    # Exact analytical nadir of M·T1·Δω'' + (M + D·T1)·Δω' + (D + 1/R)·Δω = -ΔP:
    a = 1.0 / t1_s + d_pu / m_pu
    b = (d_pu + 1.0 / r_droop) / (m_pu * t1_s)
    sigma = a / 2.0
    omega_d = math.sqrt(b - sigma**2)
    # Exact inverse Laplace of Δω(s) = -ΔP / M · (s + 1/T1) / [s · (s^2 + a·s + b)]:
    dw_ss = -dp_pu / (d_pu + 1.0 / r_droop)
    c1 = -dw_ss
    c2 = (-dp_pu / m_pu + sigma * c1) / omega_d
    # Nadir occurs at the first stationary point d(Δω)/dt = 0 after t = 0:
    # tan(omega_d * t) = (omega_d * c2 - sigma * c1) / (sigma * c2 + omega_d * c1)
    tan_val = (omega_d * c2 - sigma * c1) / (sigma * c2 + omega_d * c1)
    t_nadir_exact = (math.atan(tan_val) % math.pi) / omega_d
    dw_nadir_exact = dw_ss + math.exp(-sigma * t_nadir_exact) * (
        c1 * math.cos(omega_d * t_nadir_exact) + c2 * math.sin(omega_d * t_nadir_exact)
    )
    df_nadir_exact = abs(dw_nadir_exact * f0_hz)
    df_nadir_sim = abs(f0_hz - float(np.min(f_hz)))
    nadir_err_pct = abs(df_nadir_sim - df_nadir_exact) / df_nadir_exact * 100.0
    assert nadir_err_pct <= 1.0, f"Δf_nadir error {nadir_err_pct:.4f}% > 1%"


def test_regf2_vsm_second_order_step_response_and_prod_damping() -> None:
    """VALIDATION §2.4 #3: REGF2 matches 2nd-order ODE (<= 5 %) and prod REGF2 meets ET-GFM ζ."""
    reg = load_registry()
    assert reg.ok
    cfg = DynamicsConfig.from_registry(reg)
    bess_to_sys = cfg.bess_s_nom_mva / SYSTEM_BASE_MVA
    mf_sys = 2.0 * cfg.gfm_h_s * bess_to_sys
    wdrp_sys = cfg.gfm_freq_droop_ratio / bess_to_sys

    # Part A: canonical stiff-voltage 2nd-order VSM benchmark using exact registry H_v and wdrp.
    x1, x2 = 0.40, 4.0
    p0_pu = cfg.bess_initial_power_mw / SYSTEM_BASE_MVA

    ss = andes.System(default_config=True, no_output=True)
    ss.config.freq = cfg.f_nom_hz
    ss.config.mva = SYSTEM_BASE_MVA
    ss.PQ.config.pq2z = 0
    ss.PQ.config.p2p = 1.0
    ss.PQ.config.p2z = 0.0
    ss.add("Bus", idx=1, name="INF", Vn=cfg.v_poi_kv, v0=1.0, a0=0.0)
    ss.add("Bus", idx=2, name="BESS", Vn=cfg.v_poi_kv, v0=1.0, a0=0.0)
    ss.add(
        "Line",
        idx=1,
        bus1=1,
        bus2=2,
        r=0.0,
        x=x1,
        b=0.0,
        Sn=SYSTEM_BASE_MVA,
        Vn1=cfg.v_poi_kv,
        Vn2=cfg.v_poi_kv,
        fn=cfg.f_nom_hz,
    )
    ss.add(
        "Line",
        idx=2,
        bus1=1,
        bus2=2,
        r=0.0,
        x=x2,
        b=0.0,
        Sn=SYSTEM_BASE_MVA,
        Vn1=cfg.v_poi_kv,
        Vn2=cfg.v_poi_kv,
        fn=cfg.f_nom_hz,
    )
    ss.add("Slack", idx="SL_INF", bus=1, p0=0.0, q0=0.0, v0=1.0, a0=0.0, Sn=1e6)
    ss.add("PV", idx="BESS_PV", bus=2, p0=p0_pu, q0=0.0, v0=1.0, Sn=cfg.bess_s_nom_mva)
    ss.add("PQ", idx="L1", bus=1, p0=p0_pu, q0=0.0)
    ss.add(
        "GENCLS",
        idx="G_INF",
        bus=1,
        gen="SL_INF",
        Sn=1e6,
        Vn=cfg.v_poi_kv,
        fn=cfg.f_nom_hz,
        M=1e6,
        D=0.0,
        xd1=1e-4,
    )
    ss.add("Toggle", idx=1, model="Line", dev=2, t=1.0)
    ss.add(
        "PLL2",
        idx="PLL_GFM",
        bus=2,
        fn=cfg.f_nom_hz,
        Kp=cfg.gfm_pll_kp_pu,
        Ki=cfg.gfm_pll_ki_pu,
    )
    ss.add(
        "REGF2",
        idx="VSM1",
        bus=2,
        gen="BESS_PV",
        pll="PLL_GFM",
        Sn=cfg.bess_s_nom_mva,
        fn=cfg.f_nom_hz,
        mf=mf_sys,
        dd=0.0,
        wdrp=wdrp_sys,
        xf=0.05,
        rf=0.0,
        Qdrp=0.0,
        KPv=20.0,
        KIv=200.0,
        KPi=2.0,
        KIi=200.0,
        Tr=0.001,
        Te=0.001,
        Tpm=0.001,
        Pmax=cfg.bess_p_max_pu,
        Pmin=-cfg.bess_p_max_pu,
    )
    ss.setup()
    ss.PFlow.run()
    ss.TDS.config.tf = 5.0
    ss.TDS.config.fixt = 1
    ss.TDS.config.tstep = 0.002
    ss.TDS.run()

    assert ss.exit_code == 0
    t = np.asarray(ss.dae.ts.t, dtype=float)
    pe = np.asarray(ss.dae.ts.y[:, ss.REGF2.Pe.a[0]], dtype=float)
    mask = t >= 1.005
    tp = t[mask] - 1.0
    p_post = pe[mask]

    w0 = 2.0 * math.pi * cfg.f_nom_hz
    x_pre = x1 * x2 / (x1 + x2)
    a2_post = math.asin(p0_pu * x1)
    k_s = math.cos(a2_post) / x1
    omega_n = math.sqrt(w0 * k_s / mf_sys)
    zeta = (1.0 / wdrp_sys) / (2.0 * math.sqrt(mf_sys * w0 * k_s))
    omega_d = omega_n * math.sqrt(1.0 - zeta**2)
    dp0 = p0_pu * (x_pre / x1 - 1.0)
    p_exact = p0_pu + dp0 * np.exp(-zeta * omega_n * tp) * (
        np.cos(omega_d * tp) + (zeta / math.sqrt(1.0 - zeta**2)) * np.sin(omega_d * tp)
    )

    nrmse_pct = float(np.sqrt(np.mean((p_post - p_exact) ** 2)) / abs(dp0) * 100.0)
    overshoot_sim = float(np.max(p_post) - p0_pu)
    overshoot_exact = float(np.max(p_exact) - p0_pu)
    overshoot_err_pct = abs(overshoot_sim - overshoot_exact) / overshoot_exact * 100.0
    assert nrmse_pct <= 5.0, f"VSM NRMSE {nrmse_pct:.2f}% > 5%"
    assert overshoot_err_pct <= 5.0, f"VSM overshoot error {overshoot_err_pct:.2f}% > 5%"

    # Part B: unmodified production REGF2 parameters (no inner-loop overrides) must satisfy
    # REE ET-GFM minimum BESS oscillation damping ratio (gfm.damping_bess_min_pct = 10 %).
    ss_prod = andes.System(default_config=True, no_output=True)
    ss_prod.config.freq = cfg.f_nom_hz
    ss_prod.config.mva = SYSTEM_BASE_MVA
    ss_prod.PQ.config.pq2z = 0
    ss_prod.PQ.config.p2p = 1.0
    ss_prod.PQ.config.p2z = 0.0
    ss_prod.add("Bus", idx=1, name="INF", Vn=cfg.v_poi_kv, v0=1.0, a0=0.0)
    ss_prod.add("Bus", idx=2, name="BESS", Vn=cfg.v_poi_kv, v0=1.0, a0=0.0)
    ss_prod.add(
        "Line",
        idx=1,
        bus1=1,
        bus2=2,
        r=0.0,
        x=0.35,
        b=0.0,
        Sn=SYSTEM_BASE_MVA,
        Vn1=cfg.v_poi_kv,
        Vn2=cfg.v_poi_kv,
        fn=cfg.f_nom_hz,
    )
    ss_prod.add(
        "Line",
        idx=2,
        bus1=1,
        bus2=2,
        r=0.0,
        x=3.5,
        b=0.0,
        Sn=SYSTEM_BASE_MVA,
        Vn1=cfg.v_poi_kv,
        Vn2=cfg.v_poi_kv,
        fn=cfg.f_nom_hz,
    )
    ss_prod.add("Slack", idx="SL_INF", bus=1, p0=0.0, q0=0.0, v0=1.0, a0=0.0, Sn=1e6)
    ss_prod.add("PV", idx="BESS_PV", bus=2, p0=p0_pu, q0=0.0, v0=1.0, Sn=cfg.bess_s_nom_mva)
    ss_prod.add("PQ", idx="L1", bus=1, p0=p0_pu, q0=0.0)
    ss_prod.add(
        "GENCLS",
        idx="G_INF",
        bus=1,
        gen="SL_INF",
        Sn=1e6,
        Vn=cfg.v_poi_kv,
        fn=cfg.f_nom_hz,
        M=1e6,
        D=0.0,
        xd1=1e-4,
    )
    ss_prod.add("Toggle", idx=1, model="Line", dev=2, t=1.0)
    ss_prod.add(
        "PLL2", idx="PLL_GFM", bus=2, fn=cfg.f_nom_hz, Kp=cfg.gfm_pll_kp_pu, Ki=cfg.gfm_pll_ki_pu
    )
    ss_prod.add(
        "REGF2",
        idx="VSM_PROD",
        bus=2,
        gen="BESS_PV",
        pll="PLL_GFM",
        Sn=cfg.bess_s_nom_mva,
        fn=cfg.f_nom_hz,
        mf=mf_sys,
        dd=cfg.gfm_damping_dd_pu,
        wdrp=wdrp_sys,
        xf=cfg.gfm_xeff_pu,
        rf=cfg.gfm_rf_pu,
        Tpm=cfg.gfm_plim_tpm_s,
        KPplim=cfg.gfm_plim_kp_pu,
        KIplim=cfg.gfm_plim_ki_pu,
        Pmax=cfg.bess_p_max_pu,
        Pmin=-cfg.bess_p_max_pu,
    )
    ss_prod.setup()
    ss_prod.PFlow.run()
    ss_prod.TDS.config.tf = 6.0
    ss_prod.TDS.config.fixt = 1
    ss_prod.TDS.config.tstep = 0.002
    ss_prod.TDS.run()

    assert ss_prod.exit_code == 0
    t_p = np.asarray(ss_prod.dae.ts.t, dtype=float)
    # Measure consecutive oscillatory extrema after inner-loop settling (t >= 1.1 s) so the fast
    # initial transient does not bias the electromechanical logarithmic-decrement damping ratio.
    dp_osc = np.asarray(ss_prod.dae.ts.y[:, ss_prod.REGF2.Pe.a[0]], dtype=float)[t_p >= 1.1] - p0_pu
    i_crest = int(np.argmax(dp_osc))
    a_crest = abs(float(dp_osc[i_crest]))
    i_trough = i_crest + int(np.argmin(dp_osc[i_crest:]))
    a_trough = abs(float(dp_osc[i_trough]))
    assert a_crest > a_trough > 0.0
    dec_half = math.log(a_crest / a_trough)
    zeta_meas_pct = (dec_half / math.sqrt(math.pi**2 + dec_half**2)) * 100.0
    assert zeta_meas_pct >= cfg.gfm_damping_bess_min_pct, (
        f"Prod REGF2 damping {zeta_meas_pct:.2f}% < ET-GFM min {cfg.gfm_damping_bess_min_pct}%"
    )


def test_gfm_parameters_within_ree_et_gfm_ranges() -> None:
    """VALIDATION §2.4 #4: GFM parameters lie within verified REE ET-GFM ranges."""
    reg = load_registry()
    assert reg.ok
    cfg = DynamicsConfig.from_registry(reg)
    h_min = float(reg.parameters["gfm.h_min_s"].value)
    h_max = float(reg.parameters["gfm.h_max_s"].value)
    xeff_range = reg.parameters["gfm.xeff_default_pu"].typical_range
    assert xeff_range is not None
    xeff_min = float(xeff_range[0])
    xeff_max_uge = float(reg.parameters["gfm.xeff_max_uge_lv_pu"].value)
    xeff_max_poi = float(reg.parameters["gfm.xeff_max_poc_hv_pu"].value)

    assert h_min <= cfg.gfm_h_s <= h_max
    assert xeff_min <= cfg.gfm_xeff_pu <= xeff_max_uge
    assert total_xeff_at_poi_pu(cfg) <= xeff_max_poi
    assert 0.0 < cfg.bess_p_max_pu <= 1.0
    assert cfg.gfm_model_code == "REGF2"
    assert cfg.gfl_model_code == "REGCP1"


def test_gfm_vs_gfl_contingency_step_halving_and_30s_stability(
    single_case_once: Callable[..., CaseTrace],
) -> None:
    """VALIDATION §2.4 #5: dt/2 step-halving (<= 0.1 % on Δf_nadir) & 30 s stability."""
    reg = load_registry()
    assert reg.ok
    cfg = DynamicsConfig.from_registry(reg)

    gfm_5ms = single_case_once(cfg, mode="gfm", timestep_s=cfg.timestep_s)
    gfm_2p5ms = single_case_once(cfg, mode="gfm", timestep_s=cfg.timestep_s / 2.0)
    gfl_5ms = single_case_once(cfg, mode="gfl", timestep_s=cfg.timestep_s)
    gfl_2p5ms = single_case_once(cfg, mode="gfl", timestep_s=cfg.timestep_s / 2.0)

    assert gfm_5ms.converged and gfm_2p5ms.converged
    assert gfl_5ms.converged and gfl_2p5ms.converged

    # Step-halving stability (VALIDATION §2.4): <= 0.1 % on Δf_nadir for BOTH GFM and GFL.
    gfm_df_err = (
        abs(gfm_5ms.f_nadir_hz - gfm_2p5ms.f_nadir_hz) / (cfg.f_nom_hz - gfm_5ms.f_nadir_hz) * 100.0
    )
    gfl_df_err = (
        abs(gfl_5ms.f_nadir_hz - gfl_2p5ms.f_nadir_hz) / (cfg.f_nom_hz - gfl_5ms.f_nadir_hz) * 100.0
    )
    assert gfm_df_err <= cfg.step_halving_max_diff_pct, f"GFM dt/2 Δf_nadir err {gfm_df_err:.5f}%"
    assert gfl_df_err <= cfg.step_halving_max_diff_pct, f"GFL dt/2 Δf_nadir err {gfl_df_err:.5f}%"

    # Physical ordering: GFM arrests frequency drop faster and delivers active-power surge;
    # GFL + REECA1 holds initial active-power setpoint cleanly across the voltage dip.
    assert gfm_5ms.f_nadir_hz > gfl_5ms.f_nadir_hz
    assert abs(gfm_5ms.rocof_hz_per_s) < abs(gfl_5ms.rocof_hz_per_s)
    assert gfm_5ms.p_bess_peak_mw > gfl_5ms.p_bess_peak_mw + 15.0
    assert gfm_5ms.p_bess_peak_mw <= cfg.bess_power_mw + 1e-3
    assert abs(float(gfl_5ms.p_bess_mw[-1]) - cfg.bess_initial_power_mw) <= 1.0

    # RoCoF remains well below ET-GFM non-limiting threshold (2 Hz/s).
    rocof_limit = float(reg.parameters["gfm.rocof_limit_hz_per_s"].value)
    assert abs(gfm_5ms.rocof_hz_per_s) < rocof_limit

    # Post-contingency 30 s stability (no voltage collapse) & analytical steady-state droop check.
    gfm_30s = single_case_once(cfg, mode="gfm", timestep_s=cfg.timestep_s, window_duration_s=30.0)
    gfl_30s = single_case_once(cfg, mode="gfl", timestep_s=cfg.timestep_s, window_duration_s=30.0)
    assert gfm_30s.converged and gfl_30s.converged
    assert float(np.min(gfm_30s.v_poi_pu)) >= 0.95 and float(np.max(gfm_30s.v_poi_pu)) <= 1.05
    assert float(np.min(gfl_30s.v_poi_pu)) >= 0.95 and float(np.max(gfl_30s.v_poi_pu)) <= 1.05
    # Analytical steady-state droop: ΔP_ss = -(S_bess / wdrp) * (Δf_ss / f0).
    df_ss = float(gfm_30s.f_hz[-1]) - cfg.f_nom_hz
    dp_ss_expected = -(cfg.bess_s_nom_mva / cfg.gfm_freq_droop_ratio) * (df_ss / cfg.f_nom_hz)
    p_ss_expected = cfg.bess_initial_power_mw + dp_ss_expected
    p_ss_actual = float(gfm_30s.p_bess_mw[-1])
    dp_ss_actual = p_ss_actual - cfg.bess_initial_power_mw
    p_ss_err_pct = abs(p_ss_actual - p_ss_expected) / p_ss_expected * 100.0
    dp_ss_err_pct = abs(dp_ss_actual - dp_ss_expected) / abs(dp_ss_expected) * 100.0
    assert p_ss_err_pct <= 2.0, (
        f"GFM 30 s droop P={p_ss_actual:.2f} MW vs analytical {p_ss_expected:.2f} MW "
        f"({p_ss_err_pct:.2f}%)"
    )
    assert dp_ss_err_pct <= 3.0, (
        f"GFM 30 s droop ΔP={dp_ss_actual:.2f} MW vs analytical {dp_ss_expected:.2f} MW "
        f"({dp_ss_err_pct:.2f}%)"
    )


def test_published_event_artifact_is_fresh() -> None:
    """Published event Parquet + manifest match schema, registry_hash and deterministic run."""
    pq_path = DEFAULT_RUNS_DIR / f"{DEFAULT_EVENT_ID}.parquet"
    mf_path = DEFAULT_RUNS_DIR / f"{DEFAULT_EVENT_ID}.manifest.json"
    assert pq_path.is_file(), f"missing {pq_path}; run `vega run event`"
    assert mf_path.is_file(), f"missing {mf_path}; run `vega run event`"

    raw = json.loads(mf_path.read_text(encoding="utf-8"))
    parsed = EventManifest.model_validate(raw)
    reg = load_registry()
    assert parsed.registry_hash == reg.registry_hash
    assert parsed.validation_checks.gfm_converged
    assert parsed.validation_checks.gfl_converged
    assert parsed.validation_checks.step_halving_pass
    assert parsed.validation_checks.gfm_params_in_et_gfm_range
    assert "RMS" in parsed.model_scope
    assert "EMT" in parsed.model_scope

    df = pd.read_parquet(pq_path)
    assert len(df) == parsed.steps
    expected_cols = {
        "t_s",
        "f_gfm_hz",
        "f_gfl_hz",
        "p_bess_gfm_mw",
        "p_bess_gfl_mw",
        "v_poi_gfm_pu",
        "v_poi_gfl_pu",
    }
    assert expected_cols.issubset(set(df.columns))
    assert not df.isna().any().any()

    fresh = run_gfm_vs_gfl_event()
    assert fresh.manifest["kpis"]["f_nadir_gfm_hz"] == pytest.approx(
        parsed.kpis.f_nadir_gfm_hz, abs=1e-4
    )
    assert fresh.manifest["kpis"]["f_nadir_gfl_hz"] == pytest.approx(
        parsed.kpis.f_nadir_gfl_hz, abs=1e-4
    )


def test_weak_grid_event_converges_and_gfm_holds_voltage_better() -> None:
    """VALIDATION §2.4 (ADR 0019): the same contingency on the weak grid of the registry
    (grid.scr_weak_ratio) converges for both controls, passes step-halving, and the weaker grid
    deepens the POI voltage dip; grid-forming keeps it shallower than grid-following."""
    weak = run_gfm_vs_gfl_event(grid="weak")
    assert weak.event_id == WEAK_GRID_EVENT_ID
    checks = weak.manifest["validation_checks"]
    assert checks["gfm_converged"] and checks["gfl_converged"] and checks["step_halving_pass"]
    k = weak.manifest["kpis"]
    # Dips measured from each case's own pre-event voltage (the weak grid starts lower).
    normal_ts = pd.read_parquet(DEFAULT_RUNS_DIR / f"{DEFAULT_EVENT_ID}.parquet")

    def dip(ts: pd.DataFrame, col: str) -> float:
        return float(ts[col].iloc[0] - ts[col].min())

    for col in ("v_poi_gfm_pu", "v_poi_gfl_pu"):
        assert dip(weak.timeseries, col) > dip(normal_ts, col)
    assert dip(weak.timeseries, "v_poi_gfm_pu") < dip(weak.timeseries, "v_poi_gfl_pu")
    assert k["f_nadir_gfm_hz"] > k["f_nadir_gfl_hz"]
    assert "grid.scr_weak_ratio" in weak.manifest["illustrative_parameters"]


def test_published_weak_grid_artifact_is_fresh() -> None:
    mf_path = DEFAULT_RUNS_DIR / f"{WEAK_GRID_EVENT_ID}.manifest.json"
    assert mf_path.is_file(), "run `vega run event --grid weak`"
    parsed = EventManifest.model_validate(json.loads(mf_path.read_text(encoding="utf-8")))
    assert parsed.registry_hash == load_registry().registry_hash
    df = pd.read_parquet(DEFAULT_RUNS_DIR / f"{WEAK_GRID_EVENT_ID}.parquet")
    assert len(df) == parsed.steps and not df.isna().any().any()
