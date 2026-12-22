"""Archived D-1 PV forecasts: first and last issue, and files published before them (A10)."""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path
from typing import Any

import pandas as pd
import pytest
from live_fixtures import fake_prices, fast_simulate_day

from vega.registry.check import load_registry
from vega.sim.forecasts import (
    forecast_for_run,
    pv_model_hash,
    read_forecast_snapshot,
    save_forecast_snapshot,
)
from vega.sim.history import HistoryCorruptError

DAY = "2026-12-11"
PV_HASH = "a" * 64
QUARTERS = pd.date_range("2026-12-10T23:00Z", periods=96, freq="15min")


def _output(level_mw: float) -> Any:
    out = fast_simulate_day(date_iso=DAY, prices_df=fake_prices(date(2026, 12, 11)), sources={})
    out.timeseries["p_pv_ac_available_mw"] = level_mw
    return out


def test_first_and_last_issue_of_the_day_before_are_kept(tmp_path: Path) -> None:
    issues = [("2026-12-10T12:25:00Z", 10.0), ("2026-12-10T17:25:00Z", 20.0)]
    issues.append(("2026-12-10T21:25:00Z", 30.0))
    for issued, level in issues:
        save_forecast_snapshot(_output(level), tmp_path, issued_utc=issued, pv_model_hash=PV_HASH)
    snap = read_forecast_snapshot(DAY, tmp_path)
    assert snap is not None
    assert (snap.first.issued_utc, snap.first.series.iloc[0]) == issues[0]
    assert (snap.last.issued_utc, snap.last.series.iloc[0]) == issues[-1]
    assert len(snap.first.series) == len(snap.last.series) == 96
    # The controller plans with the last one, and the file keeps the columns the web already reads.
    issue, reason = forecast_for_run(DAY, tmp_path, registry_hash="any", pv_model_hash=PV_HASH)
    assert reason is None and issue is not None
    assert issue.last.issued_utc == issues[-1][0]
    doc = json.loads((tmp_path / "forecasts" / f"{DAY}.json").read_text(encoding="utf-8"))
    assert doc["p_pv_ac_available_mw"][0] == 30.0


def _write(history_dir: Path, **fields: Any) -> None:
    path = history_dir / "forecasts" / f"{DAY}.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "date_local": DAY,
        "timestamps_utc": [t.strftime("%Y-%m-%dT%H:%M:%SZ") for t in QUARTERS],
        "p_pv_ac_available_mw": [1.0] * len(QUARTERS),
        **fields,
    }
    path.write_text(json.dumps(payload), encoding="utf-8")


def test_a_snapshot_without_issue_time_is_readable_and_stays_the_first(tmp_path: Path) -> None:
    _write(tmp_path, registry_hash="b" * 64, pv_model_hash=PV_HASH)
    snap = read_forecast_snapshot(DAY, tmp_path)
    assert snap is not None
    assert snap.last.issued_utc is None
    assert set(snap.first.series) == {1.0}

    save_forecast_snapshot(
        _output(30.0), tmp_path, issued_utc="2026-12-10T21:25:00Z", pv_model_hash=PV_HASH
    )
    snap = read_forecast_snapshot(DAY, tmp_path)
    assert snap is not None
    assert snap.first.issued_utc is None
    assert set(snap.first.series) == {1.0}
    assert snap.last.issued_utc == "2026-12-10T21:25:00Z"


def test_no_snapshot_and_another_pv_model_are_different_reasons(tmp_path: Path) -> None:
    def ask(**hashes: str) -> tuple[bool, str | None]:
        issue, reason = forecast_for_run(DAY, tmp_path, **hashes)
        return issue is not None, reason

    assert ask(registry_hash="files", pv_model_hash="pv") == (False, "no_snapshot")
    # The PV hash decides when the snapshot has one: a registry edit elsewhere keeps the forecast
    # (2026-12-15 lost it when ADR 0033 only edited registry files).
    _write(tmp_path, registry_hash="old-files", pv_model_hash="pv")
    assert ask(registry_hash="files", pv_model_hash="pv") == (True, None)
    _write(tmp_path, registry_hash="files", pv_model_hash="other")
    assert ask(registry_hash="files", pv_model_hash="pv") == (False, "pv_model_changed")
    # Older snapshots only carry the hash of the registry files.
    _write(tmp_path, registry_hash="old-files")
    assert ask(registry_hash="files", pv_model_hash="pv") == (False, "pv_model_changed")
    _write(tmp_path, registry_hash="files")
    assert ask(registry_hash="files", pv_model_hash="pv") == (True, None)


def test_a_broken_snapshot_is_an_error_not_an_absence(tmp_path: Path) -> None:
    path = tmp_path / "forecasts" / f"{DAY}.json"
    path.parent.mkdir()
    path.write_text('{"timestamps_utc": [', encoding="utf-8")
    with pytest.raises(HistoryCorruptError, match=DAY):
        read_forecast_snapshot(DAY, tmp_path)
    with pytest.raises(HistoryCorruptError):
        save_forecast_snapshot(_output(1.0), tmp_path, issued_utc="x", pv_model_hash=PV_HASH)
    assert path.read_text(encoding="utf-8") == '{"timestamps_utc": ['


def test_pv_model_hash_ignores_parameters_outside_the_pv_model() -> None:
    reg = load_registry()
    base = pv_model_hash(reg)
    non_pv = next(k for k in reg.parameters if not k.startswith(("pv.", "site.", "layout.")))
    pv_key = next(
        k
        for k in reg.parameters
        if k.startswith("pv.") and isinstance(reg.parameters[k].value, float)
    )
    reg.parameters[non_pv] = reg.parameters[non_pv].model_copy(update={"source": "edited"})
    assert pv_model_hash(reg) == base
    reg.parameters[pv_key] = reg.parameters[pv_key].model_copy(
        update={"value": float(reg.parameters[pv_key].value) + 1.0}
    )
    assert pv_model_hash(reg) != base
