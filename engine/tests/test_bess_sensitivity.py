"""Offline tests for vega.sim.sensitivity (ADR 0039)."""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import pytest

from vega import cli
from vega.sim.sensitivity import (
    PvOnlyBaseline,
    SensitivityArtifact,
    SensitivityCell,
    SensitivityManifest,
    run_bess_sensitivity,
    write_sensitivity_artifact,
)

FIXTURES = Path(__file__).resolve().parent / "fixtures"


def test_run_bess_sensitivity_offline_subgrid() -> None:
    art = run_bess_sensitivity(
        powers_mw=(30.0, 96.0),
        durations_h=(1.0, 4.0),
        with_degradation=True,
        weather_csv=FIXTURES / "sensitivity_sample_weather.csv",
        market_csv=FIXTURES / "sensitivity_sample_market.csv",
        start=date(2026, 5, 25),
        end=date(2026, 5, 26),
    )

    assert len(art.cells) == 4
    refs = [c for c in art.cells if c.is_reference]
    assert len(refs) == 1
    assert refs[0].p_bess_mw == 96.0
    assert refs[0].e_nom_mwh == 384.0

    by_key = {(c.p_bess_mw, c.duration_h): c for c in art.cells}
    # Monotonicity: larger duration and larger power produce strictly higher added revenue.
    assert by_key[(30.0, 4.0)].added_revenue_eur > by_key[(30.0, 1.0)].added_revenue_eur
    assert by_key[(96.0, 4.0)].added_revenue_eur > by_key[(96.0, 1.0)].added_revenue_eur
    assert by_key[(96.0, 1.0)].added_revenue_eur > by_key[(30.0, 1.0)].added_revenue_eur
    assert by_key[(96.0, 4.0)].added_revenue_eur > by_key[(30.0, 4.0)].added_revenue_eur

    for cell in art.cells:
        assert cell.curtailment_avoided_gwh >= 0.0
        assert cell.soh_year_10_pct is not None
        assert 0.0 < cell.soh_year_10_pct <= 100.0
        assert cell.projected_added_revenue_10yr_eur is not None


def test_sensitivity_contract_validation_and_round_trip(tmp_path: Path) -> None:
    cell_kw = {
        "p_bess_mw": 96.0,
        "duration_h": 4.0,
        "e_nom_mwh": 384.0,
        "usable_energy_mwh": 345.6,
        "ratio_to_access": 0.8,
        "is_reference": True,
        "revenue_eur": 200.0,
        "added_revenue_eur": 100.0,
        "cycle_cost_eur": 10.0,
        "net_after_cycle_eur": 190.0,
        "added_revenue_per_mw_eur_yr": 1.04,
        "added_revenue_per_mwh_eur_yr": 0.26,
        "bess_discharged_gwh": 1.0,
        "bess_equivalent_cycles": 3.0,
        "pv_curtailed_gwh": 0.2,
        "curtailment_avoided_gwh": 0.5,
        "poi_export_gwh": 2.0,
        "bess_aux_gwh": 0.05,
        "soh_year_10_pct": 89.5,
    }
    valid = SensitivityCell.model_validate(cell_kw)
    with pytest.raises(ValueError, match="e_nom_mwh"):
        SensitivityCell.model_validate({**cell_kw, "e_nom_mwh": 200.0})
    with pytest.raises(ValueError, match="soh_year_10_pct"):
        SensitivityCell.model_validate({**cell_kw, "soh_year_10_pct": 105.0})
    with pytest.raises(ValueError, match="finite"):
        SensitivityCell.model_validate({**cell_kw, "revenue_eur": float("nan")})

    artifact = SensitivityArtifact(
        manifest=SensitivityManifest(
            period_start_local="2026-05-26",
            period_end_local="2026-05-26",
            engine_version="0.1.0",
            registry_hash="test",
            fictional_plant_disclaimer="Planta ficticia",
            model_scope="Test",
            fixed_parameters={"poi_access_mw": 120.0},
            sources={},
        ),
        pv_only_baseline=PvOnlyBaseline(
            revenue_eur=100.0,
            curtailed_gwh=0.7,
            exported_gwh=1.5,
            available_gwh=2.2,
        ),
        powers_mw=[96.0],
        durations_h=[4.0],
        cells=[valid],
    )
    out_file = write_sensitivity_artifact(artifact, out_dir=tmp_path)
    assert out_file.is_file()


def test_cli_sensitivity_writes_to_temp_dir(tmp_path: Path) -> None:
    rc = cli.main(
        [
            "sensitivity",
            "--powers",
            "30,96",
            "--durations",
            "1,4",
            "--no-degradation",
            "--weather-csv",
            str(FIXTURES / "sensitivity_sample_weather.csv"),
            "--market-csv",
            str(FIXTURES / "sensitivity_sample_market.csv"),
            "--start",
            "2026-05-25",
            "--end",
            "2026-05-26",
            "--out-dir",
            str(tmp_path),
        ]
    )
    assert rc == 0
    out_file = tmp_path / "bess_sensitivity.json"
    assert out_file.is_file()
    parsed = SensitivityArtifact.model_validate(json.loads(out_file.read_text(encoding="utf-8")))
    assert parsed.manifest.artifact_id == "bess-sensitivity"
    assert len(parsed.cells) == 4
    assert all(c.soh_year_10_pct is None for c in parsed.cells)


def test_cycle_cost_sweep_trades_cycles_for_wear() -> None:
    """A6: a dearer cycling cost never cycles more and never wears the cells faster."""
    art = run_bess_sensitivity(
        powers_mw=(96.0,),
        durations_h=(4.0,),
        with_degradation=True,
        cycle_cost_multipliers=(0.0, 1.0, 5.0),
        weather_csv=FIXTURES / "sensitivity_sample_weather.csv",
        market_csv=FIXTURES / "sensitivity_sample_market.csv",
        start=date(2026, 5, 25),
        end=date(2026, 5, 26),
    )
    sweep = art.cycle_cost_sweep
    assert [p.is_reference for p in sweep] == [False, True, False]
    # The reference point is the matrix's reference cell.
    assert sweep[1].added_revenue_eur == art.cells[0].added_revenue_eur
    cycles = [p.bess_equivalent_cycles for p in sweep]
    assert cycles == sorted(cycles, reverse=True)
    soh = [p.soh_year_10_pct or 0.0 for p in sweep]
    assert soh == sorted(soh)
