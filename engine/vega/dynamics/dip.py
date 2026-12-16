"""Balanced voltage dip at the POI, phasor RMS, grid-following inverter (ADR 0030).

Requirements come from Orden TED/749/2020, Anexo I, and live in ``data/dynamics/`` with their
source. This is a simulation with generic models: not an EMT study, not a conformity test.

References:
    [andes-2.0.0] simulación en el dominio del tiempo (TDS)
    [cui2021] ANDES
"""

from __future__ import annotations

import json
from collections.abc import Sequence
from dataclasses import dataclass, replace
from pathlib import Path
from typing import TYPE_CHECKING, Any, Literal

import andes
import numpy as np
import pandas as pd

from vega import __version__
from vega.dynamics.event import (
    EXPORT_STRIDE,
    SYSTEM_BASE_MVA,
    DynamicsConfig,
    GridStrength,
    build_system,
)
from vega.registry.check import (
    DEFAULT_ADR_DIR,
    DEFAULT_REGISTRY_DIR,
    REPO_ROOT,
    load_registry,
)
from vega.registry.generated import Kind, Parameter

if TYPE_CHECKING:
    from matplotlib.figure import Figure

DEFAULT_PARAMETERS_DIR = REPO_ROOT / "data" / "dynamics"
DEFAULT_RUNS_DIR = REPO_ROOT / "apps" / "web" / "public" / "runs"
DEFAULT_POST_DIR = REPO_ROOT / "docs" / "devlog" / "huecos-de-tension"

_PREFIX = "dip_ted749."
_CURRENT_SLACK_PU = 0.01  # literal-ok: numerical slack of the current limit (VALIDATION §2.9)
_EVENT_IDS: dict[GridStrength, str] = {"normal": "event-dip", "weak": "event-dip-weak-grid"}
_SAME_INSTANT_S = 1e-6  # literal-ok: two samples share the instant of an event
_P_FULL_RECOVERY_RATIO = 0.99  # literal-ok: TED/749 §3.3.1 c), second stage of the recovery
#: Registry parameters of the dynamic model that this case reads (manifest, VALIDATION §4).
_REGISTRY_INPUTS = (
    "dynamics.sys_equiv_",
    "dynamics.gfl_pll_",
    "dynamics.gfl_converter_lag_s",
    "dynamics.gfl_reec_tp_s",
    "dynamics.bess_initial_power_mw",
    "grid.x_over_r_ratio",
)
_BOE_ATTRIBUTION = (
    "Basado en datos de la Agencia Estatal Boletín Oficial del Estado (https://www.boe.es)."
)
_SCR_KEYS: dict[GridStrength, str] = {
    "normal": "grid.scr_normal_ratio",
    "weak": "grid.scr_weak_ratio",
}

LIMITS = (
    "Simulación fasorial RMS en secuencia positiva con modelos genéricos (ANDES). No es un estudio "
    "EMT ni un ensayo de conformidad, y no acredita cumplimiento del RD 1064/2026 ni de ninguna "
    "especificación de Red Eléctrica."
)
_DISCLAIMER = (
    "Planta híbrida ficticia Vega del Guadiana (Mérida); red externa y falta ilustrativas."
)
_NOT_MODELLED = (
    "Sin protecciones: la no desconexión no se puede ensayar.",
    "Sin bloqueo del convertidor por debajo de 0,2 pu ni activación por cambio brusco de 0,1 pu.",
    "Sin las condiciones de ensayo de la Orden (Scc = 5·Pmax, P = Pmax, absorbiendo reactiva).",
    "Solo falta trifásica equilibrada.",
    "La sobretensión posterior al despeje es del modelo genérico y no está validada.",
)
_GFM_EXCLUSION = (
    "REGF2 no limita corriente: durante la falta entrega unas 3 pu, con picos de 3,9 pu, que "
    "ningún convertidor de batería puede dar (ADR 0030)."
)


