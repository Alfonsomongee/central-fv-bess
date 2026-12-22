"""Gaps of the archive and how they are filled (ADR 0044)."""

from __future__ import annotations

import json
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any

import pandas as pd
import pytest
from live_fixtures import fast_simulate_day, synthetic_fetch, synthetic_prices

from vega.artifacts import write_json
from vega.data.live_weather import LiveDataUnavailableError
from vega.registry.check import load_registry
from vega.sim import real_day
from vega.sim.backfill import backfill_days, find_gaps
from vega.sim.forecasts import pv_model_hash, save_forecast_snapshot
from vega.sim.history import read_history_day, read_history_manifest
from vega.sim.ledger import load_daily_ledger_rows
from vega.sim.live_publication import RealDaysReport, run_real_days

NOW = datetime(2026, 12, 10, 14, 41, 36, tzinfo=UTC)
STAMP = "2026-12-10T14:41:36Z"
REG = load_registry()


@pytest.fixture(autouse=True)
def _fast_days(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(real_day, "simulate_day", fast_simulate_day)


def _fill(tmp_path: Path, *days: date, **changes: Any) -> dict[date, str | None]:
    return backfill_days(
        **{
            "days": days,
            "history_dir": tmp_path / "history",
            "cache_dir": tmp_path / "cache",
            "now_utc": NOW,
            "fetch": synthetic_fetch([]),
            "prices_for": synthetic_prices,
            **changes,
        }
    )


def _publish(tmp_path: Path, now: datetime = NOW, **changes: Any) -> RealDaysReport:
    return run_real_days(
        **{
            "out_dir": tmp_path / "out",
            "cache_dir": tmp_path / "cache",
            "history_dir": tmp_path / "history",
            "now_utc": now,
            "fetch": synthetic_fetch([]),
            "prices_for": synthetic_prices,
            **changes,
        }
    )


def _rows(tmp_path: Path) -> dict[str, dict[str, Any]]:
    return {str(r["date_local"]): r for r in load_daily_ledger_rows(tmp_path / "history")}


def _tree(tmp_path: Path) -> dict[Path, bytes]:
    return {p: p.read_bytes() for p in (tmp_path / "history").rglob("*") if p.is_file()}


def test_a_day_is_complete_with_its_closed_row_its_quarters_and_its_manifest(
    tmp_path: Path,
) -> None:
    history = tmp_path / "history"
    a, b, c = date(2026, 12, 6), date(2026, 12, 7), date(2026, 12, 8)
    assert _fill(tmp_path, a, c) == {a: None, c: None}
    (history / "days" / f"{c}.manifest.json").unlink()
    gaps = find_gaps(history, start=a, end=c)
    assert [(g.day, g.missing) for g in gaps] == [
        (b, ("row", "quarters", "manifest")),
        (c, ("manifest",)),
    ]
    assert _fill(tmp_path, b, c) == {b: None, c: None}
    assert find_gaps(history, start=a, end=c) == []
    assert _rows(tmp_path)[b.isoformat()]["day_kind"] == "observed"
    assert read_history_day(history, b) is not None
    manifest = read_history_manifest(history, b)
    assert manifest is not None and manifest["date"] == b.isoformat()


def test_a_day_that_stayed_in_progress_is_a_gap_and_closes(tmp_path: Path) -> None:
    """The observed run of the 11th never happened, so the 10th stayed as `today`."""
    _publish(tmp_path)
    today = date(2026, 12, 10)
    assert _rows(tmp_path)["2026-12-10"]["day_kind"] == "today"
    later = NOW + timedelta(days=3)
    assert _fill(tmp_path, today, now_utc=later) == {today: None}
    assert _rows(tmp_path)["2026-12-10"]["day_kind"] == "observed"


def test_without_a_forecast_of_the_day_before_there_is_no_mpc_and_it_says_why(
    tmp_path: Path,
) -> None:
    day = date(2026, 12, 7)
    _fill(tmp_path, day)
    manifest = read_history_manifest(tmp_path / "history", day)
    assert manifest is not None
    assert manifest["ems"]["strategies"]["predictive_mpc"] is None
    assert manifest["pv_forecast"] == {
        "origin": None,
        "issued_utc": None,
        "first_issued_utc": None,
        "missing_reason": "no_snapshot",
    }
    row = _rows(tmp_path)["2026-12-07"]
    assert row["pv_forecast_mwh"] is row["revenue_mpc_eur"] is row["forecast_error_eur"] is None


def test_an_archived_forecast_of_the_day_before_is_used(tmp_path: Path) -> None:
    day = date(2026, 12, 7)
    issued = "2026-12-06T13:25:00Z"
    planned = fast_simulate_day(date_iso=day.isoformat(), prices_df=synthetic_prices(day))
    save_forecast_snapshot(
        planned, tmp_path / "history", issued_utc=issued, pv_model_hash=pv_model_hash(REG)
    )
    _fill(tmp_path, day)
    row = _rows(tmp_path)["2026-12-07"]
    assert (row["forecast_origin"], row["forecast_issued_utc"]) == ("d_minus_1", issued)
    assert row["revenue_mpc_eur"] is not None


def test_what_a_complete_row_knows_survives_a_new_simulation(tmp_path: Path) -> None:
    """Only the manifest is missing: the row keeps the MPC that no longer can be computed."""
    history, day = tmp_path / "history", date(2026, 12, 7)
    _fill(tmp_path, day)
    ledger = json.loads((history / "daily-ledger.json").read_text("utf-8"))
    ledger["rows"][0] |= {
        "pv_forecast_mwh": 300.0,
        "revenue_mpc_eur": 14000.0,
        "forecast_error_eur": 1000.0,
        "forecast_error_net_eur": 900.0,
        "forecast_origin": "d_minus_1",
        "forecast_run_kind": "observed",
        "forecast_run_utc": "2026-12-08T10:00:00Z",
    }
    write_json(history / "daily-ledger.json", ledger)
    before = ledger["rows"][0]
    (history / "days" / f"{day}.manifest.json").unlink()
    _fill(tmp_path, day)
    after = _rows(tmp_path)["2026-12-07"]
    assert {k: after[k] for k in before if k != "updated_utc"} == {
        k: v for k, v in before.items() if k != "updated_utc"
    }


def test_one_day_that_fails_does_not_stop_the_others(tmp_path: Path) -> None:
    bad, good = date(2026, 12, 6), date(2026, 12, 7)

    def prices(day: date) -> pd.DataFrame:
        if day == bad:
            raise LiveDataUnavailableError("no OMIE file")
        return synthetic_prices(day)

    result = _fill(tmp_path, bad, good, prices_for=prices)
    assert result == {bad: "no OMIE file", good: None}
    assert list(_rows(tmp_path)) == ["2026-12-07"]


def test_a_day_beyond_the_reach_of_the_provider_is_refused_without_asking(tmp_path: Path) -> None:
    seen: list[dict[str, Any]] = []
    limit = date(2026, 12, 10) - timedelta(days=91)
    result = _fill(tmp_path, limit - timedelta(days=1), limit, fetch=synthetic_fetch(seen))
    assert "92 days" in str(result[limit - timedelta(days=1)])
    assert result[limit] is None
    assert {r["past_days"] for r in seen if "past_days" in r} == {92}


@pytest.mark.parametrize("day", [date(2026, 3, 29), date(2026, 10, 25)], ids=["23h", "25h"])
def test_clock_changes_are_whole_days(tmp_path: Path, day: date) -> None:
    now = datetime(day.year, day.month, day.day, 12, tzinfo=UTC) + timedelta(days=3)
    assert _fill(tmp_path, day, now_utc=now) == {day: None}
    quarters = read_history_day(tmp_path / "history", day)
    assert quarters is not None and len(quarters) == (92 if day.month == 3 else 100)


def test_the_pipeline_fills_recent_gaps_a_few_at_a_time(tmp_path: Path) -> None:
    """Six days without runs: each publication closes two of them, newest first."""
    _publish(tmp_path, NOW - timedelta(days=6))
    history = tmp_path / "history"
    first, yesterday = date(2026, 12, 3), date(2026, 12, 9)
    assert [g.day.day for g in find_gaps(history, start=first, end=yesterday)] == [4, 5, 6, 7, 8, 9]
    report = _publish(tmp_path)
    assert report.filled == [date(2026, 12, 8), date(2026, 12, 7)]
    assert [g.day.day for g in find_gaps(history, start=first, end=yesterday)] == [4, 5, 6]
    _publish(tmp_path)
    assert _publish(tmp_path).filled == [date(2026, 12, 4)]
    assert find_gaps(history, start=first, end=yesterday) == []
    before = _tree(tmp_path)
    assert _publish(tmp_path).filled == []
    assert _tree(tmp_path) == before


def test_a_gap_that_cannot_be_filled_is_a_warning_and_the_publication_goes_on(
    tmp_path: Path,
) -> None:
    _publish(tmp_path, NOW - timedelta(days=3))

    def prices(day: date) -> pd.DataFrame:
        if day == date(2026, 12, 8):
            raise LiveDataUnavailableError("no OMIE file")
        return synthetic_prices(day)

    report = _publish(tmp_path, prices_for=prices)
    assert all(d.output is not None for d in report.days)
    assert report.filled == [date(2026, 12, 7)]
    assert report.warnings == ["2026-12-08 is still incomplete: no OMIE file"]


def test_the_pipeline_does_not_replace_figures_of_another_registry(tmp_path: Path) -> None:
    """A closed day that only lacks its manifest keeps its figures unless someone asks."""
    _publish(tmp_path, NOW - timedelta(days=3))
    history = tmp_path / "history"
    ledger = json.loads((history / "daily-ledger.json").read_text("utf-8"))
    ledger["rows"][0]["registry_hash"] = "0" * 64
    write_json(history / "daily-ledger.json", ledger)
    (history / "days" / "2026-12-06.manifest.json").unlink()
    _publish(tmp_path)
    assert _publish(tmp_path).filled == []
    assert _rows(tmp_path)["2026-12-06"]["registry_hash"] == "0" * 64
    _fill(tmp_path, date(2026, 12, 6))
    assert _rows(tmp_path)["2026-12-06"]["registry_hash"] == REG.registry_hash
