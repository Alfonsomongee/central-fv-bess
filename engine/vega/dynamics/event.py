"""RMS dynamic contingency simulation (GFM REGF2 vs GFL REGCP1) using ANDES (ADR 0011).

Scope boundary: positive-sequence phasor RMS dynamics (5 ms fixed integration step) with
generic WECC/EPRI inverter models, never electromagnetic transients (EMT) or vendor models.
Sign convention: ``p_bess_mw > 0`` discharging toward the grid (matches ``CLAUDE.md``).
"""

from __future__ import annotations

import json
import math
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal

import andes
import numpy as np
import pandas as pd

from vega import __version__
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
DEFAULT_RUNS_DIR = REPO_ROOT / "apps" / "web" / "public" / "runs"

# Export stride relative to integration step: 5 ms * 2 = 10 ms (1 201 rows for 12 s).
EXPORT_STRIDE = 2
# System base power for ANDES per-unit conversions (MVA).
SYSTEM_BASE_MVA = 100.0
# Post-contingency RoCoF measurement window after trip instant (s): 10 ms to 510 ms (500 ms window).
ROCOF_START_OFFSET_S = 0.01  # literal-ok: standard 500 ms post-trip RoCoF window start offset
ROCOF_END_OFFSET_S = 0.51  # literal-ok: standard 500 ms post-trip RoCoF window end offset
# Step-halving tolerance from VALIDATION §2.4 (0.1 % on frequency nadir).
STEP_HALVING_MAX_DIFF_PCT = 0.1  # literal-ok: VALIDATION §2.4 step-halving tolerance (%)
# Lower bound of ET-GFM x_Eff configurable range (data/registry/gfm.yaml typical_range min).
ET_GFM_XEFF_MIN_PU = 0.10  # literal-ok: REE ET-GFM §4.1.1 x_Eff lower bound (pu)

# Standard generic IEEE/Kundur synchronous machine (GENROU) and turbine-governor (TGOV1)
# subtransient/time constants for the illustrative reduced grid equivalent (ADR 0011).
_GENROU_XD = 1.8  # literal-ok: generic Kundur GENROU d-axis synchronous reactance (pu)
_GENROU_XQ = 1.7  # literal-ok: generic Kundur GENROU q-axis synchronous reactance (pu)
_GENROU_XD1 = 0.3  # literal-ok: generic Kundur GENROU d-axis transient reactance (pu)
_GENROU_XQ1 = 0.55  # literal-ok: generic Kundur GENROU q-axis transient reactance (pu)
_GENROU_XD2 = 0.25  # literal-ok: generic Kundur GENROU d-axis subtransient reactance (pu)
_GENROU_XQ2 = 0.25  # literal-ok: generic Kundur GENROU q-axis subtransient reactance (pu)
_GENROU_XL = 0.15  # literal-ok: generic Kundur GENROU leakage reactance (pu)
_GENROU_TD10 = (
    8.0  # literal-ok: generic Kundur GENROU d-axis open-circuit transient time constant (s)
)
_GENROU_TQ10 = (
    0.4  # literal-ok: generic Kundur GENROU q-axis open-circuit transient time constant (s)
)
_GENROU_TD20 = 0.03  # literal-ok: generic Kundur GENROU d-axis subtransient time constant (s)
_GENROU_TQ20 = 0.05  # literal-ok: generic Kundur GENROU q-axis subtransient time constant (s)
_TGOV1_VMAX = 1.2  # literal-ok: generic TGOV1 maximum valve position (pu)
_TGOV1_T1 = 0.5  # literal-ok: generic TGOV1 governor lag time constant (s)
_TGOV1_T2 = 2.0  # literal-ok: generic TGOV1 reheater lead time constant (s)
_TGOV1_T3 = 7.0  # literal-ok: generic TGOV1 reheater lag time constant (s)
_PLL_KP = 50.0  # literal-ok: standard WECC PLL1 proportional gain
_PLL_KI = 500.0  # literal-ok: standard WECC PLL1 integral gain


