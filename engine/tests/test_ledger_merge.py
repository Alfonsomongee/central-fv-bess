"""The daily ledger never loses what it already knew (A2, A6, A7, A11)."""

from __future__ import annotations

import csv
import json
from datetime import date
from pathlib import Path
from typing import Any

import pandas as pd
import pytest
from live_fixtures import fake_prices, fast_simulate_day

from vega.artifacts import write_parquet
from vega.registry.check import load_registry
from vega.sim.history import HistoryCorruptError
from vega.sim.launch_day import LaunchDayOutput
from vega.sim.ledger import (
    FORECAST_COLUMNS,
    LEDGER_COLUMNS,
    build_ledger_row,
    load_daily_ledger_rows,
    merge_rows,
    update_daily_ledger,
    upgrade_row,
)

REG = load_registry()
WHEN = "2026-12-10T14:41:36Z"


def _row(kind: str, *, mpc: float | None, origin: str = "d_minus_1", **changes: Any) -> Any:
    row: dict[str, Any] = {c: None for c in LEDGER_COLUMNS}
    row |= {
        "date_local": "2026-12-09",
        "day_kind": kind,
        "pv_observed_mwh": 100.0,
        "revenue_perfect_eur": 33000.0,
        "cycle_basis": "usable",
        "updated_utc": WHEN,
    }
    if mpc is not None:
        row |= {
            "pv_forecast_mwh": 90.0,
            "revenue_mpc_eur": mpc,
            "forecast_error_eur": 33000.0 - mpc,
            "forecast_error_net_eur": 30000.0 - mpc,
            "forecast_origin": origin,
            "forecast_issued_utc": "2026-12-08T22:25:00Z",
            "forecast_first_issued_utc": "2026-12-08T12:25:00Z",
            "forecast_run_kind": kind,
            "forecast_run_utc": WHEN,
        }
    return row | changes


def _observed_day() -> LaunchDayOutput:
    day = date(2026, 12, 9)
    return fast_simulate_day(date_iso=day.isoformat(), prices_df=fake_prices(day))


def _group(row: dict[str, Any]) -> dict[str, Any]:
    return {c: row[c] for c in FORECAST_COLUMNS}


@pytest.mark.parametrize("old_kind", ["today", "observed"])
@pytest.mark.parametrize("new_kind", ["today", "observed"])
@pytest.mark.parametrize("old_mpc", [None, 32977.09])
@pytest.mark.parametrize("new_mpc", [None, 32000.0])
def test_merge_keeps_the_better_row_and_never_loses_the_forecast_group(
    old_kind: str, new_kind: str, old_mpc: float | None, new_mpc: float | None
) -> None:
    """A7: a re-run without its D-1 forecast used to turn `revenue_mpc_eur` into null."""
    old = _row(old_kind, mpc=old_mpc, pv_observed_mwh=100.0)
    new = _row(new_kind, mpc=new_mpc, pv_observed_mwh=200.0)
    merged = merge_rows(old, new)

    new_wins = not (old_kind == "observed" and new_kind == "today")
    winner, loser = (new, old) if new_wins else (old, new)
    assert merged["day_kind"] == winner["day_kind"]
    assert merged["pv_observed_mwh"] == winner["pv_observed_mwh"]
    # The forecast columns travel together, from one run, with its provenance.
    source = winner if winner["revenue_mpc_eur"] is not None else loser
    assert _group(merged) == _group(source)
    if old_mpc is not None:
        assert merged["revenue_mpc_eur"] is not None


def test_a_same_day_forecast_does_not_replace_the_day_ahead_one() -> None:
    old = _row("today", mpc=32977.09, origin="d_minus_1")
    new = _row("today", mpc=32000.0, origin="same_day", pv_observed_mwh=200.0)
    merged = merge_rows(old, new)
    assert merged["pv_observed_mwh"] == 200.0
    assert _group(merged) == _group(old)


def test_no_other_column_is_replaced_by_null() -> None:
    merged = merge_rows(
        _row("observed", mpc=None), _row("observed", mpc=None, pv_observed_mwh=None)
    )
    assert merged["pv_observed_mwh"] == 100.0


def _published_row(**changes: Any) -> dict[str, Any]:
    """Row as `live-runs` published it before the additive columns."""
    return {
        "date_local": "2026-12-12",
        "day_kind": "observed",
        "pv_forecast_mwh": None,
        "pv_observed_mwh": 441.967,
        "bess_discharged_mwh": 324.202,
        "bess_equivalent_cycles": 0.8443,
        "bess_aux_mwh": 11.527,
        "revenue_mpc_eur": None,
        "forecast_error_eur": None,
        "updated_utc": "2026-12-13T22:58:39Z",
        **changes,
    }


def test_old_cycles_are_converted_once(tmp_path: Path) -> None:
    """A2: nominal rows move to the usable basis and the mark stops a second conversion."""
    once = upgrade_row(_published_row(), REG, tmp_path)
    assert once["bess_equivalent_cycles"] == 0.9381
    assert once["cycle_basis"] == "usable"
    assert upgrade_row(once, REG, tmp_path) == once


