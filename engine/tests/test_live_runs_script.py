"""Restoring and publishing the `live-runs` branch without losing history (A6).

Every test talks to a bare repository on disk; none touches the network.
"""

from __future__ import annotations

import importlib.util
import json
import os
import subprocess
from collections.abc import Callable
from pathlib import Path
from types import ModuleType
from typing import Any

import pandas as pd
import pytest

from vega.artifacts import write_json, write_parquet
from vega.registry.check import REPO_ROOT
from vega.sim.history import compact_months

DAYS = ("2026-12-08", "2026-12-09")


def _load_script() -> ModuleType:
    spec = importlib.util.spec_from_file_location(
        "live_runs", REPO_ROOT / "scripts" / "live_runs.py"
    )
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


live_runs = _load_script()


def _git(*args: str, cwd: Path) -> str:
    return subprocess.run(
        ["git", *args], cwd=cwd, check=True, capture_output=True, text=True
    ).stdout.strip()


@pytest.fixture
def remote(tmp_path: Path) -> Path:
    path = tmp_path / "remote.git"
    _git("init", "-q", "--bare", str(path), cwd=tmp_path)
    return path


def _row(day: str, **changes: Any) -> dict[str, Any]:
    return {
        "date_local": day,
        "day_kind": "observed",
        "pv_observed_mwh": 400.0,
        "revenue_mpc_eur": 32977.09,
        **changes,
    }


def _write_day(history: Path, day: str) -> None:
    index = pd.date_range(
        pd.Timestamp(day, tz="Europe/Madrid"), periods=96, freq="15min", name="timestamp_utc"
    ).tz_convert("UTC")
    write_parquet(history / "days" / f"{day}.parquet", pd.DataFrame({"p": 1.0}, index=index))


def _write_live(live: Path, days: tuple[str, ...] = DAYS, *, stamp: str = "A") -> None:
    """Directory as `vega run real-days` leaves it."""
    history = live / "history"
    write_json(
        history / "daily-ledger.json", {"schema_version": 1, "rows": [_row(d) for d in days]}
    )
    for day in days:
        _write_day(history, day)
        write_json(history / "forecasts" / f"{day}.json", {"date_local": day})
    write_json(live / "today.manifest.json", {"stamp": stamp})
    write_json(live / "index.json", {"generated_utc": stamp, "runs": [{"available": True}]})


def _publish(remote: Path, live: Path, work: Path) -> int:
    where = ["--remote", str(remote), "--dir", str(live), "--work-dir", str(work)]
    code: int = live_runs.main(["publish", *where, "--source-sha", "0123abc"])
    return code


def _restore(remote: Path, live: Path, work: Path) -> int:
    code: int = live_runs.main(
        ["restore", "--remote", str(remote), "--dir", str(live), "--work-dir", str(work)]
    )
    return code


@pytest.fixture
def published(remote: Path, tmp_path: Path) -> str:
    """A first publication; returns its commit."""
    live, work = tmp_path / "first", tmp_path / "first-work"
    assert _restore(remote, live, work) == 0
    _write_live(live)
    assert _publish(remote, live, work) == 0
    return _git("rev-parse", "refs/heads/live-runs", cwd=remote)


def test_the_first_publication_starts_from_an_absent_branch(
    remote: Path, tmp_path: Path, published: str
) -> None:
    assert not (tmp_path / "first-work" / "previous").exists()
    names = _git("ls-tree", "-r", "--name-only", published, cwd=remote).splitlines()
    assert "index.json" in names and "README.md" in names
    assert "history/days/2026-12-09.parquet" in names
    readme = _git("show", f"{published}:README.md", cwd=remote)
    assert "0123abc" in readme
    assert "GitHub puede saltarse" in readme


def test_a_run_restores_the_history_and_replaces_the_single_commit(
    remote: Path, tmp_path: Path, published: str
) -> None:
    live, work = tmp_path / "live", tmp_path / "work"
    assert _restore(remote, live, work) == 0
    assert sorted(p.name for p in (live / "history" / "days").iterdir()) == [
        f"{d}.parquet" for d in DAYS
    ]
    # The last published days come back too: a day that fails now keeps its last good version.
    assert json.loads((live / "today.manifest.json").read_text("utf-8")) == {"stamp": "A"}
    _write_live(live, (*DAYS, "2026-12-10"), stamp="B")
    assert _publish(remote, live, work) == 0
    head = _git("rev-parse", "refs/heads/live-runs", cwd=remote)
    assert head != published
    assert _git("rev-list", "--count", head, cwd=remote) == "1"


def test_a_network_failure_is_not_an_absent_branch(tmp_path: Path) -> None:
    """The workflow used to start an empty history whenever `ls-remote` failed."""
    live, work = tmp_path / "live", tmp_path / "work"
    waits: list[float] = []
    with pytest.raises(live_runs.LiveRunsError, match="cannot be read"):
        live_runs.restore(str(tmp_path / "nowhere.git"), live, work, sleep=waits.append)
    assert len(waits) == live_runs.ATTEMPTS - 1
    assert not live.exists()