@dataclass(frozen=True)
class DynamicsConfig:
    """All physical and numerical parameters read from ``data/registry/`` (zero domain literals)."""

    f_nom_hz: float
    v_poi_kv: float
    scr_normal: float
    x_over_r: float
    c_max_ratio: float
    poi_access_mw: float
    bess_power_mw: float
    bess_s_nom_mva: float
    bess_p_max_pu: float
    bess_initial_power_mw: float
    gfm_h_s: float
    gfm_h_min_s: float
    gfm_h_max_s: float
    gfm_xeff_pu: float
    gfm_xeff_max_pu: float
    gfm_freq_droop_ratio: float
    gfm_damping_dd_pu: float
    gfm_rf_pu: float
    gfl_converter_lag_s: float
    gfm_model_code: str
    gfl_model_code: str
    sys_equiv_sn_mva: float
    sys_equiv_h_s: float
    sys_equiv_d_pu: float
    sys_equiv_droop_ratio: float
    sys_equiv_initial_load_mw: float
    contingency_trip_mw: float
    contingency_time_s: float
    window_duration_s: float
    timestep_s: float

    @classmethod
    def from_registry(cls, reg: Registry) -> DynamicsConfig:
        def num(key: str) -> float:
            return float(reg.parameters[key].value)

        def text(key: str) -> str:
            return str(reg.parameters[key].value)

        bess_power_mw = num("bess.power_mw")
        bess_s_nom_mva = num("bess.block_count") * num("bess.block_skid_rating_mva")
        return cls(
            f_nom_hz=num("grid.nominal_frequency_hz"),
            v_poi_kv=num("poi.voltage_kv"),
            scr_normal=num("grid.scr_normal_ratio"),
            x_over_r=num("grid.x_over_r_ratio"),
            c_max_ratio=num("grid.sc_voltage_factor_cmax_ratio"),
            poi_access_mw=num("poi.access_capacity_mw"),
            bess_power_mw=bess_power_mw,
            bess_s_nom_mva=bess_s_nom_mva,
            bess_p_max_pu=bess_power_mw / bess_s_nom_mva,
            bess_initial_power_mw=num("dynamics.bess_initial_power_mw"),
            gfm_h_s=num("gfm.h_default_s"),
            gfm_h_min_s=num("gfm.h_min_s"),
            gfm_h_max_s=num("gfm.h_max_s"),
            gfm_xeff_pu=num("gfm.xeff_default_pu"),
            gfm_xeff_max_pu=num("gfm.xeff_max_uge_lv_pu"),
            gfm_freq_droop_ratio=num("dynamics.gfm_freq_droop_ratio"),
            gfm_damping_dd_pu=num("dynamics.gfm_damping_dd_pu"),
            gfm_rf_pu=num("dynamics.gfm_rf_pu"),
            gfl_converter_lag_s=num("dynamics.gfl_converter_lag_s"),
            gfm_model_code=text("dynamics.gfm_model_code"),
            gfl_model_code=text("dynamics.gfl_model_code"),
            sys_equiv_sn_mva=num("dynamics.sys_equiv_sn_mva"),
            sys_equiv_h_s=num("dynamics.sys_equiv_h_s"),
            sys_equiv_d_pu=num("dynamics.sys_equiv_d_pu"),
            sys_equiv_droop_ratio=num("dynamics.sys_equiv_droop_ratio"),
            sys_equiv_initial_load_mw=num("dynamics.sys_equiv_initial_load_mw"),
            contingency_trip_mw=num("dynamics.contingency_trip_mw"),
            contingency_time_s=num("dynamics.contingency_time_s"),
            window_duration_s=num("dynamics.window_duration_s"),
            timestep_s=num("dynamics.timestep_ms") / 1000.0,
        )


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


def run_single_case(
    cfg: DynamicsConfig,
    *,
    mode: Literal["gfm", "gfl"],
    timestep_s: float | None = None,
) -> CaseTrace:
    """Build and integrate one ANDES RMS contingency case (GFM REGF2 or GFL REGCP1)."""
    dt_s = cfg.timestep_s if timestep_s is None else timestep_s

    ss = andes.System(default_config=True, no_output=True)
    ss.config.freq = cfg.f_nom_hz
    ss.config.mva = SYSTEM_BASE_MVA
    ss.PQ.config.pq2z = 0
    ss.PQ.config.p2p = 1.0
    ss.PQ.config.p2z = 0.0

    # Two-bus reduced transmission equivalent: Bus 1 = synchronous grid source, Bus 2 = POI 220 kV.
    ss.add("Bus", idx=1, name="GRID-SRC", Vn=cfg.v_poi_kv, v0=1.0, a0=0.0)
    ss.add("Bus", idx=2, name="POI-220", Vn=cfg.v_poi_kv, v0=1.0, a0=0.0)

    # Thevenin impedance at 220 kV from SCR and X/R (IEC 60909 c_max factor, ADR 0007).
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
        bus=2,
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
        xd=_GENROU_XD,
        xq=_GENROU_XQ,
        xd1=_GENROU_XD1,
        xq1=_GENROU_XQ1,
        xd2=_GENROU_XD2,
        xq2=_GENROU_XQ2,
        xl=_GENROU_XL,
        Td10=_GENROU_TD10,
        Tq10=_GENROU_TQ10,
        Td20=_GENROU_TD20,
        Tq20=_GENROU_TQ20,
    )
    ss.add(
        "TGOV1",
        idx=1,
        syn="G_SYS",
        R=cfg.sys_equiv_droop_ratio,
        VMAX=_TGOV1_VMAX,
        VMIN=0.0,
        T1=_TGOV1_T1,
        T2=_TGOV1_T2,
        T3=_TGOV1_T3,
        Dt=0.0,
    )
    ss.add("Toggle", idx=1, model="StaticGen", dev="TRIP_UNIT", t=cfg.contingency_time_s)

    if mode == "gfm":
        ss.add(
            "REGF2",
            idx="BESS_INV",
            bus=2,
            gen="BESS_PV",
            Sn=cfg.bess_s_nom_mva,
            fn=cfg.f_nom_hz,
            mf=2.0 * cfg.gfm_h_s,
            dd=cfg.gfm_damping_dd_pu,
            wdrp=cfg.gfm_freq_droop_ratio,
            xf=cfg.gfm_xeff_pu,
            rf=cfg.gfm_rf_pu,
            Pmax=cfg.bess_p_max_pu,
            Pmin=-cfg.bess_p_max_pu,
        )
    else:
        ss.add("PLL1", idx="PLL_BESS", bus=2, fn=cfg.f_nom_hz, Kp=_PLL_KP, Ki=_PLL_KI)
        ss.add(
            "REGCP1",
            idx="BESS_INV",
            bus=2,
            gen="BESS_PV",
            pll="PLL_BESS",
            Sn=cfg.bess_s_nom_mva,
            Tg=cfg.gfl_converter_lag_s,
        )

    ss.setup()
    ss.PFlow.run()
    ss.TDS.config.tf = cfg.window_duration_s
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

    i0 = int(np.searchsorted(t_s, cfg.contingency_time_s + ROCOF_START_OFFSET_S))
    i1 = int(np.searchsorted(t_s, cfg.contingency_time_s + ROCOF_END_OFFSET_S))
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


