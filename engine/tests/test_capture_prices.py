"""Offline tests for vega.sim.capture (ADR 0038)."""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from vega import cli
from vega.registry.check import REPO_ROOT
from vega.sim.capture import (
    CaptureManifest,
    CapturePeriodMetrics,
    CapturePricesArtifact,
    compute_capture_metrics,
    run_capture_analysis,
    write_capture_artifact,
)

FIXTURES = Path(__file__).resolve().parent / "fixtures"


def test_compute_capture_metrics_analytical() -> None:
    # 8 quarters in 2026-05 local (UTC+2): 4 midday cheap/negative, 4 evening peak.
    ts = pd.date_range("2026-05-26T10:00:00Z", periods=8, freq="15min", tz="UTC")
    prices = np.array([-10.0, 0.0, 20.0, 20.0, 100.0, 100.0, 100.0, 100.0])
    # Midday PV hits 150 MW (> 120 POI access) during 1st two quarters; 0 MW in evening.
    pv_avail = np.array([150.0, 150.0, 100.0, 100.0, 0.0, 0.0, 0.0, 0.0])
    # Hybrid absorbs all negative/zero PV into BESS and exports 80 MW during evening peak.
    hybrid_net = np.array([0.0, 0.0, 100.0, 100.0, 80.0, 80.0, 80.0, 80.0])

    annual, monthly = compute_capture_metrics(
        timestamps_utc=ts,
        prices_eur_per_mwh=prices,
        pv_available_ac_mw=pv_avail,
        hybrid_poi_net_mw=hybrid_net,
        p_access_mw=120.0,
        dt_h=0.25,
    )

    assert len(monthly) == 1
    assert monthly[0].period == "2026-05"
    assert annual.quarters == 8
    assert annual.quarters_le_zero == 2
    assert annual.quarters_lt_zero == 1
    assert annual.baseload_eur_per_mwh == pytest.approx(53.75, abs=0.01)

    # PV deliverable: 120 MW @ -10, 120 MW @ 0, 100 MW @ 20, 100 MW @ 20 -> 110 MWh, rev 700 EUR
    assert annual.pv_deliverable_mwh == pytest.approx(110.0, abs=1e-3)
    assert annual.pv_poi_clipped_mwh == pytest.approx(15.0, abs=1e-3)
    assert annual.pv_deliverable_captured_eur_per_mwh == pytest.approx(700.0 / 110.0, abs=0.01)

    # PV-only curtailment drops q0 (-10) & q1 (0): 50 MWh exported, rev 1000 EUR -> 20 EUR/MWh
    assert annual.pv_only_exported_mwh == pytest.approx(50.0, abs=1e-3)
    assert annual.pv_only_exported_captured_eur_per_mwh == pytest.approx(20.0, abs=0.01)

    # Hybrid: 50 MWh @ 20 (1000) + 80 MWh @ 100 (8000) -> 130 MWh, rev 9000 -> 69.23 EUR/MWh
    assert annual.hybrid_poi_net_mwh == pytest.approx(130.0, abs=1e-3)
    assert annual.hybrid_net_captured_eur_per_mwh == pytest.approx(9000.0 / 130.0, abs=0.01)
    assert annual.capture_gain_vs_pv_only_eur_per_mwh == pytest.approx(
        9000.0 / 130.0 - 20.0, abs=0.02
    )
    assert annual.bess_added_revenue_eur == pytest.approx(8000.0, abs=0.01)


def test_run_capture_analysis_offline_fixture() -> None:
    art = run_capture_analysis(
        weather_csv=FIXTURES / "capture_sample_weather.csv",
        market_csv=FIXTURES / "capture_sample_market.csv",
        start=date(2026, 5, 25),
        end=date(2026, 5, 26),
    )
    assert art.manifest.period_start_local == "2026-05-25"
    assert art.manifest.period_end_local == "2026-05-26"
    assert len(art.monthly) == 1
    assert art.monthly[0].period == "2026-05"
    assert art.annual.bess_added_revenue_eur > 0.0
    assert (
        art.annual.hybrid_net_captured_eur_per_mwh > art.annual.pv_deliverable_captured_eur_per_mwh
    )
    implied_rev = art.annual.hybrid_net_captured_eur_per_mwh * art.annual.hybrid_poi_net_mwh
    assert abs(implied_rev - art.annual.hybrid_revenue_eur) < 50.0


def test_capture_contract_validation_and_web_public_guard(tmp_path: Path) -> None:
    base = {
        "period": "2026-05",
        "quarters": 96,
        "quarters_le_zero": 4,
        "quarters_lt_zero": 2,
        "baseload_eur_per_mwh": 60.0,
        "pv_ac_available_mwh": 1000.0,
        "pv_deliverable_mwh": 900.0,
        "pv_poi_clipped_mwh": 100.0,
        "pv_only_exported_mwh": 800.0,
        "hybrid_poi_net_mwh": 950.0,
        "pv_deliverable_captured_eur_per_mwh": 40.0,
        "pv_only_exported_captured_eur_per_mwh": 45.0,
        "hybrid_net_captured_eur_per_mwh": 75.0,
        "pv_capture_ratio_pct": 66.7,
        "pv_only_capture_ratio_pct": 75.0,
        "hybrid_capture_ratio_pct": 125.0,
        "cannibalization_discount_eur_per_mwh": 20.0,
        "capture_gain_vs_pv_only_eur_per_mwh": 30.0,
        "capture_gain_vs_pv_deliverable_eur_per_mwh": 35.0,
        "pv_only_revenue_eur": 36000.0,
        "hybrid_revenue_eur": 71250.0,
        "bess_added_revenue_eur": 35250.0,
    }
    valid = CapturePeriodMetrics.model_validate(base)
    with pytest.raises(ValueError, match="quarters_lt_zero"):
        CapturePeriodMetrics.model_validate({**base, "quarters_lt_zero": 5})
    with pytest.raises(ValueError, match="finite"):
        CapturePeriodMetrics.model_validate({**base, "baseload_eur_per_mwh": float("nan")})

    artifact = CapturePricesArtifact(
        manifest=CaptureManifest(
            period_start_local="2026-05-26",
            period_end_local="2026-05-26",
            engine_version="0.1.0",
            registry_hash="test",
            fictional_plant_disclaimer="Planta ficticia",
            model_scope="Test",
            sources={},
        ),
        annual=valid,
        monthly=[valid],
    )
    forbidden = REPO_ROOT / "apps" / "web" / "public" / "runs"
    with pytest.raises(ValueError, match="apps/web/public"):
        write_capture_artifact(artifact, out_dir=forbidden)

    out_file = write_capture_artifact(artifact, out_dir=tmp_path)
    assert out_file.is_file()


def test_cli_capture_writes_to_temp_dir(tmp_path: Path) -> None:
    rc = cli.main(
        [
            "capture",
            "--weather-csv",
            str(FIXTURES / "capture_sample_weather.csv"),
            "--market-csv",
            str(FIXTURES / "capture_sample_market.csv"),
            "--start",
            "2026-05-25",
            "--end",
            "2026-05-26",
            "--out-dir",
            str(tmp_path),
        ]
    )
    assert rc == 0
    out_file = tmp_path / "capture_prices.json"
    assert out_file.is_file()
    parsed = CapturePricesArtifact.model_validate(json.loads(out_file.read_text(encoding="utf-8")))
    assert parsed.manifest.artifact_id == "capture-prices"
    assert len(parsed.monthly) == 1
