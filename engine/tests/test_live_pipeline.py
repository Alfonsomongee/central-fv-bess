"""The three steps of ``daily-run.yml`` in a row, day after day, against a repository on disk.

Restoring, running and publishing have tests of their own; this one checks that they fit together
when a provider fails, and that a reader of the branch always finds a publication that is whole.
"""

from __future__ import annotations

import json
import subprocess
from collections.abc import Iterator
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any

import pandas as pd
import pytest
import requests
from live_fixtures import (
    NOW,
    TODAY,
    fast_simulate_day,
    publish_offline,
    synthetic_fetch,
    synthetic_prices,
)
from script_loader import load_script

from vega.data.live_weather import SATELLITE_ARCHIVE_URL, LiveDataUnavailableError
from vega.sim import real_day
from vega.verify import verify_live_runs

live_runs = load_script("live_runs")


class Workflow:
    """Each run starts from an empty machine and only knows what the branch holds."""

    def __init__(self, root: Path) -> None:
        self.root = root
        self.remote = root / "remote.git"
        subprocess.run(["git", "init", "-q", "--bare", str(self.remote)], check=True)
        self.runs = 0

    def _script(self, command: str, machine: Path, *more: str) -> int:
        where = ["--remote", str(self.remote), "--dir", str(machine / "live")]
        code: int = live_runs.main([command, *where, "--work-dir", str(machine / "work"), *more])
        return code

    def run(self, now: datetime, **providers: Any) -> None:
        self.runs += 1
        machine = self.root / f"machine-{self.runs}"
        assert self._script("restore", machine) == 0
        live = machine / "live"
        publish_offline(machine, now, out_dir=live, history_dir=live / "history", **providers)
        assert self._script("publish", machine, "--source-sha", "0123abc") == 0

    def read(self) -> Path:
        """What a visitor gets: the branch, checked out and verified."""
        copy = self.root / f"copy-{self.runs}"
        clone = ["git", "clone", "-q", "--branch", "live-runs", str(self.remote), str(copy)]
        subprocess.run(clone, check=True)
        report = verify_live_runs(copy)
        assert report.ok, report.problems
        return copy


@pytest.fixture
def workflow(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[Workflow]:
    monkeypatch.setattr(real_day, "simulate_day", fast_simulate_day)
    yield Workflow(tmp_path)


def _json(path: Path) -> dict[str, Any]:
    doc: dict[str, Any] = json.loads(path.read_text(encoding="utf-8"))
    return doc


def _available(copy: Path) -> dict[str, bool]:
    return {r["kind"]: r["available"] for r in _json(copy / "index.json")["runs"]}


def _row(copy: Path, day: date) -> dict[str, Any]:
    rows = _json(copy / "history" / "daily-ledger.json")["rows"]
    return next(r for r in rows if r["date_local"] == day.isoformat())


def _no_satellite(url: str, params: dict[str, str | float]) -> dict[str, Any]:
    if url == SATELLITE_ARCHIVE_URL:
        raise requests.ReadTimeout("read timed out")
    answer: dict[str, Any] = synthetic_fetch([])(url, params)
    return answer


def _no_prices_after(last: date) -> Any:
    def prices(day: date) -> pd.DataFrame:
        if day > last:
            raise LiveDataUnavailableError(f"OMIE has not published {day} yet")
        return synthetic_prices(day)

    return prices


def test_failures_of_the_providers_never_reach_the_history(workflow: Workflow) -> None:
    tomorrow = TODAY + timedelta(days=1)
    workflow.run(NOW)
    first = workflow.read()
    assert _available(first) == {"observed": True, "today": True, "scheduled": True}
    yesterday_row = _row(first, TODAY - timedelta(days=1))

    # A day later the satellite does not answer: that day cannot be closed, the past stays.
    workflow.run(NOW + timedelta(days=1), fetch=_no_satellite)
    second = workflow.read()
    assert _available(second) == {"observed": False, "today": False, "scheduled": True}
    assert _row(second, TODAY - timedelta(days=1)) == yesterday_row
    assert _row(second, TODAY)["day_kind"] == "today"

    # Two days later the satellite is back and OMIE is late: the open day is closed on the way,
    # with the forecast that was archived on its eve.
    workflow.run(NOW + timedelta(days=2), prices_for=_no_prices_after(TODAY + timedelta(days=2)))
    third = workflow.read()
    assert _available(third) == {"observed": True, "today": True, "scheduled": False}
    assert _row(third, TODAY - timedelta(days=1)) == yesterday_row
    assert _row(third, TODAY)["day_kind"] == _row(third, tomorrow)["day_kind"] == "observed"
    assert _row(third, tomorrow)["pv_forecast_mwh"] is not None
    archive = {d["date_local"] for d in _json(third / "history" / "index.json")["days"]}
    assert {TODAY.isoformat(), tomorrow.isoformat()} <= archive


def test_a_run_with_nothing_to_publish_leaves_the_branch_as_it_was(workflow: Workflow) -> None:
    workflow.run(NOW)
    before = workflow.read()

    def nothing(*_args: Any) -> dict[str, Any]:
        raise requests.ConnectionError("no network")

    with pytest.raises(AssertionError):
        workflow.run(NOW + timedelta(days=5), fetch=nothing, prices_for=_no_prices_after(TODAY))
    after = workflow.read()
    assert _json(after / "index.json") == _json(before / "index.json")
    assert _json(after / "history" / "daily-ledger.json") == _json(
        before / "history" / "daily-ledger.json"
    )