@dataclass(frozen=True)
class DipParams:
    """Parameters of the dip case, each with its source (``data/dynamics/``)."""

    parameters: dict[str, Parameter]
    sha256: str

    def _num(self, name: str) -> float:
        return float(self.parameters[_PREFIX + name].value)

    @property
    def fault_time_s(self) -> float:
        return self._num("fault_time_s")

    @property
    def fault_clear_s(self) -> float:
        return self.fault_time_s + self._num("fault_duration_ms") / 1000.0

    @property
    def fault_reactance_pu(self) -> float:
        return self._num("fault_reactance_pu")

    @property
    def injection_gain_pu(self) -> float:
        return self._num("injection_gain_pu")

    @property
    def reactive_limit_pu(self) -> float:
        return self._num("reactive_limit_pu")

    @property
    def current_limit_pu(self) -> float:
        return self._num("current_limit_pu")

    @property
    def response_time_max_s(self) -> float:
        return self._num("response_time_max_ms") / 1000.0

    @property
    def settling_time_max_s(self) -> float:
        return self._num("settling_time_max_ms") / 1000.0

    @property
    def band_low_ratio(self) -> float:
        return self._num("band_low_ratio")

    @property
    def band_high_ratio(self) -> float:
        return self._num("band_high_ratio")

    @property
    def v_min_pu(self) -> float:
        return self._num("v_min_pu")

    @property
    def v_max_pu(self) -> float:
        return self._num("v_max_pu")

    @property
    def deep_dip_threshold_pu(self) -> float:
        return self._num("deep_dip_threshold_pu")

    @property
    def p_recovery_ratio(self) -> float:
        return self._num("p_recovery_ratio")

    @property
    def p_recovery_time_s(self) -> float:
        return self._num("p_recovery_time_s")

    @property
    def p_full_recovery_extra_s(self) -> float:
        return self._num("p_full_recovery_extra_s")

    @property
    def voltage_filter_s(self) -> float:
        return self._num("voltage_filter_s")

    @property
    def window_duration_s(self) -> float:
        return self._num("window_duration_s")

    @property
    def timestep_s(self) -> float:
        return self._num("timestep_ms") / 1000.0

    @property
    def step_halving_max_diff_pct(self) -> float:
        return self._num("step_halving_max_diff_pct")


def load_dip_parameters(
    parameters_dir: Path = DEFAULT_PARAMETERS_DIR, adr_dir: Path = DEFAULT_ADR_DIR
) -> DipParams:
    """Load the dip parameters with the same checks as the registry."""
    loaded = load_registry(parameters_dir, adr_dir)
    if not loaded.ok:
        raise ValueError(f"Invalid dip parameters: {[str(i) for i in loaded.issues]}")
    return DipParams(parameters=loaded.parameters, sha256=loaded.registry_hash)


def envelope_pu(t_since_fault_s: np.ndarray, dip: DipParams) -> np.ndarray:
    """Voltage-time profile of Figure 16: the module must stay connected above it."""
    profile = np.interp(
        t_since_fault_s,
        [dip._num("envelope_floor_end_s"), dip._num("envelope_recovery_s")],
        [dip._num("envelope_floor_pu"), dip._num("envelope_recovery_pu")],
    )
    return np.asarray(profile, dtype=float)


@dataclass(frozen=True)
class DipTrace:
    """One simulated case. Power and current are taken at the inverter terminals."""

    mode: Literal["gfm", "gfl"]
    converged: bool
    t_s: np.ndarray
    f_hz: np.ndarray
    v_poi_pu: np.ndarray
    v_bess_pu: np.ndarray
    p_mw: np.ndarray
    q_mvar: np.ndarray
    i_pu: np.ndarray
    iq_pu: np.ndarray