def test_old_rows_get_the_energy_columns_they_can_prove(tmp_path: Path) -> None:
    """A11: available energy comes from the archived quarters; auxiliaries keep both names."""
    index = pd.date_range("2026-12-11T23:00Z", periods=96, freq="15min", name="timestamp_utc")
    write_parquet(
        tmp_path / "days" / "2026-12-12.parquet",
        pd.DataFrame({"p_pv_ac_available_mw": [20.0] * 96}, index=index),
    )
    row = upgrade_row(_published_row(), REG, tmp_path)
    assert row["pv_available_mwh"] == 480.0
    assert row["plant_aux_mwh"] == row["bess_aux_mwh"] == 11.527
    # No archived quarters: unknown stays unknown.
    assert upgrade_row(_published_row(), REG, tmp_path / "empty")["pv_available_mwh"] is None


def test_an_old_row_gets_its_net_forecast_cost_from_the_archived_quarters(tmp_path: Path) -> None:
    """2026-12-21 as published: 175.66 EUR gross; the MPC cycled 13.493 MWh less, at 10 EUR/MWh."""
    index = pd.date_range("2026-12-20T23:00Z", periods=4, freq="15min", name="timestamp_utc")
    quarters = pd.DataFrame(
        {
            "p_pv_ac_available_mw": [0.0] * 4,
            # 53.87 MWh discharged; the charge does not count.
            "ems_mpc_p_bess_mw": [-60.0, 100.0, 60.0, 55.48],
        },
        index=index,
    )
    write_parquet(tmp_path / "days" / "2026-12-21.parquet", quarters)
    published = _published_row(
        date_local="2026-12-21",
        bess_discharged_mwh=67.363,
        cycle_cost_eur=673.63,
        revenue_perfect_eur=33152.75,
        revenue_mpc_eur=32977.09,
        forecast_error_eur=175.66,
    )
    assert upgrade_row(published, REG, tmp_path)["forecast_error_net_eur"] == 40.73

    # A forecast of the `today` run has no archived quarters: those are of the observed run.
    today = {**published, "forecast_run_kind": "today", "forecast_run_utc": WHEN}
    assert upgrade_row(today, REG, tmp_path)["forecast_error_net_eur"] is None


def test_the_forecast_group_of_an_old_row_says_which_run_made_it(tmp_path: Path) -> None:
    row = upgrade_row(
        _published_row(pv_forecast_mwh=81.9, revenue_mpc_eur=9000.0, forecast_error_eur=10.0),
        REG,
        tmp_path,
    )
    assert row["forecast_run_kind"] == "observed"
    assert row["forecast_run_utc"] == "2026-12-13T22:58:39Z"
    # Observed runs only ever used the archived D-1 forecast; its issue time was not kept.
    assert row["forecast_origin"] == "d_minus_1"
    assert row["forecast_issued_utc"] is None
    assert upgrade_row(_published_row(), REG, tmp_path)["forecast_run_kind"] is None


def test_the_row_compares_available_energy_with_the_forecast() -> None:
    """A11: on a curtailed day the forecast error must not include the curtailment."""
    row = build_ledger_row(_observed_day(), day_kind="observed", updated_utc=WHEN)
    assert row["pv_available_mwh"] == 500.0
    assert row["pv_observed_mwh"] == 480.0
    assert row["plant_aux_mwh"] == row["bess_aux_mwh"] == 8.0
    assert row["bess_equivalent_cycles"] == 0.2037
    assert row["cycle_basis"] == "usable"


@pytest.mark.parametrize(
    "content",
    [
        '{"schema_version": 1, "rows": [{"date_local": "2026-12-',
        "",
        "[]",
        '{"schema_version": 1}',
        '{"rows": [{"date_local": "2026-12-09"}, 7]}',
        '{"rows": [{"day_kind": "observed"}]}',
        '{"rows": [{"date_local": "2026-12-09"}, {"date_local": "2026-12-09"}]}',
    ],
    ids=["truncated", "empty", "not-an-object", "no-rows", "bad-row", "no-date", "repeated"],
)
def test_an_unreadable_ledger_is_never_overwritten(tmp_path: Path, content: str) -> None:
    """A6: a truncated JSON read as «no history» was then overwritten with one row."""
    ledger = tmp_path / "daily-ledger.json"
    ledger.write_text(content, encoding="utf-8")
    with pytest.raises(HistoryCorruptError, match=r"daily-ledger\.json"):
        load_daily_ledger_rows(tmp_path)
    with pytest.raises(HistoryCorruptError):
        update_daily_ledger(tmp_path, [_row("observed", mpc=None)], reg=REG, updated_utc=WHEN)
    assert ledger.read_text(encoding="utf-8") == content
    assert not (tmp_path / "daily-ledger.csv").exists()


def test_a_missing_ledger_is_an_empty_history(tmp_path: Path) -> None:
    assert load_daily_ledger_rows(tmp_path) == []


def test_ledger_files_agree_and_are_dated_by_the_run(tmp_path: Path) -> None:
    row = build_ledger_row(_observed_day(), day_kind="observed", updated_utc=WHEN)
    json_path, csv_path = update_daily_ledger(tmp_path, [row], reg=REG, updated_utc=WHEN)
    doc = json.loads(json_path.read_text(encoding="utf-8"))
    assert doc["updated_utc"] == WHEN
    assert doc["columns"] == list(LEDGER_COLUMNS)
    with csv_path.open(encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    assert rows[0]["revenue_rules_eur"] == "13500.0"
    assert rows[0]["revenue_mpc_eur"] == ""
    assert b"\r" not in csv_path.read_bytes()