def test_a_truncated_ledger_stops_the_restoration(
    remote: Path, tmp_path: Path, published: str
) -> None:
    clone = tmp_path / "clone"
    _git("clone", "-q", "-b", "live-runs", str(remote), str(clone), cwd=tmp_path)
    ledger = clone / "history" / "daily-ledger.json"
    ledger.write_text(ledger.read_text("utf-8")[:40], encoding="utf-8")
    identity = ("-c", "user.name=t", "-c", "user.email=t@example.org")
    _git(*identity, "commit", "-qam", "truncate", cwd=clone)
    _git("push", "-q", "origin", "live-runs", cwd=clone)
    assert _restore(remote, tmp_path / "live", tmp_path / "work") == 1


def _drop_ledger_day(live: Path) -> None:
    write_json(live / "history" / "daily-ledger.json", {"rows": [_row(DAYS[0])]})


def _drop_value(live: Path) -> None:
    rows = [_row(DAYS[0]), _row(DAYS[1], revenue_mpc_eur=None)]
    write_json(live / "history" / "daily-ledger.json", {"rows": rows})


def _reopen_day(live: Path) -> None:
    rows = [_row(DAYS[0]), _row(DAYS[1], day_kind="today")]
    write_json(live / "history" / "daily-ledger.json", {"rows": rows})


def _drop_quarters(live: Path) -> None:
    (live / "history" / "days" / f"{DAYS[0]}.parquet").unlink()


def _drop_forecast(live: Path) -> None:
    (live / "history" / "forecasts" / f"{DAYS[0]}.json").unlink()


@pytest.mark.parametrize(
    ("damage", "named"),
    [
        (_drop_ledger_day, "2026-12-09"),
        (_drop_value, "revenue_mpc_eur"),
        (_reopen_day, "day_kind"),
        (_drop_quarters, "2026-12-08"),
        (_drop_forecast, "forecasts/2026-12-08.json"),
    ],
)
def test_a_history_that_shrinks_is_not_published(
    remote: Path,
    tmp_path: Path,
    published: str,
    capsys: pytest.CaptureFixture[str],
    damage: Callable[[Path], None],
    named: str,
) -> None:
    live, work = tmp_path / "live", tmp_path / "work"
    assert _restore(remote, live, work) == 0
    _write_live(live, stamp="B")
    damage(live)
    assert _publish(remote, live, work) == live_runs.EXIT_HISTORY_LOSS
    assert named in capsys.readouterr().err
    assert _git("rev-parse", "refs/heads/live-runs", cwd=remote) == published


def test_monthly_compaction_is_not_a_loss(remote: Path, tmp_path: Path, published: str) -> None:
    live, work = tmp_path / "live", tmp_path / "work"
    assert _restore(remote, live, work) == 0
    _write_live(live, stamp="B")
    compact_months(live / "history", pd.Timestamp("2027-01-02").date())
    assert not list((live / "history" / "days").glob("*.parquet"))
    assert _publish(remote, live, work) == 0

    # But a month whose file does not hold one of its days is.
    again, work2 = tmp_path / "again", tmp_path / "work2"
    assert _restore(remote, again, work2) == 0
    month = again / "history" / "months" / "2026-12.parquet"
    write_parquet(month, pd.read_parquet(month).iloc[:96])
    assert _publish(remote, again, work2) == live_runs.EXIT_HISTORY_LOSS


def test_of_two_simultaneous_publications_only_one_wins(
    remote: Path, tmp_path: Path, published: str
) -> None:
    runs = [(tmp_path / f"live{i}", tmp_path / f"work{i}") for i in (1, 2)]
    for live, work in runs:
        assert _restore(remote, live, work) == 0
        _write_live(live, stamp=live.name)
    assert _publish(remote, *runs[0]) == 0
    head = _git("rev-parse", "refs/heads/live-runs", cwd=remote)
    assert _publish(remote, *runs[1]) == live_runs.EXIT_RACE
    assert _git("rev-parse", "refs/heads/live-runs", cwd=remote) == head


def test_two_first_publications_do_not_overwrite_each_other(remote: Path, tmp_path: Path) -> None:
    runs = [(tmp_path / f"live{i}", tmp_path / f"work{i}") for i in (1, 2)]
    for live, work in runs:
        assert _restore(remote, live, work) == 0
        _write_live(live, stamp=live.name)
    assert _publish(remote, *runs[0]) == 0
    assert _publish(remote, *runs[1]) == live_runs.EXIT_RACE


def test_nothing_is_published_without_a_restoration_or_a_run(remote: Path, tmp_path: Path) -> None:
    live, work = tmp_path / "live", tmp_path / "work"
    _write_live(live)
    assert _publish(remote, live, work) == 1
    assert _restore(remote, live, work) == 0
    (live / "index.json").unlink()
    assert _publish(remote, live, work) == 1
    assert _git("for-each-ref", cwd=remote) == ""


def test_the_token_travels_in_a_header_and_never_in_the_command(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("GH_TOKEN", "token-value-1234")
    env = live_runs.git_environment()
    assert env["GIT_CONFIG_KEY_0"] == "http.https://github.com/.extraheader"
    assert "token-value-1234" not in env["GIT_CONFIG_VALUE_0"]
    assert env["GIT_CONFIG_VALUE_0"].startswith("AUTHORIZATION: basic ")
    assert env["GIT_TERMINAL_PROMPT"] == "0"
    assert os.environ.get("GIT_CONFIG_COUNT") is None
    monkeypatch.delenv("GH_TOKEN")
    assert "GIT_CONFIG_COUNT" not in live_runs.git_environment()