def run_dip_case(
    cfg: DynamicsConfig,
    dip: DipParams,
    *,
    scr: float,
    mode: Literal["gfm", "gfl"] = "gfl",
    timestep_s: float | None = None,
) -> DipTrace:
    """Integrate a three-phase fault at the POI with no loss of generation."""
    dt_s = dip.timestep_s if timestep_s is None else timestep_s

    def fault(system: andes.System) -> None:
        system.add(
            "Fault",
            idx="POI_FAULT",
            bus=2,
            tf=dip.fault_time_s,
            tc=dip.fault_clear_s,
            xf=dip.fault_reactance_pu,
            rf=0.0,
        )

    # Fast reactive current injection of TED/749 §2.3.1 on REECA1: no dead band, reactive
    # priority, and Vref0 = 0 meaning "the voltage before the disturbance".
    controls = {
        "Vdip": dip.v_min_pu,
        "Vup": dip.v_max_pu,
        "Kqv": dip.injection_gain_pu,
        "dbd1": 0.0,
        "dbd2": 0.0,
        "Iqh1": dip.reactive_limit_pu,
        "Iql1": -dip.reactive_limit_pu,
        "Imax": dip.current_limit_pu,
        "PQFLAG": 0,
        "Vref0": 0.0,
        "Trv": dip.voltage_filter_s,
    }
    # ANDES' default voltage-dependent current tables sit far above Imax, which leaves REECA1
    # inconsistent at initialisation. A flat table at the limit is the same as having none.
    # §2.3.1 a) i)-ii): the total reactive current saturates at the Order's limit and, with reactive
    # priority, the rest of the rated current stays available for active current.
    controls.update({f"Iq{point}": dip.reactive_limit_pu for point in range(1, 5)})
    controls.update({f"Ip{point}": dip.current_limit_pu for point in range(1, 5)})
    ss = build_system(
        replace(cfg, scr_normal=scr), mode=mode, disturbance=fault, gfl_controls=controls
    )
    ss.setup()
    ss.PFlow.run()
    ss.TDS.config.tf = dip.window_duration_s
    ss.TDS.config.fixt = 1
    ss.TDS.config.tstep = dt_s
    ss.TDS.run()

    inverter = ss.REGF2 if mode == "gfm" else ss.REGCP1
    t_s = np.asarray(ss.dae.ts.t, dtype=float)
    v_bess = np.asarray(ss.dae.ts.y[:, ss.Bus.v.a[2]], dtype=float)
    p_mw = np.asarray(ss.dae.ts.y[:, inverter.Pe.a[0]], dtype=float) * SYSTEM_BASE_MVA
    q_mvar = np.asarray(ss.dae.ts.y[:, inverter.Qe.a[0]], dtype=float) * SYSTEM_BASE_MVA
    per_unit_power = cfg.bess_s_nom_mva * v_bess
    return DipTrace(
        mode=mode,
        converged=ss.exit_code == 0 and bool(t_s[-1] >= dip.window_duration_s - dt_s),
        t_s=t_s,
        f_hz=np.asarray(ss.dae.ts.x[:, ss.GENROU.omega.a[0]], dtype=float) * cfg.f_nom_hz,
        v_poi_pu=np.asarray(ss.dae.ts.y[:, ss.Bus.v.a[1]], dtype=float),
        v_bess_pu=v_bess,
        p_mw=p_mw,
        q_mvar=q_mvar,
        i_pu=np.hypot(p_mw, q_mvar) / per_unit_power,
        iq_pu=q_mvar / per_unit_power,
    )


@dataclass(frozen=True)
class _Measures:
    """What is read off a trace to compare it with the requirements."""

    required_iq_pu: np.ndarray
    response_time_s: float | None
    settled_ratio_min: float
    settled_ratio_max: float
    settled_iq_mean_pu: float
    settled_window_s: float
    p_before_mw: float
    t_voltage_back_s: float
    p_recovery_s: float | None


def _first_crossing_s(t_s: np.ndarray, excess: np.ndarray) -> float | None:
    """Time at which ``excess`` first reaches zero, interpolated between samples."""
    above = np.flatnonzero(excess >= 0.0)
    if not above.size:
        return None
    i = int(above[0])
    if i == 0:
        return float(t_s[0])
    return float(np.interp(0.0, excess[i - 1 : i + 1], t_s[i - 1 : i + 1]))


