"""PVGIS 2005-2023 interannual variability (B3): offline tests with synthetic payloads."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from vega.data.pvgis_multiyear import (
    ANNUAL_CSV,
    END_YEAR,
    START_YEAR,
    InterannualArtifact,
    annual_sums,
    build_interannual,
    load_annual_table,
    prepare_annual_table,
    seriescalc_requests,
    system_loss_pct,
)
from vega.defaults import DEFAULT_INTERANNUAL_JSON_PATH
from vega.registry.check import load_registry


def _payload(field: str, per_hour: float) -> dict[str, Any]:
    hourly = []
    for year in range(START_YEAR, END_YEAR + 1):
        hours = 8784 if year % 4 == 0 else 8760
        hourly += [{"time": f"{year}0101:0010", field: per_hour * (1 + (year % 3))}] * hours
    return {
        "inputs": {
            "meteo_data": {
                "radiation_db": "PVGIS-SARAH3",
                "meteo_db": "ERA5",
                "year_min": START_YEAR,
                "year_max": END_YEAR,
            }
        },
        "outputs": {"hourly": hourly},
    }


def test_annual_sums_group_by_calendar_year() -> None:
    payload = {
        "outputs": {
            "hourly": [
                {"time": "20050101:0010", "P": 1000.0},
                {"time": "20051231:2310", "P": 500.0},
                {"time": "20060101:0010", "P": 250.0},
            ]
        }
    }
    assert annual_sums(payload, "P") == {2005: (2, 1.5), 2006: (1, 0.25)}


def test_requests_follow_the_registry() -> None:
    reg = load_registry()
    queries = seriescalc_requests(reg)
    assert set(queries) == {"ghi_kwh_per_m2", "yield_kwh_per_kwp", "yield_no_horizon_kwh_per_kwp"}
    for params in queries.values():
        assert params["lat"] == reg.parameters["site.latitude_deg"].value
        assert params["lon"] == reg.parameters["site.longitude_deg"].value
    assert queries["yield_kwh_per_kwp"]["loss"] == system_loss_pct(reg)
    assert queries["yield_kwh_per_kwp"]["usehorizon"] == 1
    assert queries["yield_no_horizon_kwh_per_kwp"]["usehorizon"] == 0
    assert queries["yield_kwh_per_kwp"]["trackingtype"] == 1


def test_prepare_and_build_offline(tmp_path: Path) -> None:
    reg = load_registry()

    def fetch(url: str, params: dict[str, str | float | int]) -> dict[str, Any]:
        if params.get("pvcalculation") == 1:
            # Horizon removes a little energy, as the real DEM horizon does.
            scale = 0.99 if params["usehorizon"] == 1 else 1.0  # literal-ok: synthetic horizon
            return _payload("P", 250.0 * scale)  # literal-ok: synthetic W/kWp
        return _payload("G(i)", 200.0)  # literal-ok: synthetic W/m2

    csv_path = prepare_annual_table(
        reg, fetch=fetch, out_csv=tmp_path / "a.csv", requests_json=tmp_path / "r.json"
    )
    years = load_annual_table(csv_path)
    assert [y.year for y in years] == list(range(START_YEAR, END_YEAR + 1))
    meta = json.loads((tmp_path / "r.json").read_text(encoding="utf-8"))
    assert len(meta["requests"]) == 3
    assert all(len(r["sha256_sorted_json"]) == 64 for r in meta["requests"])

    art = build_interannual(
        reg,
        years=years,
        requests_meta=meta,
        reference=("2025-11-30T23:00:00Z", "2026-11-30T22:00:00Z", 1.0),
    )
    s = art.stats
    assert s.yield_p90_kwh_per_kwp <= s.yield_p50_kwh_per_kwp <= s.yield_p10_kwh_per_kwp
    assert s.horizon_loss_pct == pytest.approx(1.0, abs=1e-3)
    assert art.reference_year.period_start_local == "2025-12-01"
    assert art.reference_year.pvgis_years_below == 0


def test_build_rejects_missing_years() -> None:
    reg = load_registry()
    years = load_annual_table(ANNUAL_CSV)[1:]
    with pytest.raises(ValueError, match="without gaps"):
        build_interannual(
            reg,
            years=years,
            requests_meta={"retrieved_utc": "x", "requests": []},
            reference=("", "", 1),
        )


def test_published_artifact_is_consistent() -> None:
    """The committed table and the web artifact agree and cover 2005-2023 with full years."""
    reg = load_registry()
    years = load_annual_table(ANNUAL_CSV)
    assert [y.hours for y in years] == [8784 if y.year % 4 == 0 else 8760 for y in years]
    art = InterannualArtifact.model_validate_json(
        DEFAULT_INTERANNUAL_JSON_PATH.read_text(encoding="utf-8")
    )
    assert art.years == years
    assert art.manifest.system_loss_pct == system_loss_pct(reg)
    s = art.stats
    assert s.yield_min_kwh_per_kwp <= s.yield_p90_kwh_per_kwp <= s.yield_p50_kwh_per_kwp
    assert s.yield_p50_kwh_per_kwp <= s.yield_p10_kwh_per_kwp <= s.yield_max_kwh_per_kwp
    below = sum(y.ghi_kwh_per_m2 < art.reference_year.ghi_kwh_per_m2 for y in years)
    assert art.reference_year.pvgis_years_below == below
