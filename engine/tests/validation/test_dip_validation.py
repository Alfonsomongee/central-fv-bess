"""Voltage dip at the POI, phasor RMS (ADR 0030, VALIDATION §2.9).

The requirements come from Orden TED/749/2020, Anexo I, read from data/dynamics/.
None of this is a conformity test.
"""

from __future__ import annotations

import json
from collections.abc import Callable, Iterator
from pathlib import Path

import andes
import numpy as np
import pytest
from shared_runs import SharedRuns

from vega.cli import main
from vega.dynamics.dip import (
    DipOutput,
    DipParams,
    DipTrace,
    envelope_pu,
    load_dip_parameters,
    run_dip,
    run_dip_case,
    write_dip_artifacts,
    write_dip_post,
)
from vega.dynamics.event import DynamicsConfig
from vega.registry.check import load_registry

pytestmark = pytest.mark.heavy

#: Numerical slack on the current limit (VALIDATION §2.9).
_CURRENT_SLACK_PU = 0.01
#: Two samples share the instant of the event.
_SAME_INSTANT_S = 1e-6


@pytest.fixture(scope="module")
def cfg() -> DynamicsConfig:
    return DynamicsConfig.from_registry(load_registry())


@pytest.fixture(scope="module")
def dip() -> DipParams:
    return load_dip_parameters()


@pytest.fixture(scope="module", autouse=True)
def dip_case_once(shared_runs: SharedRuns) -> Iterator[Callable[..., DipTrace]]:
    """``run_dip`` integrates each distinct case once, also when the CLI asks for it."""
    once = shared_runs.once(run_dip_case)
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr("vega.dynamics.dip.run_dip_case", once)
        yield once


@pytest.fixture(scope="module")
def outputs(dip_case_once: Callable[..., DipTrace]) -> dict[str, DipOutput]:
    return {grid: run_dip(grid=grid) for grid in ("normal", "weak")}


@pytest.fixture(scope="module", params=["normal", "weak"])
def case(request: pytest.FixtureRequest, outputs: dict[str, DipOutput]) -> DipTrace:
    return outputs[request.param].trace


def _window(trace: DipTrace, start_s: float, end_s: float) -> np.ndarray:
    return (trace.t_s >= start_s) & (trace.t_s < end_s)


# --- Toolchain ---


def test_andes_published_fault_case_dips_and_recovers() -> None:
    ss = andes.load(andes.get_case("ieee14/ieee14_fault.xlsx"), no_output=True, default_config=True)
    fault = ss.Fault.as_df().iloc[0]
    ss.PFlow.run()
    ss.TDS.config.tf = 10.0
    ss.TDS.run()
    assert ss.exit_code == 0
    t = np.asarray(ss.dae.ts.t)
    v = np.asarray(ss.dae.ts.y[:, ss.Bus.v.a])
    bus = list(ss.Bus.idx.v).index(fault["bus"])
    during = (t > fault["tf"] + 1e-3) & (t < fault["tc"] - 1e-3)
    assert v[during, bus].max() < 0.05
    np.testing.assert_allclose(v[-1], v[0], atol=0.01)


# --- Parameters ---


def test_every_dip_parameter_states_its_source(dip: DipParams) -> None:
    assert dip.sha256 and len(dip.sha256) == 64
    for key, parameter in dip.parameters.items():
        assert parameter.source, key
        if parameter.kind.value == "normative":
            assert parameter.verified and parameter.locator and parameter.source_url, key


def test_envelope_follows_figure_16(dip: DipParams) -> None:
    t = np.array([-0.1, 0.0, 0.15, 0.825, 1.5, 3.0])
    expected = [0.0, 0.0, 0.0, 0.425, 0.85, 0.85]
    np.testing.assert_allclose(envelope_pu(t, dip), expected, atol=1e-9)


# --- Behaviour of the published (grid-following) case ---


def test_voltage_stays_inside_the_ride_through_profile(case: DipTrace, dip: DipParams) -> None:
    after = case.t_s >= dip.fault_time_s
    floor = envelope_pu(case.t_s[after] - dip.fault_time_s, dip)
    assert np.all(case.v_poi_pu[after] >= floor - 1e-9)
    # The fault is deep enough to be a dip: below the converter blocking threshold.
    during = _window(case, dip.fault_time_s + 0.005, dip.fault_clear_s)
    assert case.v_poi_pu[during].max() < dip.deep_dip_threshold_pu