def _measure(trace: DipTrace, dip: DipParams) -> _Measures:
    t = trace.t_s
    before = t < dip.fault_time_s
    u_1i = float(trace.v_bess_pu[before][-1])
    i_1i = float(trace.iq_pu[before][-1])
    required = np.minimum(
        i_1i + dip.injection_gain_pu * (u_1i - trace.v_bess_pu), dip.reactive_limit_pu
    )
    # Samples with the fault applied (the pre-fault sample shares the instant of application).
    faulted = (t > dip.fault_time_s + _SAME_INSTANT_S) & (t < dip.fault_clear_s)
    excess = trace.iq_pu[faulted] - 0.9 * required[faulted]  # literal-ok: §2.3.1 b)
    reached_s = _first_crossing_s(t[faulted], excess)
    settled = faulted & (t >= dip.fault_time_s + dip.settling_time_max_s)
    ratio = trace.iq_pu[settled] / required[settled]

    p_before = float(trace.p_mw[before][-1])
    t_back = float(t[(t >= dip.fault_clear_s) & (trace.v_poi_pu >= dip.v_min_pu)][0])
    after = t >= t_back
    below = t[after][trace.p_mw[after] < dip.p_recovery_ratio * p_before]
    recovery: float | None = float(below[-1] - t_back) if below.size else 0.0
    if trace.p_mw[-1] < dip.p_recovery_ratio * p_before:
        recovery = None
    return _Measures(
        required_iq_pu=required,
        response_time_s=None if reached_s is None else reached_s - dip.fault_time_s,
        settled_ratio_min=float(ratio.min()),
        settled_ratio_max=float(ratio.max()),
        settled_iq_mean_pu=float(trace.iq_pu[settled].mean()),
        settled_window_s=float(t[settled][-1] - t[settled][0]),
        p_before_mw=p_before,
        t_voltage_back_s=t_back,
        p_recovery_s=recovery,
    )


@dataclass(frozen=True)
class DipOutput:
    """Trace, exported timeseries and manifest of one grid strength."""

    event_id: str
    trace: DipTrace
    timeseries: pd.DataFrame
    manifest: dict[str, Any]


def _timeseries(trace: DipTrace, dip: DipParams) -> pd.DataFrame:
    export_dt_s = dip.timestep_s * EXPORT_STRIDE
    grid = np.linspace(0.0, dip.window_duration_s, round(dip.window_duration_s / export_dt_s) + 1)
    since_fault = grid - dip.fault_time_s
    envelope = np.where(since_fault >= 0.0, envelope_pu(since_fault, dip), np.nan)

    def on_grid(values: np.ndarray) -> np.ndarray:
        return np.asarray(np.interp(grid, trace.t_s, values), dtype=float)

    return pd.DataFrame(
        {
            "t_s": np.round(grid, 4),
            "f_gfl_hz": on_grid(trace.f_hz),
            "p_bess_gfl_mw": on_grid(trace.p_mw),
            "q_bess_gfl_mvar": on_grid(trace.q_mvar),
            "v_poi_gfl_pu": on_grid(trace.v_poi_pu),
            "i_bess_gfl_pu": on_grid(trace.i_pu),
            "iq_bess_gfl_pu": on_grid(trace.iq_pu),
            "v_envelope_pu": envelope,
        }
    )