def run_gfm_vs_gfl_event(
    *,
    registry_dir: Path = DEFAULT_REGISTRY_DIR,
    adr_dir: Path = DEFAULT_ADR_DIR,
) -> EventOutput:
    """Run paired GFM vs GFL RMS contingency, check step-halving, and assemble manifest."""
    reg = load_registry(registry_dir, adr_dir)
    if not reg.ok:
        raise ValueError(f"Invalid registry: {[str(i) for i in reg.issues]}")

    cfg = DynamicsConfig.from_registry(reg)
    gfm = run_single_case(cfg, mode="gfm", timestep_s=cfg.timestep_s)
    gfl = run_single_case(cfg, mode="gfl", timestep_s=cfg.timestep_s)
    gfm_coarse = run_single_case(cfg, mode="gfm", timestep_s=cfg.timestep_s * 2.0)

    if not (gfm.converged and gfl.converged and gfm_coarse.converged):
        raise RuntimeError("ANDES RMS event simulation failed to converge")

    nadir_diff_pct = abs(gfm.f_nadir_hz - gfm_coarse.f_nadir_hz) / gfm.f_nadir_hz * 100.0
    step_halving_pass = nadir_diff_pct <= STEP_HALVING_MAX_DIFF_PCT
    gfm_params_ok = (
        cfg.gfm_h_min_s <= cfg.gfm_h_s <= cfg.gfm_h_max_s
        and ET_GFM_XEFF_MIN_PU <= cfg.gfm_xeff_pu <= cfg.gfm_xeff_max_pu
        and 0.0 < cfg.bess_p_max_pu <= 1.0
    )

    # Interpolate both traces onto a clean uniform 10 ms export grid [0, window_duration_s].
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
        if k.startswith("dynamics.") or k in {"grid.scr_normal_ratio", "grid.x_over_r_ratio"}
    )

    manifest_dict: dict[str, Any] = {
        "event_id": DEFAULT_EVENT_ID,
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
        "timestep_ms": round(cfg.timestep_s * 1000.0, 3),
        "export_step_ms": round(export_dt_s * 1000.0, 3),
        "window_duration_s": cfg.window_duration_s,
        "contingency_time_s": cfg.contingency_time_s,
        "steps": len(df),
        "illustrative_parameters": illustrative_keys,
        "assumptions": {
            "solver": (
                "ANDES positive-sequence RMS time-domain simulation with fixed 5 ms integration "
                "step, verified against 10 ms step-halving (VALIDATION §2.4)."
            ),
            "system_equivalent": (
                "Illustrative reduced synchronous grid equivalent (GENROU + TGOV1) coupled to the "
                "220 kV POI through Thevenin impedance derived from SCR and X/R."
            ),
            "gfm_control": (
                "Generic EPRI/WECC virtual synchronous machine model (REGF2) parameterized within "
                "verified REE ET-GFM draft ranges (H_v, x_Eff, Pmax/Pmin)."
            ),
            "gfl_control": (
                "Generic WECC grid-following inverter (REGCP1) synchronized via PLL1 under "
                "identical initial dispatch and grid contingency."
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
    return EventOutput(event_id=DEFAULT_EVENT_ID, timeseries=df, manifest=manifest_dict)


def write_event_artifacts(
    output: EventOutput,
    *,
    out_dir: Path = DEFAULT_RUNS_DIR,
) -> tuple[Path, Path]:
    """Write zstd-compressed Parquet timeseries and JSON manifest to ``out_dir``."""
    out_dir.mkdir(parents=True, exist_ok=True)
    parquet_path = out_dir / f"{output.event_id}.parquet"
    manifest_path = out_dir / f"{output.event_id}.manifest.json"

    output.timeseries.to_parquet(parquet_path, engine="pyarrow", compression="zstd", index=False)
    manifest_path.write_text(
        json.dumps(output.manifest, indent=2, ensure_ascii=False, sort_keys=True) + "\n",
        encoding="utf-8",
        newline="\n",
    )
    return parquet_path, manifest_path