def test_current_never_exceeds_the_limit(case: DipTrace, dip: DipParams) -> None:
    assert case.i_pu.max() <= dip.current_limit_pu + _CURRENT_SLACK_PU


def test_reactive_current_saturates_at_the_order_limit(case: DipTrace, dip: DipParams) -> None:
    # TED/749 §2.3.1 a) i)-ii): total reactive current saturated, the rest up to nominal is active.
    during = _window(case, dip.fault_time_s + dip.settling_time_max_s, dip.fault_clear_s)
    assert case.iq_pu[during].max() <= dip.reactive_limit_pu + _CURRENT_SLACK_PU
    active_pu = np.sqrt(np.maximum(case.i_pu[during] ** 2 - case.iq_pu[during] ** 2, 0.0))
    assert active_pu.min() > 0.0
    assert case.p_mw[during].min() > 0.0


def test_settled_window_covers_the_whole_fault(
    outputs: dict[str, DipOutput], dip: DipParams
) -> None:
    # A voltage filter used to drop half of the faulted samples on the strong grid.
    expected_s = dip.fault_clear_s - dip.fault_time_s - dip.settling_time_max_s
    for output in outputs.values():
        covered = output.manifest["kpis"]["iq_settled_window_ms"] / 1000.0
        assert covered >= expected_s - 2 * dip.timestep_s


def test_overvoltage_time_is_integrated_not_counted(outputs: dict[str, DipOutput]) -> None:
    for output in outputs.values():
        trace = output.trace
        above = (trace.t_s[:-1] > 0.0) & (trace.v_poi_pu[:-1] > 1.15)
        above &= trace.t_s[:-1] > 0.25
        expected_ms = float(np.diff(trace.t_s)[above].sum()) * 1000.0
        assert output.manifest["kpis"]["v_poi_above_v_max_ms"] == pytest.approx(
            expected_ms, abs=0.5
        )


def test_manifest_lists_every_illustrative_input(outputs: dict[str, DipOutput]) -> None:
    keys = set(outputs["weak"].manifest["illustrative_parameters"])
    assert {"grid.scr_weak_ratio", "grid.x_over_r_ratio", "dynamics.sys_equiv_h_s"} <= keys
    assert {"dynamics.gfl_pll_kp_pu", "dynamics.bess_initial_power_mw"} <= keys


def test_reactive_current_meets_the_response_times(case: DipTrace, dip: DipParams) -> None:
    before = _window(case, 0.0, dip.fault_time_s)
    u_1i = float(case.v_bess_pu[before][-1])
    i_1i = float(case.iq_pu[before][-1])
    required = np.minimum(
        i_1i + dip.injection_gain_pu * (u_1i - case.v_bess_pu), dip.reactive_limit_pu
    )

    # The pre-fault sample shares the instant of application: keep the later ones only.
    faulted = case.t_s > dip.fault_time_s + _SAME_INSTANT_S
    rise = _window(case, dip.fault_time_s, dip.fault_clear_s) & faulted
    # Crossing of 90 % of the requirement, interpolated between the two samples around it.
    t_rise, excess = case.t_s[rise], case.iq_pu[rise] - 0.9 * required[rise]
    i = int(np.flatnonzero(excess >= 0.0)[0])
    crossing = np.interp(0.0, excess[i - 1 : i + 1], t_rise[i - 1 : i + 1])
    assert crossing - dip.fault_time_s <= dip.response_time_max_s

    settled = _window(case, dip.fault_time_s + dip.settling_time_max_s, dip.fault_clear_s)
    settled &= faulted
    ratio = case.iq_pu[settled] / required[settled]
    assert ratio.min() >= dip.band_low_ratio
    assert ratio.max() <= dip.band_high_ratio


def test_active_power_recovers_in_time(case: DipTrace, dip: DipParams) -> None:
    p_before = float(case.p_mw[_window(case, 0.0, dip.fault_time_s)][-1])
    recovered = case.t_s[(case.t_s >= dip.fault_clear_s) & (case.v_poi_pu >= dip.v_min_pu)]
    t_v = float(recovered[0])
    assert np.all(case.p_mw[case.t_s >= t_v + dip.p_recovery_time_s] >= 0.95 * p_before)
    late = case.t_s >= t_v + dip.p_recovery_time_s + dip.p_full_recovery_extra_s
    assert late.any()
    assert np.all(case.p_mw[late] >= 0.99 * p_before)