def run_dip(
    *,
    grid: GridStrength = "normal",
    registry_dir: Path = DEFAULT_REGISTRY_DIR,
    adr_dir: Path = DEFAULT_ADR_DIR,
    parameters_dir: Path = DEFAULT_PARAMETERS_DIR,
) -> DipOutput:
    """Grid-following dip case on the normal or weak grid, with its step-halving check."""
    reg = load_registry(registry_dir, adr_dir)
    if not reg.ok:
        raise ValueError(f"Invalid registry: {[str(i) for i in reg.issues]}")
    cfg = DynamicsConfig.from_registry(reg)
    dip = load_dip_parameters(parameters_dir, adr_dir)
    scr = float(reg.parameters[_SCR_KEYS[grid]].value)

    trace = run_dip_case(cfg, dip, scr=scr)
    half = run_dip_case(cfg, dip, scr=scr, timestep_s=dip.timestep_s / 2.0)
    if not (trace.converged and half.converged):
        raise RuntimeError("ANDES RMS dip simulation failed to converge")

    m = _measure(trace, dip)
    iq_diff_pct = (
        abs(_measure(half, dip).settled_iq_mean_pu - m.settled_iq_mean_pu)
        / m.settled_iq_mean_pu
        * 100.0
    )
    t = trace.t_s
    after_fault = t >= dip.fault_time_s
    after_clear = t > dip.fault_clear_s
    faulted = (t > dip.fault_time_s) & (t < dip.fault_clear_s)
    # ANDES adds samples at the events, so time over the limit is integrated, not counted.
    overshoot = after_clear[:-1] & (trace.v_poi_pu[:-1] > dip.v_max_pu)
    overshoot_s = float(np.diff(t)[overshoot].sum())
    late = t >= m.t_voltage_back_s + dip.p_recovery_time_s + dip.p_full_recovery_extra_s
    full_recovery = bool(
        late.any() and np.all(trace.p_mw[late] >= _P_FULL_RECOVERY_RATIO * m.p_before_mw)
    )
    inside = bool(
        np.all(
            trace.v_poi_pu[after_fault]
            >= envelope_pu(t[after_fault] - dip.fault_time_s, dip) - 1e-9
        )
    )
    event_id = _EVENT_IDS[grid]
    timeseries = _timeseries(trace, dip)
    manifest: dict[str, Any] = {
        "event_id": event_id,
        "case": "voltage-dip",
        "model_scope": LIMITS,
        "fictional_plant_disclaimer": _DISCLAIMER,
        "not_modelled": list(_NOT_MODELLED),
        "engine_version": __version__,
        "andes_version": str(andes.__version__),
        "registry_hash": reg.registry_hash,
        "parameters_file": "data/dynamics/dip_ted749.yaml",
        "parameters_sha256": dip.sha256,
        "gfl_model": cfg.gfl_model_code,
        "gfm_published": False,
        "gfm_exclusion_reason": _GFM_EXCLUSION,
        "scr_key": _SCR_KEYS[grid],
        "scr_ratio": scr,
        "timestep_ms": round(dip.timestep_s * 1000.0, 3),
        "export_step_ms": round(dip.timestep_s * EXPORT_STRIDE * 1000.0, 3),
        "window_duration_s": dip.window_duration_s,
        "fault": {
            "time_s": dip.fault_time_s,
            "clear_s": round(dip.fault_clear_s, 4),
            "reactance_pu": dip.fault_reactance_pu,
        },
        "steps": len(timeseries),
        "illustrative_parameters": sorted(
            [k for k, p in dip.parameters.items() if p.kind == Kind.illustrative]
            + [
                k
                for k, p in reg.parameters.items()
                if p.kind == Kind.illustrative
                and k.startswith((*_REGISTRY_INPUTS, _SCR_KEYS[grid]))
            ]
        ),
        "kpis": {
            "v_poi_residual_pu": round(float(trace.v_poi_pu[faulted].max()), 4),
            "v_poi_max_after_clear_pu": round(float(trace.v_poi_pu[after_clear].max()), 4),
            "v_poi_above_v_max_ms": round(overshoot_s * 1000.0),
            "v_poi_end_pu": round(float(trace.v_poi_pu[-1]), 4),
            "i_max_pu": round(float(trace.i_pu.max()), 4),
            "iq_during_fault_mean_pu": round(m.settled_iq_mean_pu, 4),
            "iq_settled_window_ms": round(m.settled_window_s * 1000.0, 1),
            "iq_to_required_min_ratio": round(m.settled_ratio_min, 4),
            "iq_response_time_ms": (
                None if m.response_time_s is None else round(m.response_time_s * 1000.0, 1)
            ),
            "p_before_mw": round(m.p_before_mw, 2),
            "p_recovery_after_voltage_s": (
                None if m.p_recovery_s is None else round(m.p_recovery_s, 3)
            ),
        },
        "validation_checks": {
            "converged": trace.converged,
            "inside_ride_through_profile": inside,
            "current_within_limit": bool(
                trace.i_pu.max() <= dip.current_limit_pu + _CURRENT_SLACK_PU
            ),
            "response_time_within_limit": (
                m.response_time_s is not None and m.response_time_s <= dip.response_time_max_s
            ),
            "settled_inside_band": bool(
                m.settled_ratio_min >= dip.band_low_ratio
                and m.settled_ratio_max <= dip.band_high_ratio
            ),
            "active_power_recovery_within_limit": (
                m.p_recovery_s is not None
                and m.p_recovery_s < dip.p_recovery_time_s
                and full_recovery
            ),
            "step_halving_iq_diff_pct": round(iq_diff_pct, 6),
            "step_halving_pass": iq_diff_pct <= dip.step_halving_max_diff_pct,
        },
    }
    return DipOutput(event_id=event_id, trace=trace, timeseries=timeseries, manifest=manifest)


