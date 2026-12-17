"""Published annual artifacts agree with `year.json` (VALIDATION §2.7; not physical validation).

`capture_prices.json` (ADR 0038) and `bess_sensitivity.json` (ADR 0039) are computed by separate
commands from the same year. If one is regenerated and the other is not, the web would show two
different years side by side: these checks stop that.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

RUNS = Path(__file__).resolve().parents[2] / "apps" / "web" / "public" / "runs"
# Rounding of the published € figures (two decimals per artifact, summed over 365 days).
TOL_EUR = 0.05  # literal-ok: VALIDATION §2.7 tolerance


def _load(name: str) -> dict[str, Any]:
    data: dict[str, Any] = json.loads((RUNS / name).read_text(encoding="utf-8"))
    return data


@pytest.fixture(scope="module")
def year() -> dict[str, Any]:
    return _load("year.json")


@pytest.mark.parametrize("name", ["capture_prices.json", "bess_sensitivity.json"])
def test_same_registry_and_period(year: dict[str, Any], name: str) -> None:
    other = _load(name)["manifest"]
    for key in ("registry_hash", "period_start_local", "period_end_local"):
        assert other[key] == year["manifest"][key], f"{name}: {key}"


def test_capture_revenues_match_year(year: dict[str, Any]) -> None:
    days = year["days"]
    hybrid = sum(days["revenue_eur"])
    pv_only = sum(days["pv_only_revenue_eur"])
    annual = _load("capture_prices.json")["annual"]
    assert annual["hybrid_revenue_eur"] == pytest.approx(hybrid, abs=TOL_EUR)
    assert annual["pv_only_revenue_eur"] == pytest.approx(pv_only, abs=TOL_EUR)
    assert annual["bess_added_revenue_eur"] == pytest.approx(hybrid - pv_only, abs=TOL_EUR)


def test_sensitivity_reference_cell_matches_year(year: dict[str, Any]) -> None:
    days = year["days"]
    added = sum(days["revenue_eur"]) - sum(days["pv_only_revenue_eur"])
    cells = _load("bess_sensitivity.json")["cells"]
    ref = [c for c in cells if c["is_reference"]]
    assert len(ref) == 1
    assert ref[0]["added_revenue_eur"] == pytest.approx(added, abs=TOL_EUR)