def test_voltage_ends_back_in_the_normal_band(case: DipTrace) -> None:
    assert 0.95 <= case.v_poi_pu[-1] <= 1.05


def test_two_runs_give_the_same_traces(
    cfg: DynamicsConfig, dip: DipParams, outputs: dict[str, DipOutput]
) -> None:
    again = run_dip_case(cfg, dip, scr=cfg.scr_normal)
    first = outputs["normal"].trace
    for name in ("t_s", "v_poi_pu", "i_pu", "iq_pu", "p_mw"):
        assert np.array_equal(getattr(first, name), getattr(again, name)), name


def test_halving_the_step_barely_changes_the_reactive_current(
    cfg: DynamicsConfig,
    dip: DipParams,
    outputs: dict[str, DipOutput],
    dip_case_once: Callable[..., DipTrace],
) -> None:
    half = dip_case_once(cfg, dip, scr=cfg.scr_normal, timestep_s=dip.timestep_s / 2.0)

    def mean_iq(trace: DipTrace) -> float:
        settled = _window(trace, dip.fault_time_s + dip.settling_time_max_s, dip.fault_clear_s)
        return float(trace.iq_pu[settled].mean())

    base = mean_iq(outputs["normal"].trace)
    assert abs(mean_iq(half) - base) / base * 100.0 <= dip.step_halving_max_diff_pct


# --- What the grid-forming model cannot do ---


@pytest.mark.xfail(
    strict=True,
    reason="ANDES REGF2 has no current limiter: about 3 pu during the fault (ADR 0030).",
)
def test_grid_forming_current_never_exceeds_the_limit(cfg: DynamicsConfig, dip: DipParams) -> None:
    trace = run_dip_case(cfg, dip, scr=cfg.scr_normal, mode="gfm")
    assert trace.converged
    assert trace.i_pu.max() <= dip.current_limit_pu + _CURRENT_SLACK_PU


# --- Artifacts ---


def test_artifacts_state_their_limits_and_claim_no_conformity(
    tmp_path: Path, outputs: dict[str, DipOutput]
) -> None:
    paths = [p for o in outputs.values() for p in write_dip_artifacts(o, out_dir=tmp_path)]
    assert sorted(p.name for p in paths) == [
        "event-dip-weak-grid.manifest.json",
        "event-dip-weak-grid.parquet",
        "event-dip.manifest.json",
        "event-dip.parquet",
    ]
    manifest = json.loads((tmp_path / "event-dip.manifest.json").read_text(encoding="utf-8"))
    assert manifest["registry_hash"] == load_registry().registry_hash
    assert manifest["parameters_sha256"] == load_dip_parameters().sha256
    assert manifest["gfm_published"] is False
    text = json.dumps(manifest, ensure_ascii=False).lower()
    assert "rms" in text and "emt" in text
    assert "cumple" not in text and "certifica" not in text
    assert list(outputs["normal"].timeseries.columns) == [
        "t_s",
        "f_gfl_hz",
        "p_bess_gfl_mw",
        "q_bess_gfl_mvar",
        "v_poi_gfl_pu",
        "i_bess_gfl_pu",
        "iq_bess_gfl_pu",
        "v_envelope_pu",
    ]


def test_post_material_repeats_the_traces(tmp_path: Path, outputs: dict[str, DipOutput]) -> None:
    png, post = write_dip_post(list(outputs.values()), out_dir=tmp_path)
    header = png.read_bytes()[:24]
    assert (int.from_bytes(header[16:20]), int.from_bytes(header[20:24])) == (1080, 1350)
    data = json.loads(post.read_text(encoding="utf-8"))
    assert [c["event_id"] for c in data["cases"]] == ["event-dip", "event-dip-weak-grid"]
    assert data["cases"][0]["kpis"] == outputs["normal"].manifest["kpis"]
    assert "RMS" in data["limits"]


def test_cli_writes_both_cases(tmp_path: Path) -> None:
    runs, post = tmp_path / "runs", tmp_path / "post"
    assert main(["dip", "--out-dir", str(runs), "--post-dir", str(post)]) == 0
    assert (runs / "event-dip.parquet").is_file()
    assert (runs / "event-dip-weak-grid.manifest.json").is_file()
    assert (post / "post-data.json").is_file()