def write_dip_artifacts(output: DipOutput, *, out_dir: Path = DEFAULT_RUNS_DIR) -> list[Path]:
    """Write the Parquet timeseries and the JSON manifest of one case."""
    out_dir.mkdir(parents=True, exist_ok=True)
    parquet = out_dir / f"{output.event_id}.parquet"
    manifest = out_dir / f"{output.event_id}.manifest.json"
    output.timeseries.to_parquet(parquet, engine="pyarrow", compression="zstd", index=False)
    manifest.write_text(
        json.dumps(output.manifest, indent=2, ensure_ascii=False, sort_keys=True) + "\n",
        encoding="utf-8",
        newline="\n",
    )
    return [parquet, manifest]


def _es(value: float, decimals: int) -> str:
    return f"{value:.{decimals}f}".replace(".", ",")


def _tick(value: float) -> str:
    """Tick label with as many decimals as the value needs, up to two."""
    text = f"{value:.2f}".rstrip("0").rstrip(".")
    return text.replace(".", ",")


def dip_figure(outputs: Sequence[DipOutput], dip: DipParams) -> Figure:
    """1080 x 1350 figure: POI voltage against the profile, reactive current and active power."""
    from matplotlib.figure import Figure

    ink, muted, grid_ink, surface = "#0b0b0b", "#52514e", "#e6e5e1", "#fcfcfb"
    colours = ["#2a78d6", "#eb6834"]
    fig = Figure(figsize=(8.0, 10.0), dpi=135, facecolor=surface)  # literal-ok: figure layout

    def line(y: float, text: str, size: float, colour: str = ink, weight: str = "normal") -> None:
        fig.text(
            0.07,  # literal-ok: figure layout
            y,
            text,
            fontsize=size,
            color=colour,
            fontweight=weight,
        )

    line(
        0.962,  # literal-ok: figure layout
        "Hueco de tensión en el punto de conexión",
        14.5,  # literal-ok: figure layout
        weight="bold",
    )
    line(
        0.937,  # literal-ok: figure layout
        "Planta ficticia, inversor seguidor de red. Simulación fasorial RMS.",
        10.5,  # literal-ok: figure layout
        muted,
    )

    panels = [
        ("v_poi_gfl_pu", "Tensión en el POI (pu)", (-0.1, 1.6), 0.665),  # literal-ok: figure layout
        (
            "iq_bess_gfl_pu",
            "Corriente reactiva del inversor (pu)",
            (-0.1, 1.6),  # literal-ok: figure layout
            0.425,  # literal-ok: figure layout
        ),
        (
            "p_bess_gfl_mw",
            "Potencia activa del inversor (MW)",
            (-0.5, 6.0),  # literal-ok: figure layout
            0.185,  # literal-ok: figure layout
        ),
    ]
    for column, title, x_range, bottom in panels:
        axes = fig.add_axes(
            (0.10, bottom, 0.84, 0.175),  # literal-ok: figure layout
            facecolor=surface,
        )
        for colour, output in zip(colours, outputs, strict=False):
            scr = _es(float(output.manifest["scr_ratio"]), 1)
            since = output.timeseries["t_s"] - dip.fault_time_s
            axes.plot(
                since,
                output.timeseries[column],
                color=colour,
                lw=1.6,  # literal-ok: figure layout
                label=f"SCR {scr}",
            )
        if column == "v_poi_gfl_pu":
            since = outputs[0].timeseries["t_s"] - dip.fault_time_s
            axes.plot(
                since,
                outputs[0].timeseries["v_envelope_pu"],
                color="#8d8c87",
                lw=1.4,  # literal-ok: figure layout
                ls="--",
                label="Perfil que obliga a seguir conectado",
            )
            fig.legend(
                handles=axes.get_lines(),
                loc="upper left",
                bbox_to_anchor=(0.06, 0.915),  # literal-ok: figure layout
                ncols=3,
                frameon=False,
                fontsize=9,
                labelcolor=ink,
            )
        axes.set_xlim(*x_range)
        axes.set_title(title, loc="left", fontsize=10, color=ink)
        axes.tick_params(colors=muted, labelsize=8.5, length=0)  # literal-ok: figure layout
        axes.grid(color=grid_ink, lw=0.8)  # literal-ok: figure layout
        axes.set_axisbelow(True)
        for spine in axes.spines.values():
            spine.set_visible(False)
        axes.xaxis.set_major_formatter(lambda x, _pos: _tick(x))
        axes.yaxis.set_major_formatter(lambda y, _pos: _tick(y))
    fig.text(
        0.52,  # literal-ok: figure layout
        0.153,  # literal-ok: figure layout
        "segundos desde la falta",
        fontsize=9,
        color=muted,
        ha="center",
    )

    first = outputs[0].manifest["kpis"]
    worst = max(o.manifest["kpis"]["v_poi_max_after_clear_pu"] for o in outputs)
    response = max(o.manifest["kpis"]["iq_response_time_ms"] for o in outputs)
    line(
        0.118,  # literal-ok: figure layout
        f"Corriente máxima {_es(first['i_max_pu'], 2)} pu. "
        f"Reactiva al 90 % en {_es(response, 0)} ms o menos.",
        10,
    )
    line(
        0.095,  # literal-ok: figure layout
        f"Sobretensión breve tras el despeje, hasta {_es(worst, 2)} pu: del modelo, sin validar.",
        9,
        muted,
    )
    line(
        0.064,  # literal-ok: figure layout
        "No es un estudio EMT ni un ensayo de conformidad.",
        8.5,  # literal-ok: figure layout
        muted,
    )
    line(
        0.043,  # literal-ok: figure layout
        "No acredita cumplimiento del RD 1064/2026.",
        8.5,  # literal-ok: figure layout
        muted,
    )
    line(
        0.022,  # literal-ok: figure layout
        "Requisitos: Orden TED/749/2020. La planta no existe.",
        8.5,  # literal-ok: figure layout
        muted,
    )
    return fig


def write_dip_post(
    outputs: Sequence[DipOutput],
    *,
    out_dir: Path = DEFAULT_POST_DIR,
    parameters_dir: Path = DEFAULT_PARAMETERS_DIR,
) -> tuple[Path, Path]:
    """Write the figure and ``post-data.json`` used to write the post by hand."""
    dip = load_dip_parameters(parameters_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    png = out_dir / "hueco-de-tension.png"
    post = out_dir / "post-data.json"
    dip_figure(outputs, dip).savefig(png, metadata={"Software": None})
    first = outputs[0].manifest
    data = {
        "cases": [
            {
                "event_id": o.event_id,
                "scr_ratio": o.manifest["scr_ratio"],
                "kpis": o.manifest["kpis"],
                "validation_checks": o.manifest["validation_checks"],
            }
            for o in outputs
        ],
        "limits": LIMITS,
        "not_modelled": list(_NOT_MODELLED),
        "gfm_exclusion_reason": _GFM_EXCLUSION,
        "disclaimer": _DISCLAIMER,
        "attribution": _BOE_ATTRIBUTION,
        "sources": sorted(
            {p.source_url for p in dip.parameters.values() if p.source_url is not None}
        ),
        "engine_version": first["engine_version"],
        "andes_version": first["andes_version"],
        "registry_hash": first["registry_hash"],
        "parameters_sha256": first["parameters_sha256"],
    }
    post.write_text(
        json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n"
    )
    return png, post
